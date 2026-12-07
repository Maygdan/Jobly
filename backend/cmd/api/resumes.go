package main

import (
	"crypto/rand"
	"database/sql"
	"encoding/hex"
	"errors"
	"fmt"
	"io"
	"mime"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strings"
	"time"
)

const maxResumeSize = 12 << 20

type resumeRecord struct {
	ID         int64     `json:"id"`
	Title      string    `json:"title"`
	Size       int64     `json:"size"`
	UploadedAt time.Time `json:"uploadedAt"`
}

func resumeStorageDir() string {
	if dir := strings.TrimSpace(os.Getenv("RESUME_STORAGE_DIR")); dir != "" { return dir }
	return filepath.Join("uploads", "resumes")
}

func (s *server) listResumes(w http.ResponseWriter, r *http.Request) {
	user, err := s.sessionUser(r)
	if err != nil { writeJSON(w, http.StatusUnauthorized, map[string]string{"error":"Требуется вход"}); return }
	rows, err := s.db.QueryContext(r.Context(), `SELECT id,title,file_path,uploaded_at FROM user_resumes WHERE user_id=$1 ORDER BY uploaded_at DESC`, user.ID)
	if err != nil { writeJSON(w, http.StatusInternalServerError, map[string]string{"error":"Не удалось загрузить список резюме"}); return }
	defer rows.Close()
	items := make([]resumeRecord, 0)
	for rows.Next() {
		var item resumeRecord; var stored string
		if err := rows.Scan(&item.ID,&item.Title,&stored,&item.UploadedAt); err != nil { writeJSON(w, http.StatusInternalServerError, map[string]string{"error":"Не удалось прочитать список резюме"}); return }
		if info, err := os.Stat(filepath.Join(resumeStorageDir(), filepath.Base(stored))); err == nil { item.Size = info.Size() }
		items = append(items,item)
	}
	if err := rows.Err(); err != nil { writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Не удалось прочитать список резюме"}); return }
	writeJSON(w,http.StatusOK,items)
}

func (s *server) uploadResume(w http.ResponseWriter, r *http.Request) {
	r.Body = http.MaxBytesReader(w,r.Body,maxResumeSize+(1<<20))
	if err := r.ParseMultipartForm(maxResumeSize); err != nil { writeJSON(w,http.StatusBadRequest,map[string]string{"error":"Файл слишком большой или форма некорректна (максимум 12 МБ)"}); return }
	file, header, err := r.FormFile("file")
	if err != nil { writeJSON(w,http.StatusBadRequest,map[string]string{"error":"Выберите файл резюме"}); return }
	defer file.Close()
	ext := strings.ToLower(filepath.Ext(header.Filename))
	allowed := map[string]bool{".doc":true,".docx":true,".pdf":true,".md":true,".markdown":true}
	if !allowed[ext] { writeJSON(w,http.StatusBadRequest,map[string]string{"error":"Поддерживаются PDF, DOC, DOCX и Markdown (MD)"}); return }
	if header.Size <= 0 || header.Size > maxResumeSize { writeJSON(w,http.StatusBadRequest,map[string]string{"error":"Размер файла должен быть от 1 байта до 12 МБ"}); return }
	body, err := io.ReadAll(io.LimitReader(file,maxResumeSize+1))
	if err != nil || len(body) == 0 || len(body) > maxResumeSize { writeJSON(w,http.StatusBadRequest,map[string]string{"error":"Не удалось прочитать файл или превышен лимит 12 МБ"}); return }
	if !validResumeFile(ext,body) { writeJSON(w,http.StatusBadRequest,map[string]string{"error":"Содержимое файла не соответствует выбранному формату"}); return }
	user, err := s.sessionUser(r)
	if err != nil { writeJSON(w,http.StatusUnauthorized,map[string]string{"error":"Требуется вход"}); return }
	var random [16]byte
	if _,err := rand.Read(random[:]); err != nil { writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Не удалось подготовить файл"}); return }
	stored := hex.EncodeToString(random[:])+ext
	dir := resumeStorageDir()
	if err := os.MkdirAll(dir,0700); err != nil { writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Хранилище резюме недоступно"}); return }
	path := filepath.Join(dir,stored)
	if err := os.WriteFile(path,body,0600); err != nil { writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Не удалось сохранить файл"}); return }
	title := filepath.Base(strings.ReplaceAll(strings.TrimSpace(header.Filename), `\`, `/`))
	if len(title) > 255 { title = title[len(title)-255:] }
	var item resumeRecord
	err = s.db.QueryRowContext(r.Context(),`INSERT INTO user_resumes(user_id,title,file_path) VALUES($1,$2,$3) RETURNING id,title,uploaded_at`,user.ID,title,stored).Scan(&item.ID,&item.Title,&item.UploadedAt)
	if err != nil { _ = os.Remove(path); writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Не удалось сохранить резюме в базе данных"}); return }
	item.Size = int64(len(body))
	writeJSON(w,http.StatusCreated,item)
}

func validResumeFile(ext string, body []byte) bool {
	switch ext {
	case ".pdf": return len(body)>=5 && string(body[:5])=="%PDF-"
	case ".doc": return len(body)>=8 && string(body[:8])=="\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"
	case ".docx": return len(body)>=4 && string(body[:2])=="PK"
	case ".md", ".markdown": return strings.ToValidUTF8(string(body),"")==string(body) && !strings.ContainsRune(string(body),'\x00')
	default: return false
	}
}

func (s *server) downloadResume(w http.ResponseWriter,r *http.Request) {
	user, err := s.sessionUser(r)
	if err != nil { http.Error(w,"Требуется вход",http.StatusUnauthorized); return }
	var title, stored string
	err = s.db.QueryRowContext(r.Context(),`SELECT title,file_path FROM user_resumes WHERE id=$1 AND user_id=$2`,r.PathValue("resumeID"),user.ID).Scan(&title,&stored)
	if errors.Is(err,sql.ErrNoRows) { http.NotFound(w,r); return }
	if err != nil { http.Error(w,"Не удалось найти резюме",http.StatusInternalServerError); return }
	path := filepath.Join(resumeStorageDir(),filepath.Base(stored))
	f,err := os.Open(path); if err != nil { http.NotFound(w,r); return }; defer f.Close()
	contentType := mime.TypeByExtension(filepath.Ext(title)); if contentType=="" { contentType="application/octet-stream" }
	w.Header().Set("Content-Type",contentType)
	w.Header().Set("Content-Disposition",fmt.Sprintf("attachment; filename*=UTF-8''%s",url.PathEscape(title)))
	if info,err := f.Stat(); err==nil { w.Header().Set("Content-Length",fmt.Sprint(info.Size())) }
	_,_ = io.Copy(w,f)
}

package main

import (
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"math"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type practiceTurn struct {
	Position       int      `json:"position"`
	Question       string   `json:"question"`
	ReferenceAnswer string `json:"referenceAnswer,omitempty"`
	UserAnswer     *string  `json:"userAnswer,omitempty"`
	Score          *float64 `json:"score,omitempty"`
	ShortFeedback  *string  `json:"shortFeedback,omitempty"`
	DetailedAnswer *string  `json:"detailedAnswer,omitempty"`
}

type practiceSession struct {
	ID         int64          `json:"id"`
	Scenario   string         `json:"scenario"`
	Topic      string         `json:"topic"`
	Status     string         `json:"status"`
	TotalScore float64        `json:"totalScore"`
	CreatedAt  time.Time      `json:"createdAt"`
	Turns      []practiceTurn `json:"turns,omitempty"`
}

func (s *server) startPracticeSession(w http.ResponseWriter, r *http.Request) {
	user, err := s.sessionUser(r)
	if err != nil { writeJSON(w,http.StatusUnauthorized,map[string]string{"error":"Sign-in required"}); return }
	var in struct { Scenario string `json:"scenario"`; Topic string `json:"topic"` }
	r.Body=http.MaxBytesReader(w,r.Body,4096)
	if json.NewDecoder(r.Body).Decode(&in)!=nil { writeJSON(w,http.StatusBadRequest,map[string]string{"error":"Invalid practice request"}); return }
	in.Scenario=strings.TrimSpace(in.Scenario); in.Topic=strings.TrimSpace(in.Topic)
	if practiceQuestionPrompt(in.Scenario)=="" || in.Topic=="" || len([]rune(in.Topic))>240 { writeJSON(w,http.StatusBadRequest,map[string]string{"error":"Choose a scenario and enter a topic (up to 240 characters)"}); return }
	state,err:=s.readPreferences(r.Context(),user.ID); if err!=nil { writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not load career profile"});return }
	var generated struct { Question string `json:"question"`; ReferenceAnswer string `json:"referenceAnswer"` }
	prompt,_:=json.Marshal(map[string]any{"topic":in.Topic,"profile":state.Profile,"previousQuestions":[]string{}})
	if err=callLocalLLM(r.Context(),practiceQuestionPrompt(in.Scenario),string(prompt),&generated);err!=nil { writeJSON(w,http.StatusServiceUnavailable,map[string]string{"error":"Local model is unavailable. Start the llm service and retry."});return }
	generated.Question=strings.TrimSpace(generated.Question);generated.ReferenceAnswer=strings.TrimSpace(generated.ReferenceAnswer)
	if generated.Question==""||generated.ReferenceAnswer=="" { writeJSON(w,http.StatusServiceUnavailable,map[string]string{"error":"The local model returned an incomplete question. Please try again."});return }
	tx,err:=s.db.BeginTx(r.Context(),nil);if err!=nil {writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not start practice"});return};defer tx.Rollback()
	var session practiceSession
	err=tx.QueryRowContext(r.Context(),`INSERT INTO assistant_practice_sessions(user_id,scenario,topic) VALUES($1,$2,$3) RETURNING id,scenario,topic,status,total_score,created_at`,user.ID,in.Scenario,in.Topic).Scan(&session.ID,&session.Scenario,&session.Topic,&session.Status,&session.TotalScore,&session.CreatedAt)
	if err==nil { _,err=tx.ExecContext(r.Context(),`INSERT INTO assistant_practice_turns(session_id,position,question,reference_answer) VALUES($1,1,$2,$3)`,session.ID,generated.Question,generated.ReferenceAnswer) }
	if err!=nil {writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not save practice session"});return}
	if err=tx.Commit();err!=nil {writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not save practice session"});return}
	session.Turns=[]practiceTurn{{Position:1,Question:generated.Question}}
	writeJSON(w,http.StatusCreated,session)
}

func (s *server) answerPracticeQuestion(w http.ResponseWriter,r *http.Request) {
	user,err:=s.sessionUser(r);if err!=nil {writeJSON(w,http.StatusUnauthorized,map[string]string{"error":"Sign-in required"});return}
	var in struct{Answer string `json:"answer"`};r.Body=http.MaxBytesReader(w,r.Body,8<<10)
	if json.NewDecoder(r.Body).Decode(&in)!=nil||strings.TrimSpace(in.Answer)==""||len([]rune(in.Answer))>4000 {writeJSON(w,http.StatusBadRequest,map[string]string{"error":"Enter an answer of up to 4000 characters"});return}
	id,ok:=practiceSessionID(w,r);if !ok{return}
	var scenario,topic,question,reference string;var position int
	err=s.db.QueryRowContext(r.Context(),`SELECT s.scenario,s.topic,t.position,t.question,t.reference_answer FROM assistant_practice_sessions s JOIN assistant_practice_turns t ON t.session_id=s.id WHERE s.id=$1 AND s.user_id=$2 AND s.status='active' ORDER BY t.position DESC LIMIT 1`,id,user.ID).Scan(&scenario,&topic,&position,&question,&reference)
	if errors.Is(err,sql.ErrNoRows){http.NotFound(w,r);return};if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not load current question"});return}
	var result struct{Score float64 `json:"score"`;ShortFeedback string `json:"shortFeedback"`;DetailedAnswer string `json:"detailedAnswer"`}
	contextJSON,_:=json.Marshal(map[string]string{"topic":topic,"question":question,"referenceAnswer":reference,"userAnswer":strings.TrimSpace(in.Answer)})
	if err=callLocalLLM(r.Context(),practiceEvaluationPrompt(scenario),string(contextJSON),&result);err!=nil{writeJSON(w,http.StatusServiceUnavailable,map[string]string{"error":"Could not evaluate the answer with the local model. You can retry without losing it."});return}
	// Some local models return the requested 0–10 grade as a percentage (for
	// example, 75 instead of 7.5). Normalize that representation at the API
	// boundary so a usable evaluation is not discarded.
	result.Score = normalizePracticeScore(result.Score)
	if math.IsNaN(result.Score)||math.IsInf(result.Score,0)||result.Score<0||result.Score>10||strings.TrimSpace(result.ShortFeedback)=="" {log.Printf("practice evaluation rejected: score=%v, feedback_empty=%t, detail_empty=%t",result.Score,strings.TrimSpace(result.ShortFeedback)=="",strings.TrimSpace(result.DetailedAnswer)=="");writeJSON(w,http.StatusServiceUnavailable,map[string]string{"error":"The local model returned an invalid evaluation. Please retry."});return}
	result.Score=math.Round(result.Score*10)/10
	tx,err:=s.db.BeginTx(r.Context(),nil);if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not save answer"});return};defer tx.Rollback()
	update,err:=tx.ExecContext(r.Context(),`UPDATE assistant_practice_turns SET user_answer=$1,score=$2,short_feedback=$3,detailed_answer=$4 WHERE session_id=$5 AND position=$6 AND score IS NULL`,strings.TrimSpace(in.Answer),result.Score,result.ShortFeedback,result.DetailedAnswer,id,position)
	if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not save answer"});return};affected,_:=update.RowsAffected();if affected==0{writeJSON(w,http.StatusConflict,map[string]string{"error":"This answer has already been checked"});return}
	_,err=tx.ExecContext(r.Context(),`UPDATE assistant_practice_sessions SET total_score=COALESCE((SELECT AVG(score) FROM assistant_practice_turns WHERE session_id=$1 AND score IS NOT NULL),0) WHERE id=$1 AND user_id=$2`,id,user.ID);if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not update session score"});return}
	if err=tx.Commit();err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not save answer"});return}
	writeJSON(w,http.StatusOK,map[string]any{"position":position,"score":result.Score,"shortFeedback":result.ShortFeedback,"detailedAnswer":result.DetailedAnswer,"referenceAnswer":reference})
}

func normalizePracticeScore(score float64) float64 {
	if score > 10 && score <= 100 {
		return math.Round(score) / 10
	}
	return score
}

func (s *server) nextPracticeQuestion(w http.ResponseWriter,r *http.Request){
	user,err:=s.sessionUser(r);if err!=nil{writeJSON(w,http.StatusUnauthorized,map[string]string{"error":"Sign-in required"});return};id,ok:=practiceSessionID(w,r);if !ok{return}
	var scenario,topic string;var position int
	err=s.db.QueryRowContext(r.Context(),`SELECT s.scenario,s.topic,COALESCE(MAX(t.position),0) FROM assistant_practice_sessions s LEFT JOIN assistant_practice_turns t ON t.session_id=s.id WHERE s.id=$1 AND s.user_id=$2 AND s.status='active' GROUP BY s.id`,id,user.ID).Scan(&scenario,&topic,&position)
	if errors.Is(err,sql.ErrNoRows){http.NotFound(w,r);return};if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not load practice session"});return}
	var unanswered bool;err=s.db.QueryRowContext(r.Context(),`SELECT score IS NULL FROM assistant_practice_turns WHERE session_id=$1 AND position=$2`,id,position).Scan(&unanswered);if err!=nil||unanswered{writeJSON(w,http.StatusConflict,map[string]string{"error":"Answer the current question before continuing"});return}
	state,err:=s.readPreferences(r.Context(),user.ID);if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not load career profile"});return}
	rows,err:=s.db.QueryContext(r.Context(),`SELECT question,score,short_feedback FROM assistant_practice_turns WHERE session_id=$1 ORDER BY position`,id);if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not load question history"});return};var previous []map[string]any;for rows.Next(){var q string;var score sql.NullFloat64;var feedback sql.NullString;if rows.Scan(&q,&score,&feedback)==nil{item:=map[string]any{"question":q};if score.Valid{item["score"]=score.Float64};if feedback.Valid{item["feedback"]=feedback.String};previous=append(previous,item)}};rows.Close()
	var generated struct{Question string `json:"question"`;ReferenceAnswer string `json:"referenceAnswer"`};prompt,_:=json.Marshal(map[string]any{"topic":topic,"profile":state.Profile,"previousQuestionsAndResults":previous})
	if err=callLocalLLM(r.Context(),practiceQuestionPrompt(scenario),string(prompt),&generated);err!=nil{writeJSON(w,http.StatusServiceUnavailable,map[string]string{"error":"Could not generate the next question. Your session is saved; retry in a moment."});return}
	generated.Question=strings.TrimSpace(generated.Question);generated.ReferenceAnswer=strings.TrimSpace(generated.ReferenceAnswer);if generated.Question==""||generated.ReferenceAnswer==""{writeJSON(w,http.StatusServiceUnavailable,map[string]string{"error":"The local model returned an incomplete question"});return}
	position++;_,err=s.db.ExecContext(r.Context(),`INSERT INTO assistant_practice_turns(session_id,position,question,reference_answer) VALUES($1,$2,$3,$4)`,id,position,generated.Question,generated.ReferenceAnswer);if err!=nil{writeJSON(w,http.StatusConflict,map[string]string{"error":"Could not save the next question"});return}
	writeJSON(w,http.StatusCreated,practiceTurn{Position:position,Question:generated.Question})
}

func (s *server) listPracticeSessions(w http.ResponseWriter,r *http.Request){
	user,err:=s.sessionUser(r);if err!=nil{writeJSON(w,http.StatusUnauthorized,map[string]string{"error":"Sign-in required"});return}
	rows,err:=s.db.QueryContext(r.Context(),`SELECT s.id,s.scenario,s.topic,s.status,s.total_score,s.created_at,COUNT(t.id) FROM assistant_practice_sessions s LEFT JOIN assistant_practice_turns t ON t.session_id=s.id WHERE s.user_id=$1 GROUP BY s.id ORDER BY s.created_at DESC LIMIT 30`,user.ID);if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not load practice history"});return};defer rows.Close()
	type historyItem struct{ID int64 `json:"id"`;Scenario string `json:"scenario"`;Topic string `json:"topic"`;Status string `json:"status"`;TotalScore float64 `json:"totalScore"`;CreatedAt time.Time `json:"createdAt"`;QuestionCount int `json:"questionCount"`};items:=[]historyItem{}
	for rows.Next(){var item historyItem;if rows.Scan(&item.ID,&item.Scenario,&item.Topic,&item.Status,&item.TotalScore,&item.CreatedAt,&item.QuestionCount)!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not read practice history"});return};items=append(items,item)};writeJSON(w,http.StatusOK,items)
}

func (s *server) getPracticeSession(w http.ResponseWriter,r *http.Request){
	user,err:=s.sessionUser(r);if err!=nil{writeJSON(w,http.StatusUnauthorized,map[string]string{"error":"Sign-in required"});return};id,ok:=practiceSessionID(w,r);if !ok{return}
	var session practiceSession;err=s.db.QueryRowContext(r.Context(),`SELECT id,scenario,topic,status,total_score,created_at FROM assistant_practice_sessions WHERE id=$1 AND user_id=$2`,id,user.ID).Scan(&session.ID,&session.Scenario,&session.Topic,&session.Status,&session.TotalScore,&session.CreatedAt);if errors.Is(err,sql.ErrNoRows){http.NotFound(w,r);return};if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not load practice session"});return}
	rows,err:=s.db.QueryContext(r.Context(),`SELECT position,question,reference_answer,user_answer,score,short_feedback,detailed_answer FROM assistant_practice_turns WHERE session_id=$1 ORDER BY position`,id);if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not load answers"});return};defer rows.Close();session.Turns=[]practiceTurn{}
	for rows.Next(){var turn practiceTurn;var answer,short,detailed sql.NullString;var score sql.NullFloat64;if err=rows.Scan(&turn.Position,&turn.Question,&turn.ReferenceAnswer,&answer,&score,&short,&detailed);err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not read answers"});return};if answer.Valid{turn.UserAnswer=&answer.String};if score.Valid{turn.Score=&score.Float64};if short.Valid{turn.ShortFeedback=&short.String};if detailed.Valid{turn.DetailedAnswer=&detailed.String};session.Turns=append(session.Turns,turn)}
	writeJSON(w,http.StatusOK,session)
}

func (s *server) completePracticeSession(w http.ResponseWriter,r *http.Request){
	user,err:=s.sessionUser(r);if err!=nil{writeJSON(w,http.StatusUnauthorized,map[string]string{"error":"Sign-in required"});return};id,ok:=practiceSessionID(w,r);if !ok{return}
	result,err:=s.db.ExecContext(r.Context(),`UPDATE assistant_practice_sessions SET status='completed',completed_at=now() WHERE id=$1 AND user_id=$2 AND status='active'`,id,user.ID);if err!=nil{writeJSON(w,http.StatusInternalServerError,map[string]string{"error":"Could not finish practice"});return};n,_:=result.RowsAffected();if n==0{writeJSON(w,http.StatusConflict,map[string]string{"error":"This practice is already finished"});return};writeJSON(w,http.StatusOK,map[string]string{"status":"completed"})
}

func practiceSessionID(w http.ResponseWriter,r *http.Request)(int64,bool){id,err:=strconv.ParseInt(r.PathValue("sessionID"),10,64);if err!=nil||id<1{http.NotFound(w,r);return 0,false};return id,true}

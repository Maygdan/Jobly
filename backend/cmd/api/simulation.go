package main

import (
	"context"
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"net/http"
	"strconv"
	"strings"
	"time"
)

type simQuestion struct {
	ID int64 `json:"id"`
	Title string `json:"title"`
	Body string `json:"body"`
	Track string `json:"track"`
	Role string `json:"role"`
	Level int `json:"level"`
	Options []string `json:"options"`
	Explanation string `json:"explanation,omitempty"`
	Seconds int `json:"seconds,omitempty"`
}
type simSeed struct { title, body, track, role string; level, answer int; options []string; explanation string }
var simulationSeeds = []simSeed{
	{"Что возвращает выражение typeof null?", "Выберите результат выражения в JavaScript.", "technical", "frontend-react", 1, 0, []string{"object", "null", "undefined", "ошибка"}, "Это историческая особенность JavaScript."},
	{"Какой атрибут связывает label с input?", "Нужно связать подпись с полем формы в HTML.", "technical", "frontend-react", 1, 1, []string{"name", "for (htmlFor в React)", "label", "target"}, "Атрибут for указывает на id поля."},
	{"Что возвращает Array.prototype.map?", "Выберите описание метода массива.", "technical", "frontend-react", 1, 2, []string{"Исходный массив после изменения", "Число элементов", "Новый массив результатов callback", "Первый элемент"}, "map создаёт новый массив из значений callback."},
	{"Для чего нужен ключ key в списке React?", "Выберите основное назначение key при рендеринге списка.", "technical", "frontend-react", 2, 1, []string{"Чтобы стилизовать элемент", "Чтобы React сопоставлял элементы между рендерами", "Чтобы сделать элемент доступным", "Чтобы запретить ререндер"}, "Стабильный key помогает reconciliation."},
	{"Когда useEffect запускается после каждого рендера?", "Рассмотрите вызов useEffect без второго аргумента.", "technical", "frontend-react", 2, 0, []string{"После каждого рендера", "Только при монтировании", "Только при размонтировании", "Никогда"}, "Без массива зависимостей эффект повторяется после каждого рендера."},
	{"Что делает event.preventDefault()?", "Обработчик вызван для события отправки формы.", "technical", "frontend-react", 2, 3, []string{"Удаляет обработчик", "Останавливает всплытие", "Очищает форму", "Отменяет стандартное действие браузера"}, "Остановка всплытия выполняется stopPropagation."},
	{"Почему нельзя напрямую менять объект state?", "В компоненте хранится объект в useState.", "technical", "frontend-react", 3, 0, []string{"React может не увидеть новое значение и не выполнить корректный рендер", "Объекты нельзя хранить в state", "Это отключает CSS", "Объект сразу сериализуется"}, "Создавайте новое значение состояния, например через spread."},
	{"Как избежать устаревшего state при инкременте?", "Несколько обновлений могут попасть в очередь до следующего рендера.", "technical", "frontend-react", 3, 2, []string{"setCount(count + 1) всегда безопаснее", "Изменить DOM вручную", "setCount(value => value + 1)", "Использовать setTimeout"}, "Функциональное обновление получает актуальное предыдущее значение."},
	{"Что вернёт Promise.all, если один промис отклонён?", "Учитывайте стандартное поведение Promise.all без allSettled.", "technical", "frontend-react", 3, 1, []string{"Массив только успешных результатов", "Отклонённый промис", "undefined", "Первый успешно завершившийся результат"}, "Promise.all отклоняется при первом rejection."},
	{"Какой риск у индекса массива как key при перестановке?", "Элементы списка можно вставлять и перемещать.", "technical", "frontend-react", 4, 3, []string{"Индекс запрещён спецификацией", "Список становится невалидным HTML", "React всегда падает", "Состояние дочерних элементов может сопоставиться не с теми данными"}, "Используйте стабильный уникальный идентификатор записи."},
	{"Когда useMemo полезен?", "Рассмотрите оптимизацию компонента React.", "technical", "frontend-react", 4, 0, []string{"Для дорогих вычислений, если измерения показывают пользу", "Для каждого простого значения", "Чтобы гарантировать отсутствие рендера", "Для выполнения побочных эффектов"}, "useMemo — оптимизация, а не семантическая гарантия."},
	{"Что важно при очистке эффекта с подпиской?", "Эффект подписывается на событие window.", "technical", "frontend-react", 5, 2, []string{"Очищать только при ошибке", "Очистка не нужна", "Вернуть функцию отписки из useEffect", "Обновлять state при размонтировании"}, "Функция cleanup снимает подписку перед повтором эффекта и размонтированием."},
	{"Как безопасно вывести пользовательский текст React?", "Строка приходит от пользователя и должна отображаться как текст.", "technical", "frontend-react", 5, 1, []string{"Вставить через innerHTML", "Рендерить как текст и избегать опасного HTML API", "Сделать строку CSS-классом", "Закодировать только пробелы"}, "React экранирует текстовые значения; dangerouslySetInnerHTML требует очистки."},
	{"Что лучше сделать при гонке ответов поиска?", "Быстрые последовательные запросы могут завершиться не по порядку.", "technical", "frontend-react", 5, 0, []string{"Отменять старый запрос или игнорировать его результат", "Всегда показывать последний завершившийся", "Отключить сеть", "Хранить ответ в глобальной переменной"}, "AbortController или идентификатор запроса предотвращает устаревшее обновление."},
	{"Что указать в резюме о проекте?", "Выберите наиболее содержательное описание.", "general", "all", 1, 2, []string{"Только название проекта", "Только список библиотек", "Задачу, свой вклад и измеримый результат", "Только дату начала"}, "Контекст, личный вклад и эффект помогают оценить опыт."},
	{"Как корректно ответить, если не знаете ответ?", "Вы на техническом интервью и не уверены в решении.", "general", "all", 1, 1, []string{"Уверенно придумать факт", "Честно обозначить границу знаний и объяснить ход рассуждений", "Прекратить разговор", "Сменить тему"}, "Честность и ход мысли полезнее выдуманной уверенности."},
	{"Что проверить перед откликом?", "Выберите наиболее полезную последовательность.", "general", "all", 2, 0, []string{"Роль, обязательные требования, формат и ссылку на компанию", "Только цвет сайта", "Только число откликов", "Отправить один файл всем"}, "Сверьте требования с опытом и адаптируйте резюме."},
	{"Что спросить у работодателя о стажировке?", "Нужно понять качество учебного опыта.", "general", "all", 2, 3, []string{"Можно ли пропускать все встречи", "Только точную дату праздников", "Будет ли задание без обратной связи", "Кто наставник, какие задачи и критерии завершения"}, "Наставничество, задачи и критерии показывают содержание программы."},
	{"Как действовать при конфликте в команде?", "Коллега не согласен с предложенным техническим решением.", "general", "all", 3, 1, []string{"Настаивать на своём статусе", "Сравнить варианты по ограничениям и договориться о проверяемом решении", "Пожаловаться без обсуждения", "Скрыть информацию"}, "Общие критерии помогают перевести спор к предмету решения."},
	{"Что полезно уточнить о вакансии с расплывчатыми задачами?", "Описание роли содержит мало конкретики.", "general", "all", 4, 2, []string{"Ничего — согласиться на любые обязанности", "Только размер офиса", "Примеры задач на первые месяцы и критерии успеха", "Спросить пароль от системы"}, "Примеры задач и критерии помогают проверить ожидания."},
	{"Как оценивать предложение с заметно меньшей зарплатой?", "Работодатель предлагает ниже указанного диапазона.", "general", "all", 5, 0, []string{"Сопоставить весь пакет, обязанности и рынок, затем уточнить возможность пересмотра", "Согласиться не задавая вопросов", "Сразу прекратить коммуникацию", "Скрыть ожидания"}, "Сравнивайте условия и задавайте прямые вопросы о пересмотре."},
}

func ensureSimulationStore(ctx context.Context, db *sql.DB) error {
	statements := []string{
		`CREATE TABLE IF NOT EXISTS simulation_questions (id bigserial PRIMARY KEY, title text NOT NULL UNIQUE, body text NOT NULL, track varchar(20) NOT NULL CHECK(track IN ('technical','general')), role varchar(80) NOT NULL, level smallint NOT NULL CHECK(level BETWEEN 1 AND 5), options jsonb NOT NULL, correct_index smallint NOT NULL, explanation text NOT NULL, active boolean NOT NULL DEFAULT true, created_at timestamptz NOT NULL DEFAULT now())`,
		`CREATE TABLE IF NOT EXISTS simulation_attempts (id bigserial PRIMARY KEY, user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE, mode varchar(20) NOT NULL CHECK(mode IN ('standard','blitz')), track varchar(20) NOT NULL, role varchar(80) NOT NULL, level smallint NOT NULL CHECK(level BETWEEN 1 AND 5), status varchar(20) NOT NULL DEFAULT 'active' CHECK(status IN ('active','paused','completed')), question_index integer NOT NULL DEFAULT 0, score integer NOT NULL DEFAULT 0, started_at timestamptz NOT NULL DEFAULT now(), question_started_at timestamptz, paused_at timestamptz, completed_at timestamptz)`,
		`CREATE TABLE IF NOT EXISTS simulation_attempt_questions (attempt_id bigint NOT NULL REFERENCES simulation_attempts(id) ON DELETE CASCADE, position integer NOT NULL, question_id bigint NOT NULL REFERENCES simulation_questions(id), answered_at timestamptz, selected_index smallint, is_correct boolean, points integer NOT NULL DEFAULT 0, skipped boolean NOT NULL DEFAULT false, PRIMARY KEY(attempt_id,position))`,
		`CREATE TABLE IF NOT EXISTS simulation_articles (id bigserial PRIMARY KEY, category text NOT NULL, title text NOT NULL UNIQUE, body text NOT NULL, tags text[] NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now())`,
		`ALTER TABLE simulation_questions ADD COLUMN IF NOT EXISTS role varchar(80) NOT NULL DEFAULT 'all'`,
		`ALTER TABLE simulation_articles ADD COLUMN IF NOT EXISTS source_name text`,
		`ALTER TABLE simulation_articles ADD COLUMN IF NOT EXISTS source_url text`,
	}
	for _, statement := range statements { if _, err := db.ExecContext(ctx, statement); err != nil { return err } }
	for _, q := range simulationSeeds { encoded, _ := json.Marshal(q.options); _, err := db.ExecContext(ctx, `INSERT INTO simulation_questions(title,body,track,role,level,options,correct_index,explanation) VALUES($1,$2,$3,$4,$5,$6,$7,$8) ON CONFLICT(title) DO UPDATE SET body=EXCLUDED.body,track=EXCLUDED.track,role=EXCLUDED.role,level=EXCLUDED.level,options=EXCLUDED.options,correct_index=EXCLUDED.correct_index,explanation=EXCLUDED.explanation,active=true`,q.title,q.body,q.track,q.role,q.level,encoded,q.answer,q.explanation); if err != nil { return err } }
	articles := [][4]string{{"Резюме","Как описать учебный проект","Опишите задачу, личный вклад, использованные технологии и проверяемый результат.","резюме проект портфолио"},{"Собеседование","Подготовка к техническому интервью","Повторите базовые темы, проговаривайте ход рассуждений и задавайте вопросы об ограничениях решения.","интервью техника"},{"Поиск работы","Как читать вакансию","Отделяйте обязательные требования от пожеланий и уточняйте задачи, формат и критерии успеха.","вакансия отклик"},{"Стажировка","Как выбрать стажировку","Проверьте наличие наставника, реальных задач, обратной связи и понятного завершения программы.","стажировка"}}
	for _, a := range articles { if _, err := db.ExecContext(ctx, `INSERT INTO simulation_articles(category,title,body) VALUES($1,$2,$3) ON CONFLICT(title) DO UPDATE SET category=EXCLUDED.category,body=EXCLUDED.body`,a[0],a[1],a[2]); err != nil { return err } }
	externalArticles := []struct { category, title, body, source, url string; tags []string }{
		{"Frontend", "Как подготовить портфолио frontend-разработчика", "Выберите два-три проекта, которые можно открыть и показать. Для каждого кратко опишите задачу, свою роль, ключевые решения и результат; добавьте README, скриншоты и рабочую ссылку. Проверьте адаптивность, доступность форм и сообщения об ошибках. Учебный проект ценен, если по нему видно ход вашей работы и вы можете объяснить компромиссы.", "Jobly — конспект", "", []string{"frontend", "портфолио", "резюме", "react"}},
		{"Backend", "Что повторить перед backend-собеседованием", "Начните с языка и стандартной библиотеки, затем повторите HTTP, REST, SQL, транзакции, индексы и основы тестирования. Подготовьте один проект: объясните схему данных, обработку ошибок, авторизацию и то, как проверяли крайние случаи. Для каждой темы попробуйте сначала дать короткое объяснение, затем привести пример из кода. Не заучивайте определения без понимания ограничений и альтернатив.", "Jobly — конспект", "", []string{"backend", "собеседование", "sql", "api"}},
		{"Базы данных", "SQL: короткий план практики перед интервью", "Потренируйтесь писать SELECT с WHERE и ORDER BY, соединять таблицы через JOIN, группировать строки через GROUP BY и фильтровать группы через HAVING. Затем разберите вложенный запрос, NULL и разницу между DELETE и TRUNCATE. На небольшом наборе данных попробуйте объяснить, что защищают PRIMARY KEY, FOREIGN KEY, UNIQUE и CHECK. Последний шаг — прочитать план запроса и понять, где уместен индекс.", "Jobly — конспект", "", []string{"sql", "postgresql", "базы данных", "backend"}},
		{"Тестирование", "Как описать тест-кейсы для веб-формы", "Проверьте не только успешное заполнение, но и пустые поля, неверный формат, граничную длину, повторную отправку и сетевую ошибку. Для каждого случая запишите начальные условия, действие и ожидаемый результат. Разделяйте проверки интерфейса и API: сервер тоже должен валидировать данные. Если ошибка возникает, фиксируйте шаги воспроизведения, фактическое поведение и окружение.", "Jobly — конспект", "", []string{"qa", "тестирование", "формы", "api"}},
		{"Резюме", "Как описать опыт, если коммерческой работы ещё нет", "Используйте учебные проекты, лабораторные работы, стажировки и вклад в командные задачи. Формула пункта: что нужно было сделать, что именно сделали вы, какие технологии применили и как проверили результат. Указывайте только то, что сможете подтвердить и объяснить. Вместо общего списка обязанностей приведите конкретный эффект: реализованный сценарий, устранённую проблему или измеримый результат.", "Jobly — конспект", "", []string{"резюме", "начинающий", "проект", "поиск работы"}},
		{"Собеседование", "Как разбирать задачу вслух", "Сначала уточните входные данные, ограничения и ожидаемый формат результата. Затем проговорите простой вариант решения, оцените его сложность и предложите улучшение, если оно нужно. Проверяйте решение на обычном и граничном примере. Если застряли, обозначьте, что уже проверили, и задайте конкретный вопрос. Интервьюеру важно видеть ход рассуждений и реакцию на обратную связь.", "Jobly — конспект", "", []string{"собеседование", "алгоритмы", "коммуникация"}},
		{"Стажировка", "Как выбрать первую IT-стажировку", "Сравните не только название роли, но и задачи, наставничество, длительность, формат, оплату и критерии отбора. Узнайте, будет ли у стажёра код-ревью и обратная связь, какие технологии используются и что ожидается к концу программы. Проверьте, совпадает ли описание с вашими целями. Не отправляйте документы и персональные данные через подозрительные формы; используйте официальные страницы работодателя.", "Jobly — конспект", "", []string{"стажировка", "начинающий", "карьера"}},
		{"Backend", "Гайд по подготовке к backend-собеседованию", "Автор разбирает подготовку по этапам: опыт и цели, технические темы, системный дизайн и разговор с рекрутером. Полезно составить свой план по требованиям конкретной вакансии.", "Хабр", "https://habr.com/ru/articles/876808/", []string{"backend", "собеседование", "системный дизайн"}},
		{"Java", "План подготовки к собеседованию Java-разработчика", "Материал поможет разложить подготовку по темам и заметить пробелы в Java. Используйте его как чек-лист, а примеры задач решайте самостоятельно.", "Хабр", "https://habr.com/ru/articles/473872/", []string{"java", "собеседование", "план"}},
		{"Стажировка", "Как проходит отбор на стажировку frontend-разработчика в Яндекс", "Официальный гайд Яндекса описывает этапы отбора, ожидания от кандидата и способы подготовиться к техническому интервью.", "Яндекс", "https://yandex.ru/yaintern/frontend", []string{"frontend", "стажировка", "интервью"}},
		{"Стажировка", "Как проходит отбор на стажировку backend-разработчика в Яндекс", "Гайд рассказывает о подготовке к backend-секции и о том, как обсуждать решение задачи с интервьюером.", "Яндекс", "https://yandex.ru/yaintern/backend", []string{"backend", "стажировка", "интервью"}},
		{"Собеседование", "Как Яндекс нанимает backend-разработчиков", "Официальное описание этапов интервью и примеров секций для backend-кандидатов. Сверяйте подготовку с актуальной ролью и уровнем.", "Яндекс", "https://yandex.ru/jobs/interview/backend", []string{"backend", "собеседование", "найм"}},
		{"Стажировка", "СтартX5 Tech: IT-стажировки и команды", "Страница X5 Tech о стажировках: направления, формат работы и примеры цифровых продуктов. Подойдёт, чтобы понять, какие команды и задачи бывают в крупном ритейле.", "X5 Tech", "https://techcrew.start.x5.ru/", []string{"x5", "стажировка", "it"}},
		{"Стажировка", "Стажировки поколения X5", "Официальная программа стажировок X5 с описанием опыта участников и доступных направлений. Проверяйте условия и открытые наборы на странице программы.", "X5", "https://generation.x5.ru/internships", []string{"x5", "стажировка", "начало карьеры"}},
	}
	for _, article := range externalArticles {
		if _, err := db.ExecContext(ctx, `INSERT INTO simulation_articles(category,title,body,tags,source_name,source_url) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(title) DO UPDATE SET category=EXCLUDED.category,body=EXCLUDED.body,tags=EXCLUDED.tags,source_name=EXCLUDED.source_name,source_url=EXCLUDED.source_url`, article.category, article.title, article.body, article.tags, article.source, article.url); err != nil { return err }
	}
	return nil
}

func (s *server) listSimulationQuestions(w http.ResponseWriter, r *http.Request) {
 level := 0
 if raw := r.URL.Query().Get("level"); raw != "" { parsed, err := strconv.Atoi(raw); if err != nil || parsed < 1 || parsed > 5 { writeJSON(w, http.StatusBadRequest, map[string]string{"error":"level must be from 1 to 5"}); return }; level = parsed }
 track := r.URL.Query().Get("track"); if track != "" && track != "technical" && track != "general" { writeJSON(w,400,map[string]string{"error":"invalid track"}); return }
 role := r.URL.Query().Get("role"); search := strings.TrimSpace(r.URL.Query().Get("q"))
 query := `SELECT id,title,body,track,role,level,options FROM simulation_questions WHERE active AND ($1=0 OR level=$1) AND ($2='' OR track=$2) AND (role='all' OR $3='' OR $3='all' OR role=$3) AND ($4='' OR title ILIKE '%'||$4||'%' OR body ILIKE '%'||$4||'%') ORDER BY level,id`
 rows, err := s.db.QueryContext(r.Context(), query, level, track, role, search)
 if err != nil { writeJSON(w,500,map[string]string{"error":"Could not load questions"}); return }; defer rows.Close()
 items := make([]simQuestion,0)
 for rows.Next() { var q simQuestion; var options []byte; if err := rows.Scan(&q.ID,&q.Title,&q.Body,&q.Track,&q.Role,&q.Level,&options); err != nil { writeJSON(w,500,map[string]string{"error":"Could not read questions"}); return }; _ = json.Unmarshal(options,&q.Options); items = append(items,q) }
 if err := rows.Err(); err != nil { writeJSON(w,500,map[string]string{"error":"Could not read questions"}); return }
 writeJSON(w,200,items)
}


type startSimulationInput struct { Mode string `json:"mode"`; Track string `json:"track"`; Role string `json:"role"`; Level int `json:"level"` }
func (s *server) startSimulationAttempt(w http.ResponseWriter,r *http.Request){user,err:=s.sessionUser(r);if err!=nil{writeJSON(w,401,map[string]string{"error":"Требуется вход"});return};var in startSimulationInput;if json.NewDecoder(http.MaxBytesReader(w,r.Body,4096)).Decode(&in)!=nil{writeJSON(w,400,map[string]string{"error":"Проверьте настройки симуляции"});return};if in.Mode!="standard"&&in.Mode!="blitz"{writeJSON(w,400,map[string]string{"error":"mode must be standard or blitz"});return};if in.Track!="technical"&&in.Track!="general"{writeJSON(w,400,map[string]string{"error":"Выберите техническую или обычную часть"});return};if in.Level<1||in.Level>5{writeJSON(w,400,map[string]string{"error":"Уровень должен быть от 1 до 5"});return};if in.Role==""{in.Role="frontend-react"}
	var id int64;err=s.db.QueryRowContext(r.Context(),`INSERT INTO simulation_attempts(user_id,mode,track,role,level,question_started_at) VALUES($1,$2,$3,$4,$5,now()) RETURNING id`,user.ID,in.Mode,in.Track,in.Role,in.Level).Scan(&id);if err!=nil{writeJSON(w,500,map[string]string{"error":"Не удалось начать симуляцию"});return}
	limit:=in.Level*3+2;if in.Mode=="blitz"{limit=20};_,err=s.db.ExecContext(r.Context(),`INSERT INTO simulation_attempt_questions(attempt_id,position,question_id) SELECT $1,row_number() OVER (ORDER BY chosen.level,random()),chosen.id FROM (SELECT id,level FROM simulation_questions WHERE active AND track=$2 AND (role='all' OR $3='all' OR role=$3) AND level <= $4 ORDER BY level,random() LIMIT $5) chosen ORDER BY chosen.level,random()`,id,in.Track,in.Role,in.Level,limit);if err!=nil{writeJSON(w,500,map[string]string{"error":"Не удалось подготовить задания"});return};s.writeCurrentSimulationQuestion(w,r,id,user.ID,http.StatusCreated)
}

func parseAttemptID(r *http.Request)(int64,error){return strconv.ParseInt(r.PathValue("attemptID"),10,64)}
func(s *server)getSimulationAttempt(w http.ResponseWriter,r *http.Request){id,err:=parseAttemptID(r);if err!=nil{writeJSON(w,400,map[string]string{"error":"Некорректная попытка"});return};user,_:=s.sessionUser(r);s.writeCurrentSimulationQuestion(w,r,id,user.ID,http.StatusOK)}
func (s *server) writeCurrentSimulationQuestion(w http.ResponseWriter, r *http.Request, id, user int64, status int) {
 var mode, state, track string
 var index, score, level int
 var began time.Time
 var started, paused sql.NullTime
 var total int
 err := s.db.QueryRowContext(r.Context(), `SELECT a.mode,a.status,a.track,a.question_index,a.score,a.level,a.started_at,a.question_started_at,a.paused_at,count(q.position) FROM simulation_attempts a LEFT JOIN simulation_attempt_questions q ON q.attempt_id=a.id WHERE a.id=$1 AND a.user_id=$2 GROUP BY a.id`, id, user).Scan(&mode, &state, &track, &index, &score, &level, &began, &started, &paused, &total)
 if errors.Is(err, sql.ErrNoRows) { writeJSON(w, http.StatusNotFound, map[string]string{"error":"Attempt not found"}); return }
 if err != nil { writeJSON(w, http.StatusInternalServerError, map[string]string{"error":"Could not load attempt"}); return }
	if index >= total || state == "completed" { writeJSON(w, http.StatusOK, map[string]any{"attemptId":id,"mode":mode,"track":track,"status":"completed","index":index,"score":score,"total":total}); return }
 var q simQuestion
 var options []byte
 err = s.db.QueryRowContext(r.Context(), `SELECT x.id,x.title,x.body,x.track,x.role,x.level,x.options FROM simulation_attempt_questions aq JOIN simulation_questions x ON x.id=aq.question_id WHERE aq.attempt_id=$1 AND aq.position=$2`, id, index+1).Scan(&q.ID,&q.Title,&q.Body,&q.Track,&q.Role,&q.Level,&options)
 if err != nil { writeJSON(w, http.StatusInternalServerError, map[string]string{"error":"Could not load question"}); return }
 _ = json.Unmarshal(options, &q.Options)
 seconds := level * 300
 if mode == "blitz" { seconds = 30 }
 if state == "active" { elapsed := time.Since(began); if mode == "blitz" && started.Valid { elapsed = time.Since(started.Time) }; seconds = max(0, seconds-int(elapsed.Seconds())) }
 q.Seconds = seconds
 writeJSON(w, status, map[string]any{"attemptId":id,"mode":mode,"track":track,"status":state,"index":index,"total":total,"score":score,"question":q})
}


type answerSimulationInput struct{SelectedIndex int `json:"selectedIndex"`}
func (s *server) answerSimulationQuestion(w http.ResponseWriter, r *http.Request) {
 id, err := parseAttemptID(r); if err != nil { writeJSON(w,400,map[string]string{"error":"Invalid attempt"}); return }
 user, err := s.sessionUser(r); if err != nil { writeJSON(w,401,map[string]string{"error":"Authentication required"}); return }
 var in answerSimulationInput
 if json.NewDecoder(http.MaxBytesReader(w,r.Body,1024)).Decode(&in) != nil { writeJSON(w,400,map[string]string{"error":"Invalid answer"}); return }
 tx, err := s.db.BeginTx(r.Context(),nil); if err != nil { writeJSON(w,500,map[string]string{"error":"Could not save answer"}); return }; defer tx.Rollback()
 var mode, state string; var index, score, level int; var started sql.NullTime; var attemptStarted time.Time
 err = tx.QueryRowContext(r.Context(), `SELECT mode,status,question_index,score,level,started_at,question_started_at FROM simulation_attempts WHERE id=$1 AND user_id=$2 FOR UPDATE`,id,user.ID).Scan(&mode,&state,&index,&score,&level,&attemptStarted,&started)
 if err != nil { writeJSON(w,404,map[string]string{"error":"Attempt not found"}); return }; if state != "active" { writeJSON(w,409,map[string]string{"error":"Attempt is paused or complete"}); return }
 var correct int; var options []byte
 err = tx.QueryRowContext(r.Context(), `SELECT x.correct_index,x.options FROM simulation_attempt_questions aq JOIN simulation_questions x ON x.id=aq.question_id WHERE aq.attempt_id=$1 AND aq.position=$2`,id,index+1).Scan(&correct,&options)
 if err != nil { writeJSON(w,404,map[string]string{"error":"Question not found"}); return }
 var choices []string; _ = json.Unmarshal(options,&choices)
 if in.SelectedIndex < -1 || in.SelectedIndex >= len(choices) { writeJSON(w,400,map[string]string{"error":"Answer option not found"}); return }
 timedOut := (mode == "blitz" && started.Valid && time.Since(started.Time) >= 30*time.Second) || (mode == "standard" && time.Since(attemptStarted) > time.Duration(5*level)*time.Minute)
 right := in.SelectedIndex == correct && !timedOut && in.SelectedIndex >= 0
 points := 0; if right { points = 10; if mode == "blitz" { points = max(1,10-int(time.Since(started.Time).Seconds())/4) } }
 _, err = tx.ExecContext(r.Context(), `UPDATE simulation_attempt_questions SET answered_at=now(),selected_index=CASE WHEN $3<0 THEN NULL ELSE $3 END,is_correct=$4,points=$5,skipped=$6 WHERE attempt_id=$1 AND position=$2`,id,index+1,in.SelectedIndex,right,points,timedOut || in.SelectedIndex < 0)
 if err != nil { writeJSON(w,500,map[string]string{"error":"Could not save answer"}); return }
 var total int; _ = tx.QueryRowContext(r.Context(), `SELECT count(*) FROM simulation_attempt_questions WHERE attempt_id=$1`,id).Scan(&total)
 nextIndex := index+1; nextState := "active"; if nextIndex >= total || (mode == "blitz" && !right) || timedOut { nextState = "completed" }
	_, err = tx.ExecContext(r.Context(), `UPDATE simulation_attempts SET score=score+$2,question_index=$3,status=$4::varchar,question_started_at=CASE WHEN $4::varchar='active' THEN now() ELSE NULL END,completed_at=CASE WHEN $4::varchar='completed' THEN now() ELSE NULL END WHERE id=$1`,id,points,nextIndex,nextState)
	if err != nil { log.Printf("simulation attempt %d advance failed: %v", id, err); writeJSON(w,500,map[string]string{"error":"Не удалось перейти к следующему вопросу. Ответ сохранён не был — попробуйте ещё раз."}); return }; if err := tx.Commit(); err != nil { log.Printf("simulation attempt %d commit failed: %v", id, err); writeJSON(w,500,map[string]string{"error":"Не удалось сохранить ответ"}); return }
 var explanation string; _ = s.db.QueryRowContext(r.Context(), `SELECT explanation FROM simulation_questions WHERE id=(SELECT question_id FROM simulation_attempt_questions WHERE attempt_id=$1 AND position=$2)`,id,index+1).Scan(&explanation)
	writeJSON(w,200,map[string]any{"correct":right,"correctIndex":correct,"timedOut":timedOut,"points":points,"explanation":explanation,"status":nextState})
}


func(s *server)pauseSimulationAttempt(w http.ResponseWriter,r *http.Request){s.setSimulationPause(w,r,true)}
func(s *server)resumeSimulationAttempt(w http.ResponseWriter,r *http.Request){s.setSimulationPause(w,r,false)}
func(s *server)setSimulationPause(w http.ResponseWriter,r *http.Request,pause bool){id,err:=parseAttemptID(r);if err!=nil{writeJSON(w,400,map[string]string{"error":"Некорректная попытка"});return};user,_:=s.sessionUser(r);next:="active";if pause{next="paused"};var result sql.Result;if pause{result,err=s.db.ExecContext(r.Context(),`UPDATE simulation_attempts SET status='paused',paused_at=now(),question_started_at=NULL WHERE id=$1 AND user_id=$2 AND status='active'`,id,user.ID)}else{result,err=s.db.ExecContext(r.Context(),`UPDATE simulation_attempts SET started_at=now(),status='active',paused_at=NULL,question_started_at=now() WHERE id=$1 AND user_id=$2 AND status='paused'`,id,user.ID)};if err!=nil{writeJSON(w,500,map[string]string{"error":"Не удалось изменить состояние симуляции"});return};n,_:=result.RowsAffected();if n==0{writeJSON(w,409,map[string]string{"error":"Попытка не найдена или уже завершена"});return};writeJSON(w,200,map[string]string{"status":next})}

func(s *server)interruptSimulationAttempt(w http.ResponseWriter,r *http.Request){id,err:=parseAttemptID(r);if err!=nil{writeJSON(w,400,map[string]string{"error":"Некорректная попытка"});return};user,_:=s.sessionUser(r);tx,err:=s.db.BeginTx(r.Context(),nil);if err!=nil{writeJSON(w,500,map[string]string{"error":"Не удалось поставить симуляцию на паузу"});return};defer tx.Rollback();var mode,state string;var index int;err=tx.QueryRowContext(r.Context(),`SELECT mode,status,question_index FROM simulation_attempts WHERE id=$1 AND user_id=$2 FOR UPDATE`,id,user.ID).Scan(&mode,&state,&index);if err!=nil{writeJSON(w,404,map[string]string{"error":"Попытка не найдена"});return};if state!="active"{writeJSON(w,200,map[string]string{"status":state});return};_,err=tx.ExecContext(r.Context(),`UPDATE simulation_attempt_questions SET answered_at=now(),selected_index=NULL,is_correct=false,points=0,skipped=true WHERE attempt_id=$1 AND position=$2`,id,index+1);if err!=nil{writeJSON(w,500,map[string]string{"error":"Не удалось пропустить вопрос"});return};var total int;_ = tx.QueryRowContext(r.Context(),`SELECT count(*) FROM simulation_attempt_questions WHERE attempt_id=$1`,id).Scan(&total);index++;if index>=total{state="completed"}else{state="paused"};_,err=tx.ExecContext(r.Context(),`UPDATE simulation_attempts SET question_index=$2,status=$3::varchar,paused_at=CASE WHEN $3::varchar='paused' THEN now() ELSE NULL END,question_started_at=NULL,completed_at=CASE WHEN $3::varchar='completed' THEN now() ELSE NULL END WHERE id=$1`,id,index,state);if err!=nil{log.Printf("interrupt simulation update failed: %v",err);writeJSON(w,500,map[string]string{"error":"Не удалось обновить симуляцию"});return};if err=tx.Commit();err!=nil{writeJSON(w,500,map[string]string{"error":"Не удалось сохранить состояние"});return};writeJSON(w,200,map[string]string{"status":state})}

func (s *server) listSimulationAttempts(w http.ResponseWriter,r *http.Request){user,err:=s.sessionUser(r);if err!=nil{writeJSON(w,401,map[string]string{"error":"Authentication required"});return};rows,err:=s.db.QueryContext(r.Context(),`SELECT id,mode,track,role,level,score,status,started_at FROM simulation_attempts WHERE user_id=$1 ORDER BY started_at DESC LIMIT 50`,user.ID);if err!=nil{writeJSON(w,500,map[string]string{"error":"Не удалось загрузить историю"});return};defer rows.Close();items:=[]map[string]any{};for rows.Next(){var mode,track,role,state string;var id int64;var level,score int;var started time.Time;if err:=rows.Scan(&id,&mode,&track,&role,&level,&score,&state,&started);err!=nil{continue};items=append(items,map[string]any{"id":id,"mode":mode,"track":track,"role":role,"level":level,"score":score,"status":state,"startedAt":started})};writeJSON(w,200,items)}

func (s *server) listSimulationArticles(w http.ResponseWriter, r *http.Request) {
	q := strings.TrimSpace(r.URL.Query().Get("q"))
	rows, err := s.db.QueryContext(r.Context(), `SELECT id,category,title,body,to_json(tags),source_name,source_url FROM simulation_articles WHERE $1='' OR title ILIKE '%'||$1||'%' OR body ILIKE '%'||$1||'%' OR COALESCE(source_name,'') ILIKE '%'||$1||'%' OR $1=ANY(tags) ORDER BY category,title`, q)
	if err != nil {
		writeJSON(w, 500, map[string]string{"error": "Не удалось загрузить материалы"})
		return
	}
	defer rows.Close()
	type article struct {
		ID         int64    `json:"id"`
		Category   string   `json:"category"`
		Title      string   `json:"title"`
		Body       string   `json:"body"`
		Tags       []string `json:"tags"`
		SourceName string   `json:"sourceName,omitempty"`
		SourceURL  string   `json:"sourceUrl,omitempty"`
	}
	items := []article{}
	for rows.Next() {
		var item article
		var sourceName, sourceURL sql.NullString
		var encodedTags []byte
		if err := rows.Scan(&item.ID, &item.Category, &item.Title, &item.Body, &encodedTags, &sourceName, &sourceURL); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not read knowledge articles"})
			return
		}
		if err := json.Unmarshal(encodedTags, &item.Tags); err != nil {
			writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not read article tags"})
			return
		}
		if sourceName.Valid { item.SourceName = sourceName.String }
		if sourceURL.Valid { item.SourceURL = sourceURL.String }
		items = append(items, item)
	}
	if err := rows.Err(); err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "Could not read knowledge articles"})
		return
	}
	writeJSON(w, 200, items)
}


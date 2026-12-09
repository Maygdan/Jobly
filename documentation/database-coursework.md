# Jobly как курсовой проект по базам данных

**Версия документа:** 1.0, 9 декабря 2026 г.  
**СУБД:** PostgreSQL 18  
**Статус:** проектная документация и честная оценка готовности по требованиям курса.

## Краткое описание и идея

**Jobly** — информационная система для поиска IT-вакансий и стажировок и подготовки кандидатов к собеседованиям. Она объединяет каталог вакансий, пользовательские резюме, материалы базы знаний и тренировочные симуляции. База данных хранит как внешний каталог, так и историю действий пользователя.

## Почему предметная область подходит

В проекте есть несколько связанных групп данных: аккаунты, вакансии, источники и работодатели, файлы резюме, вопросы симуляции, попытки и ответы. Это позволяет показать не только отдельные таблицы, но и связи один-ко-многим и многие-ко-многим, ограничения целостности, выборки по нескольким условиям и аналитику.

Система работает как приложение, а не только как набор SQL-файлов: React-клиент обращается к Go API, API выполняет параметризованные запросы к PostgreSQL, а Docker Compose поднимает компоненты проекта и сохраняет данные БД в volume.

## Фактический состав базы

При развёртывании базовый файл `backend/jobly_schema.sql` создаёт 19 таблиц. При старте API добавляются 9 таблиц для авторизации и симуляции. В чистой рабочей конфигурации это даёт 28 таблиц. Схема создаётся из двух мест, поэтому для воспроизводимой курсовой её стоит в дальнейшем собрать в версионируемые миграции.

| Подсистема | Таблицы | Назначение и текущая роль |
|---|---|---|
| Пользователи и доступ | `users`, `user_roles`, `auth_sessions`, `auth_identities`, `oauth_states`, `email_action_tokens`, `email_action_send_limits` | Регистрация, роли, сессии, внешние идентичности и токены сервисных писем. Основные потоки регистрации/входа обслуживаются API. |
| Каталог вакансий | `sources`, `companies`, `parsing_runs`, `vacancies` | Источники данных, работодатели, история импорта и объявления. HH-синхронизация заполняет каталог; внешние ID уникальны внутри источника. |
| Навыки | `skills`, `vacancy_skills`, `resume_skills`, `item_skills` | Справочник и связи навыков с вакансиями, резюме и учебными материалами. В текущем пользовательском API эта часть пока не образует полный сценарий сопоставления. |
| Файлы резюме | `user_resumes` | Метаданные файла и владелец. Сами файлы находятся в отдельном Docker volume. Текстовое извлечение и разбор документа не выполняются автоматически. |
| Симуляция и материалы | `simulation_questions`, `simulation_attempts`, `simulation_attempt_questions`, `simulation_articles` | Банк вопросов, параметры попытки, выбранные ответы, баллы, пауза и материалы. Вопросы и статьи инициализируются API. |
| Задел расширения | `knowledge_items`, `tests`, `test_items`, `test_attempts`, `attempt_answers`, `llm_requests`, `generated_documents`, `generated_document_versions` | Таблицы для расширенной системы тестов, навыков/знаний и генерации документов. Они присутствуют в базовом SQL, но не следует представлять их связанные функции как завершённые пользовательские сценарии. |

### Основные связи предметной области

```mermaid
erDiagram
    USERS ||--o{ USER_ROLES : has
    USERS ||--o{ USER_RESUMES : owns
    USERS ||--o{ AUTH_SESSIONS : opens
    USERS ||--o{ AUTH_IDENTITIES : links
    USERS ||--o{ SIMULATION_ATTEMPTS : takes
    USERS ||--o{ EMAIL_ACTION_TOKENS : receives
    SOURCES ||--o{ VACANCIES : provides
    SOURCES ||--o{ PARSING_RUNS : has_runs
    PARSING_RUNS ||--o{ VACANCIES : discovers
    COMPANIES ||--o{ VACANCIES : publishes
    VACANCIES ||--o{ VACANCY_SKILLS : requires
    SKILLS ||--o{ VACANCY_SKILLS : assigned
    USER_RESUMES ||--o{ RESUME_SKILLS : lists
    SKILLS ||--o{ RESUME_SKILLS : assigned
    SIMULATION_ATTEMPTS ||--o{ SIMULATION_ATTEMPT_QUESTIONS : contains
    SIMULATION_QUESTIONS ||--o{ SIMULATION_ATTEMPT_QUESTIONS : selected_for
```

Диаграмма отражает ключевые связи обеих частей проекта. `simulation_articles` — самостоятельный каталог материалов. `oauth_states` хранит временное состояние OAuth-потока без внешнего ключа на пользователя. Перед сдачей ER-диаграмму следует сформировать по фактической схеме и проверить названия и типы колонок по обеим точкам создания DDL.

## Демонстрационные SQL-запросы

Запросы предназначены для запуска через `psql` или клиент PostgreSQL на базе с тестовыми данными. Для `$1` укажите ID пользователя с завершёнными попытками.

### `JOIN` и `WHERE` по четырём таблицам

```sql
SELECT u.email,
       a.id AS attempt_id,
       q.title,
       aq.is_correct,
       aq.points
FROM users AS u
JOIN simulation_attempts AS a
  ON a.user_id = u.id
JOIN simulation_attempt_questions AS aq
  ON aq.attempt_id = a.id
JOIN simulation_questions AS q
  ON q.id = aq.question_id
WHERE u.id = $1
  AND a.status = 'completed'
ORDER BY a.started_at DESC, aq.position;
```

### Вложенный `SELECT`: вопросы с ошибочными ответами

```sql
SELECT q.id, q.title, q.track, q.level
FROM simulation_questions AS q
WHERE q.id IN (
    SELECT aq.question_id
    FROM simulation_attempt_questions AS aq
    JOIN simulation_attempts AS a ON a.id = aq.attempt_id
    WHERE a.user_id = $1
      AND aq.is_correct = false
)
ORDER BY q.track, q.level, q.title;
```

### Агрегация: процент правильных ответов по уровню

```sql
SELECT q.track,
       q.level,
       COUNT(*) AS answer_count,
       ROUND(
           100.0 * COUNT(*) FILTER (WHERE aq.is_correct)
           / NULLIF(COUNT(*), 0),
           2
       ) AS correct_percent
FROM simulation_questions AS q
JOIN simulation_attempt_questions AS aq ON aq.question_id = q.id
JOIN simulation_attempts AS a ON a.id = aq.attempt_id
WHERE a.status = 'completed'
GROUP BY q.track, q.level
ORDER BY q.track, q.level;
```

### Пример полного CRUD для учебной демонстрации

Пример работает с временной записью источника вакансий. Выполнять на локальной учебной базе; значение `base_url` ниже демонстрационное. Уникальность `name` в схеме не заявлена, поэтому запрос возвращает ID через `RETURNING`.

```sql
-- В psql задайте переменную перед CRUD-блоком, например: \set source_id 1
-- Create
INSERT INTO sources(name, kind, base_url, is_active)
VALUES ('Демонстрационный источник', 'company_site', 'https://example.test', true)
RETURNING id;

-- Read: подставить id, возвращённый INSERT
SELECT id, name, kind, base_url, is_active
FROM sources
WHERE id = :source_id;

-- Update
UPDATE sources
SET name = 'Обновлённый источник', is_active = false
WHERE id = :source_id
RETURNING id, name, is_active;

-- Delete (если источник не связан с вакансиями или запусками импорта)
DELETE FROM sources
WHERE id = :source_id
RETURNING id;
```

Ограничения внешних ключей могут запретить удаление использованного источника — это ожидаемая защита целостности (`ON DELETE RESTRICT`). Если для курса требуется именно интерфейсный CRUD, SQL-демонстрация не заменяет его.

## Архитектурные решения и качество данных

- Для каждой основной сущности используется первичный ключ; связи между владельцами и их данными обеспечиваются внешними ключами.
- Справочник работодателей отделён от объявлений; источник и запуск синхронизации также не дублируются в каждой записи.
- Связи навыков оформлены отдельными таблицами `vacancy_skills`, `resume_skills`, `item_skills`.
- Внешние ID вакансий уникальны в пределах источника (`source_id`, `external_id`); это позволяет обновлять запись повторным импортом, а не создавать дубль.
- Ограничения `CHECK` защищают допустимые типы вакансий, статусы, уровни симуляции и корректность диапазона зарплаты.
- Индексы поддерживают частые выборки по источнику, компании, локации, статусу, времени публикации, пользователю и дате.
- В симуляции сохранение ответа и переход к следующему вопросу выполняются в транзакции с блокировкой строки попытки (`SELECT ... FOR UPDATE`), чтобы согласовать параллельные действия.
- Пароли хранятся как bcrypt-хеши; токены сессий и действий email хранятся в виде хешей. Секреты интеграций должны оставаться вне документации и Git.
- Резюме — бинарные файлы в отдельном volume; PostgreSQL хранит метаданные. Это не включает автоматический анализ содержимого файла.
- `JSONB` применён для гибких данных, например вариантов ответов и потенциально разобранного профиля. В курсовой следует объяснить, почему эти поля не вынесены в отдельные таблицы.

## Источник требований

Требования курса и формулировки критериев сверялись с предоставленным PDF «Темы курсовой работы БД». Этот файл задаёт критерии дисциплины, но не является технической спецификацией Jobly. 

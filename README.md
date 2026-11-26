# Jobly

`llm` — ветка для локальной модели, `database` — ветка для базы данных.

Пользуйтесь своими ветками для работы и не забывайте делать `git pull`.

## Структура кода

- `frontend/src/App.tsx` — маршрутизация и проверка авторизации.
- `frontend/src/pages/` — страницы входа, вакансий и сервисных разделов.
- `frontend/src/features/` — логика предметных областей: поиск вакансий, рабочее пространство и сервисы.
- `frontend/src/components/` — общие элементы интерфейса и макеты страниц.
- `frontend/src/styles/` — базовые, тематические и сервисные стили; `style.css` подключает их в нужном порядке.
- `backend/cmd/api/main.go` — запуск API и подключение к базе; соседние файлы разделяют маршруты, авторизацию и работу с вакансиями.

## Локальный запуск без Docker

Нужны Go 1.25+, Node.js 20.19+ и Docker Desktop с Compose.

### PostgreSQL

Из корня проекта:

```powershell
docker compose up -d db
```

При первом создании пустой базы Docker импортирует схему из `backend/jobly_schema.sql`. Для локальной разработки используются база `jobly`, пользователь и пароль `jobly`, порт `5432`.

### Go API

В отдельном терминале:

```powershell
cd backend
$env:DATABASE_URL = 'postgres://jobly:jobly@localhost:5432/jobly?sslmode=disable'
go run ./cmd/api
```

API доступно на `http://localhost:8080`:

- `GET /api/v1/health` — состояние API и подключения к PostgreSQL.
- `GET /api/v1/vacancies` — список активных вакансий; параметр `limit` принимает значения от 1 до 100 и требует авторизации.
- `POST /api/v1/auth/register`, `POST /api/v1/auth/login`, `POST /api/v1/auth/logout`, `GET /api/v1/auth/me` — регистрация, вход, выход и проверка сессии.

Доступ к рабочим страницам и вакансиям требует входа. Учетные записи хранятся в PostgreSQL, пароли — в виде bcrypt-хешей, а сессии — в таблице `auth_sessions`.

### React

В третьем терминале:

```powershell
cd frontend
npm install
npm run dev
```

Откройте адрес Vite из терминала. Vite проксирует запросы `/api` в Go API.
Для просмотра рабочих разделов сначала зарегистрируйтесь или войдите; страницы входа и регистрации доступны без сессии.

## Запуск всего проекта в Docker

Из корня `Work` выполните:

```powershell
docker compose up --build -d
```

Compose соберёт React, Go API и Ollama. PostgreSQL при первом запуске создаст структуру по схеме из `backend/jobly_schema.sql`.

- Приложение: http://localhost:3000
- API health: http://localhost:8080/api/v1/health
- Ollama API: http://localhost:11434

При первом запуске контейнер Ollama скачает базовую модель из `infra/llm/Modelfile` и создаст модель `jobly-llm`. Загрузка может занять несколько минут и требует места для файлов модели. PostgreSQL и Ollama хранят данные в Docker volumes.

Остановить контейнеры, сохранив данные: `docker compose down`.

Остановить контейнеры и удалить данные базы и модели: `docker compose down -v`.

Чтобы повторно импортировать схему, потребуется удалить volume PostgreSQL. Это также удалит данные локальной базы.

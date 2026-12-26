package main

import (
	"context"
	"database/sql"
	"log"
	"net/http"
	"os"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

func main() {
	dsn := os.Getenv("DATABASE_URL")
	if dsn == "" {
		dsn = "postgres://jobly:jobly@localhost:5432/jobly?sslmode=disable"
	}

	db, err := sql.Open("pgx", dsn)
	if err != nil {
		log.Fatal(err)
	}
	defer db.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	if err := db.PingContext(ctx); err != nil {
		log.Fatalf("database connection failed: %v", err)
	}
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS auth_sessions (token_hash char(64) PRIMARY KEY, user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at timestamptz NOT NULL)`); err != nil {
		log.Fatalf("create auth sessions: %v", err)
	}
	for _, migration := range []string{
		`ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT true`,
		`CREATE TABLE IF NOT EXISTS auth_identities (provider varchar(24) NOT NULL, subject varchar(255) NOT NULL, user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(provider,subject), UNIQUE(provider,user_id))`,
		`CREATE TABLE IF NOT EXISTS oauth_states (state_hash char(64) PRIMARY KEY, provider varchar(24) NOT NULL, verifier text NOT NULL DEFAULT '', return_to text NOT NULL DEFAULT '/', expires_at timestamptz NOT NULL)`,
		`CREATE TABLE IF NOT EXISTS email_action_tokens (token_hash char(64) PRIMARY KEY, user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE, purpose varchar(24) NOT NULL CHECK (purpose IN ('verify','reset')), expires_at timestamptz NOT NULL, created_at timestamptz NOT NULL DEFAULT now())`,
		`CREATE INDEX IF NOT EXISTS email_action_tokens_user_purpose_idx ON email_action_tokens(user_id,purpose)`,
		`CREATE TABLE IF NOT EXISTS email_action_send_limits (user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE, purpose varchar(24) NOT NULL, last_sent_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,purpose))`,
	} {
		if _, err := db.ExecContext(ctx, migration); err != nil {
			log.Fatalf("prepare auth integrations: %v", err)
		}
	}
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS user_job_preferences (user_id bigint PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE, filter_name varchar(80) NOT NULL DEFAULT 'Preferences', enabled boolean NOT NULL DEFAULT false, profile jsonb NOT NULL DEFAULT '{}'::jsonb, messages jsonb NOT NULL DEFAULT '[]'::jsonb, source_resume_id bigint REFERENCES user_resumes(id) ON DELETE SET NULL, updated_at timestamptz NOT NULL DEFAULT now())`); err != nil {
		log.Fatalf("prepare job preferences: %v", err)
	}
	if _, err := db.ExecContext(ctx, `CREATE TABLE IF NOT EXISTS user_saved_vacancies (user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE, vacancy_id bigint NOT NULL REFERENCES vacancies(id) ON DELETE CASCADE, created_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(user_id,vacancy_id))`); err != nil {
		log.Fatalf("prepare saved vacancies: %v", err)
	}
	if _, err := db.ExecContext(ctx, `ALTER TABLE companies ADD COLUMN IF NOT EXISTS logo_url text`); err != nil {
		log.Fatalf("prepare company logos: %v", err)
	}
	for _, migration := range []string{
		`CREATE TABLE IF NOT EXISTS codewars_attempt_history (id bigserial PRIMARY KEY, user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE, kata_slug varchar(160) NOT NULL, task_name varchar(240) NOT NULL, language varchar(32) NOT NULL, result varchar(24) NOT NULL CHECK (result IN ('sample_passed','sample_failed','executed','error')), created_at timestamptz NOT NULL DEFAULT now())`,
		`CREATE INDEX IF NOT EXISTS codewars_attempt_history_user_idx ON codewars_attempt_history(user_id,created_at DESC)`,
		`CREATE TABLE IF NOT EXISTS assistant_practice_sessions (id bigserial PRIMARY KEY, user_id bigint NOT NULL REFERENCES users(id) ON DELETE CASCADE, scenario varchar(24) NOT NULL, topic varchar(240) NOT NULL, status varchar(16) NOT NULL DEFAULT 'active' CHECK (status IN ('active','completed')), total_score numeric(7,1) NOT NULL DEFAULT 0, created_at timestamptz NOT NULL DEFAULT now(), completed_at timestamptz)`,
		`CREATE TABLE IF NOT EXISTS assistant_practice_turns (id bigserial PRIMARY KEY, session_id bigint NOT NULL REFERENCES assistant_practice_sessions(id) ON DELETE CASCADE, position integer NOT NULL, question text NOT NULL, reference_answer text NOT NULL, user_answer text, score numeric(3,1), short_feedback text, detailed_answer text, created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(session_id,position))`,
		`CREATE INDEX IF NOT EXISTS assistant_practice_sessions_user_idx ON assistant_practice_sessions(user_id,created_at DESC)`,
	} {
		if _, err := db.ExecContext(ctx, migration); err != nil { log.Fatalf("prepare AI practice history: %v", err) }
	}
	for _, migration := range []string{
		`ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS experience varchar(40)`,
		`ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS employment_form varchar(40)`,
	} {
		if _, err := db.ExecContext(ctx, migration); err != nil {
			log.Fatalf("prepare vacancy filters: %v", err)
		}
	}
	if err := ensureSimulationStore(ctx, db); err != nil {
		log.Fatalf("prepare simulation database: %v", err)
	}
	startHabrArticleSync(db)
	startHHSyncLoop(db)

	addr := os.Getenv("HTTP_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	log.Printf("Jobly API listening on %s", addr)
	log.Fatal(http.ListenAndServe(addr, (&server{db: db}).routes()))
}

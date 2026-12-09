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
		`ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS experience varchar(40)`,
		`ALTER TABLE vacancies ADD COLUMN IF NOT EXISTS employment_form varchar(40)`,
	} {
		if _, err := db.ExecContext(ctx, migration); err != nil {
			log.Fatalf("prepare vacancy filters: %v", err)
		}
	}
	if err := ensureSimulationStore(ctx, db); err != nil { log.Fatalf("prepare simulation database: %v", err) }
	startHHSyncLoop(db)

	addr := os.Getenv("HTTP_ADDR")
	if addr == "" {
		addr = ":8080"
	}
	log.Printf("Jobly API listening on %s", addr)
	log.Fatal(http.ListenAndServe(addr, (&server{db: db}).routes()))
}

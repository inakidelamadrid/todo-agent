# Database tooling for local development: Postgres + Redis via Docker Compose.
# Credentials live in .env.db (gitignored); recipes never print them.

.DEFAULT_GOAL := help
ENV_FILE := .env.db
COMPOSE  := docker compose --env-file $(ENV_FILE)
TEST_DB_NAME = $(if $(filter test,$(db)),$(or $(POSTGRES_DB),$(shell awk -F= '$$1 == "POSTGRES_DB" { print $$2 }' $(ENV_FILE)))_test,)
POSTGRES_DB_ENV = $(if $(filter test,$(db)),POSTGRES_DB="$(TEST_DB_NAME)")
DUMP_PARSER_ENV = $(if $(filter test,$(db)),DUMP_PARSER="$(or $(DUMP_PARSER),off)")

.PHONY: help check-env db-up db-down db-restart db-status db-logs db-psql db-redis-cli db-backup db-reset db-test-create db-test-reset check-db-option api-migrate api-revision api-test deployreqs-list deployreqs-add infra-test release-check health-check hooks-install make-schemas api-dev telegram-check telegram-webhook telegram-info telegram-bot-cleanup clerk-key-check clerk-key-fix web-dev web-prod web-test web-build

help: ## List available targets
	@grep -hE '^[a-zA-Z0-9_-]+:.*?## ' $(MAKEFILE_LIST) | \
		awk 'BEGIN {FS = ":.*?## "}; {printf "\033[36m%-14s\033[0m %s\n", $$1, $$2}'

check-env: # Internal guard: .env.db must exist and have real passwords
	@test -f $(ENV_FILE) || { \
		echo "✗ $(ENV_FILE) not found."; \
		echo "  Run: cp .env.db.example .env.db  — then set both passwords (no 'change-me')."; \
		exit 1; }
	@! grep -qE '^POSTGRES_PASSWORD=change-me[[:space:]]*$$' $(ENV_FILE) || { \
		echo "✗ POSTGRES_PASSWORD in $(ENV_FILE) is still 'change-me'. Choose a real password."; \
		exit 1; }
	@! grep -qE '^REDIS_PASSWORD=change-me[[:space:]]*$$' $(ENV_FILE) || { \
		echo "✗ REDIS_PASSWORD in $(ENV_FILE) is still 'change-me'. Choose a real password."; \
		exit 1; }
	@! grep -qE '^POSTGRES_PASSWORD=[[:space:]]*$$' $(ENV_FILE) || { \
		echo "✗ POSTGRES_PASSWORD in $(ENV_FILE) is empty."; exit 1; }
	@! grep -qE '^REDIS_PASSWORD=[[:space:]]*$$' $(ENV_FILE) || { \
		echo "✗ REDIS_PASSWORD in $(ENV_FILE) is empty."; exit 1; }

db-up: check-env ## Start Postgres and Redis, wait until healthy
	@$(COMPOSE) up -d --wait
	@echo "✓ Databases are up and healthy. Try: make db-status"

db-down: ## Stop and remove the containers (data is kept)
	@$(COMPOSE) down

db-restart: db-down db-up ## Stop, then start both databases again

db-status: check-env ## Show containers and health
	@$(COMPOSE) ps

db-logs: check-env ## Follow logs for both services, or one with s=postgres / s=redis
	@$(COMPOSE) logs -f $(s)

db-psql: check-db-option check-env ## Open a psql shell; db=test uses the test database
	@$(COMPOSE) exec postgres sh -c 'psql -U "$$POSTGRES_USER" $(if $(filter test,$(db)),-d "$(TEST_DB_NAME)",-d "$$POSTGRES_DB")'

db-redis-cli: check-env ## Open an authenticated redis-cli in the Redis container
	@$(COMPOSE) exec redis sh -c 'REDISCLI_AUTH="$$REDIS_PASSWORD" redis-cli'

db-backup: check-db-option check-env ## Dump Postgres to backups/<timestamp>.sql; db=test prefixes test-
	@mkdir -p backups
	@$(COMPOSE) exec -T postgres sh -c 'pg_dump -U "$$POSTGRES_USER" $(if $(filter test,$(db)),"$(TEST_DB_NAME)","$$POSTGRES_DB")' \
		> backups/$(if $(filter test,$(db)),test-,)$$(date +%Y%m%d-%H%M%S).sql
	@echo "✓ Backup written to backups/ (latest: $$(ls -t backups | head -1))"

db-reset: check-db-option check-env ## Destructive: remove containers AND volumes (asks for confirmation)
	@base_db="$${POSTGRES_DB:-$$(awk -F= '$$1 == "POSTGRES_DB" { print $$2 }' $(ENV_FILE))}"; \
	read -p "Type 'reset' to delete BOTH dev ($$base_db) and test ($${base_db}_test) databases: " answer; \
	if [ "$$answer" = "reset" ]; then \
		$(COMPOSE) down -v; \
		echo "✗ All database data deleted."; \
	else \
		echo "Aborted — nothing was deleted."; \
	fi

check-db-running: check-env # Internal: Postgres must be up
	@$(COMPOSE) ps --status running --services 2>/dev/null | grep -q '^postgres$$' || { \
		echo "✗ Postgres is not running — run: make db-up"; exit 1; }

db-psql db-backup api-migrate api-dev: DB_TEST_ALLOWED := 1
db-reset api-revision: DB_TEST_ALLOWED := 0

check-db-option: # Internal: validate db=test and require the persistent test DB
	@case "$(db)" in ""|test) ;; *) \
		echo "✗ Invalid db value. Use db=test or leave db empty."; exit 1 ;; \
	esac
	@if [ "$(db)" = "test" ] && [ "$(DB_TEST_ALLOWED)" != "1" ]; then \
		echo "✗ db=test is not allowed for this command."; exit 1; \
	fi
	@if [ "$(db)" = "test" ] && [ "$(DB_TEST_ALLOWED)" = "1" ]; then \
		$(COMPOSE) ps --status running --services 2>/dev/null | grep -q '^postgres$$' || { \
			echo "✗ Postgres is not running — run: make db-up"; exit 1; }; \
		if ! $(COMPOSE) exec -T postgres sh -c 'psql -U "$$POSTGRES_USER" -d postgres -tAc "SELECT datname FROM pg_database"' < /dev/null \
			| grep -qx "$(TEST_DB_NAME)"; then \
			echo "✗ Test database $(TEST_DB_NAME) not found. Run: make db-test-create"; exit 1; \
		fi; \
		echo "Test database: $(TEST_DB_NAME)"; \
	fi

db-test-create: check-db-running ## Create and migrate the persistent test database
	@set -e; \
	base_db="$${POSTGRES_DB:-$$(awk -F= '$$1 == "POSTGRES_DB" { print $$2 }' $(ENV_FILE))}"; \
	case "$$base_db" in ""|*[!a-z0-9_]*) \
		echo "✗ POSTGRES_DB must contain only lowercase letters, numbers and underscores."; exit 1 ;; \
	esac; \
	db_name="$${base_db}_test"; \
	echo "Test database: $$db_name"; \
	$(COMPOSE) exec -T -e TEST_DB_NAME="$$db_name" postgres sh -c '\
		set -e; \
		if ! psql -U "$$POSTGRES_USER" -d postgres -tAc "SELECT datname FROM pg_database" | grep -qx "$$TEST_DB_NAME"; then \
			createdb -U "$$POSTGRES_USER" "$$TEST_DB_NAME"; \
		fi'; \
	cd api && POSTGRES_DB="$$db_name" uv run alembic upgrade head

db-test-reset: check-db-running ## Destructive: rebuild only the test database (asks for confirmation)
	@set -e; \
	base_db="$${POSTGRES_DB:-$$(awk -F= '$$1 == "POSTGRES_DB" { print $$2 }' $(ENV_FILE))}"; \
	case "$$base_db" in ""|*[!a-z0-9_]*) \
		echo "✗ POSTGRES_DB must contain only lowercase letters, numbers and underscores."; exit 1 ;; \
	esac; \
	db_name="$${base_db}_test"; \
	case "$$db_name" in *_test) ;; *) echo "✗ Refusing to reset a non-test database."; exit 1 ;; esac; \
	echo "Test database: $$db_name"; \
	read -p "Type 'reset' to rebuild $$db_name: " answer; \
	if [ "$$answer" != "reset" ]; then echo "Aborted — nothing was deleted."; exit 0; fi; \
	$(COMPOSE) exec -T -e TEST_DB_NAME="$$db_name" postgres sh -c '\
		set -e; \
		psql -U "$$POSTGRES_USER" -d postgres -v ON_ERROR_STOP=1 \
			-c "DROP DATABASE IF EXISTS \"$$TEST_DB_NAME\" WITH (FORCE)"; \
		createdb -U "$$POSTGRES_USER" "$$TEST_DB_NAME"'; \
	cd api && POSTGRES_DB="$$db_name" uv run alembic upgrade head

api-migrate: check-db-option check-db-running ## Run alembic upgrade head; db=test uses the test database
	@output=$$(cd api && $(POSTGRES_DB_ENV) uv run alembic upgrade head 2>&1); status=$$?; \
	printf '%s\n' "$$output"; test $$status -eq 0 || exit $$status; \
	printf '%s' "$$output" | grep -q 'Running upgrade' || echo "✓ Migrations up-to-date"

api-revision: check-db-option check-db-running ## Autogenerate against dev: make api-revision m="message" (db=test refused)
	@test -n "$(m)" || { echo 'Usage: make api-revision m="message"'; exit 1; }
	@cd api && uv run alembic revision --autogenerate -m "$(m)"

api-test: ## Run the API test suite in parallel
	@cd api && uv run pytest -n auto

# --- Infra: the .deployreqs store (BE-124). Used by the release check and the
# push gate; needs only bash + jq, no virtualenv.

deployreqs-list: ## List the last passing test runs stored in .deployreqs
	@scripts/release-records.sh list

deployreqs-add: ## Record a passing run: make deployreqs-add tree=<40hex> commit=<40hex> seconds=21.4 api=628 web=248 budget=60
	@tree="$(tree)"; commit="$(commit)"; budget="$(budget)"; \
	scripts/release-records.sh add "$${tree:?tree required}" "$${commit:?commit required}" \
		$$(date -u +%Y-%m-%dT%H:%M:%SZ) $(or $(seconds),0) $(or $(api),0) $(or $(web),0) \
		"$${budget:?budget required}"

infra-test: ## Run the shell tests for the infra scripts
	@status=0; for test in scripts/tests/*.test.sh; do \
		"$$test" || status=1; \
	done; exit $$status

health-check: ## Check production once by hand (needs PRODUCTION_API_URL)
	@scripts/check-health.sh

release-check: ## Run every test in 60 s and record the pass for a release
	@scripts/release-check.sh

hooks-install: ## Install the pre-push gate in this clone
	@scripts/install-hooks.sh

make-schemas: ## Regenerate Make JSON Schemas; check=1 verifies without writing
	@cd api && uv run python -m scripts.export_make_schemas $(if $(check),--check,)

api-dev: check-db-option ## Start uvicorn on 127.0.0.1:8000; db=test uses test DB, parser off
	@cd api && $(POSTGRES_DB_ENV) $(DUMP_PARSER_ENV) uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

telegram-check: ## Print whether Telegram is fully configured; prints a boolean, never a secret
	@cd api && uv run python -c \
		"from app.settings import get_settings, telegram_enabled; \
		s = get_settings(); \
		print('telegram_enabled:', telegram_enabled(s))"

# Alias with a literal colon (needs the \: escape — a plain telegram:check
# target would parse as "target telegram, prerequisite check").
telegram\:check: telegram-check

telegram-webhook: ## Register the dev webhook: make telegram-webhook url=https://<id>.ngrok.app
	@test -n "$(url)" || { echo "usage: make telegram-webhook url=https://<id>.ngrok.app"; exit 1; }
	@cd api && uv run python -m scripts.telegram_webhook set --url "$(url)"

telegram-info: ## Show webhook status (no secrets)
	@cd api && uv run python -m scripts.telegram_webhook info

telegram-bot-cleanup: ## Unregister the webhook (idempotent; run when the tunnel closes)
	@cd api && uv run python -m scripts.telegram_webhook delete

clerk-key-check: ## Validate CLERK_JWT_PUBLIC_KEY in api/.env (message only, nothing echoed wrongly)
	@cd api && uv run python -m scripts.clerk_jwks check

clerk-key-fix: ## Print a paste-ready one-line CLERK_JWT_PUBLIC_KEY=... (never edits .env)
	@cd api && uv run python -m scripts.clerk_jwks fix

# --- Frontend (web/) ---------------------------------------------------------
# The Vite dev proxy only forwards /api/* to the API; the browser authenticates
# with its Clerk session token.

web-dev: ## Start the web app on 127.0.0.1:5173 (needs web/.env.local)
	@test -f web/.env.local || test -f web/.env || { \
		echo "✗ web/.env.local not found (web/.env also works; both are gitignored)."; \
		echo "  Run: cp web/.env.example web/.env.local  — then set VITE_CLERK_PUBLISHABLE_KEY (Clerk dashboard → API keys)."; \
		exit 1; }
	@cd web && npm run dev -- --host 127.0.0.1 --port 5173 --strictPort

web-prod: ## Start the web app against the production API (needs PROD_API_URL in web/.env.local)
	@scripts/web-prod.sh

web-test: ## Run the frontend tests (Vitest)
	@cd web && npm test

web-build: ## Type-check and build the frontend
	@cd web && npm run build


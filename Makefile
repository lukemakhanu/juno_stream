PROTO_DIR := proto
GEN_DIR   := proto/gen

.PHONY: proto tidy up down build build-identity build-subscription build-content \
        migrate-identity migrate-subscription migrate-content lint test

# ── Code generation ────────────────────────────────────────────────────────────

proto:
	@which protoc        >/dev/null 2>&1 || (echo "install protoc: https://grpc.io/docs/protoc-installation/" && exit 1)
	@which protoc-gen-go >/dev/null 2>&1 || go install google.golang.org/protobuf/cmd/protoc-gen-go@latest
	@which protoc-gen-go-grpc >/dev/null 2>&1 || go install google.golang.org/grpc/cmd/protoc-gen-go-grpc@latest
	mkdir -p $(GEN_DIR)
	protoc \
		--go_out=$(GEN_DIR) --go_opt=paths=source_relative \
		--go-grpc_out=$(GEN_DIR) --go-grpc_opt=paths=source_relative \
		-I $(PROTO_DIR) \
		$(PROTO_DIR)/identity/v1/identity.proto \
		$(PROTO_DIR)/subscription/v1/subscription.proto

# ── Dependencies ───────────────────────────────────────────────────────────────

tidy:
	go mod tidy

# ── Infrastructure (Docker — optional) ────────────────────────────────────────
# You don't need Docker. Install Postgres directly:
#   macOS:   brew install postgresql@16 && brew services start postgresql@16
#   Ubuntu:  sudo apt install postgresql-16
# Then create the two databases:
#   createdb identity && createdb subscription

up:
	docker compose up -d

down:
	docker compose down -v

# ── Migrations ─────────────────────────────────────────────────────────────────

migrate-identity:
	migrate -path migrations/identity -database "$(IDENTITY_DB_URL)" up

migrate-subscription:
	migrate -path migrations/subscription -database "$(SUBSCRIPTION_DB_URL)" up

migrate-content:
	migrate -path migrations/content -database "$(CONTENT_DB_URL)" up

migrate-identity-down:
	migrate -path migrations/identity -database "$(IDENTITY_DB_URL)" down 1

migrate-subscription-down:
	migrate -path migrations/subscription -database "$(SUBSCRIPTION_DB_URL)" down 1

migrate-content-down:
	migrate -path migrations/content -database "$(CONTENT_DB_URL)" down 1

# ── Build ──────────────────────────────────────────────────────────────────────

build-identity:
	go build -o bin/identity ./services/identity/cmd/server

build-subscription:
	go build -o bin/subscription ./services/subscription/cmd/server

build-content:
	go build -o bin/content ./services/content/cmd/server

build: build-identity build-subscription build-content

# ── Dev run ────────────────────────────────────────────────────────────────────

run-identity:
	go run ./services/identity/cmd/server

run-subscription:
	go run ./services/subscription/cmd/server

run-content:
	go run ./services/content/cmd/server

# ── Quality ────────────────────────────────────────────────────────────────────

test:
	go test ./...

lint:
	golangci-lint run ./...

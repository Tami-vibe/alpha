export GOCACHE := $(CURDIR)/.local/go-cache
.PHONY: build app backend test dev init builder preflight
preflight:
	python3 scripts/dev.py check-ports
build: preflight backend app
backend: preflight
	mkdir -p .local/bin
	go build -trimpath -o .local/bin/alphabeta ./cmd/platform
app: preflight
	cd automotive && npm run typecheck && npm run build
init:
	python3 scripts/dev.py init
dev: preflight build init
	python3 scripts/dev.py up
builder:
	python3 scripts/dev.py builder
test:
	go test ./...
	node --test scripts/*.test.mjs
	python3 -m unittest scripts/test_dev.py

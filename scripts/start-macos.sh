#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
COMPOSE_FILE="$SCRIPT_DIR/../compose.yaml"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required. Install and start Docker Desktop, then retry." >&2
  exit 1
fi

docker compose -f "$COMPOSE_FILE" up --build -d --wait --wait-timeout 45
printf 'Project Management app is available at http://localhost:8000\n'

#!/bin/sh
set -eu

SCRIPT_DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
COMPOSE_FILE="$SCRIPT_DIR/../compose.yaml"

if ! command -v docker >/dev/null 2>&1; then
  echo "Docker is required to stop the Project Management app." >&2
  exit 1
fi

docker compose -f "$COMPOSE_FILE" stop app

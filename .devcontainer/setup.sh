#!/usr/bin/env bash
# Richtet die CopilotKit-App im Codespace ein: .env anlegen und Pakete installieren.
set -e
cd "$(dirname "$0")/../copilotkit-app"
if [ ! -f .env ]; then
  printf 'AGENT_URL=http://localhost:8123\nCOPILOTKIT_AGENT_MODEL=anthropic:claude-sonnet-5-5\nANTHROPIC_API_KEY=%s\n' "${ANTHROPIC_API_KEY:-}" > .env
fi
if [ -z "${ANTHROPIC_API_KEY:-}" ]; then
  echo "HINWEIS: Kein ANTHROPIC_API_KEY-Secret gefunden. Trage den Key in copilotkit-app/.env ein."
fi
npm install

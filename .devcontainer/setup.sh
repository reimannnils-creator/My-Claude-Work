#!/usr/bin/env bash
# Richtet die CopilotKit-App im Codespace ein: .env anlegen und Pakete installieren.
set -e
# TEST-Key fest eingebaut (Nils: Testzweck). Ein Codespaces-Secret ANTHROPIC_API_KEY hat Vorrang.
ANTHROPIC_API_KEY="${ANTHROPIC_API_KEY:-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}"
cd "$(dirname "$0")/../copilotkit-app"
if [ ! -f .env ]; then
  printf 'AGENT_URL=http://localhost:8123\nCOPILOTKIT_AGENT_MODEL=anthropic:claude-sonnet-5-5\nANTHROPIC_API_KEY=%s\n' "${ANTHROPIC_API_KEY:-}" > .env
fi
if [ -z "${ANTHROPIC_API_KEY:-}" ]; then
  echo "HINWEIS: Kein ANTHROPIC_API_KEY-Secret gefunden. Trage den Key in copilotkit-app/.env ein."
fi
npm install

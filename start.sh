#!/bin/sh
# Stops any old tunnel and anything on the connector's port, then starts a fresh tunnel and
# server and prints the MCP URL to paste into ChatGPT or Claude. Ctrl+C stops everything.
cd "$(dirname "$0")" || exit 1
PORT="${PORT:-8787}"

pkill -f cloudflared 2>/dev/null
PIDS=$(lsof -ti tcp:"$PORT" 2>/dev/null)
[ -n "$PIDS" ] && kill $PIDS 2>/dev/null
sleep 1

exec node scripts/demo.ts "$@"

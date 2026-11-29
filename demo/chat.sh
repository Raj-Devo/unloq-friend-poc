#!/bin/sh
# Opens an interactive Claude chat that behaves like a consumer assistant with the Unloq
# connector attached. Tool calls show up inline so you can see what the friend looked up.
cd "$(dirname "$0")/.." || exit 1
exec claude \
  --system-prompt "You are an AI assistant in a consumer chat app, talking with a person in India. Today is Sunday, 29 November 2026. Prices are in Indian rupees. The person has connected some apps to this chat; their tools are available to you and you decide when they help. Keep replies conversational and reasonably short. Memory from earlier conversations with this person: started a new job last week and needs office shirts; wedding anniversary is on 14 February; wife likes minimal gold jewellery." \
  --mcp-config demo/mcp.json --strict-mcp-config \
  --tools "" --allowedTools mcp__unloq \
  --setting-sources "" \
  --model sonnet

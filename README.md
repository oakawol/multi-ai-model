# Oakawol AI

Many models. One premium chat. One persistent memory.

## Features

Free models: Kilo Gateway and LLM7 and OVHcloud and Pollinations Classic work without an API key.
Live catalogs: free model lists refresh from provider catalogs every six hours.
Auto fallback: Auto tries free models first and moves to another provider when one is busy.
Streaming replies: answers appear as they are generated.
Persistent memory: useful facts stay across chats and restarts.
Conversation history: search rename pin archive and delete chats.
Accounts: guest mode works instantly and accounts sync across devices.
Attachments: images go to vision models and text files join the conversation.
Premium interface: desktop and mobile layouts with dark and light themes.
Message tools: copy edit regenerate and stop are built in.

## Free provider limits

Kilo Gateway: 200 requests per hour per server IP. Prompts may be logged and used to improve upstream services.
LLM7: 10 requests per minute and 60 requests per hour per server IP for anonymous turbo models.
OVHcloud: 2 requests per minute per model per server IP for anonymous use.
Pollinations Classic: 1 request every 45 seconds and 100 replies per day per server IP.

Free providers can see prompts. Do not send secrets or private data through free models.

## Run locally

Clone the repository.
Run npm install.
Run npm start.
Open http://localhost:3000.

No provider key is needed for the free models.

## Optional provider keys

GROQ_KEY enables Groq models.
GEMINI_KEY enables Gemini models.
OPENROUTER_KEY enables OpenRouter models.
POLLINATION_KEY enables keyed Pollinations models.

Never commit real keys. Server data stays in the data folder and that folder is ignored by Git.

## Test

Run npm test.

Built by Oakawol.

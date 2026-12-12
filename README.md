# Oakawol AI

Many models. One premium chat. One persistent memory.

## Features

Streaming replies: answers appear as they are generated.
Persistent memory: useful facts stay across chats and restarts.
Conversation history: search rename pin archive and delete chats.
Accounts: guest mode works instantly and accounts sync across devices.
Attachments: images and text files can join the conversation.
Model picker: Auto Groq Gemini OpenRouter and Pollinations are supported.
Premium interface: desktop and mobile layouts with dark and light themes.
Message tools: copy edit regenerate and stop are built in.

## Run locally

Clone the repository.
Run npm install.
Copy .env.example to .env.
Add at least one provider key.
Run npm start.
Open http://localhost:3000.

## Provider keys

GROQ_KEY enables Groq models.
GEMINI_KEY enables Gemini models.
OPENROUTER_KEY enables OpenRouter models.
POLLINATION_KEY enables Pollinations models.

Never commit real keys. Server data stays in the data folder and that folder is ignored by Git.

## Test

Run npm test.

Built by Oakawol.

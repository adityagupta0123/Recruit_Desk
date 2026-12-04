# Recruit Desk

Recruit Desk is a small React and Node.js recruiting application with candidate
management, role-based permissions, policy document search, and a Groq-powered
assistant.

## Prerequisites

- Node.js 22 or newer
- npm
- A Groq API key (optional for the rest of the app, required for the AI assistant)

You can create a free key at https://console.groq.com/keys.

## Run the project

Open PowerShell in this project folder and run:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Open http://localhost:5173 in a browser.

The development command starts both the React frontend and the Express API:

- Frontend: http://localhost:5173
- API: http://localhost:3001

## Configure the AI assistant

Edit `.env` and set your Groq credentials:

```dotenv
GROQ_API_KEY=your_groq_api_key
GROQ_MODEL=openai/gpt-oss-120b
PORT=3001
```

The assistant is optional. Without `GROQ_API_KEY`, candidate and document features
still work, but the assistant reports that it is unavailable.

## Reset the data

To restore the application data from `data/candidates.csv` and remove stage moves,
uploads, and assistant proposals:

```powershell
npm run reset
```

Stop the running development server before resetting, then start it again with
`npm run dev`.

## Run tests

```powershell
npm test
```

The test suite uses Node.js's built-in test runner.

## Development commands

| Command | Purpose |
|---|---|
| `npm install` | Install project dependencies |
| `npm run dev` | Start the frontend and API in watch mode |
| `npm run reset` | Rebuild `server/data.json` from the CSV |
| `npm test` | Run the Node.js test suite |

## Project structure

```text
client/                 React frontend
data/candidates.csv     Candidate import data
server/                 Express API and business logic
server/data.json        Application data
server/tests/           Node.js tests
docs/                   Project documentation
.env.example            Example environment configuration
vite.config.js          Vite frontend configuration
```

## Troubleshooting

- If port `5173` or `3001` is already in use, stop the process using that port
  or change `PORT` in `.env` and the Vite proxy in `vite.config.js`.
- If the assistant is unavailable, verify that `.env` exists, `GROQ_API_KEY` is
  set without quotes, and the API key is valid.
- Run commands from the project folder that contains `package.json`.

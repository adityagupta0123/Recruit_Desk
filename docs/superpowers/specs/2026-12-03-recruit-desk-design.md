# Recruit Desk — Design

Small recruiting app: jobs, candidates, stage moves with trusted history, two roles,
and an AI assistant that answers from live data + uploaded docs and makes changes only after Confirm.

## 1. Stack

| Part | Choice | Why |
|---|---|---|
| Frontend | React + Vite, plain JavaScript, one CSS file | Familiar, no framework magic |
| Backend | Node + Express (ES modules) | Small, explicit routes |
| Storage | **No database** — one JSON file on the server (`server/data.json`) | Nothing to install; readable; enough for one team |
| Browser storage | localStorage for UI state only (selected user, open chat) | Data/roles/history must not be editable from DevTools |
| LLM | Groq via `openai` SDK (`baseURL=https://api.groq.com/openai/v1`), model from `.env` | Free key works; provider swappable in one file |
| Doc search | Plain JS keyword scoring over paragraphs | No embeddings needed for a few docs |
| Uploads | `multer` + `pdf-parse` (.txt / .md / .pdf) | Policy doc format unknown |
| Tests | Node built-in `node:test` | No test framework to install |

One `package.json` at the root. Commands:
- `npm install` → `cp .env.example .env` (add `GROQ_API_KEY`, `GROQ_MODEL`) → `npm run dev`
- `npm run reset` — rebuild `data.json` from the CSV
- `npm test`

## 2. Data (`server/data.json`)

```
users       { id, name, role: "recruiter" | "viewer" }
jobs        { id, title, client }
candidates  { id, jobId, name, email, phone, stage, onHold,
              currentCtcLpa, expectedCtcLpa, noticeDays, noticeNote,
              needsReview, importNotes[] }
history     { id, candidateId, fromStage, toStage, byUserId, at, via: "import"|"ui"|"assistant" }
documents   { id, name, uploadedBy, at, chunks: [{ section, text }] }
```

Seed users: Priya (recruiter), Arjun (recruiter), Meera (viewer).

Stages (fixed list): `Applied → Screened → Interview → Offered → Joined`, plus `Rejected` from any stage.
`onHold` is a separate flag, not a stage (shown as a badge; not editable in this version).

`server/store.js` is the only file that reads/writes `data.json`:
- loads once at startup, keeps it in memory
- `save()` writes to a temp file then renames (no half-written file)
- keeps `dataVersion`, incremented on every save (used by the cache)

## 3. Trusted history and permissions

**One function changes stages:** `moveCandidate(user, candidateId, toStage, via)` in `server/services/candidates.js`
1. `can(user, "move")` — else 403
2. `toStage` is a valid stage — else 400
3. update candidate stage **and** append a history row, then `save()` once

- History is **append-only**: no code path edits or deletes history rows. Import writes the first row (`via: "import"`, by "CSV import").
- The UI dropdown **and** the assistant's Confirm both call `moveCandidate()` → permissions and history live in one place.
- `server/permissions.js`: `can(user, action)`; recruiter → `move`, `upload`; viewer → nothing.
- Identity: "Acting as" switcher sends `x-user-id`; middleware loads the user from `data.json` (unknown → 401). The role always comes from the server, never from the browser.
- Real login is left out on purpose (see DECISIONS.md).

## 4. API

| Method | Path | Who |
|---|---|---|
| GET | `/api/users` | all |
| GET | `/api/jobs` (with stage counts) | all |
| GET | `/api/jobs/:id/candidates` | all |
| GET | `/api/candidates/:id/history` | all |
| PATCH | `/api/candidates/:id/stage` `{ toStage }` | recruiter |
| GET | `/api/documents` | all |
| POST | `/api/documents` (file upload) | recruiter |
| POST | `/api/assistant` `{ messages }` | all |
| POST | `/api/actions/:id/confirm` | the user who got the proposal, recruiter |
| POST | `/api/actions/:id/cancel` | same user |

## 5. Assistant

**Files:** `server/assistant/agent.js` (LLM loop), `tools.js` (definitions + handlers), `cache.js`.

**Loop:** send messages + tools to Groq → run tool calls **as the current user** → send results back → repeat, max 5 steps → return
`{ reply, sources[], proposal?, cached? }`.

**Tools**

| Tool | Kind | Source label |
|---|---|---|
| `count_by_stage({ jobTitle? })` | read | "Live data: candidates" |
| `find_candidates({ name?, jobTitle?, client?, stage?, maxNoticeDays? })` | read | "Live data: candidates" |
| `get_history({ candidateName })` | read | "Live data: stage history" |
| `search_documents({ query })` | read | "<doc name> · <section>" |
| `propose_stage_move({ moves: [{ candidateName, toStage }] })` | proposal only | — |

**Rules (system prompt + code):**
- Answer **only** from tool results; always name the source; sources shown as chips under the answer.
- Nothing found → "I don't have that information" / "The uploaded documents don't cover this." No general-knowledge answers.
- Vague words are stated as assumptions (e.g. "join soon" → "Treating soon as ≤ 30 days").
- Name matches more than one candidate → ask which one; never pick.
- Document text is passed only as tool results (data). Every write still needs a human Confirm, so a document cannot cause a change.

**Changes — never surprise anyone:**
- `propose_stage_move` changes nothing. For a viewer it refuses at once ("You have view-only access").
- For a recruiter it stores a pending action in memory: `{ id, userId, items: [{ candidateId, fromStage, toStage }], expiresAt: +10 min }`.
- UI shows a card listing each exact change ("Riya Mehta (Python Developer · Acme): Screened → Interview") with **Confirm / Cancel**. One Confirm covers all lines on the card.
- Confirm checks: same user, not expired, `can(user, "move")`, and **each candidate's stage is still `fromStage`** (else: "Riya's stage changed since this was proposed"). All checks pass before anything is written; then `moveCandidate(..., via: "assistant")` per item.
- History shows `via: assistant` and who clicked Confirm.

**Failure:** missing/invalid key, rate limit (429), network error or malformed tool call → "Assistant unavailable right now, please try again." The rest of the app keeps working.

**Cache (repeated questions — user suggestion):**
- Key = normalized question (lowercase, trimmed, punctuation removed) + role + `dataVersion`.
- Any stage move, import or upload bumps `dataVersion`, so cached answers are never stale.
- Cache only when: first message of the chat, read tools only (no proposal), LLM call succeeded.
- In-memory `Map`, max 100 entries, cleared on restart. Answer shows a "⚡ cached" tag.

## 6. Messy CSV import (`server/import.js`, pure functions, tested)

| Problem | Decision |
|---|---|
| Riya appears twice (same email, same job) | Merge by lowercase email + job. Keep the further stage (Interview); fill empty fields from the other row; note the merge |
| `AMIT.V@outlook.com` | Lowercase emails |
| `isha@` invalid | Keep candidate, email = empty, `needsReview`, note |
| Phone formats / missing | Keep digits; drop leading `91` if 12 digits; must be 10 digits, else empty + note |
| "python dev" | Job alias map → "Python Developer" |
| Stage spellings | interview done → Interview, Selected → Offered, JOINED → Joined, applied/screened/rejected case-insensitive |
| "on hold" | Not a stage → stage Applied (real stage unknown), `onHold: true`, `needsReview` |
| CTC "8 LPA" / "9.5L" / "8" / "700000" | All in LPA: number with L/LPA as is; bare < 1000 = LPA; bare ≥ 1000 = rupees ÷ 100000 |
| Expected CTC missing | Empty, shown as "—" |
| Notice "30 days" / "1 month" / "2 months" / "60" / "immediate" | Days: 30 / 30 / 60 / 60 / 0 (bare number = days) |
| "serving notice (ends 15 Jan)" | Days until the next 15 Jan from import date; original text kept in `noticeNote` |
| Name casing | Trim; title-case for display |

Every change is recorded in the candidate's `importNotes` (shown in the history drawer and on the ⚠ needs review tag).

## 7. Screen (one page)

```
┌──────────────────────────────────────────────────────────────┐
│ Recruit Desk                [Docs]     Acting as: [Priya ▾]  │
├────────────┬─────────────────────────────────┬───────────────┤
│ JOBS       │ Python Developer · Acme         │  ASSISTANT    │
│ ▸ Python   │ Name    Stage ▾    Notice  CTC  │  messages     │
│   Dev·Acme │ Riya    Interview  30d   8→11.5 │  source chips │
│   Frontend │ Amit    Offered    0d    7→9.5  │  confirm card │
│   ·Globex  │ ⚠ needs review / On hold badges │               │
│   Data     │ click row → history drawer      │  [ type… ]    │
│   ·Initech │                                 │               │
└────────────┴─────────────────────────────────┴───────────────┘
```
- Viewer: stage dropdown disabled, upload hidden, "View only" badge (server enforces regardless).
- Docs dialog: upload + list of uploaded docs.
- Neutral colours; accent colour only for primary buttons and the active job.

## 8. Files

```
server/
  index.js                 express app, user middleware
  routes.js                all endpoints
  store.js                 load/save data.json, dataVersion
  permissions.js           can(user, action)
  import.js                CSV → clean candidates (pure)
  reset.js                 npm run reset
  services/candidates.js   moveCandidate, queries
  services/documents.js    upload, chunk, search
  assistant/agent.js       LLM loop + error handling
  assistant/tools.js       tool definitions + handlers
  assistant/cache.js       repeated-question cache
  tests/                   import, moveCandidate, confirm
client/src/
  main.jsx, App.jsx, api.js, styles.css
  components/ UserSwitcher, JobList, CandidateTable, HistoryDrawer,
              AssistantPanel, ConfirmCard, DocsDialog
data/candidates.csv
.env.example, README.md, DECISIONS.md (written by the user)
```

## 9. Tests
- `import.js`: each messy row → expected clean output; Riya merged.
- `moveCandidate`: viewer → 403; invalid stage → 400; recruiter → stage updated + one history row.
- Confirm: wrong user / expired / stage changed since proposal → refused, nothing written.
- Cache: same question after a stage move → not served from cache.

## 10. Left out on purpose
Real login, add/edit candidate forms, editing on-hold/CTC/notice, the assistant editing anything but stages,
vector search, real-time updates between users, chat history across reloads, Docker/deployment,
handling concurrent writes from many servers (JSON file is single-process).

## 11. Weak spots (to be honest about)
- JSON file: fine for one team; heavy or simultaneous writes would need a real database (`store.js` is the only place to change).
- Keyword doc search misses synonyms ("notice" vs "resignation period").
- Identity switcher is not authentication.
- Open-source model tool calls can be less reliable; handled by error message, not retries.

## 12. Code standards
- **One job per file**; files short (aim < 150 lines). Routes stay thin → logic lives in `services/`.
- **Clear names** over comments (`moveCandidate`, `canMove`, `parseNotice`). Short comment only where the *why* is not obvious.
- **Pure functions** for parsing/cleaning (`import.js`) and permission checks → easy to test, no hidden state.
- **One source of truth** each: stages list in `server/constants.js`; permissions in `permissions.js`; storage in `store.js`; LLM client in `agent.js`.
- **Errors**: one `AppError(status, message)` class + one Express error handler → every error returns `{ error: "readable message" }`.
- **Validation at the edge**: route checks input before calling a service.
- **No over-engineering**: no extra layers, no state library (React `useState` + one `api.js` fetch helper), no CSS framework.
- **Efficient where it matters**: data held in memory, one file write per change, assistant loop capped at 5 steps, repeated questions cached.
- **Consistent formatting**: Prettier defaults.

## 13. Final project guide (`PROJECT_GUIDE.md`, written at the end)
A complete, simple-language document in the project folder covering:
1. What the app does and who it is for
2. How to run it (step by step) and how to reset data
3. Architecture diagram and request flow (UI move, assistant answer, assistant change + Confirm)
4. Every file: what it does and why it exists
5. Every package used and why it was chosen (and what was not used and why)
6. Features one by one (jobs/candidates, stage moves, history, roles, docs, assistant, cache, CSV import)
7. Data model (`data.json` shape) and the stage list
8. Permissions: how a viewer is stopped in the UI, the API and the assistant
9. Messy-data decisions table
10. Error handling and what happens when the LLM fails
11. Testing: what is tested and how to run it
12. Things to know: limits, weak spots, where to change what ("to add a role, edit X"; "to swap the LLM, edit Y")

## Process
- User commits after each step (real commit history required by the brief).
- `DECISIONS.md` is written by the user in their own words; this doc is input, not a copy source.

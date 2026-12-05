# Decisions

Setup and run steps are in [README.md](README.md) (about 5 minutes: `npm install` → add Groq key to `.env` → `npm run dev`).

## Messy data: what I decided and why

| Problem | Decision | Why |
|---|---|---|
| Riya Mehta appears twice (same email, same job) | Merged into one. Kept the row further along (Interview over Screened); filled the missing phone from the other row. | One person must not be counted twice. The further stage is most likely the latest. |
| `AMIT.V@outlook.com` | Lowercased all emails. | Emails aren't case-sensitive; makes duplicates findable. |
| `isha@` is not a valid email | Removed the email, kept the candidate, flagged "Needs review". | She has joined, so she is real. A wrong address is worse than none. |
| Phones in four formats, one missing | Kept digits only, dropped the `91` country code, required 10 digits. Missing stays empty. | One format that can be searched and compared. |
| "python dev" vs "Python Developer" | Alias list maps it to Python Developer. | Otherwise a fake second job appears. |
| "interview done", "Selected", "JOINED" | Interview, Offered, Joined. | One fixed stage list: Applied → Screened → Interview → Offered → Joined, plus Rejected. |
| "on hold" | Not a stage. Set an On hold flag, stage Applied, flagged "Needs review". | A candidate can be on hold at any stage; Rahul's real stage is unknown, so I flag it instead of guessing. |
| CTC as "8 LPA", "9.5L", "8", "700000" | Everything stored in LPA. A bare number under 1000 is LPA; 1000 or more is rupees (÷ 100000). | Numbers must be comparable. |
| Missing expected CTC | Left empty, shown as "—". | I don't invent data. |
| Notice as "30 days", "1 month", "2 months", "60", "immediate" | Stored as days: 30, 30, 60, 60, 0. A bare number means days. | Needed to answer "who can join soon". |
| "serving notice (ends 15 Jan)" | Days until the next 15 Jan from the import date; original text kept. | Still answers "join soon" without losing the detail. |

Every change is saved on the candidate (`importNotes`), shown in the history drawer and printed by `npm run reset`.

## Left out on purpose

- **Real login.** An "Acting as" switcher stands in for it; the server still looks up the role itself, so permissions are real.
- **A database.** One JSON file on the server, written only by `store.js`. Enough for one team, and easy to swap later.
- **Vector search.** Keyword search over document sections is enough for a few short policies.
- Add/edit candidate forms, editing CTC or notice, real-time updates between users, Docker/deployment.

## Where an AI tool gave me something wrong

- **Tool schemas didn't allow `null`.** The model sent `jobTitle: null` for "all jobs" and Groq rejected the call. I saw "Tool call validation failed" in the server log; optional fields now accept `null`.
- **"0 days" was misread.** Amit's notice is immediate (0), but the model said he was "already serving notice". I noticed while reading the answers; the tool now sends "Immediate (0 days)".
- **Sources were too broad.** Answers listed every document section the search touched, even when the answer was "not covered". I now keep only sections close to the best match and label the chips "Checked:".
- **The model enforced permissions by itself.** For a viewer it refused straight from the prompt and never called the tool, so the server never saw (or logged) the attempt. I noticed because the assistant log stayed empty. Now the prompt tells it to always call `propose_stage_move`, and the server decides and records the refusal.
- The model also replied in markdown (`**bold**`), which the chat showed as raw stars; the rules now ask for plain text.

## Weakest part

- Document search uses keywords, so it may miss similar words. For example, it may not connect "notice period" with "resignation period".
- The JSON file works for one server, but it may have problems if many users save changes at the same time.
- Groq's free plan can limit how many questions are asked in a short time.

## How the assistant is stopped from making a change it shouldn't

1. The AI cannot directly change candidate data. It can only create a change proposal using `propose_stage_move`.
2. The server checks the logged-in user's permissions. If the user is a viewer, the server rejects the proposal.
3. The user sees the proposed changes and must click Confirm before anything changes.
4. Before applying the changes, the server checks that the request is valid, has not expired, the user is allowed to make the change, and the candidate is still in the expected stage.
5. All proposals and their results are saved in the assistant log.
6. After confirmation, the change goes through `moveCandidate()`. This function checks permissions again and adds an entry to the candidate's history.

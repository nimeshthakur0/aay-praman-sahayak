# आय प्रमाण सहायक (Income certificate assistant)

A Hindi workflow app for the tehsil officers in Uttar Pradesh who verify and issue income certificates (आय प्रमाण पत्र). It takes one application from the Lekhpal's field visit, through the Revenue Inspector's review, to the Tehsildar's decision. AI drafts and checks at every step. The officer makes every decision.

- **Live app:** https://aay-praman-sahayak.onrender.com/login
- **Logins:** `lekhpal`, `ri`, `tehsildar`. The password for all three is `demo@123`. The login page also has one-tap buttons for each role.
- **Reset:** the **डेमो डेटा रीसेट करें** link on the login page restores the 16 sample applications.

## The problem

An income certificate is one of the most requested documents in Uttar Pradesh. Students need one for scholarships and school admission, families need one for the EWS quota, and people over 60 need one for the old age pension. The e-District portal has issued crores of certificates across all services.

The application is filed online at a Jan Seva Kendra, but the work behind it is still manual:

1. The **Lekhpal** (village revenue official) visits the family, asks neighbours, checks land records, and writes a report (आख्या) in formal Hindi.
2. The **Revenue Inspector** (राजस्व निरीक्षक) reads the report and recommends approval or rejection.
3. The **Tehsildar** reads both and signs the certificate or a rejection order.

The UP Janhit Guarantee Act, 2011 sets a time limit for the service. Secondary sources put it at 20 days, so the app uses `SLA_DAYS = 20` in `src/domain/rules.ts`. Change that constant if the notified schedule differs.

Three things go wrong on the ground:

- **The Lekhpal has no way to sort the queue.** One Lekhpal covers several villages and holds dozens of files. Nothing tells them which file is about to breach the time limit, or which student has a scholarship deadline on Friday.
- **Writing the report is slow.** The Lekhpal knows the facts after the visit but has to turn them into a formal paragraph, often on a phone, in Devanagari, standing in a field.
- **Files go back and forth.** A report that forgets the family's land, or a name that differs between Aadhaar and the ration card, gets returned by the RI or the Tehsildar. Each return costs days.

The people this affects are the three officers above and the applicant, who waits.

## What the app does

Each officer logs in and sees **मेरी कतार** (my queue): only the files at their stage, most urgent first. Each card shows why it is urgent: days left, the applicant's own deadline, whether the file came back, and how many check flags it has.

| Step | Who | What they do in the app | What happens next |
| --- | --- | --- | --- |
| 0. Application received | Jan Seva Kendra | Seeded. Declared income, documents, and the purpose come in with the file. | Goes to the Lekhpal |
| 1. लेखपाल जाँच | Lekhpal | Reads the AI visit brief. Records the verified income by source. Dictates or types field notes. Gets an AI draft of the report, edits it, and sends it. Or asks the applicant for a missing document. | Goes to the RI, or waits with the applicant |
| 2. राजस्व निरीक्षक संस्तुति | Revenue Inspector | Reads the AI summary and its list of concerns. Recommends approval or rejection with a note, or returns the file to the Lekhpal with a reason. | Goes to the Tehsildar, or back to the Lekhpal |
| 3. तहसीलदार निर्णय | Tehsildar | Reads the AI brief. Chooses approve, reject, or return. Takes an AI draft of the order and edits it. Confirms the final decision in a second tap. | Approved files get a printable certificate. Rejected files keep a reasoned order. Returned files go back to the RI or the Lekhpal. |

Every move writes one row to the history (इतिहास). The row records who acted, in which role, when, the old and new stage, their note, and whether they started from an AI draft. The application page shows this timeline, and the **प्रभाव** (impact) page computes its numbers from the same rows.

An officer can open any file, but can act only on the stage they own. The server enforces this rule, so the hidden buttons are not the only guard. When a file is returned, the earlier RI recommendation is cleared from the file, so the next reviewer judges it afresh. The recommendation stays in the history.

## Where AI helps, and where it does not

AI writes and summarises. Rules check. People decide.

| Step | AI does | Why it helps |
| --- | --- | --- |
| Before the visit | Writes a short brief: a checklist of what to verify on the ground, questions to ask the family, and an SMS to the applicant if documents are missing. | The Lekhpal arrives knowing what to look for. Missing documents are caught before a wasted trip. |
| After the visit | Turns the Lekhpal's rough notes and the verified income table into the formal आख्या paragraph. | Drafting this paragraph is the slowest part of the Lekhpal's day. Notes can be spoken in Hindi through the browser's speech input. |
| RI review | Summarises the report and lists what needs a second look, such as a gap between declared and verified income or an earlier return. Drafts a neutral recommendation note. | The RI reviews many reports. The concerns list points to the part of the file that matters. |
| Tehsildar decision | Writes a three-sentence brief and drafts both possible orders, approval and rejection. | The AI drafts both orders and recommends neither, so the Tehsildar chooses with nothing pre-selected. A rejection order needs a specific reason, and the draft cites one from the file or asks the officer to write it. |

AI is kept out of the parts where a wrong answer is costly:

- **Priority is a rule, not a model.** The queue order is a score from days left, the applicant's deadline, returns, and serious flags (`priority()` in `src/domain/rules.ts`). Every point of the score is shown as a reason on the card. An officer can trust and explain this order. They could not explain a model's ranking.
- **Checks are rules.** Missing documents, name mismatches across documents, an Antyodaya ration card with a high declared income, land in the khatauni with little declared farm income, income near a scheme's limit, and verified income more than 20% away from declared income are all computed in `checkApplication()`. The model receives these flags as facts. It does not invent its own.
- **AI never moves a file.** The AI endpoints only return text. Every state change comes from an officer pressing a button, and approval and rejection need a second confirmation.
- **The model is told to use only the facts in the file.** The prompt in `src/server/ai.ts` forbids inventing names, amounts, or findings. Its output is a Zod schema, so the UI gets fields, not free text to parse.

When no `ANTHROPIC_API_KEY` is set, or the API call fails, each AI step falls back to the rule-based templates in `src/domain/drafts.ts`. The panel then says **नियम-आधारित ड्राफ़्ट (AI उपलब्ध नहीं)**, so the officer knows what produced the text. The workflow never blocks on the model.

The model is Claude Haiku 5.5 (`claude-haiku-5-5`) at low effort. These are short drafting tasks in Hindi, and the officer waits for each one, so speed matters more than depth.

## How to measure the impact

The app records the data for its own evaluation. The **प्रभाव** page computes these numbers from the history table (`computeMetrics()` in `src/domain/metrics.ts`):

| Metric | What it tells you | Target direction |
| --- | --- | --- |
| Median days from application to decision | The applicant's wait | Down |
| Share decided within 20 days | Compliance with the Janhit Guarantee time limit | Up |
| Open files past the time limit | Backlog that needs attention today | Down |
| Median days in each stage | Which officer or step is the bottleneck | Down, and even across stages |
| Share of files returned at least once | Quality of the first report | Down |
| Share of reports, recommendations, and orders started from an AI draft | Adoption | Up, then stable |
| Share of AI drafts kept with less than 10% of characters changed, and the median edit | Whether the drafts are trustworthy | Watch both. A high keep rate with a rising return rate means officers are rubber-stamping. |

To prove the tool works, and that the numbers above are not noise, I would run it like this:

1. Take a baseline from the e-District logs for two or three tehsils: median days to decision, the breach rate, and the return rate for income certificates over the last six months.
2. Give the app to the Lekhpals and RIs of half the halkas in one tehsil. Keep the other half on the current process. Compare the two halves over the same weeks, so that seasonal load (scholarship season peaks every year) affects both equally.
3. After four to six weeks, compare median days to decision, the breach rate, and the return rate. Sit with five Lekhpals for a day each, and time the visit-to-report step with and without the app.
4. Read a sample of 50 AI-drafted reports and orders against the files, and count factual errors. Do this before any rollout beyond the pilot.

I expect it to work because the main delays are things the app removes directly. Files sit unnoticed until they breach, and the queue now orders them by urgency. The report takes long to write, and the draft now arrives in seconds. Files bounce back for gaps, and the visit brief and the rule checks flag those gaps before the file moves. None of this depends on the AI being perfect, because the officer reads and edits every draft.

## Technical decisions

- **Next.js 16 (App Router) with server actions, in TypeScript.** One deployable service holds the UI, the server logic, and the API calls. Forms post to server actions, so the pages work without a separate API layer.
- **A state machine in one table.** `src/domain/workflow.ts` lists every allowed move as (action, from stage, role, allowed targets). `applyAction()` is a pure function, and the server refuses any move not in the table. A double submit or a stale tab fails cleanly because the server re-reads the file inside a transaction before it applies the move.
- **An append-only history.** The `events` table is the audit trail and the source of the impact metrics. Nothing updates or deletes an event.
- **SQLite through `better-sqlite3`.** Each application is one JSON document, and events are rows. For one tehsil's volume, a single file is enough and needs no database server. The seed replays each sample file's history through `applyAction()`, so the demo data cannot reach a state the real flow could not.
- **Validation at the edges only.** Form data and AI input are parsed with Zod in `src/app/actions.ts`. Code inside that boundary trusts the domain types.
- **Hindi first.** All UI text, AI output, and templates are in Hindi. Labels live in one file (`src/domain/labels.ts`). Numbers use Indian grouping (₹1,40,000) and Latin digits, which are what officers type. Dates use Hindi month names in IST. The font is Noto Sans Devanagari.
- **Built for a phone in a field.** The layout is mobile-first, with large touch targets and the action panel above the file details. Notes support Hindi voice input. The income input opens a numeric keypad.
- **Signed-cookie sessions.** Passwords are hashed with scrypt. The session cookie is HMAC-signed with `SESSION_SECRET` and is `httpOnly`.

The demo deploys on Render's free tier, which has no persistent disk. The database lives in `/tmp` and reseeds when the service restarts. A real deployment would use the state's own database and its single sign-on.

## Run it locally

You need Node.js 22 or later.

1. Install the dependencies.

	```sh
	npm install
	```

2. Optional: copy `.env.example` to `.env.local` and set `ANTHROPIC_API_KEY`. Without a key, the AI steps use the rule-based drafts.
3. Start the development server.

	```sh
	npm run dev
	```

4. Open http://localhost:3000 and choose a role on the login page.

The database file is `data/app.db`. Delete it to reseed, or use the reset link on the login page.

## Tests

- `npm test` runs the unit tests for the state machine, the checks, the queue priority, and the edit metric.
- `npm run typecheck` runs the TypeScript compiler.
- The end-to-end test drives a real browser at a phone screen size. It logs in as each officer and takes one application from the Lekhpal to an issued certificate. To run it, start the app and run the following command.

	```sh
	npx playwright install chromium
	E2E_URL=http://localhost:3000 npx playwright test
	```

## Deploy to Render

`render.yaml` is a Render blueprint. Connect the repository in Render, choose **New Blueprint**, and set `ANTHROPIC_API_KEY` when prompted. Render generates `SESSION_SECRET`.

## Limits and next steps

- Documents are represented by the fields read from them. The app does not store or read the scanned files. The next step would be AI extraction of name and land area from the uploaded scans, feeding the same checks.
- The app does not work offline. Lekhpals often lose signal in villages, so an offline queue with later sync is the most useful next feature.
- The applicant SMS is drafted but not sent.
- The AI draft behind each submission travels in the form, so the browser reports it. The edit metrics trust that report. A production version would keep each draft on the server and refer to it by id.
- The demo reset link needs no login, so one reviewer can reset another reviewer's data. Render's free tier also reseeds the data when the service sleeps after about 15 minutes idle.
- Every Lekhpal sees every village. Real routing assigns each file to the Lekhpal of its halka.
- Scheme limits (`purposeLimit()`) are the commonly cited figures. A department would load them from its own notified orders.

# AGENTS.md

Baby Steps Piano Lab is a music theory learning lab for adult piano learners: a vanilla HTML/CSS/JS frontend served by a single Node server, with an AI coach and optional Supabase sync.

## Hard rules

- Open small, single-purpose **draft** PRs against `main`.
- Never merge, mark a PR ready for review, force-push, or deploy without Rey's explicit yes.
- Never put secrets in code, logs, commits, or PR text. Don't edit `.env`; refer to variables by name (see `.env.example`).
- Run `bash scripts/check.sh` and get exit 0 before opening or updating a PR. Paste the output in the PR.
- Don't add dependencies, a framework, or a build step unless the task asks for it.

## Read first

- `AI_AGENT_HANDOFF.md`: product intent, API endpoints, storage keys, milestones. Section 6 lists locked behavior you must not break. Its absolute `/Users/...` paths map to the repo root, and its branch and commit details are historical.
- `context/`: architecture, code standards, UI rules, and agent workflow rules.
- `MUSIC_ENGINE.md`: required before any audio or timing change.

## Commands

| Command | What it does |
| --- | --- |
| `bash scripts/check.sh` | Runs `npm run check`. Same command as CI; no install needed. |
| `npm run check` | `node --check` on `server.js` and `app.js` only. |
| `npm install` | Required before `npm start` (`server.js` loads `dotenv`). |
| `npm start` | Runs `node server.js` at `http://localhost:3000`; set `PORT` to change it. |
| `npm run video:studio` / `npm run video:render` | Remotion promo video preview / render. |
| `npm run audio:build-chords` | Rebuilds chord assets. Needs the DCD source files in `external/`, which is not in git. |

There is no test suite, linter, or watch mode. The check is syntax-only, so:

- After editing any other JS file, also run `node --check <file>`.
- After changing UI or behavior, also check it in a browser.

## Layout

| Path | Contents |
| --- | --- |
| `index.html`, `styles.css` | Page structure and styling |
| `app.js` | App state, rendering, audio triggering, coach UI, local persistence |
| `theory.js` | Theory curriculum data |
| `supabase.js`, `supabase/migrations/` | Optional auth and cloud sync; SQL migrations |
| `server.js` | Static files plus `/api/*`: coach, config, MIDI proxy |
| `data/` | Repertoire and practice-path data |
| `assets/`, `public/` | Audio samples, icons, promo media |
| `scripts/` | `check.sh` plus one-off asset and document generators |
| `remotion/` | Promo video source |
| `prototypes/`, `docs/` | Design prototypes, product papers, archived patches |

## Conventions

- `server.js` is CommonJS. Frontend files are plain browser scripts loaded in order by `index.html`, not modules.
- Follow existing vanilla DOM patterns, and prefer small local helpers over new abstractions.
- Schedule musical events on the audio clock, never with chained timeouts.
- Keep existing `localStorage` keys unless you also write a migration.
- The app must keep working signed out, without Supabase, and without AI provider keys.

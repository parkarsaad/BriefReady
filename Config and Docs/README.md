# BriefReady

BriefReady turns messy client emails, chat threads, and meeting notes into honest, evidence-grounded project briefs—separating **Confirmed** requirements (linked to verbatim client quotes), **Unclear** wording, and **Missing** decisions alongside a deliverables checklist, prioritised client questions, and Print/PDF export.

---

## Project Structure

```text
BriefReady-Integrated-With-Env/
├── BriefReady/                   # Static frontend (HTML, CSS, vanilla JS + Firebase SDK)
│   ├── index.html                # Landing page with Ambiguity Radar & What/Why/When live preview
│   ├── workspace.html            # Request composer, Mode Selector, Ambiguity Meter, Split Review & Questions
│   ├── brief.html                # 9-section editable project brief & Print/PDF export
│   ├── team.html                 # Team story, contributors, workflow & tech stack
│   ├── terms.html                # Terms & Conditions
│   ├── privacy.html              # Privacy & Cookie Policy
│   ├── styles/                   # Design tokens, layout, components, animations, guided tour & responsive CSS
│   └── scripts/                  # Analyzer, AI client, Firebase sync, storage, UI motion, cookie consent & guided tour
├── backend/                      # Node.js >= 20 API server + static server for BriefReady/
│   ├── src/
│   │   ├── server.js             # HTTP server (serves BriefReady/ + /health + /api/* routes)
│   │   ├── ambiguity-meter.js    # Deterministic 0–100 Ambiguity Meter & Level 1/2/3 router
│   │   ├── standard-analyzer.js  # Mode 2 (Local JS + Gemini)
│   │   ├── deep-analyzer.js      # Mode 3 (Gemini + Zod + Quote Verifier + Part-by-Part)
│   │   ├── quote-verifier.js     # Verbatim quote verification ("not found" -> downgrade)
│   │   ├── analyzer-shared.js    # Shared Gemini structured caller & brief builders
│   │   └── schemas.js            # Zod output schemas
│   ├── test/backend.test.js      # Unit tests (node --test)
│   ├── .env.example              # Template for server environment variables
│   └── HANDOFF.md                # API contract & payload specification
├── firestore.rules               # Firestore security rules (owner-only Anonymous Auth)
├── DATABASE.md                   # Firestore schema & sync documentation
└── README.md
```

---

## Quick Start (Local)

Requires **Node.js 20 or newer**.

1. **Install backend dependencies & configure `.env`:**
   ```powershell
   cd backend
   npm install
   copy .env.example .env
   ```
   In `backend/.env`, set your Gemini API key(s) (`GEMINI_API_KEY`, or `GEMINI_API_KEY_MODE2` and `GEMINI_API_KEY_MODE3`), optional `GEMINI_MODEL`, `PORT=8787`, and `ALLOWED_ORIGIN=http://127.0.0.1:8787`.

2. **Run backend unit tests:**
   ```powershell
   npm test
   ```

3. **Start the integrated app (backend + frontend):**
   ```powershell
   npm start
   ```
   Open **http://127.0.0.1:8787** in your browser.

> **Offline / Static-only mode:** Opening `BriefReady/index.html` or serving `BriefReady/` directly (e.g., `py -m http.server 5500`) runs **Mode 1 (Local JS)** in the browser without AI endpoints.

---

## Analysis Modes & API Endpoints

- **`GET /health`** — Returns `{ ok, service, hasMode2Key, hasMode3Key }`.
- **`POST /api/ambiguity`** — Scores the request (`0–100`), assigns Level `1` / `2` / `3`, and recommends the engine.
- **`POST /api/analyze`** — Auto-router: runs the Ambiguity Meter first, routes Level `1` back to Local JS, Level `2` to Mode 2, and Level `3` to Mode 3.
- **`POST /api/analyze/standard`** — Runs Mode 2 (`Local + JS + Gemini`).
- **`POST /api/analyze/deep`** — Runs Mode 3 (`Deep Analyzer` with Zod validation, quote verification, and part-by-part clause analysis).

---

## Firebase Database & Security Notes

- **Firebase Client Sync:** Configured in `BriefReady/scripts/firebase-config.js` (template at `firebase-config.example.js`) using **Firebase Anonymous Auth** + **Cloud Firestore** (`users/{uid}/projects/{projectId}`), with `localStorage` cache for instant responsiveness. See [DATABASE.md](DATABASE.md) and [firestore.rules](firestore.rules).
- **Never deploy `backend/.env` to Firebase Hosting:** Only `BriefReady/` contains client-side static files and should be used as Firebase Hosting `public`.
- **Keep Gemini keys server-side:** Never copy `GEMINI_API_KEY*` into `BriefReady/scripts/*.js`. `.gitignore` already ignores `.env`, `**/.env`, `node_modules/`, and `.firebase/`.

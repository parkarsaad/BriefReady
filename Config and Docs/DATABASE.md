# BriefReady — Cloud Firestore & Anonymous Auth Integration

This document describes the Section 9 Cloud Firestore persistence layer integrated into `BriefReady.zip/BriefReady/` alongside the existing synchronous `localStorage` cache.

---

## 1. Firestore Schema (4 Collections)

All user data is scoped under `users/{uid}/projects/{projectId}` using Firebase Anonymous Auth:

1. **Projects** (`users/{uid}/projects/{projectId}`)
   - `id` (string, sanitized doc ID)
   - `ownerUid` (string, matches `request.auth.uid`)
   - `title` (string, 1–200 UTF-8 bytes, fallback `"Untitled Project"`)
   - `originalRequest` (string, max 50,000 UTF-8 bytes)
   - `ambiguityScore` (number, `0–100` integer computed from weighted unresolved fields)
   - `createdAt` / `updatedAt` (ISO-8601 strings, matching `localStorage`)
   - `snapshotTruncated` (boolean)
   - `clientSnapshot` (object `{ analysis, checklist, questions, brief, replies }`, omitted when > 900,000 UTF-8 bytes)

2. **Items** (`users/{uid}/projects/{projectId}/items/{fieldKey}`)
   - Normalized 8 weighted requirement fields totaling **17**:
     - `deliverables` — weight `3`
     - `deadline` — weight `3`
     - `definition_of_done` — weight `3`
     - `features` — weight `2`
     - `content_owner` — weight `2`
     - `budget` — weight `2`
     - `design` — weight `1`
     - `hosting` — weight `1`
   - Fields: `{ id, projectId, fieldKey, label, weight, status ("Confirmed" | "Unclear" | "Missing"), value, edited (boolean), updatedAt }`.
   - Formula: `ambiguityScore = Math.round((weightedUnresolved / 17) * 100)` where `Confirmed = 0`, `Unclear = 0.5 * weight`, `Missing = 1 * weight`.

3. **Replies** (`users/{uid}/projects/{projectId}/replies/{replyId}`)
   - Append-only in `firestore.rules` (`allow create` only; `allow update: if false;`).
   - Fields: `{ id, projectId, itemId, replyText, createdAt }`.
   - Generated from `sourceType === "client_answer"` items and `project.replies[]`.

4. **Evidence** (`users/{uid}/projects/{projectId}/evidence/{evidenceId}`)
   - Deterministic ID `ev_${sanitizeDocId(itemId)}_${sourceType}`.
   - Fields: `{ id, projectId, itemId, quote, start, end, sourceType ("original_request" | "client_reply"), verificationStatus ("verified" | "unverified" | "needs_review"), downgraded (boolean) }`.
   - Missing items with no quote and no client answer are skipped.

---

## 2. Anonymous Auth & Local Fallback

- **Session Reuse:** `firebase-sync.js` awaits `auth.authStateReady()` first and only calls `signInAnonymously(auth)` when `auth.currentUser` is `null`. Reloads reuse the same anonymous `uid` without creating duplicate accounts.
- **Local-Only Fallback:** If `window.BR.FirebaseConfig` is missing, `enabled !== true`, or placeholder values (`YOUR_*`) are present, `firebase-sync.js` stays in `local_only` mode with zero errors. All `BR.Storage.*` methods remain synchronous against `localStorage` (`briefready_projects_v2`, `briefready_active_project_v2`).
- **Config Security Note:** `scripts/firebase-config.js` contains **public client web identifiers** (not secret admin keys). Access control is enforced server-side by `firestore.rules` (`isOwner(userId)` + schema validation).
- **Hydration Note:** On initial boot, `firebase-sync.js` fetches cloud projects and dispatches `briefready:cloud-synced`, which `project-storage.js` merges into `localStorage`. Newly hydrated cloud briefs appear in `main.js` / `brief-editor.js` on the next reload or navigation until a UI listener is wired to `briefready:cloud-synced`.

---

## 3. Local Setup & Testing

1. Deploy `firestore.rules` to your Firebase project (`briefready-c7dc1`) and enable **Anonymous** sign-in in Firebase Authentication.
2. Serve `BriefReady.zip/BriefReady/` over HTTP (never `file://`, because `<script type="module">` requires HTTP/CORS):
   ```bash
   cd BriefReady.zip/BriefReady
   python -m http.server 5500
   ```
3. Open `http://localhost:5500/index.html` and check `window.BR.Cloud.getStatus()` in DevTools.

---

## 4. Frontend / Backend Contract Mismatches (For Backend Integration — Lohitaksha Raina)

When connecting `BriefReady-backend/` to the frontend, note these 4 contract differences:
1. **`evidenceCards` vs `analysis.{confirmed, unclear, missing}`:** Frontend stores grouped arrays under `project.analysis`, while backend returns a flat `evidenceCards[]` array.
2. **Missing `start`/`end` offsets on backend:** Frontend uses character `start`/`end` offsets and `spans[]` for verbatim highlighting; backend `evidenceCards[]` does not return `start`/`end`.
3. **`checklist` shape:** Frontend uses `{ id, label, status: "confirmed" | "tbc", checked }`, whereas backend returns `{ id, done, deliverable, definitionOfDone, evidenceCardId }`.
4. **`itemId` vs `evidenceCardId`:** Frontend `questions[]` links via `itemId`, whereas backend `questions[]` and `checklist[]` link via `evidenceCardId`.

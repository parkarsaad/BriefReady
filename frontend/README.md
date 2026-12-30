# BriefReady — Static Frontend

BriefReady turns vague client project requests into structured, honest project briefs—separating **Confirmed** requirements (with verbatim evidence quotes), **Unclear** wording, and **Missing** decisions alongside a deliverables checklist, prioritised client questions, interactive guided tour, and Print/PDF export.

## Core Principles
- **Zero invented assumptions:** Every confirmed and unclear item cites an exact verbatim substring from the client's request. Unresolved details remain explicitly labelled **"To be confirmed"**.
- **Hybrid Local + AI Routing:** Mode 1 runs deterministically in the browser (`scripts/request-analyzer.js`); Auto, Mode 2, and Mode 3 connect via `scripts/ai-client.js` to the Node.js backend (`/api/ambiguity`, `/api/analyze`, `/api/analyze/standard`, `/api/analyze/deep`).
- **Database Sync + Offline Cache:** `scripts/project-storage.js` + `scripts/firebase-sync.js` sync saved projects to Firebase Firestore (`users/{uid}/projects`) via Anonymous Auth, backed by `localStorage`.

## File Structure
```text
BriefReady/
├── index.html                      # Landing page (Wavora topographic radar, live What/Why/When preview, Bento & FAQ)
├── workspace.html                  # Composer, Mode Selector, Ambiguity Meter, Split Review, Checklist & Questions
├── brief.html                      # 9-section editable project brief & Print/PDF export
├── team.html                       # Team story, contributors, workflow & tech stack
├── terms.html                      # Terms & Conditions
├── privacy.html                    # Privacy & Cookie Policy
├── styles/
│   ├── colors-and-fonts.css        # Architectural Shades of Gray × Signal tokens & typography
│   ├── main.css                    # Base layout, frosted header, pill nav, print stylesheet
│   ├── components.css              # Cards, status badges, Ambiguity Meter, What/Why/When box, Cookie modal
│   ├── animations.css              # 3D stage, breathing peaks, contour drift, spotlight surfaces, reduced-motion guard
│   ├── guided-tour.css             # Multi-page "Take a Tour" spotlight & popover styling
│   ├── responsive.css              # Responsive breakpoints (320px–1440px+)
│   └── team.css                    # Team page layout & card styles
├── scripts/
│   ├── firebase-config.js          # Public Firebase Web SDK configuration (template: firebase-config.example.js)
│   ├── firebase-mapper.js          # Normalizes projects into Firestore docs & 8 weighted requirement items
│   ├── firebase-sync.js            # Firebase Anonymous Auth & Firestore read/write sync
│   ├── project-storage.js          # LocalStorage persistence + BR.Cloud sync hooks
│   ├── request-analyzer.js         # Deterministic verbatim rule-based analyser & samples
│   ├── ai-client.js                # Backend API client (/api/ambiguity & /api/analyze*)
│   ├── client-questions.js         # Priority-ranked question builder & message composer
│   ├── brief-editor.js             # Editable brief controller & Print/PDF sync
│   ├── navigation.js               # Mobile menu, pill bar indicator, scroll reveal, toast & welcome modal
│   ├── cookie-consent.js           # Cookie/storage consent banner & preferences modal
│   ├── guided-tour-config.js       # Multi-page "Take a Tour" step definitions
│   ├── guided-tour.js              # Interactive spotlight tour engine
│   ├── ui-fx.js                    # Scroll progress, 3D cursor tilt, live message stream & What/Why/When ticker
│   ├── team.js                     # Team discipline filter & charter tilt
│   └── main.js                     # Landing & Workspace controller
└── README.md
```

## How to Run Locally
- **Recommended (Full AI + Database + Static Frontend):** From `../backend`, run `npm start` and open `http://127.0.0.1:8787`.
- **Static-only (Mode 1 Local JS):** Serve `BriefReady/` with `py -m http.server 5500` or open `index.html` directly.

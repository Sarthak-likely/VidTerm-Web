# VidTerm Web — Code Map

A quick orientation to the `web-app/` tree. Everything under `src/` is the
browser app; `supabase/` holds the backend (Edge Function + storage migrations).

## Top-level

```
web-app/
├── index.html          single-page shell (loads src/main.js)
├── vite.config.js      Vite config
├── package.json        scripts: dev / build / preview
├── .env / .env.example Supabase URL + anon key
├── public/             static files served as-is (_headers)
├── supabase/           backend: Edge Function + SQL migrations
├── docs/               this guide
└── src/                the application
```

## `src/` layout

```
src/
├── main.js              entry point — auth state → renders landing / auth / app
├── styles/
│   └── style.css        all themes + the terminal/editor/landing UI
├── render/
│   └── renderer.js      canvas renderer: draws frames, encodes WebM video
├── lib/
│   ├── film/            the .film language & content
│   │   ├── filmParser.js   .film text → raw spec
│   │   ├── validation.js   spec → normalized plan + errors/warnings
│   │   ├── languageServer.js  custom .film language server (tokenizer + diagnostics)
│   │   ├── demoFilm.js     the landing-page hero demo storyboard
│   │   ├── templates.js    the "New" gallery templates
│   │   └── lessons.js      the guided tutorial lessons
│   ├── ai/              AI agent plumbing
│   │   ├── agentClient.js  talks to the Supabase agent Edge Function
│   │   └── aiConfig.js     provider/API-key preferences (localStorage)
│   └── data/            persistence & platform
│       ├── supabaseClient.js  Supabase client + bucket constant
│       ├── storage.js         list/save/load/delete storyboards
│       └── settings.js        editor prefs + themes (localStorage)
└── ui/
    ├── actions.js        action/menu/F-key registry (shared by app + palette)
    ├── screens/          full-screen views
    │   ├── landing.js    marketing landing page
    │   ├── auth.js       sign-in / sign-up / guest
    │   └── app.js        the editor screen (files, code, outline, timeline)
    ├── panels/           persistent side/docked surfaces
    │   └── agentPanel.js AI agent chat panel
    ├── editor/           editor internals
    │   └── syntaxLayer.js transparent highlight underlay behind the <textarea>
    └── modals/           overlays/dialogs
        ├── preview.js            live preview + render to video
        ├── helpModal.js          keyboard reference / .film guide / about
        ├── settingsDialog.js     canvas, FPS, theme, UI toggles
        ├── tutorialModal.js      7 guided lessons
        ├── templatesModal.js     "New" template picker
        ├── aiConfigDialog.js     providers & API keys
        └── commandPalette.js     Ctrl+P action palette
```

## Data flow

1. `main.js` resolves the Supabase session → mounts `ui/screens/landing.js`,
   `ui/screens/auth.js`, or `ui/screens/app.js`.
2. The editor (`app.js`) reads the `.film` source and calls
   `lib/film/filmParser.js` → `lib/film/validation.js` → a normalized plan.
3. The plan drives the sidebar outline, the timeline strip, and the preview
   (`ui/modals/preview.js`), which uses `render/renderer.js` to draw/encode.
4. Saving/deleting go through `lib/data/storage.js` → Supabase. AI requests go
   through `lib/ai/agentClient.js` → the `supabase/functions/agent` edge
   function.

Syntax highlighting is a separate, parallel path: `ui/screens/app.js` feeds the
current source to `lib/film/languageServer.js` (a custom in-browser language
server that tokenizes the `.film` grammar and reuses the parser/validator for
diagnostics); `ui/editor/syntaxLayer.js` renders those tokens into a transparent
underlay behind the `<textarea>` and keeps it scroll-synced. Toggling **View →
Syntax colours** (the `syntax` pref) enables/disables the layer.

## Conventions

- **lib/** has no DOM knowledge — pure logic. **ui/** owns the DOM.
- `render/` is the only place that touches `document` for canvas/recording.
- Shared action/keyboard definitions live in `ui/actions.js` so the editor and
  the command palette stay in sync.

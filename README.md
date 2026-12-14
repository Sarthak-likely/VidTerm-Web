# VidTerm — Web App

A browser-native port of the VidTerm terminal editor. Write `.film` storyboards,
validate them live, see a scene outline, and render the storyboard to video —
all in the browser, backed by **Supabase** for authentication and file storage.

This is a Vite (vanilla JS) app. The rendering engine is a JS port of the
Vidterminal `.film` grammar/validation plus a **canvas renderer** that encodes
frames to a WebM video via `MediaRecorder` (the WebCodecs/MediaRecorder backend).

## Getting started

```sh
cd web-app
npm install

# configure Supabase (see below)
cp .env.example .env
# edit .env → paste your real anon key

npm run dev
```

Open the printed URL (default `http://localhost:5173`).

## Supabase setup (project `<YOUR_SUPABASE_PROJECT_REF>`)

This project is linked to the Supabase project and the backend is provisioned via
the Supabase CLI (`supabase/` workspace). The following are already applied:

- **`.env`** → `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` are filled with
  the real project URL and anon key.
- **Migration `20261214000001_storyboard_storage.sql`** → created the public
  `storyboards` bucket (100 MB/file) and RLS policies so each authenticated user
  can only read/write their own `<user-uuid>/...` folder.
- **Migration `20261214000002_bucket_read_policy.sql`** → lets authenticated /
  anon roles see public bucket metadata (needed for storage listing).

To (re)apply migrations later:

```sh
cd web-app
supabase db push --remote=<YOUR_SUPABASE_PROJECT_REF> --yes
```

### Required dashboard toggles

These live in the Supabase dashboard (**Authentication → Providers**) and cannot
be set via the CLI. **All three affect the app:**

1. **Email** — enabled by default. If you want account creation to work
   immediately (no confirmation-link click), turn **off** *Confirm email*.
   Otherwise new users must click the confirmation link we send before they can
   sign in. Note: the email must actually be deliverable (SPF/DKIM) or it may
   land in spam.
2. **GitHub** — currently **off**, which is why the GitHub button fails with
   *"provider is not enabled"*. To enable:
   - Create an OAuth app at https://github.com/settings/developers.
   - Homepage URL: `http://localhost:5173` (or your deployed origin).
   - Authorization callback URL: `https://<YOUR_SUPABASE_PROJECT_REF>.supabase.co/auth/v1/callback`.
   - Paste the `Client ID` and `Client Secret` into Supabase → GitHub.
   - Add your origin to the GitHub redirect whitelist in Supabase too.
3. **Anonymous** — currently **off**, which is why the guest button fails.
   Turn **on** *Anonymous Sign-Ins* to enable guest mode. Guests get an
   anonymous session (their files save under an anonymous user id in storage);
   they are prompted to create an account / sign in when they want to keep the
   data on a real account.

No manual storage setup is needed — the bucket already exists and its RLS
policies already cover authenticated *and* anonymous users.

## Terminal UI, menus & tutorials

The web app is styled like the terminal VidTerm:

- **Menubar** — File, Edit, Go, View, Insert, Video, AI, Help (mirrors the desktop menus).
- **Command palette** — `Ctrl+P` searches and runs every action.
- **F-key bar** — F1–F12 soft keys (Help, Check, Next, Media, Render, Templates, Effects, Scenes, Log, Menu, Agent, Settings).
- **Timeline strip** — clickable colour strip of scenes.
- **Status bar** — validation messages + cursor position + `Ln/Col`.
- **Editing** — undo/redo, cut/copy/paste, duplicate line, toggle comment, indent/outdent, move line, find/next/prev, replace (replace-all), go-to-line, scene navigation.
- **Tutorials** — Help → Tutorial (or F6 → Tutorial) opens the same 7 guided lessons as the desktop, each loading a working example into the editor.
- **Help** — F1 keyboard/mouse reference, `.film` language guide, and About (with the ASCII logo).
- **Settings (F12)** — canvas size, FPS, theme, and UI toggles.

**Themes:** Midnight (default), Daylight, Nebula, Ember — switch via View → Next theme or Settings. Settings and editor prefs persist in localStorage.

## AI agent

The app has an **AI agent** panel (top bar → *Agent*) that can generate, fix,
explain and improve storyboards. It's a Supabase Edge Function
(`supabase/functions/agent`) that proxies to any **OpenAI-compatible**
chat-completions endpoint, so your model API key never touches the browser.

### Setup (one time)

```sh
cd web-app
supabase login                      # if not already logged in
supabase secrets set \
  AI_BASE_URL=https://api.openai.com/v1 \
  AI_API_KEY=sk-YOUR_KEY \
  AI_MODEL=gpt-4o-mini
supabase functions deploy agent
```

- `AI_BASE_URL` — any OpenAI-compatible base URL, e.g. `https://api.openai.com/v1`
  (default), `https://api.groq.com/openai/v1`, `https://openrouter.ai/api/v1`,
  or a local `http://localhost:11434/v1` (Ollama dev).
- `AI_MODEL` — model id, e.g. `gpt-4o-mini`, `llama-3.3-70b-versatile`, `deepseek-chat`.
- Optional `AI_SYSTEM_PROMPT` overrides the built-in system prompt.
- Local testing: `supabase functions serve` works against the same secrets.

### Per-user providers (no opencode.json)

The **AI → Providers & API keys…** menu manages providers *in the browser*
(localStorage) — the app deliberately does **not** read `opencode.json`.
Each provider stores a name, base URL, API key and model list. When you send a
request, the browser sends that provider's config to the edge function, which
calls the endpoint for you. The edge function validates the URL (https + public
host only) to prevent SSRF abuse, and requires a key when overriding the server
config.

Because keys live in the user's own browser storage, guests/users bring their own
key, or fall back to the server-side env config if they set none. This keeps your
env key private — but note that any guest with a key can spend on their own key,
not yours.

The function requires a valid session (`verify_jwt = true` in `config.jsonc`), so
both logged-in **and** guest users can use it.

### Templates

The **New** button opens a gallery of ready-to-edit `.film` templates (intros,
promos, explainers, teasers, end cards, …). They only use features the built-in
renderer supports, so they preview and render immediately — no media needed.
All template files live in `src/lib/film/templates.js` and pass the validator.

## How it maps to the terminal VidTerm

| Terminal VidTerm | Web app |
| --- | --- |
| `vidterm.c` + ncursespp UI | HTML/CSS/JS terminal-style layout (`src/ui/`) |
| `vidterminal.py` `.film` parser | `src/lib/film/filmParser.js` (port) |
| `validate()` | `src/lib/film/validation.js` (port, collects all errors) |
| FFmpeg render pipeline | `src/render/renderer.js` canvas renderer + `MediaRecorder` |

## Structure

For a full walkthrough see **[docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)**. At
a glance:

```
src/
  main.js              entry / auth state routing
  styles/style.css     themes + terminal/editor/landing UI
  render/renderer.js   canvas renderer + MediaRecorder encoding
  lib/
    film/              .film language (parser, validation, demo, templates, lessons)
    ai/                agent client + provider config
    data/              Supabase client, storage, settings
  ui/
    actions.js         action/menu/F-key registry
    screens/           landing, auth, app (editor)
    panels/            agent chat panel
    modals/            preview, help, settings, tutorial, templates, AI config, palette
```

## Notes & limitations

- Rendering runs entirely in the browser; nothing leaves your machine except
  storyboard text saved to Supabase.
- Media (image/video) backgrounds and overlays render when the file is present
  in the project. Validation reports missing media as *warnings* (not errors)
  so text/gradient storyboards still render.
- Audio (music, sounds, TTS narration) is not synthesized in-browser yet; the
  scene model carries the data but playback is not decoded into the output.
- Video encoding uses `MediaRecorder` → WebM. An MP4/WebCodecs encoder can be
  slotted into `renderer.js#renderVideo` later.
- The effect subset currently implemented in the canvas renderer: `fade-in`,
  `fade-out`, `grayscale`, `sepia`, `negative`, `blur`, `brighten`, `darken`.
- Transitions: `cut`, `fade`, `dissolve`, `fade-black`, `fade-white` are
  crossfaded; other `TRANSITIONS` names fall back to a crossfade.
```

## Build

```sh
npm run build   # outputs to dist/
```

## Deployment (Netlify / Vercel)

This is a static Vite SPA — the production output is just `dist/`. Deployment
config is included for both hosts:

- **Netlify** → [`netlify.toml`](netlify.toml) (build command `npm run build`,
  publish dir `dist`, SPA fallback). The `public/_headers` file is served
  automatically.
- **Vercel** → [`vercel.json`](vercel.json) (framework `vite`, output `dist`,
  SPA rewrite, same security headers as the Netlify `_headers`).

### 1. Set environment variables

The `.env` file is gitignored. Your Supabase credentials must be set as
**build-time environment variables** on the hosting platform (not committed):

```
VITE_SUPABASE_URL=https://<YOUR_SUPABASE_PROJECT_REF>.supabase.co
VITE_SUPABASE_ANON_KEY=<your anon key>
```

Since these use the `VITE_` prefix they are baked into the bundle at build time,
so **change them and redeploy** whenever they change.

- Netlify: Site settings → **Environment variables** (or `netlify env:set`).
- Vercel: Project → **Settings → Environment Variables**.

### 2. Deploy

- **Netlify:** drag-and-drop the repo, or link it in the dashboard. The config
  in `netlify.toml` is picked up automatically.
- **Vercel:** import the Git repo; Vercel auto-detects Vite and reads
  `vercel.json`.

### 3. Post-deploy

- Update the **GitHub OAuth** homepage/callback URLs in Supabase to your deployed
  origin (e.g. `https://your-site.netlify.app`) — see *Supabase setup* above.
- The app's CSP in `_headers`/`vercel.json` only allows connections to your
  Supabase URL. If you use a custom Supabase domain or self-hosted storage,
  update `connect-src` accordingly.

⚠️ Always deploy via the hosting platform (which runs `npm run build` with your
env vars). Do **not** commit the `dist/` folder — it's gitignored and built
fresh on the server.

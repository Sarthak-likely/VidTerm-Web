// VidTerm AI agent — edge function.
//
// Proxies chat requests to any OpenAI-compatible `/chat/completions` endpoint so
// the model API key stays on the server (never in the browser). The endpoint,
// key, model and system prompt are configured via Supabase secrets:
//
//   supabase secrets set AI_BASE_URL=https://api.openai.com/v1 \
//     AI_API_KEY=sk-... AI_MODEL=gpt-4o-mini
//
// AI_BASE_URL defaults to OpenAI. AI_MODEL defaults to gpt-4o-mini.
// AI_SYSTEM_PROMPT can override the built-in system prompt.
//
// The front end sends `{ messages, storyboard }`. The assistant reply is plain
// text; when it proposes a storyboard it wraps it in a ```film fenced block
// which the client parses and offers to apply.

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const DEFAULT_SYSTEM = `You are VidTerm's AI assistant, embedded in the VidTerm browser app.
VidTerm author's short, text-based storyboards in the ".film" language and renders them to video.

The user's CURRENT storyboard is below, between <storyboard> tags:
<storyboard>
{{STORYBOARD}}
</storyboard>

The .film language (subset):
- canvas WIDTHxHEIGHT            # project size, e.g. 1280x720 or 1920x1080
- fps NUMBER                      # frames per second, e.g. 30
- scene "Title" DURATION         # starts a scene; DURATION like 3s or 1500ms
  duration SECONDS                # scene duration if not set inline
  gradient FROM TO                # vertical gradient background (#rrggbb colors)
  bg #COLOR                      # solid background
  image PATH                      # image background
  video PATH [in=T out=T speed=N] # video background
  text "..." [size=N color=#HEX x=0.5 y=0.5 bold=true box=#HEX start=S end=E]
  effect NAME [PARAM=VALUE]       # fade-in, fade-out, grayscale, sepia, negative, blur, brighten, darken
  transition NAME [DURATION]      # cut, fade, dissolve, fade-black, fade-white, wipe-left, slide-right, ...
  say "narrated text"             # narration (video narration synthesis is optional)
  caption START END "text"        # a timed caption

Rules:
- Coordinates are 0..1 fractions of the canvas; the default text position is centered.
- Prefer clean, readable layouts: keep text centred, one or two lines.
- Match the existing canvas/fps/colors of the user's storyboard unless asked to change them.
- Use only features listed above. Fill the whole timeline (no empty time).

WHEN TO EMIT .film:
- If the user asks you to GENERATE, EDIT, FIX or IMPROVE a storyboard, return a complete,
  valid .film document in a fenced code block tagged with "film" (i.e. triple backticks
  followed by "film" on the same line). Put a short explanation before the block and keep the
  explanation brief.
- If the user only asked a question, answer conversationally and DO NOT emit a film block.
- Never emit more than one film block per reply, and always output the full document.`;

function json(obj: unknown, status = 200): Response {
  return new Response(JSON.stringify(obj), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'method_not_allowed' }, 405);
  }

  let body: {
    messages?: { role: string; content: string }[];
    storyboard?: string;
    provider?: { baseUrl?: string; apiKey?: string; model?: string };
  };
  try {
    body = await req.json();
  } catch {
    return json({ error: 'bad_request', message: 'Expected a JSON body.' }, 400);
  }

  const messages = Array.isArray(body?.messages) ? body.messages : [];
  const storyboard = typeof body?.storyboard === 'string' ? body.storyboard : '';

  // ---- choose provider: request override (validated) or server-side env ----
  const reqProvider = body?.provider;
  const envBaseUrl = (Deno.env.get('AI_BASE_URL') || 'https://api.openai.com/v1').replace(/\/+$/, '');
  const envKey = Deno.env.get('AI_API_KEY') || '';
  const envModel = Deno.env.get('AI_MODEL') || 'gpt-4o-mini';

  let baseUrl = envBaseUrl;
  let apiKey = envKey;
  let model = envModel;

  if (reqProvider && (reqProvider.baseUrl || reqProvider.apiKey || reqProvider.model)) {
    if (typeof reqProvider.baseUrl !== 'string' || !isAllowedBaseUrl(reqProvider.baseUrl)) {
      return json({ error: 'bad_provider', message: 'Provider base URL must be https and reachable from the public internet.' }, 400);
    }
    if (typeof reqProvider.apiKey !== 'string' || !reqProvider.apiKey.trim()) {
      return json({ error: 'bad_provider', message: 'A provider API key is required when overriding the server config.' }, 400);
    }
    baseUrl = reqProvider.baseUrl.replace(/\/+$/, '');
    apiKey = reqProvider.apiKey.trim();
    if (typeof reqProvider.model === 'string' && reqProvider.model) model = reqProvider.model;
  }

  if (!apiKey) {
    return json(
      { error: 'not_configured', message: 'AI is not configured yet. Set AI_API_KEY (and optionally AI_BASE_URL, AI_MODEL) with `supabase secrets set`, or add a provider in AI → Providers.' },
      503,
    );
  }

  // ---- abuse / cost guards ----
  const MAX_MESSAGES = 20;
  const MAX_MESSAGE_LEN = 4000;
  const MAX_STORYBOARD = 200_000;
  if (messages.length > MAX_MESSAGES) {
    return json({ error: 'too_many_messages', message: 'Too many messages in the conversation.' }, 400);
  }
  for (const m of messages) {
    if (typeof m?.content !== 'string') {
      return json({ error: 'bad_message' }, 400);
    }
    if (m.content.length > MAX_MESSAGE_LEN) {
      return json({ error: 'message_too_long', message: 'A message is too long.' }, 400);
    }
  }
  if (storyboard.length > MAX_STORYBOARD) {
    return json({ error: 'storyboard_too_large', message: 'Storyboard is too large to send to the model.' }, 400);
  }
  const systemPrompt = Deno.env.get('AI_SYSTEM_PROMPT') || DEFAULT_SYSTEM;

  const payload = {
    model,
    messages: [
      { role: 'system', content: systemPrompt.replace('{{STORYBOARD}}', storyboard) },
      ...messages.map((m) => ({ role: m.role, content: m.content })),
    ],
    temperature: 0.7,
  };

  let upstream: Response;
  try {
    upstream = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify(payload),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return json({ error: 'upstream_unreachable', message }, 502);
  }

  const text = await upstream.text();
  if (!upstream.ok) {
    // Do not leak upstream internal error bodies to the client.
    return json({ error: 'upstream', status: upstream.status, message: 'The AI provider returned an error.' }, 502);
  }

  let data: { choices?: { message?: { content?: string } }[] };
  try {
    data = JSON.parse(text);
  } catch {
    return json({ error: 'bad_upstream' }, 502);
  }

  const reply = data.choices?.[0]?.message?.content ?? '';
  return json({ reply });
});

/**
 * Only allow public HTTPS endpoints for overridden providers. This stops the
 * edge function from being used to probe internal/private network addresses
 * (SSRF) — callers may only point it at reachable, public LLM APIs.
 */
function isAllowedBaseUrl(value: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'https:') return false;
  const host = parsed.hostname.toLowerCase();
  if (!host) return false;
  if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.localhost')) {
    return false;
  }
  // IPv4 private / link-local / loopback ranges
  const ipv4 = /^(\d+)\.(\d+)\.(\d+)\.(\d+)$/.exec(host);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 10 || a === 127) return false;
    if (a === 169 && b === 254) return false;
    if (a === 192 && b === 168) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
  }
  if (host === '::1' || host === '0:0:0:0:0:0:0:1') return false;
  return true;
}

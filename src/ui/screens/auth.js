import { supabase, isSupabasePlaceholder } from '../../lib/data/supabaseClient.js';

/**
 * Build the auth screen (sign-in / sign-up / GitHub / guest). Returns root element.
 *
 * Guest mode uses Supabase anonymous sign-in. It's gated on the "Anonymous"
 * provider being enabled in the Supabase dashboard; we surface a clear message
 * otherwise.
 */
export function authScreen() {
  const el = document.createElement('div');
  el.className = 'auth-wrap';

  const placeholder = isSupabasePlaceholder();

  el.innerHTML = `
    <div class="auth-card">
      <div class="auth-brand">
        <span class="brand-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
        <span class="brand-name">VidTerm</span>
      </div>
      <h1 class="auth-title">Write storyboards.<br/><span class="grad-text">Watch them render.</span></h1>
      <p class="auth-sub">The terminal editor for <code>.film</code> storyboards, now in your browser.</p>

      ${placeholder ? `<div class="auth-banner">⚠️ Supabase isn't configured yet — copy <code>.env.example</code> to <code>.env</code> and paste your anon key.</div>` : ''}

      <form class="auth-form" id="authForm">
        <label class="field">
          <span>Email</span>
          <input type="email" name="email" autocomplete="email" placeholder="you@example.com" required />
        </label>
        <label class="field">
          <span>Password</span>
          <input type="password" name="password" autocomplete="current-password" placeholder="••••••••" minlength="6" required />
        </label>
        <div class="auth-row">
          <button type="submit" class="btn btn-primary" data-mode="signin">Sign in</button>
          <button type="button" class="btn btn-secondary" data-mode="signup">Create account</button>
        </div>
        <p class="auth-error" id="authError"></p>
      </form>

      <div class="divider"><span>or</span></div>

      <button class="btn btn-github" id="githubBtn">
        <svg viewBox="0 0 16 16" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>
        Continue with GitHub
      </button>

      <div class="auth-guest">
        <button class="btn btn-guest" id="guestBtn">Continue as guest</button>
        <p class="auth-guest-note">Guests can edit and render. Sign in to save to your account.</p>
      </div>
    </div>
  `;

  const form = el.querySelector('#authForm');
  const errEl = el.querySelector('#authError');
  const setError = (msg) => { errEl.textContent = msg || ''; };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    setError('');
    const email = form.email.value.trim();
    const password = form.password.value;
    const mode = e.submitter?.dataset.mode;

    if (mode === 'signup') {
      const btn = form.querySelector('[data-mode="signup"]');
      btn.disabled = true;
      const { data, error } = await supabase.auth.signUp({ email, password });
      btn.disabled = false;
      if (error) {
        setError(error.message);
      } else if (data.session) {
        // Autoconfirm is on → we're now signed in; the session listener re-renders.
      } else {
        // Confirmation email required.
        errEl.classList.add('ok');
        setError('Check your inbox — we sent a confirmation link to ' + email + '.');
      }
    } else {
      const btn = form.querySelector('[data-mode="signin"]');
      btn.disabled = true;
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      btn.disabled = false;
      if (error) setError(error.message);
    }
  });

  el.querySelector('#githubBtn').addEventListener('click', async () => {
    const btn = el.querySelector('#githubBtn');
    btn.disabled = true;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: window.location.origin },
    });
    btn.disabled = false;
    if (error) {
      const msg = /not enabled|unsupported provider/i.test(error.message)
        ? 'GitHub sign-in isn\'t enabled yet. Turn on the GitHub provider in Supabase → Authentication → Providers.'
        : error.message;
      setError(msg);
    }
  });

  el.querySelector('#guestBtn').addEventListener('click', async () => {
    const btn = el.querySelector('#guestBtn');
    btn.disabled = true;
    const { error } = await supabase.auth.signInAnonymously();
    btn.disabled = false;
    if (error) {
      const msg = /anonymous|disabled/i.test(error.message)
        ? 'Guest mode isn\'t enabled yet. Enable the Anonymous provider in Supabase → Authentication → Providers, then refresh.'
        : error.message;
      setError(msg);
    }
  });

  return el;
}

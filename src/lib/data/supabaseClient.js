import { createClient } from '@supabase/supabase-js';

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

const placeholder = anonKey === 'your-anon-key-here' || !anonKey;

if (!url) {
  throw new Error('Missing VITE_SUPABASE_URL. Copy .env.example to .env and fill in your project URL.');
}

export const SUPABASE_BUCKET = 'storyboards';

export const supabase = createClient(url, anonKey || 'placeholder-key', {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
  },
});

/**
 * True until the real anon key is configured in .env.
 */
export function isSupabasePlaceholder() {
  return placeholder;
}

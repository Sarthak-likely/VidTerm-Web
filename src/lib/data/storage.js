import { supabase, SUPABASE_BUCKET, isSupabasePlaceholder } from './supabaseClient.js';

const FILM_EXT = '.film';

/**
 * Resolve the `storyboards` bucket, creating it if the role permits.
 * Returns true when ready, false when the project isn't configured yet.
 *
 * Note: the bucket is provisioned via SQL (see supabase/migrations). In that
 * case `anon` may not be able to read bucket metadata, so we treat a
 * metadata-read denial as "already provisioned" rather than a failure, and
 * only report a problem if a create attempt fails for a non-duplicate reason.
 */
export async function ensureBucket() {
  if (isSupabasePlaceholder()) return false;
  const { error } = await supabase.storage.getBucket(SUPABASE_BUCKET);
  if (!error) return true;
  const { error: createErr } = await supabase.storage.createBucket(SUPABASE_BUCKET, { public: true });
  if (!createErr) return true;
  // Duplicate = the bucket already exists; that's fine.
  return /already exists|duplicate/i.test(createErr.message || '');
}

function userPrefix(userId) {
  return `${userId}`;
}

/**
 * Sanitize a user-supplied filename before it becomes a storage path.
 * - Strips path separators and control characters (prevents traversal).
 * - Strips leading dots (prevents ".." / hidden-file escapes).
 * - Caps length and guarantees the .film extension.
 */
function sanitizeFilename(raw) {
  let n = String(raw || '')
    .replace(/[\\/\u0000-\u001F\u007F]/g, '') // no slash/backslash/control chars
    .replace(/^\.+/, '');                     // no leading dots
  n = n.trim().slice(0, 120);
  if (!n) n = 'untitled';
  if (!n.toLowerCase().endsWith(FILM_EXT)) n += FILM_EXT;
  return n;
}

/**
 * List the user's .film storyboards. Returns an array of {name, path, id}.
 */
export async function listUserFilms(userId) {
  const prefix = userPrefix(userId);
  const { data, error } = await supabase.storage.from(SUPABASE_BUCKET).list(prefix, { limit: 200 });
  if (error) throw error;
  return (data || [])
    .filter((f) => !f.id || f.name.endsWith(FILM_EXT))
    .map((f) => {
      const path = `${prefix}/${f.name}`;
      return { name: f.name, path, id: f.id };
    });
}

/**
 * Save storyboard text. If `overwrite` is false and a file with the same name
 * exists, appends a numeric suffix.
 */
export async function saveFilm(userId, name, text, { overwrite = true } = {}) {
  const folder = userPrefix(userId);
  name = sanitizeFilename(name);
  let path = `${folder}/${name}`;
  if (!overwrite) {
    const existing = await listUserFilms(userId);
    const names = new Set(existing.map((f) => f.name));
    if (names.has(name)) {
      const dot = name.lastIndexOf('.');
      const stem = name.slice(0, dot);
      let n = 2;
      while (names.has(`${stem}-${n}${FILM_EXT}`)) n++;
      path = `${folder}/${stem}-${n}${FILM_EXT}`;
    }
  }
  const { error } = await supabase.storage.from(SUPABASE_BUCKET).upload(path, text, {
    contentType: 'text/plain',
    upsert: overwrite,
  });
  if (error) throw error;
  return path;
}

export async function loadFilm(path) {
  const { data, error } = await supabase.storage.from(SUPABASE_BUCKET).download(path);
  if (error) throw error;
  return await data.text();
}

export async function removeFilm(path) {
  const { error } = await supabase.storage.from(SUPABASE_BUCKET).remove([path]);
  if (error) throw error;
}

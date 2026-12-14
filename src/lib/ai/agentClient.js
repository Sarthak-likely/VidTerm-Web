import { supabase } from '../data/supabaseClient.js';

/**
 * Call the `agent` edge function.
 * @param {object} opts
 * @param {Array<{role:string, content:string}>} opts.messages
 * @param {string} opts.storyboard  current .film text
 * @param {{baseUrl:string, apiKey:string, model:string}|null} [opts.provider]
 *        provider override (base URL + key + model). When null the edge
 *        function uses its server-side env config.
 * @returns {Promise<{reply: string}>}
 */
export async function askAgent({ messages, storyboard, provider = null }) {
  const body = { messages, storyboard };
  if (provider && provider.baseUrl) body.provider = provider;

  const { data, error } = await supabase.functions.invoke('agent', { body });
  if (error) {
    const ctx = error.context ?? {};
    const status = ctx.status;
    if (status === 503 || data?.error === 'not_configured') throw new AgentNotConfiguredError();
    if (status === 401 || status === 403) throw new Error('Sign in to use the AI agent.');
    if (data?.error === 'bad_provider') throw new Error('That provider URL is not allowed (https and non-local only).');
    throw new Error(`AI agent error (${status || 'network'}).`);
  }
  if (!data || typeof data.reply !== 'string') throw new Error('AI agent returned an unexpected response.');
  return data;
}

export function extractFilmBlocks(reply) {
  const blocks = [];
  const re = /```(?:film|\.film)?\s*\n([\s\S]*?)```/g;
  let m;
  while ((m = re.exec(reply))) blocks.push(m[1].trim());
  return blocks;
}

export class AgentNotConfiguredError extends Error {
  constructor() {
    super('AI is not configured yet.');
    this.name = 'AgentNotConfiguredError';
  }
}

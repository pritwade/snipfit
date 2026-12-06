// Rewrite bullets with the AI built into Chrome (Gemini Nano, the Prompt API).
// It runs on the user's computer: Chrome downloads the model once, and nothing is sent anywhere.
// Other browsers, phones and computers that can't run it get 'unsupported'.

import { SKILLS } from './skills';
import { countPhrase, norm } from './match';

interface LMSession {
  prompt(input: string, options?: { responseConstraint?: object; signal?: AbortSignal }): Promise<string>;
  destroy(): void;
}
interface LMStatic {
  availability(options?: object): Promise<string>;
  create(options?: object): Promise<LMSession>;
}
declare global {
  interface Window { LanguageModel?: LMStatic }
}

export type AIStatus = 'checking' | 'unsupported' | 'unavailable' | 'downloadable' | 'downloading' | 'available';

const LANGS = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

export async function aiStatus(): Promise<AIStatus> {
  const LM = typeof window !== 'undefined' ? window.LanguageModel : undefined;
  if (!LM) return 'unsupported';
  try {
    const a = await LM.availability(LANGS);
    if (a === 'available' || a === 'downloadable' || a === 'downloading' || a === 'unavailable') return a;
    return a === 'readily' ? 'available' : a === 'after-download' ? 'downloadable' : 'unavailable';
  } catch {
    return 'unavailable';
  }
}

const SYSTEM = `You rewrite one resume bullet point so it fits a job posting better.
Rules:
- Keep every fact, number, tool, and result from the original bullet.
- Never add a tool, skill, number, employer, team size or achievement that the original does not state.
- You may reword the same work using the job posting's words, but only where they truthfully describe what the original says.
- Start with a strong past-tense action verb. No "I", "my", or "responsible for".
- One sentence, at most 35 words. Plain text, no bullet symbol.
- If the bullet already fits, return it with only small wording changes.`;

// Must be called from a click: Chrome only downloads the model after a user action.
export async function createSession(onProgress?: (fraction: number) => void, signal?: AbortSignal): Promise<LMSession> {
  const LM = window.LanguageModel;
  if (!LM) throw new Error('This browser has no built-in AI.');
  return LM.create({
    ...LANGS,
    signal,
    initialPrompts: [{ role: 'system', content: SYSTEM }],
    monitor(m: EventTarget) {
      m.addEventListener('downloadprogress', (e: Event) => onProgress?.((e as ProgressEvent).loaded));
    },
  });
}

const SCHEMA = { type: 'object', properties: { rewrite: { type: 'string' } }, required: ['rewrite'] };

export async function rewriteBullet(
  session: LMSession,
  bullet: string,
  job: { title: string; keywords: string[] },
  signal?: AbortSignal,
): Promise<string> {
  const prompt = `Job: ${job.title || 'see keywords'}
Words the posting uses: ${job.keywords.slice(0, 25).join(', ') || 'none'}

Original bullet:
${bullet}

Return JSON: {"rewrite": "..."}`;
  const raw = await session.prompt(prompt, { responseConstraint: SCHEMA, signal });
  let text = '';
  try { text = String(JSON.parse(raw).rewrite ?? ''); } catch { text = raw; }
  return text.replace(/^\s*[•\-*–·▪●◦]\s*/, '').replace(/\s+/g, ' ').trim();
}

// ---------- Checks on what the AI wrote ----------

const TOOLS = SKILLS.filter(s => s.group === 'Tools & tech' || s.group === 'Certifications');
const numbers = (s: string) => (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map(n => n.replace(',', ''));

function toolsIn(text: string): Set<string> {
  const n = norm(text);
  const found = new Set<string>();
  for (const t of TOOLS) {
    const hit = t.aliases.some(a => !(t.caseSensitive && a === t.name.toLowerCase()) && countPhrase(n, a) > 0)
      || (t.caseSensitive ?? []).some(w => new RegExp(`(?<![A-Za-z0-9])${w}(?![A-Za-z0-9])`).test(text));
    if (hit) found.add(t.name);
  }
  return found;
}

// Why a rewrite can't be offered, or null when it is fine.
// It must not invent numbers or tools, drop numbers, or come back empty or unchanged.
export function checkRewrite(original: string, rewrite: string): string | null {
  if (!rewrite || rewrite.length < 15) return 'empty';
  if (norm(rewrite) === norm(original)) return 'same';
  const before = numbers(original), after = numbers(rewrite);
  if (after.some(n => !before.includes(n))) return 'added a number';
  if (before.some(n => !after.includes(n))) return 'dropped a number';
  const toolsBefore = toolsIn(original);
  for (const t of toolsIn(rewrite)) if (!toolsBefore.has(t)) return `added ${t}`;
  for (const t of toolsBefore) if (!toolsIn(rewrite).has(t)) return `dropped ${t}`;
  if (rewrite.split(/\s+/).length > 45) return 'too long';
  return null;
}

// ATS format checks: what an applicant tracking system needs to read a resume well, and what recruiters
// filter on. Plain rules on the text, run on the user's device.

import { KNOWN_HEADINGS, isHeading } from './resumeModel';
import { norm, withoutSkillsSection, type Term } from './match';
import { guessJobTitle } from './tailor';
import { stripLinks } from './links';

export type CheckStatus = 'pass' | 'warn' | 'fail';
export interface AtsCheck { id: string; label: string; status: CheckStatus; detail: string }

const BULLET = /^\s*([•\-*–·▪●◦➢►✓]|\d+[.)])\s+/;
const MONTH = /\b(jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\.?\s+(19|20)\d{2}\b|\b(0?[1-9]|1[0-2])\/(19|20)\d{2}\b/i;
const YEAR = /\b(19|20)\d{2}\b/;

// ---------- Job title ----------

const SENIORITY = /\b(senior|junior|sr|jr|lead|principal|staff|associate|intern|entry level|entry-level|i{1,3}|iv|[1-4])\b\.?/gi;

export interface TitleCheck { title: string; status: CheckStatus; detail: string }

export function titleCheck(resume: string, jd: string): TitleCheck | null {
  const title = guessJobTitle(jd).replace(/\(.*?\)/g, '').trim();
  if (!title || title === 'Untitled job') return null;
  const core = title.replace(SENIORITY, ' ').replace(/[-–,/]+/g, ' ').replace(/\s+/g, ' ').trim();
  const text = ` ${norm(stripLinks(resume))} `;
  const has = (s: string) => !!norm(s) && text.includes(` ${norm(s)} `);
  if (has(title) || (core && has(core))) {
    return { title, status: 'pass', detail: `Your resume includes the job title "${core || title}". Recruiters often search by title.` };
  }
  const words = (core || title).split(/\s+/);
  const role = words[words.length - 1];
  if (words.length > 1 && has(role)) {
    return { title, status: 'warn', detail: `The posting's title is "${title}". Your resume has "${role}" but not the full title. If it's true, use the exact title in your summary or headline.` };
  }
  return { title, status: 'fail', detail: `The job title "${title}" isn't in your resume. If it fits your experience, put it in your headline or summary.` };
}

// ---------- Education ----------

const LEVELS: [number, string, RegExp][] = [
  [5, 'a PhD', /\b(ph\.?\s?d|doctorate|doctoral)\b/i],
  [4, "a master's degree", /\b(master'?s?|mba|m\.?sc|m\.?eng|m\.a\.|m\.s\.)\b/i],
  [3, "a bachelor's degree", /\b(bachelor'?s?|undergraduate degree|b\.?sc|b\.?com|bba|bca|b\.?eng|b\.?tech|b\.a\.|b\.s\.|university degree|post-?secondary degree)\b/i],
  [2, 'a college diploma', /\b(diploma|associate'?s? degree|college|graduate certificate|post-?graduate certificate|post-?secondary)\b/i],
  [1, 'a high school diploma', /\b(high school|secondary school|ged|osdd)\b/i],
];

export interface EducationCheck { asked: string; status: CheckStatus; detail: string }

function levelIn(text: string, from = 0): { level: number; name: string } | null {
  for (const [level, name, re] of LEVELS) if (level >= from && re.test(text)) return { level, name };
  return null;
}

export function educationCheck(resume: string, jdKept: string): EducationCheck | null {
  // Lines of the posting that ask for schooling.
  const asks = jdKept.split('\n').filter(l => /\b(degree|diploma|bachelor|master|phd|ph\.d|doctorate|mba|graduate|education|high school)\b/i.test(l) && !/\b(we offer|tuition|reimburse)\b/i.test(l));
  if (!asks.length) return null;
  // The lowest level the posting accepts ("Bachelor's or college diploma" → diploma).
  let asked: { level: number; name: string } | null = null;
  for (const l of asks) {
    for (const [level, name, re] of LEVELS) if (re.test(l) && (!asked || level < asked.level)) asked = { level, name };
  }
  if (!asked) return null;
  const equivalent = asks.some(l => /\bor equivalent\b|\bequivalent (work )?experience\b|\bor related experience\b/i.test(l));
  const has = levelIn(resume);
  if (has && has.level >= asked.level) return { asked: asked.name, status: 'pass', detail: `The posting asks for ${asked.name}; your resume shows ${has.name}.` };
  if (equivalent) return { asked: asked.name, status: 'warn', detail: `The posting asks for ${asked.name} or equivalent experience. Make your experience easy to see, and list any schooling you have.` };
  return { asked: asked.name, status: 'fail', detail: `The posting asks for ${asked.name}, which your resume doesn't show. If you have it, add an Education section with the degree name.` };
}

// ---------- Format and content ----------

export function formatChecks(resumeText: string, matched: Term[] = []): AtsCheck[] {
  const resume = stripLinks(resumeText);
  const lines = resume.split('\n');
  const nonEmpty = lines.map(l => l.trim()).filter(Boolean);
  const checks: AtsCheck[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string) => checks.push({ id, label, status, detail });

  // Contact details
  const email = /[\w.+-]+@[\w-]+\.[\w.-]+/.test(resumeText);
  add('email', 'Email address', email ? 'pass' : 'fail', email ? 'Found.' : 'Add your email near the top. Without it, recruiters can’t reach you.');
  const phone = /(\+?\d{1,2}[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}\b/.test(resume);
  add('phone', 'Phone number', phone ? 'pass' : 'warn', phone ? 'Found.' : 'Add a phone number near the top.');
  const linkedin = /linkedin\.com|linkedin/i.test(resumeText);
  add('linkedin', 'LinkedIn', linkedin ? 'pass' : 'warn', linkedin ? 'Found.' : 'Add your LinkedIn profile link. Most recruiters check it.');
  const top = nonEmpty.slice(0, 5).join(' ');
  const location = /\b[A-Z][a-zA-Z.]+(?:\s[A-Z][a-zA-Z.]+)*,\s*(?:[A-Z]{2}|[A-Z][a-z]+)\b|\bremote\b/.test(top);
  add('location', 'Location', location ? 'pass' : 'warn', location ? 'Found.' : 'Add your city and province or state near the top (e.g. "Toronto, ON"). Some recruiters filter by location.');

  // Sections
  const nameLine = lines.findIndex(l => l.trim()); // the name at the top, often in capitals, is not a heading
  const headings = lines.filter((l, i) => i !== nameLine && isHeading(l)).map(h => h.trim().replace(/:$/, ''));
  const lower = headings.map(h => h.toLowerCase());
  const hasExp = lower.some(h => /experience|employment|work history/.test(h));
  const hasEdu = lower.some(h => /education/.test(h));
  const hasSkills = lower.some(h => /skill|competenc/.test(h)) || /^\s*(technical\s+|core\s+|key\s+)?skills\s*:/im.test(resume);
  const missing = [!hasExp && 'Experience', !hasEdu && 'Education', !hasSkills && 'Skills'].filter(Boolean) as string[];
  add('sections', 'Standard sections', !hasExp ? 'fail' : missing.length ? 'warn' : 'pass',
    missing.length ? `Add ${missing.join(' and ')} as section heading${missing.length > 1 ? 's' : ''} on ${missing.length > 1 ? 'their' : 'its'} own line. ATS systems look for these names.` : 'Experience, Education and Skills are all there.');
  const odd = headings.filter(h => !KNOWN_HEADINGS.includes(h.toLowerCase()));
  if (odd.length) add('headings', 'Section names', 'warn', `ATS systems may not recognise ${odd.map(h => `"${h}"`).join(', ')}. Standard names like "Experience" or "Projects" are safer.`);

  // Dates
  // Only job dates matter here; school years like "2019 – 2023" are fine as they are.
  const expLines: string[] = [];
  let inExp = false;
  for (const [i, l] of lines.entries()) {
    if (i !== nameLine && isHeading(l)) { inExp = /experience|employment|work history/i.test(l); continue; }
    if (inExp && l.trim()) expLines.push(l.trim());
  }
  const datedLines = (hasExp ? expLines : nonEmpty).filter(l => !BULLET.test(l) && YEAR.test(l));
  const withMonth = datedLines.filter(l => MONTH.test(l));
  if (hasExp && !datedLines.length) add('dates', 'Dates', 'fail', 'No dates found. Add start and end dates to each job, like "Jan 2023 – Present".');
  else if (datedLines.length && withMonth.length < datedLines.length) add('dates', 'Dates', 'warn', `${datedLines.length - withMonth.length} date line${datedLines.length - withMonth.length > 1 ? 's have' : ' has'} only a year. "Jan 2023 – Present" or "01/2023" reads best.`);
  else if (datedLines.length) add('dates', 'Dates', 'pass', 'Dates include months.');

  // Bullets: measurable results and length
  const body = withoutSkillsSection(resume).split('\n');
  const bullets = body.filter(l => BULLET.test(l)).map(l => l.replace(BULLET, '').trim());
  if (bullets.length) {
    const numbers = bullets.filter(b => /\d|%|\$/.test(b)).length;
    const goal = Math.min(5, Math.ceil(bullets.length / 2));
    add('numbers', 'Measurable results', numbers >= goal ? 'pass' : 'warn',
      `${numbers} of ${bullets.length} bullets have a number (%, $, time, count).${numbers >= goal ? '' : ` Aim for at least ${goal}: numbers make impact easy to see.`}`);
    const long = bullets.filter(b => b.split(/\s+/).length > 35).length;
    if (long) add('long-bullets', 'Bullet length', 'warn', `${long} bullet${long > 1 ? 's are' : ' is'} over 35 words. Shorter bullets are easier to skim.`);
  } else if (hasExp) {
    add('numbers', 'Bullet points', 'warn', 'No bullet points found. List what you did under each job as bullets starting with • or -.');
  }

  // Skills shown in bullets, not only listed
  const only = matched.filter(t => t.skillsOnly).map(t => t.name);
  if (only.length) add('skills-only', 'Skills backed by experience', 'warn', `${only.join(', ')} ${only.length > 1 ? 'are' : 'is'} only in your Skills list. Mention ${only.length > 1 ? 'them' : 'it'} in a bullet that shows how you used ${only.length > 1 ? 'them' : 'it'}.`);
  else if (matched.length) add('skills-only', 'Skills backed by experience', 'pass', 'The skills you match also appear in your experience.');

  // Length
  const words = resume.split(/\s+/).filter(Boolean).length;
  add('length', 'Length', words < 250 ? 'warn' : words > 1000 ? 'warn' : 'pass',
    words < 250 ? `${words} words. That's short: add detail to your experience.` : words > 1000 ? `${words} words. Over 1,000 words; aim for 1–2 pages.` : `${words} words.`);

  return checks;
}

// Pass = 1, warning = 0.5, fail = 0, as a percentage.
export function checksScore(checks: { status: CheckStatus }[]): number {
  if (!checks.length) return 100;
  const pts = checks.reduce((a, c) => a + (c.status === 'pass' ? 1 : c.status === 'warn' ? 0.5 : 0), 0);
  return Math.round((pts / checks.length) * 100);
}

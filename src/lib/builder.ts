// Resume builder: the form data for someone writing their first resume, and how it becomes
// resume text in the format the rest of Snipfit reads (editor, PDF, Word, matching).

import { linkMarkup, normalizeUrl } from './links';

export interface Job {
  id: string;
  title: string;
  company: string;
  location: string;
  start: string; // "2023-01" from a month input
  end: string;
  current: boolean;
  bullets: string; // one per line
}

export interface School {
  id: string;
  credential: string; // "Bachelor of Commerce", "Ontario Secondary School Diploma"
  field: string;
  school: string;
  location: string;
  start: string;
  end: string;
  current: boolean;
  details: string; // one per line: GPA, awards, relevant courses
}

export interface Project { id: string; name: string; link: string; bullets: string }

export interface BuilderData {
  name: string;
  email: string;
  phone: string;
  city: string;
  linkedin: string;
  website: string;
  summary: string;
  jobs: Job[];
  schools: School[];
  projects: Project[];
  volunteer: Job[];
  skills: string; // one line per group, e.g. "Tools: Excel, Canva"
  certifications: string; // one per line
}

let n = 0;
export const newId = () => `b${Date.now().toString(36)}${(n++).toString(36)}`;

export const emptyJob = (): Job => ({ id: newId(), title: '', company: '', location: '', start: '', end: '', current: false, bullets: '' });
export const emptySchool = (): School => ({ id: newId(), credential: '', field: '', school: '', location: '', start: '', end: '', current: false, details: '' });
export const emptyProject = (): Project => ({ id: newId(), name: '', link: '', bullets: '' });

export const emptyBuilder = (): BuilderData => ({
  name: '', email: '', phone: '', city: '', linkedin: '', website: '', summary: '',
  jobs: [emptyJob()], schools: [emptySchool()], projects: [], volunteer: [], skills: '', certifications: '',
});

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// "2023-01" → "Jan 2023". Anything else (typed by hand) stays as it is.
export function formatMonth(v: string): string {
  const m = v.trim().match(/^(\d{4})-(\d{2})$/);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${m[1]}` : v.trim();
}

function dates(start: string, end: string, current: boolean): string {
  const a = formatMonth(start);
  const b = current ? 'Present' : formatMonth(end);
  return a && b ? `${a} – ${b}` : a || b;
}

const bulletLines = (text: string) =>
  text.split('\n').map(l => l.replace(/^\s*[•\-*–·▪●◦]\s*/, '').trim()).filter(Boolean).map(l => `- ${l}`);

const line = (...parts: string[]) => parts.map(p => p.trim()).filter(Boolean).join(' | ');

function jobBlock(j: Job): string[] {
  if (!j.title.trim() && !j.company.trim()) return [];
  return [line(j.company, j.title, dates(j.start, j.end, j.current), j.location), ...bulletLines(j.bullets)];
}

function schoolBlock(s: School): string[] {
  if (!s.school.trim() && !s.credential.trim()) return [];
  const what = [s.credential.trim(), s.field.trim()].filter(Boolean).join(', ');
  return [line(s.school, what, dates(s.start, s.end, s.current), s.location), ...bulletLines(s.details)];
}

function projectBlock(p: Project): string[] {
  if (!p.name.trim()) return [];
  const link = p.link.trim() ? linkMarkup('Link', normalizeUrl(p.link)) : '';
  return [line(p.name, link), ...bulletLines(p.bullets)];
}

function section(title: string, blocks: string[][]): string[] {
  const body = blocks.filter(b => b.length);
  if (!body.length) return [];
  return [title, ...body.flatMap((b, i) => (i ? ['', ...b] : b))];
}

// The resume as text. People with no work experience get Education first, then projects.
export function builderToText(d: BuilderData): string {
  const contact = line(
    d.city,
    d.email,
    d.phone,
    d.linkedin.trim() ? linkMarkup('LinkedIn', normalizeUrl(d.linkedin)) : '',
    d.website.trim() ? linkMarkup('Portfolio', normalizeUrl(d.website)) : '',
  );
  const hasJobs = d.jobs.some(j => j.title.trim() || j.company.trim());
  const experience = section('Experience', d.jobs.map(jobBlock));
  const education = section('Education', d.schools.map(schoolBlock));
  const projects = section('Projects', d.projects.map(projectBlock));
  const volunteer = section('Volunteer Experience', d.volunteer.map(jobBlock));
  const skills = d.skills.split('\n').map(l => l.trim()).filter(Boolean);
  const certs = d.certifications.split('\n').map(l => l.replace(/^\s*[•\-*–·]\s*/, '').trim()).filter(Boolean);

  const parts: string[][] = [
    [d.name.trim() || 'Your Name', contact].filter(Boolean),
    d.summary.trim() ? ['Summary', d.summary.trim()] : [],
    ...(hasJobs ? [experience, projects, education] : [education, projects, experience]),
    volunteer,
    skills.length ? ['Skills', ...skills] : [],
    certs.length ? ['Certifications', ...certs.map(c => `- ${c}`)] : [],
  ];
  return parts.filter(p => p.length).map(p => p.join('\n')).join('\n\n');
}

// What's still missing before the resume is usable, as short plain messages.
export function builderGaps(d: BuilderData): string[] {
  const gaps: string[] = [];
  if (!d.name.trim()) gaps.push('Add your name.');
  if (!d.email.trim()) gaps.push('Add an email address.');
  if (!d.phone.trim()) gaps.push('Add a phone number.');
  const jobs = d.jobs.filter(j => j.title.trim() || j.company.trim());
  if (!jobs.length && !d.projects.some(p => p.name.trim()) && !d.volunteer.some(v => v.title.trim() || v.company.trim())) {
    gaps.push('Add at least one job, project or volunteer role.');
  }
  if (jobs.some(j => !j.bullets.trim())) gaps.push('Add 2–4 bullet points under each job.');
  if (jobs.some(j => !j.start)) gaps.push('Add start dates to each job.');
  if (!d.schools.some(s => s.school.trim() || s.credential.trim())) gaps.push('Add your education.');
  if (!d.skills.trim()) gaps.push('List a few skills.');
  return gaps;
}

// ---------- Saved in this browser so a refresh keeps the draft ----------

const KEY = 'snipfit.builder.v1';

export function loadBuilder(): BuilderData {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return { ...emptyBuilder(), ...JSON.parse(raw) };
  } catch {
    // Blocked or broken storage: start fresh.
  }
  return emptyBuilder();
}

export function saveBuilder(d: BuilderData): void {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* storage full or blocked */ }
}

export function clearBuilder(): void {
  try { localStorage.removeItem(KEY); } catch { /* nothing to clear */ }
}

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  builderGaps, builderToText, clearBuilder, emptyBuilder, emptyJob, emptyProject, emptySchool, loadBuilder, saveBuilder,
  type BuilderData, type Job, type Project, type School,
} from './lib/builder';
import { loadStyle } from './lib/style';
import ResumePreview, { DownloadButtons } from './ResumePreview';

const STEPS = ['Contact', 'Experience', 'Education', 'Skills', 'Extras', 'Finish'] as const;
type Step = (typeof STEPS)[number];

const VERBS = ['Led', 'Built', 'Created', 'Improved', 'Increased', 'Reduced', 'Organized', 'Managed', 'Trained', 'Served', 'Resolved', 'Analyzed', 'Coordinated', 'Delivered', 'Supported'];

// Step-by-step resume builder for a first resume. The draft is kept in this browser.
export default function BuilderPage({ onUse, hasResume }: { onUse: (text: string) => void; hasResume: boolean }) {
  const [d, setD] = useState<BuilderData>(loadBuilder);
  const [step, setStep] = useState<Step>('Contact');
  const style = useMemo(loadStyle, []);
  const text = useMemo(() => builderToText(d), [d]);
  const gaps = builderGaps(d);

  useEffect(() => {
    const t = setTimeout(() => saveBuilder(d), 300);
    return () => clearTimeout(t);
  }, [d]);
  useEffect(() => { window.scrollTo(0, 0); }, [step]);

  const set = <K extends keyof BuilderData>(k: K, v: BuilderData[K]) => setD(x => ({ ...x, [k]: v }));
  const i = STEPS.indexOf(step);

  const use = () => {
    if (hasResume && !window.confirm('Replace the resume you have in Snipfit now with this one?')) return;
    onUse(text);
  };
  const restart = () => {
    if (!window.confirm('Clear this draft and start a new resume?')) return;
    clearBuilder();
    setD(emptyBuilder());
    setStep('Contact');
  };

  return (
    <main className="builder">
      <section className="builder-form">
        <div className="builder-head">
          <h1>Build your resume</h1>
          <p className="muted">For your first resume. Fill in each step and watch the page update as you type. Your draft stays in this browser.</p>
        </div>

        <nav className="steps" aria-label="Steps">
          {STEPS.map((s, k) => (
            <button key={s} className={`${s === step ? 'on' : ''} ${k < i ? 'done' : ''}`} onClick={() => setStep(s)} aria-current={s === step ? 'step' : undefined}>
              <span className="step-n">{k < i ? '✓' : k + 1}</span>{s}
            </button>
          ))}
        </nav>

        <div className="card builder-card">
          {step === 'Contact' && (
            <>
              <h2>How can employers reach you?</h2>
              <Tip>Put this at the top. Skip a full street address: city and province are enough.</Tip>
              <Field label="Full name" value={d.name} onChange={v => set('name', v)} placeholder="Maya Singh" />
              <div className="two">
                <Field label="Email" type="email" value={d.email} onChange={v => set('email', v)} placeholder="maya.singh@gmail.com" hint="Use a simple, professional address." />
                <Field label="Phone" type="tel" value={d.phone} onChange={v => set('phone', v)} placeholder="647-555-0199" />
              </div>
              <Field label="City, province" value={d.city} onChange={v => set('city', v)} placeholder="Brampton, ON" />
              <div className="two">
                <Field label="LinkedIn (optional)" value={d.linkedin} onChange={v => set('linkedin', v)} placeholder="linkedin.com/in/maya-singh" />
                <Field label="Portfolio or website (optional)" value={d.website} onChange={v => set('website', v)} placeholder="mayasingh.com" />
              </div>
            </>
          )}

          {step === 'Experience' && (
            <>
              <h2>Work experience</h2>
              <Tip>
                Start with your most recent job. Part-time, summer and student jobs all count.
                <strong> No work experience yet?</strong> That's fine: skip to Education, then add projects or volunteering under Extras.
              </Tip>
              <JobList jobs={d.jobs} onChange={v => set('jobs', v)} kind="job" />
            </>
          )}

          {step === 'Education' && (
            <>
              <h2>Education</h2>
              <Tip>List your highest level first. Still studying? Tick "I'm still studying here" and it will say Present. Add a strong GPA, awards or key courses as details.</Tip>
              <SchoolList schools={d.schools} onChange={v => set('schools', v)} />
            </>
          )}

          {step === 'Skills' && (
            <>
              <h2>Skills</h2>
              <Tip>List skills you could talk about in an interview: tools, software, languages, certifications. Put a few on each line, or group them like "Tools: Excel, Canva".</Tip>
              <label className="field">
                <span>Your skills</span>
                <textarea rows={5} value={d.skills} onChange={e => set('skills', e.target.value)}
                  placeholder={'Tools: Microsoft Excel, Google Sheets, Canva, Square POS\nCustomer service, cash handling, scheduling\nLanguages: English, Punjabi, French (basic)'} />
              </label>
              <p className="muted small">Tip: after you're done, paste a job posting on the Match page. Snipfit shows which skills that job asks for.</p>
            </>
          )}

          {step === 'Extras' && (
            <>
              <h2>Extras (optional)</h2>
              <Tip>Add what helps. With little work experience, projects and volunteering show what you can do.</Tip>
              <label className="field">
                <span>Summary <em className="muted">2–3 sentences</em></span>
                <textarea rows={3} value={d.summary} onChange={e => set('summary', e.target.value)}
                  placeholder="Business Administration graduate with 2 years of retail experience. Known for friendly service and hitting sales targets. Looking for an entry-level sales or customer success role." />
              </label>
              <h3>Projects</h3>
              <ProjectList projects={d.projects} onChange={v => set('projects', v)} />
              <h3>Volunteer experience</h3>
              <JobList jobs={d.volunteer} onChange={v => set('volunteer', v)} kind="volunteer" />
              <label className="field">
                <span>Certifications <em className="muted">one per line</em></span>
                <textarea rows={3} value={d.certifications} onChange={e => set('certifications', e.target.value)} placeholder={'Smart Serve\nStandard First Aid & CPR'} />
              </label>
            </>
          )}

          {step === 'Finish' && (
            <>
              <h2>{gaps.length ? 'Almost there' : 'Your resume is ready'}</h2>
              {gaps.length > 0 ? (
                <ul className="gaps">{gaps.map(g => <li key={g}>{g}</li>)}</ul>
              ) : (
                <p>Download it, or use it on the Match page to compare it with a job posting and tailor it.</p>
              )}
              <div className="finish-actions">
                <button className="btn big" onClick={use}>Use it to match a job</button>
                <DownloadButtons resume={text} jobTitle="" style={style} />
              </div>
              <p className="muted small">Want different fonts, margins or spacing? Use it to match a job, then open the editor's Design tab.</p>
              <button className="link small" onClick={restart}>Clear and start a new resume</button>
            </>
          )}

          <div className="step-nav">
            {i > 0 ? <button className="btn ghost" onClick={() => setStep(STEPS[i - 1])}>← Back</button> : <span />}
            {i < STEPS.length - 1 && <button className="btn" onClick={() => setStep(STEPS[i + 1])}>Next: {STEPS[i + 1]} →</button>}
          </div>
        </div>
      </section>

      <section className="builder-preview" aria-label="Preview">
        <ResumePreview resume={text} jobTitle="" style={style} showDownloads={false} />
      </section>
    </main>
  );
}

function Tip({ children }: { children: ReactNode }) {
  return <p className="tip small">{children}</p>;
}

function Field({ label, value, onChange, placeholder, type = 'text', hint }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string; hint?: string;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input type={type} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
      {hint && <em className="muted small">{hint}</em>}
    </label>
  );
}

function Dates({ start, end, current, currentLabel, onChange }: {
  start: string; end: string; current: boolean; currentLabel: string;
  onChange: (v: { start?: string; end?: string; current?: boolean }) => void;
}) {
  return (
    <div className="two dates">
      <label className="field"><span>Start</span><input type="month" value={start} onChange={e => onChange({ start: e.target.value })} /></label>
      <div className="field">
        <label className="field-inner"><span>End</span>
          <input type="month" value={current ? '' : end} disabled={current} onChange={e => onChange({ end: e.target.value })} />
        </label>
        <label className="check"><input type="checkbox" checked={current} onChange={e => onChange({ current: e.target.checked })} /> {currentLabel}</label>
      </div>
    </div>
  );
}

function ListControls<T>({ list, idx, onChange, label }: { list: T[]; idx: number; onChange: (v: T[]) => void; label: string }) {
  const move = (to: number) => { const c = [...list]; const [x] = c.splice(idx, 1); c.splice(to, 0, x); onChange(c); };
  return (
    <div className="item-controls">
      {idx > 0 && <button className="link small" onClick={() => move(idx - 1)} aria-label={`Move ${label} up`}>↑ Up</button>}
      {idx < list.length - 1 && <button className="link small" onClick={() => move(idx + 1)} aria-label={`Move ${label} down`}>↓ Down</button>}
      <button className="link small danger" onClick={() => onChange(list.filter((_, k) => k !== idx))}>Remove</button>
    </div>
  );
}

function BulletBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const add = (verb: string) => onChange(`${value.replace(/\s+$/, '')}${value.trim() ? '\n' : ''}${verb} `);
  return (
    <label className="field">
      <span>What you did <em className="muted">one point per line</em></span>
      <textarea rows={4} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
      <em className="muted small">Start with an action verb, say what you did, and add a number if you can (customers, %, $, time).</em>
      <span className="verbs">
        {VERBS.map(v => <button key={v} type="button" className="pill clickable" onClick={() => add(v)}>{v}</button>)}
      </span>
    </label>
  );
}

function JobList({ jobs, onChange, kind }: { jobs: Job[]; onChange: (v: Job[]) => void; kind: 'job' | 'volunteer' }) {
  const upd = (k: number, v: Partial<Job>) => onChange(jobs.map((j, x) => (x === k ? { ...j, ...v } : j)));
  const noun = kind === 'job' ? 'job' : 'volunteer role';
  return (
    <>
      {jobs.map((j, k) => (
        <div key={j.id} className="item">
          <div className="item-head">
            <strong>{j.title || j.company ? [j.title, j.company].filter(Boolean).join(' · ') : kind === 'job' ? `Job ${k + 1}` : `Volunteer role ${k + 1}`}</strong>
            <ListControls list={jobs} idx={k} onChange={onChange} label={noun} />
          </div>
          <div className="two">
            <Field label={kind === 'job' ? 'Job title' : 'Role'} value={j.title} onChange={v => upd(k, { title: v })} placeholder={kind === 'job' ? 'Sales Associate' : 'Event Volunteer'} />
            <Field label={kind === 'job' ? 'Company' : 'Organization'} value={j.company} onChange={v => upd(k, { company: v })} placeholder={kind === 'job' ? 'Best Buy' : 'Daily Bread Food Bank'} />
          </div>
          <Field label="City (optional)" value={j.location} onChange={v => upd(k, { location: v })} placeholder="Brampton, ON" />
          <Dates start={j.start} end={j.end} current={j.current} currentLabel="I work here now" onChange={v => upd(k, v)} />
          <BulletBox value={j.bullets} onChange={v => upd(k, { bullets: v })}
            placeholder={kind === 'job'
              ? 'Helped 40+ customers a day find the right products\nReached 110% of my monthly sales target\nTrained 3 new team members on the POS system'
              : 'Sorted and packed food for 200+ families each week\nWelcomed visitors and answered questions'} />
        </div>
      ))}
      <button className="btn ghost" onClick={() => onChange([...jobs, emptyJob()])}>+ Add {jobs.length ? 'another ' : 'a '}{noun}</button>
    </>
  );
}

function SchoolList({ schools, onChange }: { schools: School[]; onChange: (v: School[]) => void }) {
  const upd = (k: number, v: Partial<School>) => onChange(schools.map((s, x) => (x === k ? { ...s, ...v } : s)));
  return (
    <>
      {schools.map((s, k) => (
        <div key={s.id} className="item">
          <div className="item-head">
            <strong>{s.school || s.credential || `School ${k + 1}`}</strong>
            <ListControls list={schools} idx={k} onChange={onChange} label="school" />
          </div>
          <div className="two">
            <Field label="Degree, diploma or certificate" value={s.credential} onChange={v => upd(k, { credential: v })} placeholder="Diploma" />
            <Field label="Field of study (optional)" value={s.field} onChange={v => upd(k, { field: v })} placeholder="Business Administration" />
          </div>
          <div className="two">
            <Field label="School" value={s.school} onChange={v => upd(k, { school: v })} placeholder="Sheridan College" />
            <Field label="City (optional)" value={s.location} onChange={v => upd(k, { location: v })} placeholder="Brampton, ON" />
          </div>
          <Dates start={s.start} end={s.end} current={s.current} currentLabel="I'm still studying here" onChange={v => upd(k, v)} />
          <label className="field">
            <span>Details (optional) <em className="muted">one per line</em></span>
            <textarea rows={2} value={s.details} onChange={e => upd(k, { details: e.target.value })} placeholder={"Dean's List, 2022\nRelevant courses: Marketing, Accounting"} />
          </label>
        </div>
      ))}
      <button className="btn ghost" onClick={() => onChange([...schools, emptySchool()])}>+ Add {schools.length ? 'another school' : 'a school'}</button>
    </>
  );
}

function ProjectList({ projects, onChange }: { projects: Project[]; onChange: (v: Project[]) => void }) {
  const upd = (k: number, v: Partial<Project>) => onChange(projects.map((p, x) => (x === k ? { ...p, ...v } : p)));
  return (
    <>
      {projects.map((p, k) => (
        <div key={p.id} className="item">
          <div className="item-head">
            <strong>{p.name || `Project ${k + 1}`}</strong>
            <ListControls list={projects} idx={k} onChange={onChange} label="project" />
          </div>
          <div className="two">
            <Field label="Project name" value={p.name} onChange={v => upd(k, { name: v })} placeholder="School club website" />
            <Field label="Link (optional)" value={p.link} onChange={v => upd(k, { link: v })} placeholder="github.com/you/project" />
          </div>
          <BulletBox value={p.bullets} onChange={v => upd(k, { bullets: v })} placeholder={'Built a website for a 60-member club with WordPress\nGrew event sign-ups by 25%'} />
        </div>
      ))}
      <button className="btn ghost" onClick={() => onChange([...projects, emptyProject()])}>+ Add a project</button>
    </>
  );
}

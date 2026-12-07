import { SITE } from './config';

type Go = (r: 'home' | 'build' | 'tracker' | 'privacy') => void;

// What Snipfit is, how to use it, why it's different, and how to support it or send feedback.
export default function AboutPage({ go }: { go: Go }) {
  return (
    <article className="about-page">
      <header className="about-hero">
        <h1>About Snipfit</h1>
        <p className="lead">
          Snipfit is a free resume tool for job seekers. It checks your resume against a job posting, shows exactly what's
          missing, helps you fix it, and writes a matching cover letter. No sign-up, no limits, and your resume never leaves your device.
        </p>
        <div className="about-actions">
          <button className="btn" onClick={() => go('home')}>Check my resume</button>
          <button className="btn ghost" onClick={() => go('build')}>Build a resume</button>
        </div>
      </header>

      <section>
        <h2>How to use it</h2>
        <ol className="how">
          <li>
            <strong>Paste a job posting.</strong> Copy the whole page from LinkedIn, Indeed or a company site. Snipfit removes the
            extra text (company blurb, benefits, buttons) and keeps the job itself.
          </li>
          <li>
            <strong>Add your resume.</strong> Upload a PDF or Word file, paste the text, or{' '}
            <button className="link" onClick={() => go('build')}>build one step by step</button> if it's your first.
          </li>
          <li>
            <strong>Read your match.</strong> You get a score with a breakdown (hard skills, soft skills, job title, education,
            ATS format), the missing keywords and where each one fits, a requirements checklist and ATS checks to fix.
          </li>
          <li>
            <strong>Fix your resume.</strong> Click <em>Edit your resume for this job</em>. Edit right on the page, drag sections
            and bullets, adjust fonts and margins, check your links, and watch the score update as you go.
          </li>
          <li>
            <strong>Write the cover letter.</strong> The Cover letter tab drafts one from the posting and your own bullets.
            Add a line about why you want this company, then download it.
          </li>
          <li>
            <strong>Download and apply.</strong> Get a clean PDF or Word file that ATS systems read well. Want an AI chatbot's help?
            Download the report (posting, resume, match report and cover letter in one PDF) and attach it.
          </li>
          <li>
            <strong>Track it.</strong> Save the application to <button className="link" onClick={() => go('tracker')}>My applications</button>{' '}
            to keep each job's resume, cover letter, status and notes together, with follow-up reminders.
          </li>
        </ol>
      </section>

      <section>
        <h2>Why Snipfit</h2>
        <div className="why">
          <div><strong>Free and unlimited</strong><p>Many resume scanners cap free scans or charge monthly. Snipfit has no limits: check every job, every version.</p></div>
          <div><strong>Private by design</strong><p>Everything runs in your browser. Your resume isn't uploaded to us or anyone else. <button className="link" onClick={() => go('privacy')}>See how</button>.</p></div>
          <div><strong>No sign-up</strong><p>No account, no email, no password. Open it and start.</p></div>
          <div><strong>Honest</strong><p>It never makes up experience. The cover letter uses your own bullets, and adding a skill is always your choice.</p></div>
          <div><strong>Everything in one place</strong><p>Match check, resume builder and editor, cover letter, PDF and Word downloads, and a job tracker.</p></div>
          <div><strong>ATS-friendly output</strong><p>One column, real text, standard fonts and section names: the layout applicant tracking systems read best.</p></div>
        </div>
        <p className="muted small">
          One honest note: no tool can see exactly how a particular employer's ATS ranks resumes. Treat the score as a guide to
          what's missing, not a guarantee.
        </p>
      </section>

      {SITE.supportUrl && (
        <section className="support">
          <h2>Support Snipfit</h2>
          <p>Snipfit is free and has no ads. If it helped you land an interview, you can buy me a coffee to help keep it running.</p>
          <a className="btn coffee" href={SITE.supportUrl} target="_blank" rel="noopener noreferrer">☕ Buy me a coffee</a>
        </section>
      )}

      <section className="feedback">
        <h2>Feedback</h2>
        <p>
          Snipfit is built for job seekers, so what you need decides what comes next. Tell me what's confusing, what's missing,
          or which job types it gets wrong.
        </p>
        {SITE.feedbackUrl && <a className="btn" href={SITE.feedbackUrl} target="_blank" rel="noopener noreferrer">Send feedback</a>}
        {SITE.contactEmail && <p className="small">Or email <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.</p>}
        {!SITE.feedbackUrl && !SITE.contactEmail && <p className="muted small">The feedback form is coming soon.</p>}
        <p className="muted small">Please don't include your resume or personal details in feedback.</p>
      </section>
    </article>
  );
}

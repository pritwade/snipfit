import { useState } from 'react';
import { SITE } from './config';

// Plain-language privacy page. Every claim here should stay true; if the app changes
// (for example, adding analytics), update this page in the same change.
export default function PrivacyPage({ onDeleteAll }: { onDeleteAll: () => void }) {
  const [deleted, setDeleted] = useState(false);
  return (
    <article className="privacy-page">
      <h2>How Snipfit keeps your resume private</h2>
      <p className="lead">
        Your resume and the job postings you paste never leave your device. Snipfit does all its work inside your browser:
        reading your file, checking the match, building the PDF and Word downloads.
      </p>

      <section>
        <h3>What happens to your files</h3>
        <ul>
          <li><strong>Uploading a resume</strong> reads the file inside your browser. The file is not sent to Snipfit or anyone else.</li>
          <li><strong>Matching</strong> runs on your device. There is no AI service or server checking your resume.</li>
          <li><strong>Downloads</strong> (PDF, Word, backups) are created on your device and saved straight to it.</li>
          <li><strong>The report PDF</strong> is made on your device. If you attach it to ChatGPT, Claude, Gemini or another chatbot, your resume goes to that company under its privacy terms. Snipfit never sends it.</li>
        </ul>
      </section>

      <section>
        <h3>What is saved, and where</h3>
        <ul>
          <li>Your current resume and job posting, your resume-builder draft, your saved applications, notes and design settings are kept in your browser's own storage on this device.</li>
          <li>Nothing is saved on a Snipfit server. That is also why your applications don't appear on your other devices unless you move them with a backup file.</li>
          <li>There are no accounts, no sign-up and no passwords.</li>
        </ul>
      </section>

      <section>
        <h3>What Snipfit does not do</h3>
        <ul>
          <li>No tracking cookies, no advertising and no selling of data.</li>
          <li>No analytics tools that record what you type or upload.</li>
          <li>No third-party scripts or fonts load on this site.</li>
        </ul>
      </section>

      <section>
        <h3>What the web host sees</h3>
        <p>
          Snipfit's pages are served by a hosting company (Vercel). Like any website, the host receives standard request
          information when your browser loads the pages, such as your IP address and browser type. It does not receive your resume,
          your job postings or anything you type into Snipfit, because none of that is ever sent.
        </p>
      </section>

      {(SITE.feedbackUrl || SITE.supportUrl) && (
        <section>
          <h3>Links to other sites</h3>
          <p>
            The {[SITE.feedbackUrl && 'Feedback', SITE.supportUrl && 'Buy me a coffee'].filter(Boolean).join(' and ')} link{SITE.feedbackUrl && SITE.supportUrl ? 's open other websites' : ' opens another website'} with
            {SITE.feedbackUrl && SITE.supportUrl ? ' their own privacy terms. Snipfit sends nothing with them: they open' : ' its own privacy terms. Snipfit sends nothing with it: it opens'} just like any link.
          </p>
        </section>
      )}

      <section>
        <h3>Check it yourself</h3>
        <p>You don't have to take our word for it. On a computer:</p>
        <ol>
          <li>Open Snipfit and press F12 (on a Mac, Cmd + Option + I) to open the developer tools.</li>
          <li>Click the <strong>Network</strong> tab.</li>
          <li>Upload your resume, paste a job posting and download a PDF.</li>
          <li>Look at the list: you'll see Snipfit's own page files load, and nothing carrying your resume going out.</li>
        </ol>
      </section>

      <section>
        <h3>Backup files</h3>
        <p>
          A backup file contains your resumes, notes and applications in plain text. Keep it somewhere private, the same way you
          would keep a copy of your resume.
        </p>
      </section>

      <section className="danger-zone">
        <h3>Delete everything Snipfit saved on this device</h3>
        <p>Removes your current resume, job posting, saved applications, notes and design settings from this browser. This can't be undone, so download a backup first if you want to keep anything.</p>
        {deleted ? (
          <p className="deleted-note">Everything Snipfit saved on this device has been deleted.</p>
        ) : (
          <button
            className="btn danger-btn"
            onClick={() => {
              if (window.confirm('Delete everything Snipfit saved in this browser? This cannot be undone.')) {
                onDeleteAll();
                setDeleted(true);
              }
            }}
          >
            Delete all my Snipfit data
          </button>
        )}
      </section>

      {SITE.contactEmail && <p className="small">Questions about privacy? Email <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>.</p>}
      <p className="muted small">Last updated December 2026.</p>
    </article>
  );
}

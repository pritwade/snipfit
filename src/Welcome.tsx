import { useState } from 'react';

// First thing a new visitor sees: what Snipfit does, why it's different, and ways to start (or build a first resume).
export default function Welcome({ onSample, onFile, onPaste, onBuild }: {
  onSample: () => void;
  onFile: (f: File) => void;
  onPaste: () => void;
  onBuild: () => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <section className="welcome" aria-labelledby="welcome-title">
      <div className="welcome-text">
        <h1 id="welcome-title">See exactly what your resume is missing for a job.</h1>
        <p className="welcome-sub">
          Paste a job posting, add your resume, and get a match score, the missing keywords and where to add them. Then tailor it and download a clean PDF.
        </p>
        <ul className="welcome-points">
          <li><strong>No sign-up</strong> Just open and use it</li>
          <li><strong>Unlimited</strong> Every job, every version</li>
          <li><strong>Nothing uploaded</strong> Your resume stays on your device</li>
        </ul>
        <div className="welcome-actions">
          <button className="btn big" onClick={onSample}>Try it with a sample</button>
          <button className="link" onClick={onPaste}>or start with your own</button>
        </div>
        <p className="welcome-build">First resume? <button className="link" onClick={onBuild}>Build one step by step</button>, free, with tips at every step.</p>
      </div>
      <label
        className={`dropzone ${over ? 'over' : ''}`}
        onDragOver={e => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={e => {
          e.preventDefault();
          setOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) onFile(f);
        }}
      >
        <input
          type="file"
          accept=".pdf,.docx,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
          hidden
          onChange={e => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ''; }}
        />
        <span className="drop-icon" aria-hidden="true">⤓</span>
        <strong>Drop your resume here</strong>
        <span className="muted small">or click to choose a PDF or Word file</span>
        <span className="drop-private small">Read on your device. Never uploaded.</span>
      </label>
    </section>
  );
}

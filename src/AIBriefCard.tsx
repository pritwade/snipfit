import { useState } from 'react';
import type { MatchResult } from './lib/match';
import type { Checklist } from './lib/requirements';
import { buildReportPdf, reportFileName } from './lib/aiReport';
import { countPages } from './lib/exportPdf';
import { parseResume } from './lib/resumeModel';
import { loadStyle } from './lib/style';

interface Props {
  jobTitle: string;
  posting: string;
  resume: string;
  result: MatchResult;
  checklist: Checklist | null;
  onPasteBack?: () => void; // opens the Edit text tab
}

// Downloads one PDF the user attaches to any AI chatbot. The instructions for the AI are inside it.
export default function AIBriefCard({ jobTitle, posting, resume, result, checklist, onPasteBack }: Props) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      let pages: number | null = null;
      try { pages = await countPages(parseResume(resume), loadStyle()); } catch { pages = null; }
      const bytes = await buildReportPdf({ jobTitle, posting, resume, result, checklist, pages });
      const blob = new Blob([bytes as BlobPart], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = reportFileName(jobTitle);
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setDone(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card ai-brief">
      <h3>Tailor it with ChatGPT, Claude or Gemini</h3>
      <p className="small">
        Download one PDF with the job posting, your resume and this match report. Attach it to any AI chatbot and press send.
        The instructions are already inside, so you don't need to write a prompt.
      </p>
      <div className="at-foot">
        <button className="btn" onClick={download} disabled={busy}>{busy ? 'Preparing…' : 'Download AI brief (PDF)'}</button>
      </div>
      {done && (
        <ol className="small brief-steps">
          <li>Open your AI chatbot and attach the PDF you just downloaded.</li>
          <li>Send it. You can add nothing, or something like "make it one page".</li>
          <li>
            Copy the resume it gives back and paste it into{' '}
            {onPasteBack ? <button className="link small" onClick={onPasteBack}>Edit text</button> : 'Edit text on the edit page'} to check the new score.
          </li>
        </ol>
      )}
      <p className="muted small">The PDF is made on your device. When you attach it to a chatbot, your resume goes to that AI company.</p>
    </div>
  );
}

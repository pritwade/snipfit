import { useState } from 'react';
import type { MatchResult } from './lib/match';
import type { Checklist } from './lib/requirements';
import { buildReportPdf, reportFileName } from './lib/report';

interface Props {
  jobTitle: string;
  posting: string;
  resume: string;
  result: MatchResult;
  checklist: Checklist | null;
}

// Downloads one PDF with the job posting, the current resume and the match report.
export default function ReportCard({ jobTitle, posting, resume, result, checklist }: Props) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const download = async () => {
    setBusy(true);
    try {
      const bytes = await buildReportPdf({ jobTitle, posting, resume, result, checklist });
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
    <div className="card report-card">
      <h3>Download the report</h3>
      <p className="small">One PDF with the job posting, your resume and the match report: what's missing and what can be changed.</p>
      <div className="at-foot">
        <button className="btn" onClick={download} disabled={busy}>{busy ? 'Preparing…' : 'Download report (PDF)'}</button>
        {done && <span className="small added">Downloaded</span>}
      </div>
      <p className="muted small">Made on your device. If you attach it to an AI chatbot, your resume goes to that company.</p>
    </div>
  );
}

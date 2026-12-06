import { useEffect, useRef, useState } from 'react';
import { fileBaseName, parseResume } from './lib/resumeModel';
import type { ResumeStyle } from './lib/style';

// Live page preview. It builds the real PDF from the resume text and draws its pages,
// so the preview is exactly what "Download PDF" gives you.
export default function ResumePreview({ resume, jobTitle, style, showDownloads = true }: { resume: string; jobTitle: string; style: ResumeStyle; showDownloads?: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  const [pdfBytes, setPdfBytes] = useState<Uint8Array | null>(null);
  const [pages, setPages] = useState(0);
  const [width, setWidth] = useState(0);
  const [status, setStatus] = useState<'building' | 'ready' | 'error'>('building');

  // Track the column width so pages fit it.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Rebuild the PDF shortly after typing stops.
  useEffect(() => {
    let cancelled = false;
    setStatus('building');
    const t = setTimeout(async () => {
      try {
        const { buildPdf } = await import('./lib/exportPdf');
        const bytes = await buildPdf(parseResume(resume), style);
        if (!cancelled) setPdfBytes(bytes);
      } catch {
        if (!cancelled) setStatus('error');
      }
    }, 350);
    return () => { cancelled = true; clearTimeout(t); };
  }, [resume, style]);

  // Draw the pages.
  useEffect(() => {
    if (!pdfBytes || !width || !box.current) return;
    let cancelled = false;
    (async () => {
      try {
        const pdfjs = await import('pdfjs-dist');
        const workerUrl = (await import('pdfjs-dist/build/pdf.worker.min.mjs?url')).default;
        pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
        const doc = await pdfjs.getDocument({ data: pdfBytes.slice() }).promise;
        if (cancelled) return;
        const holder = box.current!.querySelector('.pages') as HTMLDivElement;
        const canvases: HTMLCanvasElement[] = [];
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        for (let n = 1; n <= doc.numPages; n++) {
          const page = await doc.getPage(n);
          const scale = (width / page.getViewport({ scale: 1 }).width) * dpr;
          const viewport = page.getViewport({ scale });
          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = `${width}px`;
          canvas.className = 'page-canvas';
          canvas.setAttribute('aria-label', `Page ${n} of ${doc.numPages}`);
          await page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport }).promise;
          if (cancelled) return;
          canvases.push(canvas);
        }
        holder.replaceChildren(...canvases); // swap all at once so the preview doesn't flicker
        setPages(doc.numPages);
        setStatus('ready');
      } catch {
        if (!cancelled) setStatus('error');
      }
    })();
    return () => { cancelled = true; };
  }, [pdfBytes, width]);


  return (
    <div className="preview">
      <div className="preview-bar">
        <span className="muted small">
          {status === 'error' ? 'Preview failed. Try editing the text.' : pages ? `${pages} page${pages > 1 ? 's' : ''} · US Letter` : 'Building preview…'}
          {pages > 2 && status !== 'error' ? ' · most recruiters prefer 1–2 pages' : ''}
        </span>
        {showDownloads && <DownloadButtons resume={resume} jobTitle={jobTitle} style={style} />}
      </div>
      <div ref={box} className={`preview-pages ${status === 'building' ? 'updating' : ''}`}>
        <div className="pages" />
      </div>
      <p className="muted small">One column, real text, standard fonts: the layout ATS systems read best.</p>
    </div>
  );
}

export function DownloadButtons({ resume, jobTitle, style }: { resume: string; jobTitle: string; style: ResumeStyle }) {
  const [busy, setBusy] = useState<'' | 'pdf' | 'docx'>('');
  const base = () => fileBaseName(parseResume(resume), jobTitle);

  const downloadPdf = async () => {
    setBusy('pdf');
    try {
      const { buildPdf } = await import('./lib/exportPdf');
      const bytes = await buildPdf(parseResume(resume), style);
      save(new Blob([bytes.slice().buffer as ArrayBuffer], { type: 'application/pdf' }), `${base()}.pdf`);
    } finally {
      setBusy('');
    }
  };

  const downloadDocx = async () => {
    setBusy('docx');
    try {
      const { buildDocx } = await import('./lib/exportDocx');
      save(await buildDocx(parseResume(resume), style), `${base()}.docx`);
    } finally {
      setBusy('');
    }
  };

  return (
    <div className="preview-actions">
      <button className="btn" onClick={downloadPdf} disabled={!!busy}>{busy === 'pdf' ? 'Preparing…' : 'Download PDF'}</button>
      <button className="btn ghost" onClick={downloadDocx} disabled={!!busy}>{busy === 'docx' ? 'Preparing…' : 'Download Word'}</button>
    </div>
  );
}

function save(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

import { useEffect, useRef, useState } from 'react';

// "My match went from 52% to 81%": a share image and a ready-to-post line.
// Nothing from the resume or the posting is included, only the two numbers and, if the user keeps it, the role.
export default function ShareCard({ before, after, role, onClose }: {
  before: number;
  after: number;
  role: string;
  onClose: () => void;
}) {
  const [showRole, setShowRole] = useState(!!role);
  const [copied, setCopied] = useState(false);
  const canvas = useRef<HTMLCanvasElement>(null);
  const roleText = showRole && role ? role : '';
  const text = `I raised my resume match${roleText ? ` for a ${roleText} role` : ''} from ${before}% to ${after}% with Snipfit. Free, no sign-up, and your resume never leaves your device: snipfit.io`;

  useEffect(() => {
    const c = canvas.current;
    if (c) drawCard(c, before, after, roleText);
  }, [before, after, roleText]);

  useEffect(() => {
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  const download = () => {
    canvas.current?.toBlob(b => {
      if (!b) return;
      const url = URL.createObjectURL(b);
      const a = document.createElement('a');
      a.href = url;
      a.download = `snipfit-${before}-to-${after}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard can be blocked; the text is on screen to copy by hand.
    }
  };

  const nativeShare = async () => {
    const c = canvas.current;
    if (!c || !navigator.share) return;
    c.toBlob(async b => {
      try {
        const file = b ? new File([b], 'snipfit-progress.png', { type: 'image/png' }) : null;
        if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ text, files: [file] });
        else await navigator.share({ text });
      } catch {
        // Share sheet closed; nothing to do.
      }
    }, 'image/png');
  };

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal share-modal" role="dialog" aria-modal="true" aria-labelledby="share-title">
        <h3 id="share-title">Share your progress</h3>
        <canvas ref={canvas} width={1200} height={630} className="share-canvas" aria-label={`Resume match went from ${before}% to ${after}%`} />
        {role && (
          <label className="check">
            <input type="checkbox" checked={showRole} onChange={e => setShowRole(e.target.checked)} />
            Show the role ({role})
          </label>
        )}
        <p className="share-text">{text}</p>
        <p className="muted small">Only the scores{role ? ' and role' : ''} are shown. Nothing from your resume or the posting.</p>
        <div className="modal-actions">
          <button className="link" onClick={onClose}>Close</button>
          {typeof navigator.share === 'function' && <button className="btn ghost" onClick={nativeShare}>Share…</button>}
          <button className="btn ghost" onClick={copy}>{copied ? 'Copied' : 'Copy text'}</button>
          <button className="btn" onClick={download}>Download image</button>
        </div>
      </div>
    </div>
  );
}

// 1200×630 is the size LinkedIn and X use for link images.
function drawCard(c: HTMLCanvasElement, before: number, after: number, role: string) {
  const g = c.getContext('2d');
  if (!g) return;
  const W = c.width;
  const H = c.height;
  const green = '#2f6f5e';
  g.fillStyle = '#f7f7f5';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff';
  roundRect(g, 40, 40, W - 80, H - 80, 28);
  g.fill();

  const font = 'Inter, "Helvetica Neue", Arial, sans-serif';
  g.fillStyle = '#1d1d1b';
  g.font = `600 44px ${font}`;
  g.fillText('snip', 90, 130);
  const w = g.measureText('snip').width;
  g.fillStyle = green;
  g.font = `700 44px ${font}`;
  g.fillText('fit', 90 + w, 130);

  g.fillStyle = '#6b6b66';
  g.font = `500 34px ${font}`;
  g.fillText(role ? `Resume match for a ${role} role` : 'My resume match', 90, 220);

  // Before → after
  g.font = `700 150px ${font}`;
  g.fillStyle = '#b9b9b2';
  g.fillText(`${before}%`, 90, 400);
  const bw = g.measureText(`${before}%`).width;
  g.fillStyle = '#9a9a93';
  g.font = `400 100px ${font}`;
  g.fillText('→', 90 + bw + 30, 390);
  const aw = g.measureText('→').width;
  g.fillStyle = green;
  g.font = `700 150px ${font}`;
  g.fillText(`${after}%`, 90 + bw + 30 + aw + 30, 400);

  g.fillStyle = '#e4f0ec';
  roundRect(g, 90, 450, 260, 60, 30);
  g.fill();
  g.fillStyle = green;
  g.font = `700 32px ${font}`;
  g.fillText(`+${after - before} points`, 120, 492);

  g.fillStyle = '#6b6b66';
  g.font = `500 26px ${font}`;
  g.fillText('Free · No sign-up · Your resume never leaves your device · snipfit.io', 90, 560);
}

function roundRect(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

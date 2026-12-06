import { useEffect, useMemo, useState } from 'react';
import { listLinks, replaceLink, type FoundLink } from './lib/links';

// Every link in the resume, where it goes, and anything that looks wrong, so people can check
// a link was read correctly before they send the resume.
export default function LinksCard({ resume, onChange, collapsible = false }: {
  resume: string;
  onChange: (r: string) => void;
  collapsible?: boolean;
}) {
  const links = useMemo(() => listLinks(resume), [resume]);
  const [editing, setEditing] = useState<number | null>(null);
  const problems = links.filter(l => l.warnings.length).length;
  // Opens by itself when a link needs checking; never snaps shut while someone is fixing links.
  const [open, setOpen] = useState(problems > 0);
  useEffect(() => { if (problems > 0) setOpen(true); }, [problems]);
  const summary = links.length
    ? `${links.length} link${links.length > 1 ? 's' : ''}${problems ? ` · ${problems} to check` : ' · all look fine'}`
    : 'No links found';

  const body = (
    <>
      {links.length === 0 ? (
        <p className="muted small">
          No links found. To add one, type it as [LinkedIn](https://linkedin.com/in/your-name). Web and email addresses become links on their own.
        </p>
      ) : (
        <ul className="link-list">
          {links.map((l, i) => (
            <li key={`${l.index}-${l.raw}`} className={l.warnings.length ? 'warn' : ''}>
              {editing === i ? (
                <LinkEditor
                  link={l}
                  onSave={(text, url) => { onChange(replaceLink(resume, l, text, url)); setEditing(null); }}
                  onRemove={() => { onChange(replaceLink(resume, l, l.text, '')); setEditing(null); }}
                  onCancel={() => setEditing(null)}
                />
              ) : (
                <>
                  <div className="link-main">
                    <span className={`link-icon ${l.warnings.length ? 'warn' : 'ok'}`} aria-hidden="true">{l.warnings.length ? '!' : '✓'}</span>
                    <div className="link-info">
                      <span className="link-text">{l.text}</span>
                      <span className="link-url" title={l.url}>{l.url.replace(/^mailto:/, '')}</span>
                      <span className="muted small">Line {l.line}</span>
                    </div>
                    <div className="link-actions">
                      <a className="btn ghost small" href={l.url} target="_blank" rel="noopener noreferrer">Open</a>
                      <button className="link small" onClick={() => setEditing(i)}>Edit</button>
                    </div>
                  </div>
                  {l.warnings.map(w => <p key={w} className="link-warn">{w}</p>)}
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </>
  );

  if (collapsible) {
    return (
      <details className="card links-card" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
        <summary><span className="summary-title">Links in your resume</span> <span className={`small ${problems ? 'warn-text' : 'muted'}`}>{summary}</span></summary>
        {body}
      </details>
    );
  }
  return (
    <div className="card links-card">
      <h3>Links in your resume</h3>
      <p className={`small ${problems ? 'warn-text' : 'muted'}`}>{summary}. Open each one to check it goes where you expect.</p>
      {body}
    </div>
  );
}

function LinkEditor({ link, onSave, onRemove, onCancel }: {
  link: FoundLink;
  onSave: (text: string, url: string) => void;
  onRemove: () => void;
  onCancel: () => void;
}) {
  const [text, setText] = useState(link.text);
  const [url, setUrl] = useState(link.url.replace(/^mailto:/, ''));
  return (
    <form className="link-edit" onSubmit={e => { e.preventDefault(); onSave(text, url); }}>
      <label>Text shown<input value={text} onChange={e => setText(e.target.value)} autoFocus /></label>
      <label>Goes to<input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://linkedin.com/in/your-name" /></label>
      <div className="link-edit-actions">
        <button className="btn small" type="submit">Save</button>
        <button className="link small" type="button" onClick={onCancel}>Cancel</button>
        <button className="link small danger" type="button" onClick={onRemove} title="Keep the text, remove the link">Remove link</button>
      </div>
    </form>
  );
}

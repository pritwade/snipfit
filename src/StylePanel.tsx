import { DEFAULT_STYLE, SIZES, type ResumeStyle } from './lib/style';

// Design controls. Every option keeps the resume one column with standard fonts, so it stays ATS-safe.
export default function StylePanel({ style, onChange }: { style: ResumeStyle; onChange: (s: ResumeStyle) => void }) {
  const set = <K extends keyof ResumeStyle>(k: K, v: ResumeStyle[K]) => onChange({ ...style, [k]: v });
  return (
    <details className="card design" open>
      <summary>Design</summary>
      <div className="design-grid">
        <Choice label="Font" value={style.font} options={[['sans', 'Sans (Arial)'], ['serif', 'Serif (Times)']]} onPick={v => set('font', v)} />
        <Choice label="Text size" value={String(style.size)} options={SIZES.map(s => [String(s), `${s}`] as [string, string])} onPick={v => set('size', Number(v))} />
        <Choice label="Margins" value={style.margin} options={[['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide']]} onPick={v => set('margin', v)} />
        <Choice label="Line spacing" value={style.spacing} options={[['compact', 'Compact'], ['normal', 'Normal'], ['relaxed', 'Relaxed']]} onPick={v => set('spacing', v)} />
        <Choice label="Name" value={style.nameAlign} options={[['center', 'Centred'], ['left', 'Left']]} onPick={v => set('nameAlign', v)} />
        <Choice label="Heading lines" value={style.headingRule ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onPick={v => set('headingRule', v === 'on')} />
      </div>
      <div className="design-foot">
        <span className="muted small">Tip: to fit one page, try Narrow margins, Compact spacing or size 10.</span>
        <button className="link small" onClick={() => onChange(DEFAULT_STYLE)}>Reset</button>
      </div>
    </details>
  );
}

function Choice<T extends string>({ label, value, options, onPick }: { label: string; value: string; options: [T, string][]; onPick: (v: T) => void }) {
  return (
    <div className="choice">
      <span className="choice-label">{label}</span>
      <div className="seg" role="radiogroup" aria-label={label}>
        {options.map(([v, text]) => (
          <button key={v} role="radio" aria-checked={value === v} className={value === v ? 'on' : ''} onClick={() => onPick(v)}>{text}</button>
        ))}
      </div>
    </div>
  );
}

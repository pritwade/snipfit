import { DEFAULT_STYLE, MARGIN_MAX, MARGIN_MIN, MARGIN_PRESETS, SIZES, presetOf, toInches, type Margins, type ResumeStyle } from './lib/style';

// Design controls. Every option keeps the resume one column with standard fonts, so it stays ATS-safe.
export default function StylePanel({ style, onChange }: { style: ResumeStyle; onChange: (s: ResumeStyle) => void }) {
  const set = <K extends keyof ResumeStyle>(k: K, v: ResumeStyle[K]) => onChange({ ...style, [k]: v });
  return (
    <details className="card design" open>
      <summary>Design</summary>
      <div className="design-grid">
        <Choice label="Font" value={style.font} options={[['sans', 'Sans (Arial)'], ['serif', 'Serif (Times)']]} onPick={v => set('font', v)} />
        <Choice label="Text size" value={String(style.size)} options={SIZES.map(s => [String(s), `${s}`] as [string, string])} onPick={v => set('size', Number(v))} />
        <Choice
          label="Margins"
          value={presetOf(style.margins) ?? 'custom'}
          options={[['narrow', 'Narrow'], ['normal', 'Normal'], ['wide', 'Wide']]}
          onPick={v => set('margins', MARGIN_PRESETS[v as keyof typeof MARGIN_PRESETS])}
        />
        <MarginSliders margins={style.margins} onChange={m => set('margins', m)} />
        <Choice label="Line spacing" value={style.spacing} options={[['compact', 'Compact'], ['normal', 'Normal'], ['relaxed', 'Relaxed']]} onPick={v => set('spacing', v)} />
        <Choice label="Name" value={style.nameAlign} options={[['center', 'Centred'], ['left', 'Left']]} onPick={v => set('nameAlign', v)} />
        <Choice label="Heading lines" value={style.headingRule ? 'on' : 'off'} options={[['on', 'On'], ['off', 'Off']]} onPick={v => set('headingRule', v === 'on')} />
      </div>
      <div className="design-foot">
        <span className="muted small">Tip: drag the blue margin guides on the page. To fit one page, try Narrow margins, Compact spacing or size 10.</span>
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

function MarginSliders({ margins, onChange }: { margins: Margins; onChange: (m: Margins) => void }) {
  const rows: [keyof Margins, string][] = [['top', 'Top'], ['bottom', 'Bottom'], ['left', 'Left'], ['right', 'Right']];
  return (
    <div className="margin-sliders">
      {rows.map(([side, label]) => (
        <label key={side} className="slider-row">
          <span>{label}</span>
          <input
            type="range"
            min={MARGIN_MIN}
            max={MARGIN_MAX}
            step={1.8}
            value={margins[side]}
            onChange={e => onChange({ ...margins, [side]: Number(e.target.value) })}
            aria-label={`${label} margin`}
          />
          <span className="slider-val">{toInches(margins[side])}″</span>
        </label>
      ))}
    </div>
  );
}

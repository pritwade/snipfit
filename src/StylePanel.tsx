import { useState } from 'react';
import { DEFAULT_STYLE, MARGIN_MAX, MARGIN_MIN, MARGIN_PRESETS, SIZE_RANGE, clampSize, presetOf, toInches, type Margins, type ResumeStyle, type SizeKey } from './lib/style';
import { parseResume } from './lib/resumeModel';

// Design controls. Every option keeps the resume one column with standard fonts, so it stays ATS-safe.
export default function StylePanel({ style, onChange, resume }: { style: ResumeStyle; onChange: (s: ResumeStyle) => void; resume: string }) {
  const set = <K extends keyof ResumeStyle>(k: K, v: ResumeStyle[K]) => onChange({ ...style, [k]: v });
  const [fit, setFit] = useState<{ state: 'idle' | 'working' | 'done' | 'failed'; msg?: string }>({ state: 'idle' });

  const fitOnePage = async () => {
    setFit({ state: 'working' });
    try {
      const { fitToOnePage, countPages, overflowLines, tightestStyle } = await import('./lib/exportPdf');
      const doc = parseResume(resume);
      if ((await countPages(doc, style)) <= 1) {
        setFit({ state: 'done', msg: 'Already fits on one page.' });
        return;
      }
      const result = await fitToOnePage(doc, style);
      if (result) {
        onChange(result);
        setFit({ state: 'done', msg: `Fits on one page now. Body text ${result.size} pt, margins ${toInches(result.margins.left)}″.` });
      } else {
        const over = await overflowLines(doc, tightestStyle(style));
        setFit({
          state: 'failed',
          msg: `Even at the smallest readable settings it runs about ${over} line${over === 1 ? '' : 's'} onto page 2. Cut that much (older bullets, the Additional Information section), or keep two pages.`,
        });
      }
    } catch {
      setFit({ state: 'failed', msg: 'Something went wrong. Try again.' });
    }
  };

  return (
    <details className="card design" open>
      <summary>Design</summary>
      <div className="fit-row">
        <button className="btn ghost" onClick={fitOnePage} disabled={fit.state === 'working'}>{fit.state === 'working' ? 'Fitting…' : 'Fit to 1 page'}</button>
        {fit.msg && <span className={`small ${fit.state === 'failed' ? 'fit-fail' : 'fit-ok'}`}>{fit.msg}</span>}
      </div>
      <div className="design-grid">
        <Choice label="Font" value={style.font} options={[['sans', 'Sans (Arial)'], ['serif', 'Serif (Times)']]} onPick={v => set('font', v)} />
        <div className="sizes">
          <span className="choice-label">Text sizes (pt)</span>
          <SizeStepper label="Name" k="nameSize" style={style} onChange={onChange} />
          <SizeStepper label="Section headings" k="headingSize" style={style} onChange={onChange} />
          <SizeStepper label="Job lines" k="entrySize" style={style} onChange={onChange} />
          <SizeStepper label="Body text" k="size" style={style} onChange={onChange} />
          {style.size < 10 && <p className="small size-warn">Body text under 10 pt can be hard to read. Cutting a few words is often better.</p>}
        </div>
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
        <span className="muted small">Tip: drag the blue margin guides on the page to adjust margins.</span>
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

function SizeStepper({ label, k, style, onChange }: { label: string; k: SizeKey; style: ResumeStyle; onChange: (s: ResumeStyle) => void }) {
  const { min, max, step } = SIZE_RANGE[k];
  const v = style[k];
  const setTo = (n: number) => onChange({ ...style, [k]: clampSize(k, n) });
  return (
    <div className="stepper-row">
      <span>{label}</span>
      <div className="stepper" role="group" aria-label={`${label} size`}>
        <button onClick={() => setTo(v - step)} disabled={v <= min} aria-label={`Smaller ${label}`}>−</button>
        <span className="stepper-val" aria-live="polite">{v}</span>
        <button onClick={() => setTo(v + step)} disabled={v >= max} aria-label={`Larger ${label}`}>+</button>
      </div>
    </div>
  );
}

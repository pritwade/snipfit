// Design settings for the resume. The same settings drive the on-page editor, the PDF and the Word file.

export interface ResumeStyle {
  font: 'sans' | 'serif';
  size: number; // body text, points
  nameSize: number; // your name at the top
  headingSize: number; // section headings like EXPERIENCE
  entrySize: number; // "Company | Role | Dates" lines
  margins: Margins; // points, each side set separately
  spacing: 'compact' | 'normal' | 'relaxed';
  nameAlign: 'center' | 'left';
  headingRule: boolean;
}

export interface Margins { top: number; bottom: number; left: number; right: number }

export const MARGIN_PRESETS: Record<'narrow' | 'normal' | 'wide', Margins> = {
  narrow: { top: 34, bottom: 34, left: 36, right: 36 },
  normal: { top: 46, bottom: 46, left: 50, right: 50 },
  wide: { top: 58, bottom: 58, left: 66, right: 66 },
};

// Limits in points: 0.3 inch to 1.5 inch.
export const MARGIN_MIN = 21.6;
export const MARGIN_MAX = 108;
export const clampMargin = (v: number) => Math.round(Math.min(MARGIN_MAX, Math.max(MARGIN_MIN, v)) * 10) / 10;
export const toInches = (pt: number) => (pt / 72).toFixed(2);

export function presetOf(m: Margins): keyof typeof MARGIN_PRESETS | null {
  for (const [k, p] of Object.entries(MARGIN_PRESETS)) {
    if (p.top === m.top && p.bottom === m.bottom && p.left === m.left && p.right === m.right) return k as keyof typeof MARGIN_PRESETS;
  }
  return null;
}

export const DEFAULT_STYLE: ResumeStyle = {
  font: 'sans',
  size: 10.5,
  nameSize: 18,
  headingSize: 11,
  entrySize: 10.5,
  margins: MARGIN_PRESETS.normal,
  spacing: 'normal',
  nameAlign: 'center',
  headingRule: true,
};

// Allowed range and step for each text size control, in points.
export const SIZE_RANGE = {
  nameSize: { min: 12, max: 28, step: 1 },
  headingSize: { min: 9, max: 16, step: 0.5 },
  entrySize: { min: 8.5, max: 14, step: 0.5 },
  size: { min: 8.5, max: 13, step: 0.5 },
} as const;
export type SizeKey = keyof typeof SIZE_RANGE;
export const clampSize = (k: SizeKey, v: number) => Math.min(SIZE_RANGE[k].max, Math.max(SIZE_RANGE[k].min, Math.round(v * 2) / 2));


export const LINE_FACTOR: Record<ResumeStyle['spacing'], number> = { compact: 1.18, normal: 1.3, relaxed: 1.45 };
export const GAP_FACTOR: Record<ResumeStyle['spacing'], number> = { compact: 0.7, normal: 1, relaxed: 1.35 };

// Font names per output. PDF uses the built-in standard fonts; Word uses common installed fonts.
export const FONT_NAMES = {
  sans: { web: 'Helvetica, Arial, sans-serif', word: 'Arial' },
  serif: { web: '"Times New Roman", Times, serif', word: 'Times New Roman' },
};

const KEY = 'snipfit.style.v1';

export function loadStyle(): ResumeStyle {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return DEFAULT_STYLE;
    const saved = JSON.parse(raw);
    // Older saves had one "margin" preset instead of four sides.
    if (!saved.margins && typeof saved.margin === 'string' && saved.margin in MARGIN_PRESETS) {
      saved.margins = MARGIN_PRESETS[saved.margin as keyof typeof MARGIN_PRESETS];
    }
    delete saved.margin;
    // Older saves had one size; derive the others from it the way they used to be drawn.
    if (typeof saved.size === 'number' && saved.nameSize === undefined) {
      saved.nameSize = Math.round(saved.size * 1.72);
      saved.headingSize = saved.size + 0.5;
      saved.entrySize = saved.size;
    }
    return { ...DEFAULT_STYLE, ...saved };
  } catch {
    return DEFAULT_STYLE;
  }
}

export function saveStyle(s: ResumeStyle): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // Not saving the design is fine; it still applies on this visit.
  }
}

// Design settings for the resume. The same settings drive the on-page editor, the PDF and the Word file.

export interface ResumeStyle {
  font: 'sans' | 'serif';
  size: number; // body text, points
  margin: 'narrow' | 'normal' | 'wide';
  spacing: 'compact' | 'normal' | 'relaxed';
  nameAlign: 'center' | 'left';
  headingRule: boolean;
}

export const DEFAULT_STYLE: ResumeStyle = {
  font: 'sans',
  size: 10.5,
  margin: 'normal',
  spacing: 'normal',
  nameAlign: 'center',
  headingRule: true,
};

export const SIZES = [10, 10.5, 11, 11.5, 12];

// Points.
export const MARGIN_PT: Record<ResumeStyle['margin'], { x: number; y: number }> = {
  narrow: { x: 36, y: 34 },
  normal: { x: 50, y: 46 },
  wide: { x: 66, y: 58 },
};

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
    return raw ? { ...DEFAULT_STYLE, ...JSON.parse(raw) } : DEFAULT_STYLE;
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

import { contrastRatio, ensureContrast, isSlopColor, parseHex } from './color.js';
import type { Density, InspirationTokens, RadiusFeel } from './inspiration.js';
import { getTheme } from './themes.js';

export const LAYOUTS = [
  'editorial',
  'asymmetric-split',
  'dense-tool',
  'single-column-showcase',
  'directory-grid',
] as const;
export const TYPOGRAPHY = [
  'editorial-serif',
  'swiss-grotesk',
  'technical-mono',
  'humanist-warm',
  'display-bold',
] as const;
export const COLOR_TEMPERATURES = ['warm', 'cool', 'neutral', 'dark-studio', 'high-contrast'] as const;

export type LayoutArchetype = (typeof LAYOUTS)[number];
export type TypographyMood = (typeof TYPOGRAPHY)[number];
export type ColorTemperature = (typeof COLOR_TEMPERATURES)[number];

export interface DesignSystemInput {
  brief?: string;
  layout?: LayoutArchetype;
  typography?: TypographyMood;
  colorTemperature?: ColorTemperature;
  shortcut?: string;
  referenceTokens?: Partial<InspirationTokens>;
}

export interface DesignSystem {
  kind: 'design-system';
  brief: string | null;
  axes: {
    layout: LayoutArchetype;
    typography: TypographyMood;
    colorTemperature: ColorTemperature;
  };
  shortcut: string | null;
  fonts: {
    display: string;
    text: string;
    mono: string | null;
    googleFontsHref: string | null;
    stackDisplay: string;
    stackText: string;
    note: string;
  };
  tokens: {
    paper: string;
    ink: string;
    muted: string;
    rule: string;
    accent: string;
    radius: RadiusFeel;
    density: Density;
    h1Ratio: number;
    measure: string;
  };
  css: string;
  layout: {
    archetype: LayoutArchetype;
    cadence: string[];
    spacing: string;
    measure: string;
    notes: string;
  };
  guardrails: string[];
  contrast: {
    inkOnPaper: number;
    mutedOnPaper: number;
    accentOnPaper: number;
    largeTextMinimum: number;
    bodyMinimum: number;
    passesAa: boolean;
  };
  voice: string;
}

interface Palette {
  paper: string;
  ink: string;
  muted: string;
  rule: string;
  accent: string;
}

interface FontPair {
  display: string;
  text: string;
  mono: string | null;
  href: string | null;
  stackDisplay: string;
  stackText: string;
  note: string;
  h1Ratio: number;
}

const PALETTES: Record<ColorTemperature, Palette> = {
  warm: { paper: '#f4f0e6', ink: '#1e1a16', muted: '#5e584e', rule: '#ddd4c4', accent: '#6e2f1c' },
  cool: { paper: '#eef1ee', ink: '#1a2428', muted: '#3e4f4e', rule: '#d5ddd8', accent: '#16574b' },
  neutral: { paper: '#f7f7f5', ink: '#111111', muted: '#4d4d4d', rule: '#d8d8d4', accent: '#9a3412' },
  'dark-studio': { paper: '#10110f', ink: '#e7e4dc', muted: '#b7b3a6', rule: '#2c2d2a', accent: '#c6f135' },
  'high-contrast': { paper: '#ffffff', ink: '#111111', muted: '#3a3a3a', rule: '#111111', accent: '#9f1d1d' },
};

const FONTS: Record<TypographyMood, FontPair> = {
  'editorial-serif': {
    display: 'Fraunces',
    text: 'Source Sans 3',
    mono: null,
    href: 'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,560;9..144,650&family=Source+Sans+3:wght@400;500&display=swap',
    stackDisplay: '"Fraunces", "Iowan Old Style", Palatino, Georgia, serif',
    stackText: '"Source Sans 3", "Avenir Next", "Segoe UI", sans-serif',
    note: 'Fraunces for the headline and one quote. Source Sans 3 for everything else.',
    h1Ratio: 3.8,
  },
  'swiss-grotesk': {
    display: 'Schibsted Grotesk',
    text: 'Schibsted Grotesk',
    mono: null,
    href: 'https://fonts.googleapis.com/css2?family=Schibsted+Grotesk:wght@400;500;600&display=swap',
    stackDisplay: '"Schibsted Grotesk", "Helvetica Neue", Helvetica, Arial, sans-serif',
    stackText: '"Schibsted Grotesk", "Helvetica Neue", Helvetica, Arial, sans-serif',
    note: 'One grotesque. Hierarchy comes from size and a single rule, not a second family.',
    h1Ratio: 3.2,
  },
  'technical-mono': {
    display: 'IBM Plex Sans',
    text: 'IBM Plex Sans',
    mono: 'IBM Plex Mono',
    href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=IBM+Plex+Sans:wght@400;500;600&display=swap',
    stackDisplay: '"IBM Plex Sans", "Helvetica Neue", sans-serif',
    stackText: '"IBM Plex Sans", "Helvetica Neue", sans-serif',
    note: 'Plex Sans for reading. Plex Mono for labels and keys only, never for a paragraph.',
    h1Ratio: 2.2,
  },
  'humanist-warm': {
    display: 'Newsreader',
    text: 'Outfit',
    mono: null,
    href: 'https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,500;6..72,600&family=Outfit:wght@400;500&display=swap',
    stackDisplay: 'Newsreader, "Iowan Old Style", Georgia, serif',
    stackText: 'Outfit, "Avenir Next", "Segoe UI", sans-serif',
    note: 'Newsreader for the name. Outfit for the body and the UI. No script face.',
    h1Ratio: 3,
  },
  'display-bold': {
    display: 'Syne',
    text: 'Public Sans',
    mono: null,
    href: 'https://fonts.googleapis.com/css2?family=Public+Sans:wght@400;500&family=Syne:wght@600;700&display=swap',
    stackDisplay: 'Syne, "Avenir Next", "Segoe UI", sans-serif',
    stackText: '"Public Sans", "Avenir Next", "Segoe UI", sans-serif',
    note: 'Syne only for the H1. Public Sans for the rest. Do not set body copy in the display face.',
    h1Ratio: 4.2,
  },
};

const LAYOUTS_DETAIL: Record<
  LayoutArchetype,
  { cadence: string[]; spacing: string; measure: string; density: Density; radius: RadiusFeel; notes: string }
> = {
  editorial: {
    cadence: ['masthead', 'eyebrow and H1', '66ch lede', 'one action', 'labeled sections', 'ruled list', 'footer'],
    spacing: '8, 16, 24, 32, 48, 64, 96',
    measure: '66ch',
    density: 'airy',
    radius: 'sharp',
    notes: 'A magazine column. Left edge, hairline rules, no cards.',
  },
  'asymmetric-split': {
    cadence: ['masthead', 'narrow label column', 'wide text column', 'one action on the text axis', 'footer on the same axes'],
    spacing: '8, 16, 24, 32, 48, 64, 96',
    measure: '62ch',
    density: 'airy',
    radius: 'sharp',
    notes: 'Two vertical axes. The label column is narrow. Do not center either column.',
  },
  'dense-tool': {
    cadence: ['product name and one action', 'short spec list', 'mono labels', 'primary panel', 'footer'],
    spacing: '8, 16, 24, 32',
    measure: '68ch',
    density: 'compact',
    radius: 'sharp',
    notes: 'Tight rhythm. Mono is for labels. One accent rule, not a glow.',
  },
  'single-column-showcase': {
    cadence: ['name', 'large H1', 'one paragraph', 'one action', 'one proof section', 'footer'],
    spacing: '8, 16, 32, 48, 96',
    measure: '58ch',
    density: 'airy',
    radius: 'sharp',
    notes: 'One column, a lot of paper, one thing per section.',
  },
  'directory-grid': {
    cadence: ['name and one line of context', 'index of rows', 'hairline between rows', 'one action', 'footer'],
    spacing: '8, 16, 24, 32, 48, 64',
    measure: '64ch',
    density: 'balanced',
    radius: 'sharp',
    notes: 'Rows, not equal cards. A label and a fact on each row. No emoji, no third column of icons.',
  },
};

export function createDesignSystem(input: DesignSystemInput): DesignSystem {
  const brief = input.brief?.trim() || null;
  const shortcutTheme = input.shortcut ? getTheme(input.shortcut) : undefined;
  if (input.shortcut && !shortcutTheme) {
    throw new Error(`Unknown shortcut "${input.shortcut}". Call list_themes for the ids.`);
  }
  const inferred = inferAxes(brief);
  const layout = input.layout ?? shortcutTheme?.shortcut.layout ?? inferred.layout;
  const typography = input.typography ?? shortcutTheme?.shortcut.typography ?? inferred.typography;
  const colorTemperature = input.colorTemperature ?? shortcutTheme?.shortcut.colorTemperature ?? inferred.colorTemperature;
  const layoutDetail = LAYOUTS_DETAIL[layout];
  const fonts = input.typography || !shortcutTheme ? FONTS[typography] : fontsFromShortcut(shortcutTheme, typography);
  const referenceColors = Boolean(
    input.referenceTokens?.surface || input.referenceTokens?.ink || input.referenceTokens?.accent,
  );
  const basePalette =
    input.colorTemperature || referenceColors || !shortcutTheme
      ? PALETTES[colorTemperature]
      : {
          paper: shortcutTheme.tokens.paper,
          ink: shortcutTheme.tokens.ink,
          muted: shortcutTheme.tokens.muted,
          rule: shortcutTheme.tokens.rule,
          accent: shortcutTheme.tokens.accent,
        };
  const palette = safePalette(applyReference(basePalette, input.referenceTokens));
  const radius = input.referenceTokens?.radius ?? layoutDetail.radius;
  const density = input.referenceTokens?.density ?? layoutDetail.density;
  const h1Ratio = clampRatio(input.referenceTokens?.h1ToBodyRatio ?? fonts.h1Ratio);
  const contrast = measureContrast(palette);
  if (!contrast.passesAa) {
    throw new Error('Generated palette failed WCAG AA after adjustment.');
  }
  const css = renderCss({ palette, fonts, radius, density, h1Ratio, measure: layoutDetail.measure, brief });
  return {
    kind: 'design-system',
    brief,
    axes: { layout, typography, colorTemperature },
    shortcut: shortcutTheme?.id ?? null,
    fonts: {
      display: fonts.display,
      text: fonts.text,
      mono: fonts.mono,
      googleFontsHref: fonts.href,
      stackDisplay: fonts.stackDisplay,
      stackText: fonts.stackText,
      note: fonts.note,
    },
    tokens: {
      paper: palette.paper,
      ink: palette.ink,
      muted: palette.muted,
      rule: palette.rule,
      accent: palette.accent,
      radius,
      density,
      h1Ratio,
      measure: layoutDetail.measure,
    },
    css,
    layout: {
      archetype: layout,
      cadence: layoutDetail.cadence,
      spacing: layoutDetail.spacing,
      measure: layoutDetail.measure,
      notes: layoutDetail.notes,
    },
    guardrails: guardrails(brief, fonts, layoutDetail.notes),
    contrast,
    voice: voiceFor(brief),
  };
}

function inferAxes(brief: string | null): {
  layout: LayoutArchetype;
  typography: TypographyMood;
  colorTemperature: ColorTemperature;
} {
  const text = (brief ?? '').toLowerCase();
  if (/coffee|roaster|bakery|ceramic|supper|wood|restaurant|wine|bread/.test(text)) {
    return { layout: 'editorial', typography: 'editorial-serif', colorTemperature: 'warm' };
  }
  if (/ios|utility|app|developer|api|dashboard|\btool\b/.test(text)) {
    return { layout: 'dense-tool', typography: 'technical-mono', colorTemperature: 'dark-studio' };
  }
  if (/clinic|inn|guide|practice|ledger|directory/.test(text)) {
    return { layout: 'directory-grid', typography: 'swiss-grotesk', colorTemperature: 'cool' };
  }
  if (/portfolio|gallery|poster/.test(text)) {
    return { layout: 'single-column-showcase', typography: 'display-bold', colorTemperature: 'neutral' };
  }
  return { layout: 'single-column-showcase', typography: 'humanist-warm', colorTemperature: 'neutral' };
}

function fontsFromShortcut(theme: NonNullable<ReturnType<typeof getTheme>>, mood: TypographyMood): FontPair {
  const fallback = FONTS[mood];
  return {
    ...fallback,
    display: theme.typography.display,
    text: theme.typography.text,
    note: theme.typography.note,
    href: fontHref(theme),
    stackDisplay: stackFromTheme(theme, 'display') ?? fallback.stackDisplay,
    stackText: stackFromTheme(theme, 'text') ?? fallback.stackText,
  };
}

function fontHref(theme: NonNullable<ReturnType<typeof getTheme>>): string | null {
  const match = theme.css.match(/@import url\("([^"]+)"\)/);
  return match?.[1] ?? null;
}

function stackFromTheme(theme: NonNullable<ReturnType<typeof getTheme>>, which: 'display' | 'text'): string | null {
  const match = theme.variablesCss.match(which === 'display' ? /--display:\s*([^;]+);/ : /--text:\s*([^;]+);/);
  return match?.[1]?.trim() ?? null;
}

function applyReference(base: Palette, reference: Partial<InspirationTokens> | undefined): Palette {
  if (!reference) return base;
  const next = { ...base };
  const surface = safeHex(reference.surface);
  const ink = safeHex(reference.ink);
  if (surface && !isSlopColor(surface)) {
    const inkCandidate = ink && !isSlopColor(ink) ? ink : base.ink;
    if (contrastRatio(inkCandidate, surface) >= 4.5) {
      next.paper = surface;
      next.ink = inkCandidate;
    } else if (contrastRatio(base.ink, surface) >= 4.5) {
      next.paper = surface;
    }
  } else if (ink && !isSlopColor(ink) && contrastRatio(ink, next.paper) >= 4.5) {
    next.ink = ink;
  }
  const accent = safeHex(reference.accent);
  if (accent && !isSlopColor(accent) && contrastRatio(accent, next.paper) >= 4.5 && accent !== next.ink) {
    next.accent = accent;
  }
  return next;
}

function safePalette(palette: Palette): Palette {
  const paper = palette.paper;
  return {
    paper,
    ink: ensureContrast(palette.ink, paper, 4.5),
    muted: ensureContrast(palette.muted, paper, 4.5),
    rule: palette.rule,
    accent: ensureContrast(isSlopColor(palette.accent) ? '#9a3412' : palette.accent, paper, 4.5),
  };
}

function measureContrast(palette: Palette): DesignSystem['contrast'] {
  const inkOnPaper = round2(contrastRatio(palette.ink, palette.paper));
  const mutedOnPaper = round2(contrastRatio(palette.muted, palette.paper));
  const accentOnPaper = round2(contrastRatio(palette.accent, palette.paper));
  const slop = [palette.paper, palette.ink, palette.muted, palette.accent].some((color) => isSlopColor(color));
  return {
    inkOnPaper,
    mutedOnPaper,
    accentOnPaper,
    largeTextMinimum: 3,
    bodyMinimum: 4.5,
    passesAa: !slop && inkOnPaper >= 4.5 && mutedOnPaper >= 4.5 && accentOnPaper >= 4.5,
  };
}

function renderCss(input: {
  palette: Palette;
  fonts: FontPair;
  radius: RadiusFeel;
  density: Density;
  h1Ratio: number;
  measure: string;
  brief: string | null;
}): string {
  const radiusPx = input.radius === 'sharp' ? '0px' : input.radius === 'subtle' ? '4px' : '12px';
  const body = input.density === 'compact' ? '16px' : input.density === 'balanced' ? '18px' : '19px';
  const leading = input.density === 'compact' ? '1.4' : input.density === 'balanced' ? '1.45' : '1.55';
  const section = input.density === 'compact' ? '32px' : input.density === 'balanced' ? '64px' : '96px';
  const mono = input.fonts.mono ? `"${input.fonts.mono}", ui-monospace, monospace` : input.fonts.stackText;
  const comment = input.brief ? `/* ${input.brief.replace(/[*/]/g, '').slice(0, 120)} */\n` : '';
  return `${comment}:root {
  --paper: ${input.palette.paper};
  --ink: ${input.palette.ink};
  --muted: ${input.palette.muted};
  --rule: ${input.palette.rule};
  --accent: ${input.palette.accent};
  --display: ${input.fonts.stackDisplay};
  --text: ${input.fonts.stackText};
  --mono: ${mono};
  --radius: ${radiusPx};
  --measure: ${input.measure};
  --body-size: ${body};
  --leading: ${leading};
  --section-gap: ${section};
  --h1-ratio: ${input.h1Ratio};
  --space-1: 8px;
  --space-2: 16px;
  --space-3: 24px;
  --space-4: 32px;
  --space-5: 48px;
  --space-6: 64px;
  --space-7: 96px;
}`;
}

function guardrails(brief: string | null, fonts: FontPair, layoutNote: string): string[] {
  return [
    'Do not use a purple, indigo, cyan, or pink gradient, a neon glow, or backdrop-filter glass.',
    `Use ${fonts.display}${fonts.display === fonts.text ? '' : ` and ${fonts.text}`}${fonts.mono ? `. ${fonts.mono} is for labels only` : ''}. Do not add a third family.`,
    'Body text stays near the measure token. The H1 uses --h1-ratio against the body size, at least 1.8×.',
    'One accent, on one action. Neutrals do the rest. Every text color must clear 4.5:1, large text 3:1.',
    'Controls are at least 44×44px. Space on the 8pt scale in the tokens.',
    layoutNote,
    brief
      ? `Write about ${brief}. Use a place, price, time, or material. Do not copy a reference site's sentences.`
      : 'Name the thing in the H1. Do not use a slogan that could ship on any other product.',
    'The five theme presets are shortcuts. Change an axis instead of restyling the same preset.',
  ];
}

function voiceFor(brief: string | null): string {
  if (!brief) return 'The H1 says what this thing is. One action. No filler headline.';
  return `This page is for ${brief}. The first screen names it and offers one next step.`;
}

function safeHex(value: string | null | undefined): string | null {
  if (!value) return null;
  return parseHex(value) ? value.trim().toLowerCase() : null;
}

function clampRatio(value: number): number {
  if (!Number.isFinite(value)) return 2.5;
  return Math.round(Math.min(5, Math.max(1.8, value)) * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

import { contrastRatio, ensureContrast, isSlopColor, mixOklch, parseHex } from './color.js';
import { missingFacts } from './facts.js';
import { findPairByFamily, selectFontPair, type FontPair } from './fonts.js';
import { readHistory, writeHistory } from './history.js';
import type { Density, InspirationTokens, RadiusFeel } from './inspiration.js';
import { extractFromPublicUrl } from './inspiration.js';
import { generatePaletteCandidates, palettesTooClose, type Palette, type PaletteCandidate } from './palette.js';
import { planSections, type SectionPlan } from './sections.js';
import { activeTasteRules, interpretTaste, type TasteRule } from './taste.js';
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
  /** Up to three public URLs. Each is read with extract_inspiration. Failures are skipped. */
  referenceUrls?: string[];
  /** Optional extra seed so a caller can force a different draw. */
  seed?: string;
  /** Test hook. Omit it and the generator uses the clock. */
  nonce?: number;
  dataDir?: string;
}

export interface ReferenceNote {
  url: string;
  ok: boolean;
  message?: string;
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
    pairId: string;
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
  /** The selected palette is `tokens`. These are three distinct alternates, index 0 matching the selection when it was generated. */
  paletteCandidates: PaletteCandidate[];
  css: string;
  layout: {
    archetype: LayoutArchetype;
    cadence: string[];
    spacing: string;
    measure: string;
    notes: string;
  };
  /** Default posture for the page. Likes in tasteRules are motifs, not a checklist. */
  posture: {
    canvas: 'open-canvas';
    boxBudget: string;
    heroComposition: string;
    heroAlternates: string[];
    type: string;
    taste: string;
  };
  sectionPlan: SectionPlan;
  missingFacts: ReturnType<typeof missingFacts>;
  referenceNotes: ReferenceNote[];
  tasteRules: {
    id: string;
    scope: string;
    element: string;
    sentiment: 'like' | 'dislike';
    rule: string;
    weight: number;
  }[];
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

interface FontRecord {
  id: string;
  display: string;
  text: string;
  at: string;
}

interface PaletteRecord extends Palette {
  at: string;
}

const PALETTE_HISTORY = 'palette-history.json';
const FONT_HISTORY = 'font-history.json';

const LAYOUTS_DETAIL: Record<
  LayoutArchetype,
  { cadence: string[]; spacing: string; measure: string; density: Density; radius: RadiusFeel; notes: string }
> = {
  editorial: {
    cadence: ['masthead', 'H1 on open paper', '66ch lede', 'one action', 'sections divided by space or a hairline', 'ruled list', 'footer'],
    spacing: '8, 16, 24, 32, 48, 64, 96',
    measure: '66ch',
    density: 'airy',
    radius: 'sharp',
    notes: 'A magazine column. Left edge, hairline rules, open canvas. No card grid. No eyebrow above the H1. The size jump is the hierarchy.',
  },
  'asymmetric-split': {
    cadence: ['masthead', 'narrow label column', 'wide text column', 'one action on the text axis', 'footer on the same axes'],
    spacing: '8, 16, 24, 32, 48, 64, 96',
    measure: '62ch',
    density: 'airy',
    radius: 'sharp',
    notes: 'Two vertical axes on open paper. The label column is a real heading, not a kicker stacked on another heading. Do not center either column.',
  },
  'dense-tool': {
    cadence: ['product name and one action', 'short spec list', 'mono labels', 'primary panel', 'footer'],
    spacing: '8, 16, 24, 32',
    measure: '68ch',
    density: 'compact',
    radius: 'sharp',
    notes: 'Tight rhythm on open paper. Mono is for a spec, not a kicker on every block. One accent rule, not a card grid or a glow.',
  },
  'single-column-showcase': {
    cadence: ['name', 'large H1', 'one paragraph', 'one action', 'one proof section', 'footer'],
    spacing: '8, 16, 32, 48, 96',
    measure: '58ch',
    density: 'airy',
    radius: 'sharp',
    notes: 'One column, a lot of paper, one thing per section. No boxes around the work. Confident type, no stray labels.',
  },
  'directory-grid': {
    cadence: ['name and one line of context', 'index of rows', 'hairline between rows', 'one action', 'footer'],
    spacing: '8, 16, 24, 32, 48, 64',
    measure: '64ch',
    density: 'balanced',
    radius: 'sharp',
    notes: 'Rows on the open canvas, not equal cards. A heading and a fact on each row. No emoji, no third column of icons, no numbered kickers.',
  },
};

function isPaletteRecord(value: unknown): value is PaletteRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as PaletteRecord;
  return [record.paper, record.ink, record.muted, record.rule, record.accent].every(
    (color) => typeof color === 'string' && parseHex(color),
  );
}

function isFontRecord(value: unknown): value is FontRecord {
  if (!value || typeof value !== 'object') return false;
  const record = value as FontRecord;
  return typeof record.display === 'string' && typeof record.text === 'string';
}

export async function createDesignSystem(input: DesignSystemInput): Promise<DesignSystem> {
  const brief = input.brief?.trim() || null;
  const shortcutTheme = input.shortcut ? getTheme(input.shortcut) : undefined;
  if (input.shortcut && !shortcutTheme) {
    throw new Error(`Unknown shortcut "${input.shortcut}". Call list_themes for the ids.`);
  }
  const extracted = await blendReferenceUrls(input.referenceUrls);
  const referenceTokens = mergeTokens(extracted.tokens, input.referenceTokens);
  const inferred = inferAxes(brief);
  const explicitType = input.typography !== undefined;
  const explicitColor = input.colorTemperature !== undefined;
  let layout = input.layout ?? shortcutTheme?.shortcut.layout ?? inferred.layout;
  let typography = input.typography ?? shortcutTheme?.shortcut.typography ?? inferred.typography;
  let colorTemperature = input.colorTemperature ?? shortcutTheme?.shortcut.colorTemperature ?? inferred.colorTemperature;
  const taste = await activeTasteRules(input.dataDir, brief);
  const tasteBias = interpretTaste(taste);
  const colorLocked = explicitColor || Boolean(shortcutTheme);
  const typeLocked = explicitType || Boolean(shortcutTheme);
  const layoutLocked = input.layout !== undefined || Boolean(shortcutTheme);
  if (!colorLocked) colorTemperature = applyTasteColor(colorTemperature, tasteBias);
  if (!typeLocked) typography = applyTasteType(typography, tasteBias);
  if (!layoutLocked) layout = applyTasteLayout(layout, tasteBias);
  const layoutDetail = LAYOUTS_DETAIL[layout];
  const recentFonts = (await readHistory<unknown>(input.dataDir, FONT_HISTORY)).filter(isFontRecord);
  const recentPalettes = (await readHistory<unknown>(input.dataDir, PALETTE_HISTORY)).filter(isPaletteRecord);
  const lastFont = recentFonts.at(-1) ?? null;
  const useShortcutFonts = Boolean(shortcutTheme) && !explicitType;
  let fonts: FontPair = useShortcutFonts
    ? fontsFromShortcut(shortcutTheme!, typography)
    : selectFontPair({
        brief,
        mood: typography,
        seed: input.seed,
        avoid: lastFont,
      });
  if (!typeLocked && tasteBias.fontFamily) {
    const named = findPairByFamily(tasteBias.fontFamily);
    const sameAsLast = Boolean(lastFont && named && named.display === lastFont.display && named.text === lastFont.text);
    if (named && !sameAsLast) {
      fonts = named;
      if (!named.moods.includes(typography)) typography = named.defaultFor ?? named.moods[0];
    }
  }
  if (!useShortcutFonts && referenceTokens.displayFamily) {
    const matched = findPairByFamily(referenceTokens.displayFamily);
    const sameAsLast = Boolean(lastFont && matched && matched.display === lastFont.display && matched.text === lastFont.text);
    if (matched && matched.moods.includes(typography) && !sameAsLast) fonts = matched;
  }

  const referenceColors = Boolean(referenceTokens.surface || referenceTokens.ink || referenceTokens.accent);
  const useShortcutPalette = Boolean(shortcutTheme) && !explicitColor && !referenceColors;
  const nonce = input.nonce ?? Math.floor(Date.now() % 9973) + Math.floor(Math.random() * 50);
  const radius = referenceTokens.radius ?? tasteBias.radius ?? layoutDetail.radius;
  const density = referenceTokens.density ?? tasteBias.density ?? layoutDetail.density;
  const paletteBrief = [brief, ...tasteBias.hueWords].filter(Boolean).join(' ');
  const generated = generatePaletteCandidates({
    brief: paletteBrief,
    temperature: colorTemperature,
    seed: input.seed ?? shortcutTheme?.id,
    nonce,
    count: useShortcutPalette ? 2 : 3,
    avoid: recentPalettes,
  });
  let palette: Palette;
  let paletteCandidates: PaletteCandidate[];
  if (useShortcutPalette && shortcutTheme) {
    palette = {
      paper: shortcutTheme.tokens.paper,
      ink: shortcutTheme.tokens.ink,
      muted: shortcutTheme.tokens.muted,
      rule: shortcutTheme.tokens.rule,
      accent: shortcutTheme.tokens.accent,
    };
    const alternates = generated.filter((candidate) => !palettesTooClose(candidate, palette)).slice(0, 2);
    paletteCandidates = [toCandidate(palette, 'shortcut'), ...alternates];
    while (paletteCandidates.length < 3) {
      paletteCandidates.push(generated[paletteCandidates.length - 1] ?? toCandidate(palette, 'shortcut'));
    }
  } else {
    paletteCandidates = generated;
    palette = generated[0];
  }
  palette = safePalette(applyReference(palette, referenceTokens));
  paletteCandidates = [{ ...toCandidate(palette, paletteCandidates[0]?.name ?? 'selected'), ...measureCandidate(palette) }, ...paletteCandidates.slice(1)];
  if (paletteCandidates.length > 3) paletteCandidates = paletteCandidates.slice(0, 3);

  const seenTaste = new Set<string>();
  const tasteLines = taste.flatMap((rule) => {
    const line = tasteLine(rule);
    if (seenTaste.has(line)) return [];
    seenTaste.add(line);
    return [line];
  });
  const h1Ratio = clampRatio(referenceTokens.h1ToBodyRatio ?? fonts.h1Ratio);
  const contrast = measureContrast(palette);
  if (!contrast.passesAa) {
    throw new Error('Generated palette failed WCAG AA after adjustment.');
  }
  const css = renderCss({ palette, fonts, radius, density, h1Ratio, measure: layoutDetail.measure, brief });
  const facts = missingFacts(brief);
  const sectionPlan = planSections({ layout, brief, industry: brief });
  await writeHistory<PaletteRecord>(
    input.dataDir,
    PALETTE_HISTORY,
    [...recentPalettes, { ...palette, at: new Date().toISOString() }],
  );
  await writeHistory<FontRecord>(input.dataDir, FONT_HISTORY, [
    ...recentFonts,
    { id: fonts.id, display: fonts.display, text: fonts.text, at: new Date().toISOString() },
  ]);
  return {
    kind: 'design-system',
    brief,
    axes: { layout, typography, colorTemperature },
    shortcut: shortcutTheme?.id ?? null,
    fonts: {
      pairId: fonts.id,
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
    paletteCandidates,
    css,
    layout: {
      archetype: layout,
      cadence: layoutDetail.cadence,
      spacing: layoutDetail.spacing,
      measure: layoutDetail.measure,
      notes: layoutDetail.notes,
    },
    posture: {
      canvas: 'open-canvas',
      boxBudget: sectionPlan.boxBudget,
      heroComposition: sectionPlan.hero.composition,
      heroAlternates: sectionPlan.hero.alternates,
      type: 'Confident scale contrast. The H1 carries the page. No stray uppercase eyebrows, numbered kickers, or corner tags.',
      taste: 'Likes are optional motifs. Use at most one that fits this client and rotate the rest. Dislikes still apply.',
    },
    sectionPlan,
    missingFacts: facts,
    referenceNotes: extracted.notes,
    tasteRules: taste.map(publishTasteRule),
    guardrails: [
      ...guardrails(brief, fonts, layoutDetail.notes, facts.items.map((item) => item.label)),
      ...tasteLines,
    ],
    contrast,
    voice: voiceFor(brief),
  };
}

async function blendReferenceUrls(urls: string[] | undefined): Promise<{ tokens: Partial<InspirationTokens>[]; notes: ReferenceNote[] }> {
  const list = (urls ?? []).map((url) => url.trim()).filter(Boolean).slice(0, 3);
  const tokens: Partial<InspirationTokens>[] = [];
  const notes: ReferenceNote[] = [];
  for (const url of list) {
    try {
      const brief = await extractFromPublicUrl(url);
      tokens.push(brief.tokens);
      notes.push({ url, ok: true });
    } catch (error) {
      notes.push({ url, ok: false, message: error instanceof Error ? error.message : 'Could not read that URL.' });
    }
  }
  return { tokens, notes };
}

function mergeTokens(extracted: Partial<InspirationTokens>[], explicit: Partial<InspirationTokens> | undefined): Partial<InspirationTokens> {
  const merged: Partial<InspirationTokens> = {};
  for (const tokens of extracted) {
    merged.surface = merged.surface ?? tokens.surface;
    merged.ink = merged.ink ?? tokens.ink;
    merged.muted = merged.muted ?? tokens.muted;
    merged.accent = merged.accent ?? tokens.accent;
    merged.displayFamily = merged.displayFamily ?? tokens.displayFamily;
    merged.bodyFamily = merged.bodyFamily ?? tokens.bodyFamily;
    merged.h1ToBodyRatio = merged.h1ToBodyRatio ?? tokens.h1ToBodyRatio;
    merged.radius = merged.radius ?? tokens.radius;
    merged.density = merged.density ?? tokens.density;
  }
  if (!explicit) return merged;
  return {
    surface: explicit.surface ?? merged.surface,
    ink: explicit.ink ?? merged.ink,
    muted: explicit.muted ?? merged.muted,
    accent: explicit.accent ?? merged.accent,
    displayFamily: explicit.displayFamily ?? merged.displayFamily,
    bodyFamily: explicit.bodyFamily ?? merged.bodyFamily,
    h1ToBodyRatio: explicit.h1ToBodyRatio ?? merged.h1ToBodyRatio,
    radius: explicit.radius ?? merged.radius,
    density: explicit.density ?? merged.density,
  };
}

function inferAxes(brief: string | null): {
  layout: LayoutArchetype;
  typography: TypographyMood;
  colorTemperature: ColorTemperature;
} {
  const text = (brief ?? '').toLowerCase();
  if (/roof|plumb|electric|contractor|construction|remodel|hvac|mason|trades/.test(text)) {
    return { layout: 'asymmetric-split', typography: 'display-bold', colorTemperature: 'warm' };
  }
  if (/coffee|roaster|bakery|ceramic|supper|wood|restaurant|wine|bread/.test(text)) {
    return { layout: 'editorial', typography: 'editorial-serif', colorTemperature: 'warm' };
  }
  if (/ios|utility|app|developer|api|dashboard|\btool\b|saas|software/.test(text)) {
    return { layout: 'dense-tool', typography: 'technical-mono', colorTemperature: 'dark-studio' };
  }
  if (/clinic|inn|guide|practice|ledger|directory|dental/.test(text)) {
    return { layout: 'directory-grid', typography: 'swiss-grotesk', colorTemperature: 'cool' };
  }
  if (/law|attorney|legal|cpa|account/.test(text)) {
    return { layout: 'editorial', typography: 'editorial-serif', colorTemperature: 'neutral' };
  }
  if (/portfolio|gallery|poster|studio/.test(text)) {
    return { layout: 'single-column-showcase', typography: 'display-bold', colorTemperature: 'neutral' };
  }
  return { layout: 'single-column-showcase', typography: 'humanist-warm', colorTemperature: 'neutral' };
}

function fontsFromShortcut(theme: NonNullable<ReturnType<typeof getTheme>>, mood: TypographyMood): FontPair {
  const fallback = selectFontPair({ brief: null, mood, avoid: null });
  return {
    ...fallback,
    id: `shortcut:${theme.id}`,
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
    const mixedSurface = mixIfSafe(next.paper, surface);
    const inkCandidate = ink && !isSlopColor(ink) ? mixIfSafe(next.ink, ink) : next.ink;
    if (contrastRatio(inkCandidate, mixedSurface) >= 4.5) {
      next.paper = mixedSurface;
      next.ink = inkCandidate;
    } else if (contrastRatio(next.ink, mixedSurface) >= 4.5) {
      next.paper = mixedSurface;
    } else if (contrastRatio(inkCandidate, next.paper) >= 4.5) {
      next.ink = inkCandidate;
    }
  } else if (ink && !isSlopColor(ink)) {
    const mixedInk = mixIfSafe(next.ink, ink);
    if (contrastRatio(mixedInk, next.paper) >= 4.5) next.ink = mixedInk;
  }
  const accent = safeHex(reference.accent);
  if (accent && !isSlopColor(accent)) {
    const mixed = mixIfSafe(next.accent, accent);
    if (!isSlopColor(mixed) && contrastRatio(mixed, next.paper) >= 4.5 && mixed !== next.ink) next.accent = mixed;
    else if (contrastRatio(accent, next.paper) >= 4.5 && accent !== next.ink) next.accent = accent;
  }
  const muted = safeHex(reference.muted);
  if (muted && !isSlopColor(muted) && contrastRatio(muted, next.paper) >= 4.5) {
    const mixed = mixIfSafe(next.muted, muted);
    if (!isSlopColor(mixed) && contrastRatio(mixed, next.paper) >= 4.5) next.muted = mixed;
  }
  return next;
}

function mixIfSafe(current: string, incoming: string): string {
  if (isSlopColor(incoming)) return current;
  const mixed = mixOklch(current, incoming, 0.45);
  return isSlopColor(mixed) ? current : mixed;
}

function safePalette(palette: Palette): Palette {
  const paper = palette.paper;
  const fallbackAccent = isSlopColor(palette.accent) ? '#9a3412' : palette.accent;
  return {
    paper,
    ink: ensureContrast(palette.ink, paper, 4.5),
    muted: ensureContrast(palette.muted, paper, 4.5),
    rule: palette.rule,
    accent: ensureContrast(isSlopColor(fallbackAccent) ? '#9a3412' : fallbackAccent, paper, 4.5),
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

function measureCandidate(palette: Palette): Pick<PaletteCandidate, 'contrast'> {
  const contrast = measureContrast(palette);
  return {
    contrast: {
      inkOnPaper: contrast.inkOnPaper,
      mutedOnPaper: contrast.mutedOnPaper,
      accentOnPaper: contrast.accentOnPaper,
      passesAa: contrast.passesAa,
    },
  };
}

function toCandidate(palette: Palette, name: string): PaletteCandidate {
  return { ...palette, name, ...measureCandidate(palette) };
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

function guardrails(brief: string | null, fonts: FontPair, layoutNote: string, missing: string[]): string[] {
  return [
    'Do not use a purple, indigo, cyan, or pink gradient, a neon glow, or backdrop-filter glass.',
    `Use ${fonts.display}${fonts.display === fonts.text ? '' : ` and ${fonts.text}`}${fonts.mono ? `. ${fonts.mono} is for labels only` : ''}. Do not add a third family.`,
    'Body text stays near the measure token. The H1 uses --h1-ratio against the body size, at least 1.8×.',
    'One accent, on one action. Neutrals do the rest. Body text must clear 4.5:1. Large text (24px, or about 19px bold) must clear 3:1.',
    'Controls are at least 44×44px. Space on the 8pt scale in the tokens.',
    'Follow sectionPlan. Do not place three sections with the same structure in a row. Include the full-width band and the proof section.',
    'Open canvas. The box budget is two visible cards. A form does not count, and one featured block is the intended use. Do not put stats, features, prices, or projects in bordered or filled cards. Use whitespace and a 1px rule.',
    'Hero composition comes from sectionPlan.hero. Do not repeat it on the next client. Full-bleed only when the photograph earns the frame. The other compositions are asymmetric open canvas, multi-frame, and typographic poster.',
    'Confident type. Make the H1 obviously larger than the body. Do not put a tiny uppercase eyebrow, a 01 / kicker, or a corner tag on every headline and photograph.',
    'Saved taste likes are optional motifs. Apply at most one that fits this client, and rotate the rest. Dislikes still apply.',
    layoutNote,
    missing.length > 0
      ? `These facts are not in the brief. Ask for them, or do not invent them: ${missing.join('; ')}.`
      : 'The brief already names the facts this page needs. Use those. Do not add a fake license, year, or quote.',
    brief
      ? `Write about ${brief}. Use a place, price, time, or material. Do not copy a reference site's sentences.`
      : 'Name the thing in the H1. Do not use a slogan that could ship on any other product.',
    'The five theme presets are shortcuts. Change an axis instead of restyling the same preset. Pass 1–2 real reference URLs when the user did not supply one.',
  ];
}

function applyTasteColor(
  current: ColorTemperature,
  bias: ReturnType<typeof interpretTaste>,
): ColorTemperature {
  if (bias.colorTemperature && !bias.vetoColor.includes(bias.colorTemperature)) return bias.colorTemperature;
  if (bias.vetoColor.includes(current)) {
    const order: ColorTemperature[] = ['warm', 'neutral', 'high-contrast', 'cool', 'dark-studio'];
    return order.find((item) => !bias.vetoColor.includes(item)) ?? current;
  }
  return current;
}

function applyTasteType(current: TypographyMood, bias: ReturnType<typeof interpretTaste>): TypographyMood {
  if (bias.typography && !bias.vetoTypography.includes(bias.typography)) return bias.typography;
  if (bias.vetoTypography.includes(current)) {
    const order: TypographyMood[] = ['swiss-grotesk', 'humanist-warm', 'editorial-serif', 'display-bold', 'technical-mono'];
    return order.find((item) => !bias.vetoTypography.includes(item)) ?? current;
  }
  return current;
}

function applyTasteLayout(current: LayoutArchetype, bias: ReturnType<typeof interpretTaste>): LayoutArchetype {
  if (bias.layout && !bias.vetoLayout.includes(bias.layout)) return bias.layout;
  if (bias.vetoLayout.includes(current)) {
    const order: LayoutArchetype[] = ['editorial', 'asymmetric-split', 'directory-grid', 'dense-tool', 'single-column-showcase'];
    return order.find((item) => !bias.vetoLayout.includes(item)) ?? current;
  }
  return current;
}

function publishTasteRule(rule: TasteRule): DesignSystem['tasteRules'][number] {
  return {
    id: rule.id,
    scope: rule.scope,
    element: rule.element,
    sentiment: rule.sentiment,
    rule: rule.proposedRule,
    weight: rule.weight,
  };
}

function tasteLine(rule: TasteRule): string {
  if (rule.sentiment === 'like') {
    return `Taste (${rule.scope}, ${rule.element}, optional motif): ${rule.proposedRule} Use this only if it fits this client. Do not stamp every like onto the page. Rotate motifs across clients.`;
  }
  return `Taste (${rule.scope}, ${rule.element}, avoid): ${rule.proposedRule}`;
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

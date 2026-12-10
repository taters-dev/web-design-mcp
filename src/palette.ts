import { contrastRatio, deltaE, ensureContrast, isSlopColor, oklchToHex, parseHex } from './color.js';

export const PALETTE_DISTANCE = 10;

export interface Palette {
  paper: string;
  ink: string;
  muted: string;
  rule: string;
  accent: string;
}

export interface PaletteCandidate extends Palette {
  name: string;
  contrast: {
    inkOnPaper: number;
    mutedOnPaper: number;
    accentOnPaper: number;
    passesAa: boolean;
  };
}

export type PaletteTemperature = 'warm' | 'cool' | 'neutral' | 'dark-studio' | 'high-contrast';

const HUE_KEYWORDS: { name: string; pattern: RegExp; hue: number }[] = [
  { name: 'sandstone', pattern: /\b(sandstone|sand|desert|dune|mesa)\b/i, hue: 78 },
  { name: 'rust', pattern: /\b(rust|oxide|corten|iron oxide)\b/i, hue: 38 },
  { name: 'copper', pattern: /\b(copper|bronze|penny|brass)\b/i, hue: 58 },
  { name: 'espresso', pattern: /\b(espresso|coffee|roaster|cocoa|chocolate|mocha)\b/i, hue: 48 },
  { name: 'clay', pattern: /\b(clay|terracotta|adobe|brick|ochre)\b/i, hue: 42 },
  { name: 'forest', pattern: /\b(forest|pine|timber|evergreen|cedar|fir)\b/i, hue: 145 },
  { name: 'olive', pattern: /\b(olive|moss|sage|herb|garden)\b/i, hue: 128 },
  { name: 'ocean', pattern: /\b(ocean|sea|coast|coastal|harbor|harbour|marine|navy)\b/i, hue: 248 },
  { name: 'steel', pattern: /\b(steel|iron|metal|industrial|aluminum|aluminium)\b/i, hue: 255 },
  { name: 'slate', pattern: /\b(slate|graphite|charcoal|ink)\b/i, hue: 262 },
  { name: 'amber', pattern: /\b(amber|honey|gold|wheat|straw)\b/i, hue: 88 },
  { name: 'wine', pattern: /\b(wine|burgundy|cellar)\b/i, hue: 22 },
  { name: 'fog', pattern: /\b(fog|mist|linen|clinic|ledger)\b/i, hue: 230 },
];

const TEMPERATURE_HUE: Record<PaletteTemperature, { name: string; hue: number }> = {
  warm: { name: 'clay', hue: 42 },
  cool: { name: 'steel', hue: 250 },
  neutral: { name: 'copper', hue: 55 },
  'dark-studio': { name: 'acid', hue: 128 },
  'high-contrast': { name: 'brick', hue: 28 },
};

export function hashSeed(parts: string[]): number {
  let hash = 2166136261;
  const text = parts.join('\u0000');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function hueForBrief(brief: string | null, temperature: PaletteTemperature): { name: string; hue: number } {
  const text = brief ?? '';
  for (const entry of HUE_KEYWORDS) {
    if (entry.pattern.test(text)) return { name: entry.name, hue: entry.hue };
  }
  return TEMPERATURE_HUE[temperature];
}

export function palettesTooClose(first: Palette, second: Palette): boolean {
  return deltaE(first.accent, second.accent) < PALETTE_DISTANCE;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function withoutSlop(color: string, lightness: number): string {
  if (!isSlopColor(color)) return color;
  const quieter = oklchToHex(lightness, 0.004, 70);
  if (!isSlopColor(quieter)) return quieter;
  return oklchToHex(lightness, 0, 0);
}

function paperSpec(temperature: PaletteTemperature, hue: number): { l: number; c: number; h: number } {
  if (temperature === 'dark-studio') return { l: 0.2, c: 0.012, h: hue };
  if (temperature === 'high-contrast') return { l: 0.995, c: 0.002, h: hue };
  if (temperature === 'neutral') return { l: 0.972, c: 0.004, h: hue };
  if (temperature === 'cool') return { l: 0.962, c: 0.012, h: hue };
  return { l: 0.962, c: 0.02, h: hue };
}

function darkPaper(paper: string): boolean {
  const parsed = parseHex(paper);
  if (!parsed) return false;
  return (parsed.r * 0.2126 + parsed.g * 0.7152 + parsed.b * 0.0722) / 255 < 0.45;
}

/** Walk lightness (and chroma, when the hue is a slop color) until the role clears WCAG. */
export function fitTextColor(input: {
  paper: string;
  hue: number;
  chroma: number;
  startL: number;
  minimum: number;
}): string {
  const towardLight = darkPaper(input.paper);
  const direction = towardLight ? 1 : -1;
  let hue = input.hue;
  let chroma = input.chroma;
  let lightness = input.startL;
  let last = oklchToHex(lightness, chroma, hue);
  for (let step = 0; step < 32; step += 1) {
    const color = oklchToHex(lightness, chroma, hue);
    last = color;
    const slop = isSlopColor(color);
    const clears = contrastRatio(color, input.paper) >= input.minimum;
    if (!slop && clears) return color;
    if (slop) {
      hue = (hue + 26) % 360;
      chroma = Math.max(0.02, chroma - 0.015);
    }
    if (!clears) lightness = Math.min(0.97, Math.max(0.08, lightness + direction * 0.03));
  }
  const fallback = towardLight ? '#f3f1e6' : '#1c140f';
  const safe = isSlopColor(last) ? fallback : last;
  return ensureContrast(safe, input.paper, input.minimum);
}

function buildPalette(hue: number, temperature: PaletteTemperature, accentBias = 0): Palette {
  const paperTone = paperSpec(temperature, hue);
  const paper = withoutSlop(oklchToHex(paperTone.l, paperTone.c, paperTone.h), paperTone.l);
  const onDark = temperature === 'dark-studio';
  const ink = fitTextColor({
    paper,
    hue,
    chroma: onDark ? 0.012 : 0.025,
    startL: onDark ? 0.9 : 0.26,
    minimum: 4.5,
  });
  const muted = fitTextColor({
    paper,
    hue,
    chroma: onDark ? 0.02 : 0.03,
    startL: onDark ? 0.74 : 0.46,
    minimum: 4.5,
  });
  const accentStart = onDark ? 0.8 : temperature === 'high-contrast' ? 0.4 : 0.42;
  const accent = fitTextColor({
    paper,
    hue,
    chroma: temperature === 'neutral' ? 0.11 : 0.13,
    startL: Math.min(0.9, Math.max(0.22, accentStart + accentBias)),
    minimum: 4.5,
  });
  const rule = ensureContrast(oklchToHex(onDark ? 0.32 : 0.88, 0.012, hue), paper, 1.2);
  return { paper, ink, muted, rule, accent };
}

function candidateFrom(palette: Palette, name: string): PaletteCandidate {
  const inkOnPaper = round2(contrastRatio(palette.ink, palette.paper));
  const mutedOnPaper = round2(contrastRatio(palette.muted, palette.paper));
  const accentOnPaper = round2(contrastRatio(palette.accent, palette.paper));
  const slop = [palette.paper, palette.ink, palette.muted, palette.accent].some((color) => isSlopColor(color));
  return {
    ...palette,
    name,
    contrast: {
      inkOnPaper,
      mutedOnPaper,
      accentOnPaper,
      passesAa: !slop && inkOnPaper >= 4.5 && mutedOnPaper >= 4.5 && accentOnPaper >= 4.5,
    },
  };
}

export interface GeneratePaletteInput {
  brief?: string | null;
  temperature: PaletteTemperature;
  seed?: string;
  nonce?: number;
  count?: number;
  avoid?: Palette[];
}

/**
 * Three (or `count`) OKLCH palettes. Hue comes from brief keywords plus the seed.
 * Any candidate within ΔE 10 of an avoided accent, or of another candidate, is reseeded.
 */
export function generatePaletteCandidates(input: GeneratePaletteInput): PaletteCandidate[] {
  const count = input.count ?? 3;
  const brief = input.brief ?? '';
  const base = hueForBrief(brief, input.temperature);
  const nonce = input.nonce ?? 0;
  const seedHue = (hashSeed([brief, input.seed ?? '', input.temperature, String(nonce)]) % 18) - 9;
  const avoid = [...(input.avoid ?? [])];
  const chosen: PaletteCandidate[] = [];

  for (let index = 0; index < count; index += 1) {
    let palette: Palette | null = null;
    let name = base.name;
    for (let attempt = 0; attempt < 28; attempt += 1) {
      const hue = (base.hue + seedHue + index * 54 + attempt * 17 + Math.floor(attempt / 6) * 9 + 3600) % 360;
      const nextName = attempt === 0 && index === 0 ? base.name : `${base.name}-${index + 1}`;
      const built = buildPalette(hue, input.temperature, (index - 1) * 0.07);
      const ready = candidateFrom(built, nextName);
      const distinct = avoid.every((previous) => !palettesTooClose(built, previous));
      const selfDistinct = chosen.every((previous) => !palettesTooClose(built, previous));
      palette = built;
      name = nextName;
      if (distinct && selfDistinct && ready.contrast.passesAa) {
        break;
      }
    }
    const ready = candidateFrom(
      palette ?? buildPalette(base.hue + index * 54, input.temperature, (index - 1) * 0.07),
      name,
    );
    chosen.push(ready);
    avoid.push(ready);
  }

  return chosen;
}

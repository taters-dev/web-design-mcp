export type FontMood = 'editorial-serif' | 'swiss-grotesk' | 'technical-mono' | 'humanist-warm' | 'display-bold';

export interface FontPair {
  id: string;
  display: string;
  text: string;
  mono: string | null;
  href: string | null;
  stackDisplay: string;
  stackText: string;
  note: string;
  h1Ratio: number;
  moods: readonly FontMood[];
  keywords: RegExp;
  defaultFor?: FontMood;
}

const SERIF = '"Iowan Old Style", Palatino, Georgia, serif';
const SANS = '"Avenir Next", "Segoe UI", sans-serif';
const COND = '"Arial Narrow", "Avenir Next Condensed", sans-serif';

function href(families: string[]): string {
  const query = families.map((family) => `family=${family.replace(/ /g, '+')}`).join('&');
  return `https://fonts.googleapis.com/css2?${query}&display=swap`;
}

function pair(input: {
  id: string;
  display: string;
  text: string;
  displaySpec: string;
  textSpec?: string;
  mono?: string;
  monoSpec?: string;
  moods: readonly FontMood[];
  keywords: RegExp;
  note: string;
  h1Ratio: number;
  defaultFor?: FontMood;
  displayFallback?: string;
  textFallback?: string;
}): FontPair {
  const specs = [input.displaySpec];
  if (input.textSpec && input.text !== input.display) specs.push(input.textSpec);
  if (input.monoSpec) specs.push(input.monoSpec);
  const same = input.display === input.text;
  return {
    id: input.id,
    display: input.display,
    text: input.text,
    mono: input.mono ?? null,
    href: href(specs),
    stackDisplay: `"${input.display}", ${input.displayFallback ?? (same ? SANS : SERIF)}`,
    stackText: `"${input.text}", ${input.textFallback ?? SANS}`,
    note: input.note,
    h1Ratio: input.h1Ratio,
    moods: input.moods,
    keywords: input.keywords,
    defaultFor: input.defaultFor,
  };
}

export const FONT_PAIRS: readonly FontPair[] = [
  pair({
    id: 'barlow-condensed-work-sans',
    display: 'Barlow Condensed',
    text: 'Work Sans',
    displaySpec: 'Barlow Condensed:wght@600;700',
    textSpec: 'Work Sans:wght@400;500',
    moods: ['display-bold'],
    keywords: /\b(construction|contractor|roof\w*|plumb\w*|hvac|trades|industrial|warehouse|fabricat\w*|remodel)\b/i,
    note: 'Barlow Condensed for the job name. Work Sans for the specs. No third family.',
    h1Ratio: 3.6,
    displayFallback: COND,
  }),
  pair({
    id: 'oswald-work-sans',
    display: 'Oswald',
    text: 'Work Sans',
    displaySpec: 'Oswald:wght@500;600',
    textSpec: 'Work Sans:wght@400;500',
    moods: ['display-bold'],
    keywords: /\b(steel|welding|mechanic|garage|freight|hauling|masonry|concrete)\b/i,
    note: 'Oswald only on the H1. Work Sans for everything a person has to read.',
    h1Ratio: 3.4,
    displayFallback: COND,
  }),
  pair({
    id: 'space-grotesk-work-sans',
    display: 'Space Grotesk',
    text: 'Work Sans',
    displaySpec: 'Space Grotesk:wght@500;600',
    textSpec: 'Work Sans:wght@400;500',
    moods: ['display-bold', 'technical-mono'],
    keywords: /\b(hardware|robot|industrial design|tooling|maker)\b/i,
    note: 'Space Grotesk for the name. Work Sans for the body. Technical, not a startup gradient.',
    h1Ratio: 3,
  }),
  pair({
    id: 'big-shoulders-source-sans',
    display: 'Big Shoulders Display',
    text: 'Source Sans 3',
    displaySpec: 'Big Shoulders Display:wght@600;700',
    textSpec: 'Source Sans 3:wght@400;500',
    moods: ['display-bold'],
    keywords: /\b(sign|poster|shopfront|gym|fitness|training|coach)\b/i,
    note: 'Big Shoulders Display for one headline. Source Sans 3 for the rest.',
    h1Ratio: 4,
    displayFallback: COND,
  }),
  pair({
    id: 'fraunces-source-sans',
    display: 'Fraunces',
    text: 'Source Sans 3',
    displaySpec: 'Fraunces:opsz,wght@9..144,560;9..144,650',
    textSpec: 'Source Sans 3:wght@400;500',
    moods: ['editorial-serif'],
    keywords: /\b(coffee|roaster|bakery|editorial|journal|heritage|press)\b/i,
    defaultFor: 'editorial-serif',
    note: 'Fraunces for the headline and one quote. Source Sans 3 for everything else.',
    h1Ratio: 3.8,
  }),
  pair({
    id: 'newsreader-outfit',
    display: 'Newsreader',
    text: 'Outfit',
    displaySpec: 'Newsreader:opsz,wght@6..72,500;6..72,600',
    textSpec: 'Outfit:wght@400;500',
    moods: ['editorial-serif', 'humanist-warm'],
    keywords: /\b(supper|ceramic|craft|restaurant|maker|food|bread|kitchen)\b/i,
    defaultFor: 'humanist-warm',
    note: 'Newsreader for the name. Outfit for the body and the UI. No script face.',
    h1Ratio: 3,
  }),
  pair({
    id: 'instrument-serif-sans',
    display: 'Instrument Serif',
    text: 'Instrument Sans',
    displaySpec: 'Instrument Serif',
    textSpec: 'Instrument Sans:wght@400;500',
    moods: ['editorial-serif'],
    keywords: /\b(essay|magazine|quarterly|imprint|foundry|type)\b/i,
    note: 'Instrument Serif for the title. Instrument Sans for the text. One drawing, two cuts.',
    h1Ratio: 3.5,
  }),
  pair({
    id: 'lora-source-sans',
    display: 'Lora',
    text: 'Source Sans 3',
    displaySpec: 'Lora:wght@500;600',
    textSpec: 'Source Sans 3:wght@400;500',
    moods: ['editorial-serif', 'humanist-warm'],
    keywords: /\b(story|author|library|book|archive|history|inn)\b/i,
    note: 'Lora for headlines. Source Sans 3 for the column. Keep the measure near 66ch.',
    h1Ratio: 3.2,
  }),
  pair({
    id: 'spectral-karla',
    display: 'Spectral',
    text: 'Karla',
    displaySpec: 'Spectral:wght@500;600',
    textSpec: 'Karla:wght@400;500',
    moods: ['editorial-serif'],
    keywords: /\b(law|attorney|legal|counsel|brief)\b/i,
    note: 'Spectral for the firm name. Karla for the reading text. No blackletter.',
    h1Ratio: 3.3,
  }),
  pair({
    id: 'crimson-outfit',
    display: 'Crimson Pro',
    text: 'Outfit',
    displaySpec: 'Crimson Pro:wght@500;600',
    textSpec: 'Outfit:wght@400;500',
    moods: ['humanist-warm', 'editorial-serif'],
    keywords: /\b(wedding|floral|apothecary|soap|candle|cloth)\b/i,
    note: 'Crimson Pro for the name. Outfit for prices and UI. Do not add a script.',
    h1Ratio: 3.4,
  }),
  pair({
    id: 'ibm-plex',
    display: 'IBM Plex Sans',
    text: 'IBM Plex Sans',
    mono: 'IBM Plex Mono',
    displaySpec: 'IBM Plex Sans:wght@400;500;600',
    monoSpec: 'IBM Plex Mono:wght@400;500',
    moods: ['technical-mono'],
    keywords: /\b(code|developer|api|docs|terminal|cli|technical|documentation)\b/i,
    defaultFor: 'technical-mono',
    note: 'Plex Sans for reading. Plex Mono for labels and keys only, never for a paragraph.',
    h1Ratio: 2.2,
  }),
  pair({
    id: 'plus-jakarta-jetbrains',
    display: 'Plus Jakarta Sans',
    text: 'Plus Jakarta Sans',
    mono: 'JetBrains Mono',
    displaySpec: 'Plus Jakarta Sans:wght@500;600',
    monoSpec: 'JetBrains Mono:wght@400;500',
    moods: ['technical-mono'],
    keywords: /\b(ios|saas|software|dashboard|startup|product|app)\b/i,
    note: 'Plus Jakarta Sans for the product. JetBrains Mono for labels only.',
    h1Ratio: 2.4,
  }),
  pair({
    id: 'red-hat',
    display: 'Red Hat Display',
    text: 'Red Hat Text',
    displaySpec: 'Red Hat Display:wght@500;600',
    textSpec: 'Red Hat Text:wght@400;500',
    moods: ['technical-mono', 'swiss-grotesk'],
    keywords: /\b(platform|devops|cloud|infra|infrastructure)\b/i,
    note: 'Red Hat Display for the title. Red Hat Text for the body. One accent, no glow.',
    h1Ratio: 2.6,
  }),
  pair({
    id: 'schibsted-grotesk',
    display: 'Schibsted Grotesk',
    text: 'Schibsted Grotesk',
    displaySpec: 'Schibsted Grotesk:wght@400;500;600',
    moods: ['swiss-grotesk'],
    keywords: /\b(swiss|gallery index|wayfinding|municipal)\b/i,
    defaultFor: 'swiss-grotesk',
    note: 'One grotesque. Hierarchy comes from size and a single rule, not a second family.',
    h1Ratio: 3.2,
  }),
  pair({
    id: 'familjen-grotesk',
    display: 'Familjen Grotesk',
    text: 'Familjen Grotesk',
    displaySpec: 'Familjen Grotesk:wght@500;600',
    moods: ['swiss-grotesk'],
    keywords: /\b(clinic|dental|practice|directory|civic|transit)\b/i,
    note: 'One family. The H1 is larger, not a different costume.',
    h1Ratio: 2.8,
  }),
  pair({
    id: 'libre-franklin',
    display: 'Libre Franklin',
    text: 'Libre Franklin',
    displaySpec: 'Libre Franklin:wght@500;600',
    moods: ['swiss-grotesk'],
    keywords: /\b(guide|harbor|harbour|ledger|coastal|map)\b/i,
    note: 'Libre Franklin throughout. A navy rule can mark the action. Do not add a serif.',
    h1Ratio: 3,
  }),
  pair({
    id: 'archivo',
    display: 'Archivo',
    text: 'Archivo',
    displaySpec: 'Archivo:wght@500;600',
    moods: ['swiss-grotesk', 'display-bold'],
    keywords: /\b(studio|archive|identity|brand studio)\b/i,
    note: 'Archivo alone. Tight tracking on the name, normal tracking on the paragraph.',
    h1Ratio: 3.3,
  }),
  pair({
    id: 'cormorant-outfit',
    display: 'Cormorant Garamond',
    text: 'Outfit',
    displaySpec: 'Cormorant Garamond:wght@500;600',
    textSpec: 'Outfit:wght@400;500',
    moods: ['editorial-serif', 'display-bold'],
    keywords: /\b(luxury|couture|jewelry|jewellery|perfume|atelier|hotel)\b/i,
    note: 'Cormorant Garamond for the name only. Outfit for body and UI. No gold gradient.',
    h1Ratio: 4.2,
  }),
  pair({
    id: 'syne-public-sans',
    display: 'Syne',
    text: 'Public Sans',
    displaySpec: 'Syne:wght@600;700',
    textSpec: 'Public Sans:wght@400;500',
    moods: ['display-bold'],
    keywords: /\b(portfolio|poster|exhibition|fashion|gallery)\b/i,
    defaultFor: 'display-bold',
    note: 'Syne only for the H1. Public Sans for the rest. Do not set body copy in the display face.',
    h1Ratio: 4.2,
  }),
  pair({
    id: 'bitter-karla',
    display: 'Bitter',
    text: 'Karla',
    displaySpec: 'Bitter:wght@500;600',
    textSpec: 'Karla:wght@400;500',
    moods: ['humanist-warm'],
    keywords: /\b(farm|orchard|mill|butcher|grocer|market)\b/i,
    note: 'Bitter for the name. Karla for the list and the address. Name the material.',
    h1Ratio: 3.1,
  }),
];

export interface FontRecord {
  id: string;
  display: string;
  text: string;
}

function hashSeed(parts: string[]): number {
  let hash = 2166136261;
  const text = parts.join('\u0000');
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function scorePair(pair: FontPair, mood: FontMood, brief: string): number {
  let score = pair.moods.includes(mood) ? 4 : 0;
  if (brief && pair.keywords.test(brief)) score += 6;
  if (pair.defaultFor === mood) score += 3;
  return score;
}

export function selectFontPair(input: {
  brief: string | null;
  mood: FontMood;
  seed?: string;
  avoid?: { display: string; text: string } | null;
}): FontPair {
  const brief = input.brief ?? '';
  const ranked = [...FONT_PAIRS]
    .map((entry) => ({ entry, score: scorePair(entry, input.mood, brief) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const rank = hashSeed([brief, input.seed ?? '', input.mood]);
      return hashSeed([a.entry.id, String(rank)]) - hashSeed([b.entry.id, String(rank)]);
    });
  const pool = ranked.length > 0 ? ranked.map((item) => item.entry) : FONT_PAIRS.filter((entry) => entry.moods.includes(input.mood));
  const usable = pool.length > 0 ? pool : [...FONT_PAIRS];
  if (input.avoid) {
    const next = usable.find((entry) => entry.display !== input.avoid?.display || entry.text !== input.avoid?.text);
    if (next) return next;
  }
  return usable[0] ?? FONT_PAIRS[0];
}

const SLOP_FAMILIES = new Set([
  'inter',
  'roboto',
  'poppins',
  'montserrat',
  'open sans',
  'lato',
  'arial',
  'helvetica',
  'comic sans ms',
  'papyrus',
  'impact',
]);

export function findPairByFamily(family: string | null | undefined): FontPair | null {
  if (!family) return null;
  const name = family.trim().toLowerCase();
  if (!name || SLOP_FAMILIES.has(name)) return null;
  return (
    FONT_PAIRS.find((entry) => entry.display.toLowerCase() === name || entry.text.toLowerCase() === name || entry.mono?.toLowerCase() === name) ??
    null
  );
}

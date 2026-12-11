export interface ThemeTokens {
  paper: string;
  ink: string;
  muted: string;
  rule: string;
  accent: string;
}

export interface Theme {
  id: string;
  name: string;
  tagline: string;
  bestFor: string;
  typography: {
    display: string;
    text: string;
    note: string;
    bodySize: string;
    scale: string;
    lineLength: string;
  };
  tokens: ThemeTokens;
  spacing: string;
  colorDiscipline: string;
  antiPatterns: string[];
  /** Axes for create_design_system. A shortcut, not a ceiling. */
  shortcut: {
    layout: 'editorial' | 'asymmetric-split' | 'dense-tool' | 'single-column-showcase' | 'directory-grid';
    typography: 'editorial-serif' | 'swiss-grotesk' | 'technical-mono' | 'humanist-warm' | 'display-bold';
    colorTemperature: 'warm' | 'cool' | 'neutral' | 'dark-studio' | 'high-contrast';
  };
  /** Full stylesheet for an HTML fragment. Full documents only receive the variables. */
  css: string;
  /** :root variables only, safe to inject into a finished document. */
  variablesCss: string;
}

interface Palette {
  paper: string;
  ink: string;
  muted: string;
  rule: string;
  accent: string;
  display: string;
  text: string;
  mono?: string;
  fontHref?: string;
  extras?: string;
}

function stylesheet(palette: Palette, extrasOnly = false): { css: string; variablesCss: string } {
  const variablesCss = `:root {
  --paper: ${palette.paper};
  --ink: ${palette.ink};
  --muted: ${palette.muted};
  --rule: ${palette.rule};
  --accent: ${palette.accent};
  --display: ${palette.display};
  --text: ${palette.text};
  --mono: ${palette.mono ?? palette.text};
}`;
  if (extrasOnly) return { css: variablesCss, variablesCss };
  const imports = palette.fontHref ? `@import url("${palette.fontHref}");\n` : '';
  const css = `${imports}${variablesCss}
* { box-sizing: border-box; }
html, body { margin: 0; }
body {
  background: var(--paper);
  color: var(--ink);
  font-family: var(--text);
  font-size: 18px;
  line-height: 1.5;
  padding: 32px 24px 96px;
}
h1, h2 {
  font-family: var(--display);
  font-weight: 560;
  letter-spacing: -0.03em;
  line-height: 1.02;
  margin: 0 0 16px;
}
h1 { font-size: clamp(2.5rem, 6vw, 4.25rem); max-width: 14ch; }
p, li, dd { max-width: 66ch; }
a { color: var(--accent); }
img, video, svg { max-width: 100%; height: auto; }
small, .meta {
  font-family: var(--mono);
  font-size: 0.78rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--muted);
}
button, input, select, textarea, summary, nav a, header a, footer a {
  font-family: inherit;
  min-height: 44px;
  min-width: 44px;
}
${palette.extras ?? ''}`;
  return { css, variablesCss };
}

function theme(
  partial: Omit<Theme, 'css' | 'variablesCss' | 'tokens'> & { palette: Palette },
): Theme {
  const sheets = stylesheet(partial.palette);
  const { palette, ...rest } = partial;
  return {
    ...rest,
    tokens: {
      paper: palette.paper,
      ink: palette.ink,
      muted: palette.muted,
      rule: palette.rule,
      accent: palette.accent,
    },
    css: sheets.css,
    variablesCss: sheets.variablesCss,
  };
}

const EDITORIAL_FONTS =
  'https://fonts.googleapis.com/css2?family=Fraunces:opsz,wght@9..144,520;9..144,600&family=Source+Sans+3:wght@400;500&display=swap';
const PLEX_FONTS =
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@400;500;600&family=IBM+Plex+Mono:wght@400;500&display=swap';
const TACTILE_FONTS =
  'https://fonts.googleapis.com/css2?family=Newsreader:opsz,wght@6..72,480;6..72,600&family=Outfit:wght@400;500&display=swap';
const COASTAL_FONTS =
  'https://fonts.googleapis.com/css2?family=Libre+Franklin:wght@480;600&family=Public+Sans:wght@400;500&display=swap';

export const THEMES: Theme[] = [
  theme({
    id: 'editorial-warm-paper',
    name: 'Editorial Warm Paper',
    tagline: 'A magazine page, not a startup hero.',
    bestFor: 'Studios, shops, suppers, journals, and anyone whose work is a physical thing.',
    shortcut: { layout: 'editorial', typography: 'editorial-serif', colorTemperature: 'warm' },
    typography: {
      display: 'Fraunces',
      text: 'Source Sans 3',
      note: 'Fraunces for the headline and one pull quote. Source Sans 3 for everything else. Do not add a third face for the nav.',
      bodySize: '18–19px',
      scale: 'Editorial, about 1.5. H1 around 3.5–4.5× the body.',
      lineLength: '62–66ch',
    },
    spacing: '8pt rhythm. 16 inside a paragraph group, 96 between sections.',
    colorDiscipline: '60% warm paper, 30% ink and hairline rules, 10% a dark terracotta used on one link.',
    antiPatterns: [
      'Do not center the headline, then left-align the paragraph, then center a row of cards.',
      'Do not put an uppercase eyebrow above the H1, or a bordered card around every section. The type and the paper do the work.',
      'Do not put the accent behind a pill button. Underline the one action instead.',
      'Do not use Inter, a purple gradient, or a stock photo washed with a tint.',
      'Do not invent a testimonial. Quote a real person or describe the work.',
    ],
    palette: {
      paper: '#f4f0e6',
      ink: '#1e1a16',
      muted: '#5e584e',
      rule: '#ddd4c4',
      accent: '#6e2f1c',
      display: '"Fraunces", "Iowan Old Style", Palatino, Georgia, serif',
      text: '"Source Sans 3", "Avenir Next", "Segoe UI", sans-serif',
      fontHref: EDITORIAL_FONTS,
      extras: `body { padding: 32px 48px 120px; }
h1 { font-weight: 560; letter-spacing: -0.035em; line-height: 0.96; }
a { text-underline-offset: 0.18em; }
blockquote {
  font-family: var(--display);
  font-weight: 520;
  font-style: italic;
  font-size: clamp(1.6rem, 3vw, 2.2rem);
  line-height: 1.2;
  max-width: 18ch;
  margin: 32px 0;
}`,
    },
  }),
  theme({
    id: 'swiss-minimal',
    name: 'Swiss Minimal',
    tagline: 'One grotesque, a black rule, a red mark.',
    bestFor: 'Portfolios, tools, and pages that should feel engineered rather than decorated.',
    shortcut: { layout: 'asymmetric-split', typography: 'swiss-grotesk', colorTemperature: 'high-contrast' },
    typography: {
      display: 'Helvetica Neue',
      text: 'Helvetica Neue',
      note: 'One family only. Hierarchy comes from size and a single red underline, not from a display font.',
      bodySize: '18px',
      scale: 'Perfect fourth, 1.333. Large type, tight leading, lots of paper.',
      lineLength: '60–66ch',
    },
    spacing: '8pt rhythm, with more empty paper than you think you need. Sections separated by a 1px black rule.',
    colorDiscipline: '60% off-white, 30% black text and rules, 10% a single red (#c10500) on the action underline.',
    antiPatterns: [
      'Do not round corners. Do not add drop shadows. Do not use cards.',
      'Do not import Inter, Roboto, or a geometric display font beside Helvetica.',
      'Do not center the layout. Swiss is a grid with a hard left edge.',
      'Do not use more than one accent, and do not fill a region with the red.',
    ],
    palette: {
      paper: '#f7f7f5',
      ink: '#111111',
      muted: '#4d4d4d',
      rule: '#111111',
      accent: '#c10500',
      display: '"Helvetica Neue", Helvetica, Arial, sans-serif',
      text: '"Helvetica Neue", Helvetica, Arial, sans-serif',
      extras: `h1 { font-weight: 500; letter-spacing: -0.045em; }
a { color: var(--ink); text-decoration-color: var(--accent); text-decoration-thickness: 2px; text-underline-offset: 0.16em; }
hr, .rule { border: 0; border-top: 1px solid var(--ink); margin: 48px 0; }`,
    },
  }),
  theme({
    id: 'dark-technical-studio',
    name: 'Dark Technical Studio',
    tagline: 'Near-black paper, a bone ink, one acid rule.',
    bestFor: 'Developer tools, hardware, and studios that want night mode without a neon costume.',
    shortcut: { layout: 'dense-tool', typography: 'technical-mono', colorTemperature: 'dark-studio' },
    typography: {
      display: 'IBM Plex Sans',
      text: 'IBM Plex Sans',
      note: 'Plex Sans for reading. Plex Mono for a spec or a single caption, never for a paragraph and not as a kicker on every section.',
      bodySize: '17–18px',
      scale: 'Minor third, 1.25, with one large step for the H1.',
      lineLength: '62–68ch',
    },
    spacing: '8pt rhythm. Tight inside spec lists (8–16), open between sections (64–96).',
    colorDiscipline: '60% near-black ground, 30% bone text, 10% acid lime used as a 2px rule or a single link.',
    antiPatterns: [
      'Do not add purple glow, glassmorphism, or a gradient mesh behind the hero.',
      'Do not set body copy in monospace. Mono is for labels, keys, and code.',
      'Do not use pure #000 or pure #fff. The paper is #10110f and the ink is #e7e4dc.',
      'Do not sprinkle the lime on every icon. One rule, one action.',
    ],
    palette: {
      paper: '#10110f',
      ink: '#e7e4dc',
      muted: '#b7b3a6',
      rule: '#2c2d2a',
      accent: '#c6f135',
      display: '"IBM Plex Sans", "Helvetica Neue", sans-serif',
      text: '"IBM Plex Sans", "Helvetica Neue", sans-serif',
      mono: '"IBM Plex Mono", ui-monospace, monospace',
      fontHref: PLEX_FONTS,
      extras: `body { border-top: 2px solid var(--accent); }
a { color: var(--accent); text-decoration-thickness: 1px; }
h1 { font-weight: 500; letter-spacing: -0.03em; }`,
    },
  }),
  theme({
    id: 'tactile-craft',
    name: 'Tactile Craft',
    tagline: 'Clay, olive, and a typeface that looks printed.',
    bestFor: 'Makers, small batches, workshops, and food. The page should feel held, not rendered.',
    shortcut: { layout: 'editorial', typography: 'humanist-warm', colorTemperature: 'warm' },
    typography: {
      display: 'Newsreader',
      text: 'Outfit',
      note: 'Newsreader for headlines and the one pull quote. Outfit for UI and body. No script font, no handwriting font.',
      bodySize: '18px',
      scale: 'Perfect fourth leaning editorial. H1 about 3× the body.',
      lineLength: '58–66ch',
    },
    spacing: '8pt rhythm. Sections divided by a hairline, not by a shadow or a card.',
    colorDiscipline: '60% clay paper, 30% brown-black ink, 10% ochre on one underline.',
    antiPatterns: [
      'Do not fake craft with torn-paper edges, drop shadows, or a kraft-paper texture PNG.',
      'Do not use emoji as feature icons. Name the material instead.',
      'Do not say "handmade" without saying what the hands did.',
      'Do not round everything into soft pills. A 1px rule is more tactile than a blur.',
    ],
    palette: {
      paper: '#f3ecdf',
      ink: '#2a241c',
      muted: '#514a40',
      rule: '#e0d3c0',
      accent: '#6f470c',
      display: '"Newsreader", "Iowan Old Style", Georgia, serif',
      text: 'Outfit, "Avenir Next", "Segoe UI", sans-serif',
      fontHref: TACTILE_FONTS,
      extras: `body { box-shadow: inset 0 0 0 1px var(--rule); }
a { text-underline-offset: 0.2em; }
blockquote { font-family: var(--display); font-style: italic; font-size: 1.7rem; line-height: 1.25; max-width: 20ch; }`,
    },
  }),
  theme({
    id: 'coastal-ledger',
    name: 'Coastal Ledger',
    tagline: 'A fog-colored ledger. Navy ink, one sea-glass rule.',
    bestFor: 'Services with a place attached: guides, clinics, inns, and practices. Calm, not "startup blue."',
    shortcut: { layout: 'directory-grid', typography: 'swiss-grotesk', colorTemperature: 'cool' },
    typography: {
      display: 'Libre Franklin',
      text: 'Public Sans',
      note: 'Libre Franklin for the name and H1. Public Sans for the ledger: lists, prices, times. Two grotesques, clearly different jobs.',
      bodySize: '18px',
      scale: 'Minor third. Quiet sizes. The hierarchy is the ledger grid, not giant type.',
      lineLength: '60–66ch',
    },
    spacing: '8pt rhythm. Definition lists with a consistent label column (8rem) and 16px of row padding.',
    colorDiscipline: '60% fog, 30% navy ink, 10% a deep sea-glass used once, as an underline or a 2px top rule.',
    antiPatterns: [
      'Do not use a blue-to-purple gradient or a beach photograph as the hero.',
      'Do not build three equal "Our mission / Our vision / Our values" cards.',
      'Do not make the accent a bright sky blue. The sea-glass is dark enough to be text.',
      'Do not center a signup form over a washed-out landscape.',
    ],
    palette: {
      paper: '#eef1ee',
      ink: '#1a2428',
      muted: '#3e4f4e',
      rule: '#d5ddd8',
      accent: '#16574b',
      display: '"Libre Franklin", "Avenir Next", "Segoe UI", sans-serif',
      text: '"Public Sans", "Avenir Next", "Segoe UI", sans-serif',
      fontHref: COASTAL_FONTS,
      extras: `body { border-top: 2px solid var(--accent); }
dl { max-width: 40rem; }
dt { color: var(--muted); }
a { text-underline-offset: 0.18em; }`,
    },
  }),
];

const BY_ID = new Map(THEMES.map((item) => [item.id, item]));

export function listThemes(): Theme[] {
  return THEMES;
}

export function getTheme(id: string): Theme | undefined {
  return BY_ID.get(id);
}

export function themeSummary(item: Theme) {
  return {
    id: item.id,
    name: item.name,
    tagline: item.tagline,
    bestFor: item.bestFor,
    typography: item.typography,
    tokens: item.tokens,
    spacing: item.spacing,
    colorDiscipline: item.colorDiscipline,
    antiPatterns: item.antiPatterns,
    shortcut: {
      layout: item.shortcut.layout,
      typography: item.shortcut.typography,
      color_temperature: item.shortcut.colorTemperature,
    },
    note: 'Shortcut into create_design_system. Pass this id as shortcut, then change one axis so the page is not a copy of the preset.',
  };
}

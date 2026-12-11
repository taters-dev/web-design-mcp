import type { Browser, Route } from 'playwright';
import { getBrowser } from './browser.js';
import { isSlopColor } from './color.js';
import { collectInspiration, type InspirationRaw } from './inspiration-dom.js';
import { show } from './page.js';
import { assertPublicHttpUrl } from './ssrf.js';

export type RadiusFeel = 'sharp' | 'subtle' | 'rounded';
export type Density = 'airy' | 'balanced' | 'compact';

export interface InspirationTokens {
  surface: string;
  ink: string;
  muted: string | null;
  accent: string | null;
  displayFamily: string | null;
  bodyFamily: string | null;
  h1ToBodyRatio: number | null;
  radius: RadiusFeel;
  density: Density;
}

export interface InspirationBrief {
  kind: 'inspiration-brief';
  warning: string;
  source: { previewId?: string; url?: string; title: string };
  tokens: InspirationTokens;
  structure: {
    columns: number;
    alignment: 'left' | 'center';
    measureCh: number | null;
    cue: string;
  };
  borrow: string[];
  doNotCopy: string[];
}

export async function extractFromPreviewHtml(html: string, previewId: string): Promise<InspirationBrief> {
  const raw = await readPage({ kind: 'html', html });
  return toBrief(raw, { previewId });
}

export async function extractFromPublicUrl(url: string, browser?: Browser): Promise<InspirationBrief> {
  const target = await assertPublicHttpUrl(url);
  const raw = await readPage({ kind: 'url', url: target.toString() }, browser);
  return toBrief(raw, { url: target.toString() });
}

async function readPage(target: { kind: 'html'; html: string } | { kind: 'url'; url: string }, browser?: Browser): Promise<InspirationRaw> {
  const active = browser ?? (await getBrowser());
  if (target.kind === 'url') {
    const context = await active.newContext({
      viewport: { width: 1440, height: 900 },
      deviceScaleFactor: 1,
      colorScheme: 'light',
    });
    await context.route('**/*', (route) => guardRequest(route));
    const page = await context.newPage();
    try {
      await show(page, target);
      return await page.evaluate(collectInspiration);
    } finally {
      await page.close();
      await context.close();
    }
  }
  const page = await active.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 1,
    colorScheme: 'light',
  });
  try {
    await show(page, target);
    return await page.evaluate(collectInspiration);
  } finally {
    await page.close();
  }
}

async function guardRequest(route: Route): Promise<void> {
  const requestUrl = route.request().url();
  if (requestUrl.startsWith('data:') || requestUrl.startsWith('blob:') || requestUrl.startsWith('about:')) {
    await route.continue();
    return;
  }
  try {
    await assertPublicHttpUrl(requestUrl);
    await route.continue();
  } catch {
    await route.abort();
  }
}

function toBrief(raw: InspirationRaw, source: { previewId?: string; url?: string }): InspirationBrief {
  const surface = raw.backgrounds[0]?.hex ?? '#ffffff';
  const ink = raw.textColors.find((item) => item.hex !== raw.linkColor)?.hex ?? raw.textColors[0]?.hex ?? '#111111';
  const muted = raw.textColors.find((item) => item.hex !== ink && item.hex !== raw.linkColor)?.hex ?? null;
  const accent = raw.linkColor && raw.linkColor !== ink && !isSlopColor(raw.linkColor) ? raw.linkColor : null;
  const ratio =
    raw.h1FontSize && raw.bodyFontSize ? Math.round((raw.h1FontSize / raw.bodyFontSize) * 10) / 10 : null;
  const radius = radiusFeel(raw.radii);
  const density = densityFeel(raw);
  const alignment = raw.centeredText ? 'center' : 'left';
  return {
    kind: 'inspiration-brief',
    warning: 'Vibe only. Do not copy wording, images, components, or the layout.',
    source: { ...source, title: raw.title },
    tokens: {
      surface,
      ink,
      muted,
      accent,
      displayFamily: raw.displayFamily,
      bodyFamily: raw.bodyFamily,
      h1ToBodyRatio: ratio,
      radius,
      density,
    },
    structure: {
      columns: raw.maxColumns,
      alignment,
      measureCh: raw.measureCh,
      cue: structureCue(raw, alignment),
    },
    borrow: [
      density === 'airy' ? 'Leave real space between sections.' : 'Keep the rhythm tight and even.',
      radius === 'sharp' ? 'Keep corners square.' : `Corners feel ${radius}. Use that once, not on every box.`,
      accent ? 'One accent is enough. Put it on the action, not on a row of icons.' : 'The page has no separate accent. Do not invent a gradient to compensate.',
      ratio && ratio >= 1.8 ? 'Keep a clear jump from body text to the headline.' : 'The headline barely separates from the body. Make the jump larger.',
    ],
    doNotCopy: [
      'Sentences, headlines, and proper names from the reference.',
      'Photographs, icons, and illustrations.',
      'The exact grid, card count, and section order.',
      'A card grid, an eyebrow on every section, or a numbered 01 / 02 / 03 kicker system.',
      'More than two font families, even if the reference uses more.',
    ],
  };
}

function radiusFeel(radii: number[]): RadiusFeel {
  if (radii.length === 0) return 'sharp';
  const sorted = [...radii].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)] ?? 0;
  const roundedShare = radii.filter((value) => value >= 12).length / radii.length;
  if (median <= 2 && roundedShare < 0.25) return 'sharp';
  if (median <= 10) return 'subtle';
  return 'rounded';
}

function densityFeel(raw: InspirationRaw): Density {
  if (raw.sectionGap >= 72 || (raw.lineHeight >= 1.55 && raw.bodyPadding >= 40)) return 'airy';
  if (raw.sectionGap > 0 && raw.sectionGap <= 36 && raw.lineHeight <= 1.4) return 'compact';
  if (raw.bodyPadding <= 16 && raw.lineHeight <= 1.35) return 'compact';
  return 'balanced';
}

function structureCue(raw: InspirationRaw, alignment: 'left' | 'center'): string {
  const measure = raw.measureCh === null ? 'an open column' : `about ${Math.round(raw.measureCh)} characters`;
  const columns = raw.maxColumns <= 1 ? 'one column' : `${raw.maxColumns} columns`;
  const align = alignment === 'center' ? 'Centered text.' : 'Text is left-aligned.';
  return `${align} The reading width is ${measure}, set in ${columns}. Borrow the proportion, then write a new structure.`;
}

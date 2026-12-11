import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { Browser } from 'playwright';
import { getBrowser } from './browser.js';
import { show, type RenderTarget } from './page.js';
import { mediaKey, type PublicUrls, type Storage } from './storage.js';

export interface SavedImage {
  label: string;
  filename: string;
  url: string;
  width: number;
  height: number;
  base64: string;
}

export interface CritiqueRubric {
  prompt: string;
  lookFor: string[];
}

export const CRITIQUE_RUBRIC: CritiqueRubric = {
  prompt:
    'Would an agency designer spot this as a template? Name the 3 most generic elements and give specific CSS/layout fixes.',
  lookFor: [
    'A hero headline that still works if you swap in a competitor’s name.',
    'Three sections in a row with the same columns, cards, or label-and-blurb skeleton.',
    'Stats, features, prices, or projects sitting in bordered or filled cards instead of on the open canvas.',
    'Tiny uppercase eyebrows, 01 / kickers, or corner tags cluttering headlines and photographs.',
    'The same full-bleed hero or the same card grid that would fit a different client.',
    'Default type, a large radius on every box, or a purple, cyan, or pink accent.',
  ],
};

export interface ScreenshotSet {
  images: SavedImage[];
  critiqueRubric: CritiqueRubric;
}

export interface Walkthrough {
  filename: string;
  url: string;
  contentType: string;
  durationSeconds: number | null;
  width: number;
  height: number;
  keyframes: SavedImage[];
}

const VIEWPORTS = {
  desktop: { width: 1440, height: 900 },
  mobile: { width: 390, height: 844 },
} as const;

function id(): string {
  return randomBytes(4).toString('hex');
}

async function savePng(
  storage: Storage,
  urls: PublicUrls,
  filename: string,
  label: string,
  png: Buffer,
): Promise<SavedImage> {
  await storage.put(mediaKey(filename), png, 'image/png');
  return {
    label,
    filename,
    url: urls.media(filename),
    width: png.readUInt32BE(16),
    height: png.readUInt32BE(20),
    base64: png.toString('base64'),
  };
}

export async function captureScreenshots(
  target: RenderTarget,
  storage: Storage,
  urls: PublicUrls,
  browser?: Browser,
): Promise<ScreenshotSet> {
  const active = browser ?? (await getBrowser());
  const stamp = id();
  const images: SavedImage[] = [];
  for (const [name, viewport] of Object.entries(VIEWPORTS) as [keyof typeof VIEWPORTS, (typeof VIEWPORTS)[keyof typeof VIEWPORTS]][]) {
    const page = await active.newPage({ viewport, deviceScaleFactor: 1, colorScheme: 'light' });
    try {
      await show(page, target);
      const fold = await page.screenshot({ type: 'png' });
      const full = await page.screenshot({ type: 'png', fullPage: true });
      images.push(
        await savePng(storage, urls, `${stamp}-${name}-fold.png`, `${name} above the fold (${viewport.width}×${viewport.height})`, fold),
      );
      images.push(
        await savePng(storage, urls, `${stamp}-${name}-full.png`, `${name} full page (${viewport.width}px wide)`, full),
      );
    } finally {
      await page.close();
    }
  }
  return { images, critiqueRubric: CRITIQUE_RUBRIC };
}

async function smoothScroll(page: import('playwright').Page, targetY: number): Promise<void> {
  await page.evaluate(async (y) => {
    const start = window.scrollY;
    const distance = y - start;
    const duration = 1600;
    const started = performance.now();
    await new Promise<void>((resolve) => {
      const step = (now: number) => {
        const t = Math.min(1, (now - started) / duration);
        const eased = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;
        window.scrollTo(0, start + distance * eased);
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }, targetY);
}

export async function recordWalkthrough(
  target: RenderTarget,
  storage: Storage,
  urls: PublicUrls,
  viewportName: keyof typeof VIEWPORTS = 'desktop',
  browser?: Browser,
): Promise<Walkthrough> {
  const active = browser ?? (await getBrowser());
  const viewport = VIEWPORTS[viewportName];
  const stamp = id();
  const directory = await mkdtemp(path.join(tmpdir(), 'web-design-walk-'));
  const context = await active.newContext({
    viewport,
    deviceScaleFactor: 1,
    colorScheme: 'light',
    recordVideo: { dir: directory, size: viewport },
  });
  const page = await context.newPage();
  const video = page.video();
  const frames: { label: string; png: Buffer }[] = [];
  try {
    await show(page, target);
    await page.waitForTimeout(600);
    frames.push({ label: 'Opening frame', png: await page.screenshot({ type: 'png' }) });

    const nav = page.locator('header a, nav a').nth(1);
    if ((await page.locator('header a, nav a').count()) > 0) {
      const targetLink = (await nav.count()) > 0 ? nav : page.locator('header a, nav a').first();
      await targetLink.hover().catch(() => undefined);
      await page.waitForTimeout(500);
    }
    frames.push({ label: 'Navigation hover', png: await page.screenshot({ type: 'png' }) });

    const midpoint = await page.evaluate(() => Math.round(document.documentElement.scrollHeight * 0.38));
    await smoothScroll(page, midpoint);
    await page.waitForTimeout(400);
    frames.push({ label: 'Mid-page', png: await page.screenshot({ type: 'png' }) });

    const summary = page.locator('details summary').first();
    if ((await summary.count()) > 0) {
      await summary.click({ timeout: 2000 }).catch(() => undefined);
      await page.waitForTimeout(700);
    } else {
      const button = page.locator('button').first();
      if ((await button.count()) > 0) {
        await button.hover().catch(() => undefined);
        await page.waitForTimeout(300);
      }
    }
    frames.push({ label: 'Interactive state', png: await page.screenshot({ type: 'png' }) });

    const bottom = await page.evaluate(() => document.documentElement.scrollHeight);
    await smoothScroll(page, bottom);
    await page.waitForTimeout(700);
    frames.push({ label: 'Footer', png: await page.screenshot({ type: 'png' }) });
  } finally {
    await page.close();
    await context.close();
  }

  if (!video) {
    await rm(directory, { recursive: true, force: true });
    throw new Error('Playwright did not produce a video. recordVideo may be unsupported in this browser build.');
  }
  const webmPath = await video.path();
  const mp4Name = `${stamp}-walkthrough.mp4`;
  const mp4Path = path.join(directory, mp4Name);
  try {
    const capDesktop = viewportName === 'desktop';
    await transcodeMp4(webmPath, mp4Path, capDesktop);
    const mp4 = await readFile(mp4Path);
    await storage.put(mediaKey(mp4Name), mp4, 'video/mp4');
    const durationSeconds = await probeDuration(mp4Path);
    const videoSize = await probeVideoSize(mp4Path);
    const keyframes: SavedImage[] = [];
    for (let index = 0; index < frames.length; index += 1) {
      const frame = frames[index];
      const filename = `${stamp}-frame-${index + 1}.png`;
      keyframes.push(await savePng(storage, urls, filename, frame.label, frame.png));
    }
    return {
      filename: mp4Name,
      url: urls.media(mp4Name),
      contentType: 'video/mp4',
      durationSeconds,
      width: videoSize?.width ?? viewport.width,
      height: videoSize?.height ?? viewport.height,
      keyframes,
    };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

/** Desktop walkthroughs are scaled to at most 1280×720 so a 512MB–1GB container can encode them. */
export const DESKTOP_SCALE_FILTER =
  "scale=w='min(1280,iw)':h='min(720,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2";

export function buildFfmpegArgs(input: string, output: string, capDesktop: boolean): string[] {
  const args = [
    '-y',
    '-threads',
    '1',
    '-i',
    input,
    '-an',
    '-c:v',
    'libx264',
    '-preset',
    'ultrafast',
    '-threads',
    '1',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    '-crf',
    '28',
  ];
  if (capDesktop) args.push('-vf', DESKTOP_SCALE_FILTER);
  args.push(output);
  return args;
}

function transcodeMp4(input: string, output: string, capDesktop: boolean): Promise<void> {
  return run('ffmpeg', buildFfmpegArgs(input, output, capDesktop));
}

function probeVideoSize(file: string): Promise<{ width: number; height: number } | null> {
  return new Promise((resolve) => {
    const child = spawn('ffprobe', [
      '-v',
      'error',
      '-select_streams',
      'v:0',
      '-show_entries',
      'stream=width,height',
      '-of',
      'csv=p=0:s=x',
      file,
    ]);
    let stdout = '';
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.on('error', () => resolve(null));
    child.on('close', () => {
      const [width, height] = stdout.trim().split('x').map((value) => Number(value));
      if (!Number.isFinite(width) || !Number.isFinite(height)) {
        resolve(null);
        return;
      }
      resolve({ width, height });
    });
  });
}

function probeDuration(file: string): Promise<number | null> {
  return new Promise((resolve) => {
    const child = spawn('ffprobe', [
      '-v',
      'error',
      '-show_entries',
      'format=duration',
      '-of',
      'csv=p=0',
      file,
    ]);
    let stdout = '';
    child.stdout.on('data', (chunk: Buffer) => {
      stdout += chunk.toString();
    });
    child.on('error', () => resolve(null));
    child.on('close', () => {
      const value = Number(stdout.trim());
      resolve(Number.isFinite(value) ? Math.round(value * 10) / 10 : null);
    });
  });
}

function run(command: string, args: string[]): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] });
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => {
      stderr += chunk.toString();
    });
    child.on('error', (error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') {
        reject(new Error(`${command} is not installed. Install ffmpeg (which includes ffprobe) and retry.`));
        return;
      }
      reject(error);
    });
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(`${command} exited ${code}: ${stderr.slice(-800)}`));
    });
  });
}

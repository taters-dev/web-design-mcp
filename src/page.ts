import type { Page } from 'playwright';

export type RenderTarget = { kind: 'html'; html: string } | { kind: 'url'; url: string };

export function assertHttpUrl(value: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`Not a URL: ${value}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error('Only http and https URLs can be opened');
  }
  return url;
}

export async function show(page: Page, target: RenderTarget): Promise<void> {
  if (target.kind === 'html') {
    await page.setContent(target.html, { waitUntil: 'load', timeout: 20_000 });
  } else {
    await page.goto(target.url, { waitUntil: 'load', timeout: 20_000 });
  }
  await page.evaluate(async () => {
    const fonts = document.fonts;
    if (!fonts?.ready) return;
    await Promise.race([fonts.ready, new Promise((resolve) => setTimeout(resolve, 4000))]);
  });
}

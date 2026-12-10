import { getTheme, type Theme } from './themes.js';

export interface AssembleInput {
  html: string;
  css?: string;
  js?: string;
  title?: string;
  themeId?: string;
}

export function assembleHtml(input: AssembleInput): { html: string; theme: Theme | null } {
  const theme = input.themeId ? getTheme(input.themeId) ?? null : null;
  if (input.themeId && !theme) {
    throw new Error(`Unknown theme "${input.themeId}". Call list_themes for the ids.`);
  }
  const raw = input.html.trim();
  const document = /<html[\s>]/i.test(raw) ? injectDocument(raw, input, theme) : wrapFragment(raw, input, theme);
  return { html: document, theme };
}

function wrapFragment(fragment: string, input: AssembleInput, theme: Theme | null): string {
  const title = escapeText(input.title?.trim() || 'Preview');
  const themeCss = theme?.css ?? defaultFragmentCss();
  const extraCss = input.css ? `\n${input.css}` : '';
  const script = input.js ? `\n${asScript(input.js)}` : '';
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
${themeCss}
${extraCss}
</style>
</head>
<body>
${fragment}
${script}
</body>
</html>`;
}

function injectDocument(html: string, input: AssembleInput, theme: Theme | null): string {
  let next = html;
  if (input.title?.trim()) {
    const title = escapeText(input.title.trim());
    if (/<title>[\s\S]*?<\/title>/i.test(next)) {
      next = next.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
    } else {
      next = insertBefore(next, '</head>', `<title>${title}</title>\n`);
    }
  }
  const cssParts = [theme ? theme.variablesCss : '', input.css ?? ''].filter(Boolean);
  if (cssParts.length > 0) {
    next = insertBefore(next, '</head>', `<style>\n${cssParts.join('\n')}\n</style>\n`);
  }
  if (input.js) {
    next = insertBefore(next, '</body>', `${asScript(input.js)}\n`);
  }
  return next;
}

function insertBefore(html: string, closing: string, snippet: string): string {
  const index = html.toLowerCase().lastIndexOf(closing);
  if (index === -1) return html + snippet;
  return html.slice(0, index) + snippet + html.slice(index);
}

function asScript(js: string): string {
  const trimmed = js.trim();
  if (/^<script[\s>]/i.test(trimmed)) return trimmed;
  return `<script>\n${trimmed}\n</script>`;
}

function escapeText(value: string): string {
  return value.replace(/[&<>]/g, (char) => (char === '&' ? '&amp;' : char === '<' ? '&lt;' : '&gt;'));
}

function defaultFragmentCss(): string {
  return `* { box-sizing: border-box; }
body { margin: 0; padding: 32px 24px 80px; font-family: "Iowan Old Style", Palatino, Georgia, serif; font-size: 18px; line-height: 1.5; color: #1e1a16; background: #f4f0e6; }
h1 { font-size: clamp(2.5rem, 6vw, 4rem); line-height: 1; letter-spacing: -0.03em; max-width: 14ch; }
p { max-width: 66ch; }
a, button, summary { min-height: 44px; }`;
}

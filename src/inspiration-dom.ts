/** Computed-style facts collected in the browser. Keep helpers inside the function. */
export interface InspirationRaw {
  title: string;
  backgrounds: { hex: string; area: number }[];
  textColors: { hex: string; weight: number }[];
  linkColor: string | null;
  displayFamily: string | null;
  bodyFamily: string | null;
  h1FontSize: number | null;
  bodyFontSize: number | null;
  radii: number[];
  bodyPadding: number;
  sectionGap: number;
  lineHeight: number;
  maxColumns: number;
  measureCh: number | null;
  centeredText: boolean;
}

export function collectInspiration(): InspirationRaw {
  const GENERIC = new Set([
    'serif',
    'sans-serif',
    'monospace',
    'cursive',
    'fantasy',
    'system-ui',
    'ui-sans-serif',
    'ui-serif',
    'ui-monospace',
    'ui-rounded',
    'emoji',
    'math',
    'fangsong',
  ]);

  const familiesOf = (fontFamily: string): string[] => {
    const parts: string[] = [];
    let current = '';
    let quote = '';
    for (const char of fontFamily) {
      if (!quote && (char === '"' || char === "'")) {
        quote = char;
        continue;
      }
      if (quote && char === quote) {
        quote = '';
        continue;
      }
      if (!quote && char === ',') {
        if (current.trim()) parts.push(current.trim());
        current = '';
        continue;
      }
      current += char;
    }
    if (current.trim()) parts.push(current.trim());
    return parts;
  };

  const primaryFamily = (fontFamily: string): string | null =>
    familiesOf(fontFamily).find((part) => !GENERIC.has(part.toLowerCase())) ?? null;

  const parseColor = (input: string): { r: number; g: number; b: number; a: number } | null => {
    const match = input
      .trim()
      .match(/^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+)(%?))?\s*\)$/i);
    if (!match) return null;
    let alpha = 1;
    if (match[4] !== undefined) alpha = match[5] === '%' ? Number(match[4]) / 100 : Number(match[4]);
    return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: alpha };
  };

  const toHex = (color: { r: number; g: number; b: number }): string => {
    const channel = (value: number) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
    return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
  };

  const visible = (element: Element): boolean => {
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = element.getBoundingClientRect();
    return rect.width >= 2 && rect.height >= 2;
  };

  const backgrounds = new Map<string, number>();
  const textColors = new Map<string, number>();
  const radii: number[] = [];
  let linkColor: string | null = null;
  let maxColumns = 1;
  let centered = 0;
  let checked = 0;

  for (const element of document.querySelectorAll('body, body *')) {
    if (!visible(element)) continue;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    const background = parseColor(style.backgroundColor);
    if (background && background.a >= 0.9) {
      const hex = toHex(background);
      backgrounds.set(hex, (backgrounds.get(hex) ?? 0) + rect.width * rect.height);
    }
    const own = [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent ?? '')
      .join('')
      .replace(/\s+/g, ' ')
      .trim();
    if (own.length >= 2) {
      const foreground = parseColor(style.color);
      if (foreground && foreground.a >= 0.5) {
        const hex = toHex(foreground);
        textColors.set(hex, (textColors.get(hex) ?? 0) + own.length);
      }
      checked += 1;
      if (style.textAlign === 'center') centered += 1;
    }
    if (element.tagName === 'A' && !linkColor) {
      const foreground = parseColor(style.color);
      if (foreground) linkColor = toHex(foreground);
    }
    const radius = Number.parseFloat(style.borderTopLeftRadius);
    if (Number.isFinite(radius)) radii.push(radius);
    if (style.display === 'grid' || style.display === 'inline-grid') {
      const columns = style.gridTemplateColumns.split(' ').filter((part) => part && !part.startsWith('[')).length;
      if (columns > maxColumns) maxColumns = columns;
    }
  }

  const h1 = document.querySelector('h1');
  const paragraph =
    [...document.querySelectorAll('p')].find((element) => (element.textContent ?? '').trim().length > 40) ??
    document.querySelector('p');
  const bodyStyle = getComputedStyle(document.body);
  const paragraphStyle = paragraph ? getComputedStyle(paragraph) : bodyStyle;
  let measureCh: number | null = null;
  if (paragraph) {
    const probe = document.createElement('span');
    probe.textContent = '0000000000';
    probe.style.cssText = `position:absolute;left:-9999px;visibility:hidden;white-space:pre;font:${paragraphStyle.font};`;
    document.body.appendChild(probe);
    const ch = probe.getBoundingClientRect().width / 10;
    probe.remove();
    const width = paragraph.clientWidth - parseFloat(paragraphStyle.paddingLeft) - parseFloat(paragraphStyle.paddingRight);
    if (ch > 0 && width > 0) measureCh = Math.round((width / ch) * 10) / 10;
  }

  const section = document.querySelector('section');
  const sectionGap = section ? Number.parseFloat(getComputedStyle(section).marginTop) || 0 : 0;
  const lineHeightValue = Number.parseFloat(paragraphStyle.lineHeight);
  const fontSize = Number.parseFloat(paragraphStyle.fontSize) || 16;
  const lineHeight = Number.isFinite(lineHeightValue) ? lineHeightValue / fontSize : 1.4;

  const ranked = (map: Map<string, number>) =>
    [...map.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([hex, weight]) => ({ hex, weight }));

  return {
    title: document.title.trim(),
    backgrounds: [...backgrounds.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([hex, area]) => ({ hex, area: Math.round(area) })),
    textColors: ranked(textColors).map((item) => ({ hex: item.hex, weight: item.weight })),
    linkColor,
    displayFamily: h1 ? primaryFamily(getComputedStyle(h1).fontFamily) : null,
    bodyFamily: primaryFamily(paragraphStyle.fontFamily),
    h1FontSize: h1 ? Number.parseFloat(getComputedStyle(h1).fontSize) : null,
    bodyFontSize: Number.parseFloat(paragraphStyle.fontSize),
    radii: radii.slice(0, 40),
    bodyPadding: Number.parseFloat(bodyStyle.paddingTop) || 0,
    sectionGap,
    lineHeight: Math.round(lineHeight * 100) / 100,
    maxColumns,
    measureCh,
    centeredText: checked > 0 && centered / checked > 0.6,
  };
}

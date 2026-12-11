/** Metrics collected inside Playwright. The function must stay browser-safe. */
export interface DomMetrics {
  text: string;
  h1Text: string | null;
  h1FontSize: number | null;
  bodyFontSize: number | null;
  lineLengthCh: number | null;
  lineLengthSample: string | null;
  fontFamilies: string[];
  bodyFontFamily: string | null;
  bodyFontIsDefault: boolean;
  overflow: boolean;
  scrollWidth: number;
  clientWidth: number;
  contrastFailures: ContrastFailure[];
  touchFailures: TouchFailure[];
  minTouchTarget: { width: number; height: number; label: string } | null;
  gradientSlop: boolean;
  glowSlop: boolean;
  glassSlop: boolean;
  emojiGrid: boolean;
  brokenImages: { src: string; alt: string }[];
  sectionFingerprints: string[];
  boxiness: BoxinessMetrics;
  microLabels: MicroLabelMetrics;
}

/** Bordered or filled cards the audit counts against the box budget. */
export interface BoxinessMetrics {
  boxedCount: number;
  cardGroups: number;
  samples: string[];
}

/** Tiny uppercase kickers, numbered prefixes, and corner tags. */
export interface MicroLabelMetrics {
  count: number;
  numberedCount: number;
  samples: string[];
}

export interface ContrastFailure {
  ratio: number;
  required: number;
  sample: string;
  fontSize: number;
}

export interface TouchFailure {
  width: number;
  height: number;
  label: string;
}

export function collectMetrics(): DomMetrics {
  const GENERIC_FAMILIES = new Set([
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
    'inherit',
    'initial',
    'unset',
  ]);
  const DEFAULT_FAMILIES = new Set(['times new roman', 'times', 'liberation serif']);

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

  const primaryFamily = (fontFamily: string): string | null => {
    const parts = familiesOf(fontFamily);
    return parts.find((part) => !GENERIC_FAMILIES.has(part.toLowerCase())) ?? null;
  };

  const parseColor = (input: string): { r: number; g: number; b: number; a: number } | null => {
    const value = input.trim();
    const match = value.match(
      /^rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)(?:[,\s/]+([\d.]+)(%?))?\s*\)$/i,
    );
    if (!match) return null;
    const alphaRaw = match[4];
    let alpha = 1;
    if (alphaRaw !== undefined) {
      alpha = match[5] === '%' ? Number(alphaRaw) / 100 : Number(alphaRaw);
    }
    return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]), a: alpha };
  };

  const composite = (
    front: { r: number; g: number; b: number; a: number },
    back: { r: number; g: number; b: number; a: number },
  ) => ({
    r: front.r * front.a + back.r * (1 - front.a),
    g: front.g * front.a + back.g * (1 - front.a),
    b: front.b * front.a + back.b * (1 - front.a),
    a: 1,
  });

  const luminance = (color: { r: number; g: number; b: number }) => {
    const channel = (value: number) => {
      const scaled = value / 255;
      return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
  };

  const contrastRatio = (
    front: { r: number; g: number; b: number },
    back: { r: number; g: number; b: number },
  ) => {
    const lighter = Math.max(luminance(front), luminance(back));
    const darker = Math.min(luminance(front), luminance(back));
    return (lighter + 0.05) / (darker + 0.05);
  };

  const hueOf = (color: { r: number; g: number; b: number }): number | null => {
    const r = color.r / 255;
    const g = color.g / 255;
    const b = color.b / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const delta = max - min;
    if (delta < 0.12) return null;
    let hue = 0;
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
    return hue;
  };

  const resolveBackground = (
    element: Element,
  ): { kind: 'solid'; color: { r: number; g: number; b: number; a: number } } | { kind: 'gradient' } => {
    const layers: { r: number; g: number; b: number; a: number }[] = [];
    let node: Element | null = element;
    while (node) {
      const style = getComputedStyle(node);
      const image = style.backgroundImage;
      const color = parseColor(style.backgroundColor);
      if (image && image !== 'none' && /gradient/i.test(image) && (!color || color.a < 0.98)) {
        return { kind: 'gradient' };
      }
      if (color && color.a > 0.01) {
        layers.push(color);
        if (color.a >= 0.98) break;
      }
      node = node.parentElement;
    }
    let acc = { r: 255, g: 255, b: 255, a: 1 };
    for (let index = layers.length - 1; index >= 0; index -= 1) {
      acc = composite(layers[index], acc);
    }
    return { kind: 'solid', color: acc };
  };

  const visible = (element: Element): boolean => {
    const style = getComputedStyle(element);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = element.getBoundingClientRect();
    return rect.width >= 1 && rect.height >= 1;
  };

  const ownText = (element: Element): string => {
    let text = '';
    for (const node of element.childNodes) {
      if (node.nodeType === Node.TEXT_NODE) text += node.textContent ?? '';
    }
    return text.replace(/\s+/g, ' ').trim();
  };

  const root = document.documentElement;
  const overflow = root.scrollWidth > root.clientWidth + 2;

  const paragraphs = [...document.querySelectorAll('p')].filter((element) => {
    const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    return text.length >= 80 && visible(element);
  });

  let lineLengthCh: number | null = null;
  let lineLengthSample: string | null = null;
  for (const paragraph of paragraphs) {
    const style = getComputedStyle(paragraph);
    const probe = document.createElement('span');
    probe.textContent = '0000000000';
    probe.style.cssText = `position:absolute;left:-9999px;top:0;visibility:hidden;white-space:pre;font:${style.font};`;
    document.body.appendChild(probe);
    const ch = probe.getBoundingClientRect().width / 10;
    probe.remove();
    const contentWidth =
      paragraph.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (ch <= 0 || contentWidth <= 0) continue;
    const measure = contentWidth / ch;
    if (lineLengthCh === null || measure > lineLengthCh) {
      lineLengthCh = measure;
      lineLengthSample = (paragraph.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 72);
    }
  }

  const h1 = document.querySelector('h1');
  const h1FontSize = h1 ? parseFloat(getComputedStyle(h1).fontSize) : null;
  const bodySource = paragraphs[0] ?? document.querySelector('p') ?? document.body;
  const bodyFontSize = parseFloat(getComputedStyle(bodySource).fontSize);

  const fontFamilies = new Set<string>();
  for (const element of document.querySelectorAll('h1,h2,h3,p,li,a,button,summary,blockquote,figcaption,span,dt,dd')) {
    if (!(element.textContent ?? '').trim()) continue;
    if (!visible(element)) continue;
    const family = primaryFamily(getComputedStyle(element).fontFamily);
    if (family) fontFamilies.add(family);
  }

  const bodyFontFamily = primaryFamily(getComputedStyle(document.body).fontFamily);
  const bodyFontIsDefault =
    bodyFontFamily === null || DEFAULT_FAMILIES.has(bodyFontFamily.toLowerCase());

  const contrastFailures: ContrastFailure[] = [];
  const seenContrast = new Set<string>();
  for (const element of document.querySelectorAll('h1,h2,h3,p,li,a,button,summary,blockquote,span,dt,dd,label')) {
    if (contrastFailures.length >= 8) break;
    const sample = ownText(element);
    if (sample.length < 2 || !visible(element)) continue;
    const key = sample.slice(0, 48);
    if (seenContrast.has(key)) continue;
    const background = resolveBackground(element);
    if (background.kind === 'gradient') continue;
    const foreground = parseColor(getComputedStyle(element).color);
    if (!foreground || foreground.a < 0.2) continue;
    const flat = composite(foreground, background.color);
    const ratio = contrastRatio(flat, background.color);
    const fontSize = parseFloat(getComputedStyle(element).fontSize);
    const weight = Number.parseInt(getComputedStyle(element).fontWeight, 10) || 400;
    const large = fontSize >= 24 || (fontSize >= 18.66 && weight >= 700);
    const required = large ? 3 : 4.5;
    if (ratio + 0.05 < required) {
      seenContrast.add(key);
      contrastFailures.push({
        ratio: Math.round(ratio * 10) / 10,
        required,
        sample: sample.slice(0, 80),
        fontSize: Math.round(fontSize),
      });
    }
  }

  const proseParent = new Set(['P', 'BLOCKQUOTE', 'FIGCAPTION', 'DD', 'TD']);
  const touchFailures: TouchFailure[] = [];
  let minTouchTarget: DomMetrics['minTouchTarget'] = null;
  for (const element of document.querySelectorAll('a, button, input, select, textarea, summary, [role="button"]')) {
    if (!visible(element)) continue;
    if (element.tagName === 'A') {
      const parent = element.parentElement;
      const inChrome = Boolean(element.closest('nav, header, footer'));
      if (parent && proseParent.has(parent.tagName) && !inChrome) continue;
    }
    const rect = element.getBoundingClientRect();
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (width < 1 || height < 1) continue;
    const label = (element.textContent ?? element.getAttribute('aria-label') ?? element.tagName)
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 60);
    if (!minTouchTarget || width * height < minTouchTarget.width * minTouchTarget.height) {
      minTouchTarget = { width, height, label };
    }
    if (width < 44 || height < 44) {
      touchFailures.push({ width, height, label: label || element.tagName.toLowerCase() });
    }
  }

  const slopHue = (hue: number): 'purple' | 'cyan' | 'pink' | null => {
    if (hue >= 250 && hue <= 295) return 'purple';
    if (hue >= 165 && hue <= 205) return 'cyan';
    if (hue >= 300 && hue <= 350) return 'pink';
    return null;
  };

  let gradientSlop = false;
  let glowSlop = false;
  let glassSlop = false;
  const elements = document.querySelectorAll('body, body *');
  const scanLimit = Math.min(elements.length, 500);
  for (let index = 0; index < scanLimit; index += 1) {
    const style = getComputedStyle(elements[index]);
    if (!gradientSlop && style.backgroundImage && style.backgroundImage !== 'none') {
      const hues = new Set<string>();
      for (const match of style.backgroundImage.matchAll(/rgba?\([^)]+\)/g)) {
        const color = parseColor(match[0]);
        if (!color) continue;
        const hue = hueOf(color);
        if (hue === null) continue;
        const bucket = slopHue(hue);
        if (bucket) hues.add(bucket);
      }
      if (hues.has('purple') && (hues.has('cyan') || hues.has('pink'))) gradientSlop = true;
    }
    if (!glowSlop && style.boxShadow && style.boxShadow !== 'none') {
      const blobs: string[] = [];
      let current = '';
      let depth = 0;
      for (const char of style.boxShadow) {
        if (char === '(') depth += 1;
        if (char === ')') depth -= 1;
        if (char === ',' && depth === 0) {
          blobs.push(current);
          current = '';
          continue;
        }
        current += char;
      }
      if (current.trim()) blobs.push(current);
      glowSlop = blobs.some((blob) => {
        const px = [...blob.matchAll(/(-?[\d.]+)px/g)].map((item) => Math.abs(Number(item[1])));
        const blur = px.length >= 3 ? px[2] : 0;
        if (blur < 16) return false;
        const colorMatch = blob.match(/rgba?\([^)]+\)/);
        if (!colorMatch) return false;
        const color = parseColor(colorMatch[0]);
        if (!color || color.a < 0.15) return false;
        return Math.max(color.r, color.g, color.b) - Math.min(color.r, color.g, color.b) >= 40;
      });
    }
    if (!glassSlop) {
      const filter = style.backdropFilter || '';
      if (filter !== 'none' && /blur\(/i.test(filter)) glassSlop = true;
    }
    if (gradientSlop && glowSlop && glassSlop) break;
  }

  let emojiGrid = false;
  for (const element of document.querySelectorAll('body *')) {
    const style = getComputedStyle(element);
    if (style.display !== 'grid' && style.display !== 'inline-grid') continue;
    const columns = style.gridTemplateColumns.split(' ').filter((part) => part && !part.startsWith('['));
    if (columns.length !== 3) continue;
    const children = [...element.children].filter((child) => child.getBoundingClientRect().width > 0);
    const emojiChildren = children.filter((child) =>
      /\p{Extended_Pictographic}/u.test(child.textContent ?? ''),
    );
    if (children.length >= 3 && emojiChildren.length >= 3) {
      emojiGrid = true;
      break;
    }
  }

  const sectionNodes = [
    ...document.querySelectorAll('body > section, body > main > section, main > section'),
  ].filter((element, index, all) => all.indexOf(element) === index);

  const fingerprintOf = (section: Element): string => {
    const style = getComputedStyle(section);
    const display = style.display;
    let shape = 'stack';
    if (display === 'grid' || display === 'inline-grid') {
      const tracks = style.gridTemplateColumns
        .split(/\s+/)
        .filter((part) => part && part !== 'none' && part !== '/' && !part.startsWith('['));
      shape = `grid${Math.max(1, tracks.length)}`;
    } else if (display === 'flex' || display === 'inline-flex') {
      shape = 'flex';
    }
    const hint = (element: Element): string => {
      const tag = element.tagName.toLowerCase();
      if (tag === 'ul' || tag === 'ol') return 'list';
      if (tag === 'dl') return 'data';
      if (tag === 'h1' || tag === 'h2' || tag === 'h3') return tag;
      if (element.querySelector('img, video, picture')) return 'media';
      if (element.querySelector('dl')) return 'data';
      if (element.querySelector('ul, ol')) return 'list';
      if (tag === 'p' || element.querySelector('p')) return 'prose';
      return tag;
    };
    const parts = [...section.children].slice(0, 6).map((child) => hint(child));
    return `${shape}:${parts.join('+') || 'empty'}`;
  };

  const sectionFingerprints = sectionNodes
    .filter((section) => (section.textContent ?? '').replace(/\s+/g, ' ').trim().length > 0)
    .map((section) => fingerprintOf(section));

  const brokenImages = [...document.images]
    .filter((image) => !image.complete || image.naturalWidth === 0)
    .slice(0, 6)
    .map((image) => ({
      src: (image.getAttribute('src') ?? '').slice(0, 140),
      alt: image.alt.slice(0, 80),
    }));

  const colorDistance = (
    left: { r: number; g: number; b: number },
    right: { r: number; g: number; b: number },
  ) => Math.abs(left.r - right.r) + Math.abs(left.g - right.g) + Math.abs(left.b - right.b);

  const borderSides = (style: CSSStyleDeclaration): number => {
    let count = 0;
    for (const side of ['top', 'right', 'bottom', 'left']) {
      const width = parseFloat(style.getPropertyValue(`border-${side}-width`));
      const borderStyle = style.getPropertyValue(`border-${side}-style`);
      const color = parseColor(style.getPropertyValue(`border-${side}-color`));
      if (width >= 1 && borderStyle !== 'none' && borderStyle !== 'hidden' && color && color.a >= 0.2) count += 1;
    }
    return count;
  };

  const shadowBlobs = (shadow: string): string[] => {
    const blobs: string[] = [];
    let current = '';
    let depth = 0;
    for (const char of shadow) {
      if (char === '(') depth += 1;
      if (char === ')') depth -= 1;
      if (char === ',' && depth === 0) {
        blobs.push(current);
        current = '';
        continue;
      }
      current += char;
    }
    if (current.trim()) blobs.push(current);
    return blobs;
  };

  const hasCardShadow = (style: CSSStyleDeclaration): boolean => {
    if (!style.boxShadow || style.boxShadow === 'none') return false;
    return shadowBlobs(style.boxShadow).some((blob) => {
      const px = [...blob.matchAll(/(-?[\d.]+)px/g)].map((item) => Math.abs(Number(item[1])));
      const blur = px.length >= 3 ? px[2] : 0;
      if (blur < 6) return false;
      const colorMatch = blob.match(/rgba?\([^)]+\)/);
      if (!colorMatch) return true;
      const color = parseColor(colorMatch[0]);
      return Boolean(color && color.a >= 0.04);
    });
  };

  const canvasOf = (
    element: Element,
  ): { kind: 'solid'; color: { r: number; g: number; b: number; a: number } } | { kind: 'gradient' } | { kind: 'none' } => {
    let node = element.parentElement;
    while (node) {
      const style = getComputedStyle(node);
      const image = style.backgroundImage;
      const color = parseColor(style.backgroundColor);
      if (image && image !== 'none' && /gradient/i.test(image)) return { kind: 'gradient' };
      if (color && color.a >= 0.9) return { kind: 'solid', color };
      node = node.parentElement;
    }
    return { kind: 'none' };
  };

  const hasDistinctFill = (element: Element): boolean => {
    const style = getComputedStyle(element);
    const color = parseColor(style.backgroundColor);
    if (!color || color.a < 0.12) return false;
    const canvas = canvasOf(element);
    if (canvas.kind === 'gradient' || canvas.kind === 'none') return true;
    const flat = composite(color, canvas.color);
    return colorDistance(flat, canvas.color) >= 28;
  };

  const isPageBand = (element: Element, style: CSSStyleDeclaration): boolean => {
    const rect = element.getBoundingClientRect();
    const viewport = document.documentElement.clientWidth || window.innerWidth;
    if (rect.width < viewport * 0.88) return false;
    if (borderSides(style) >= 2) return false;
    if (hasCardShadow(style)) return false;
    const radius = Math.max(
      parseFloat(style.borderTopLeftRadius) || 0,
      parseFloat(style.borderTopRightRadius) || 0,
      parseFloat(style.borderBottomLeftRadius) || 0,
      parseFloat(style.borderBottomRightRadius) || 0,
    );
    if (radius >= 8) return false;
    const tag = element.tagName;
    if (tag === 'SECTION' || tag === 'HEADER' || tag === 'FOOTER' || tag === 'MAIN') return true;
    if (tag === 'ARTICLE') {
      const parent = element.parentElement;
      const siblingArticles = parent ? [...parent.children].filter((child) => child.tagName === 'ARTICLE').length : 0;
      if (siblingArticles >= 3) return false;
      return true;
    }
    const siblings = element.parentElement
      ? [...element.parentElement.children].filter((child) => child.nodeType === Node.ELEMENT_NODE)
      : [];
    return siblings.length < 3;
  };

  const BOX_SKIP = new Set([
    'HTML', 'BODY', 'HEAD', 'MAIN', 'HEADER', 'FOOTER', 'NAV', 'FORM', 'FIELDSET',
    'INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'IMG', 'SVG', 'VIDEO', 'PICTURE',
    'HR', 'BR', 'LABEL', 'SCRIPT', 'STYLE', 'TABLE', 'THEAD', 'TBODY', 'TFOOT', 'TR', 'TD', 'TH',
  ]);

  const boxCandidates: Element[] = [];
  for (const element of document.querySelectorAll('body *')) {
    if (BOX_SKIP.has(element.tagName) || !visible(element)) continue;
    if (element.closest('nav, footer, button')) continue;
    if (element.getAttribute('role') === 'button') continue;
    const style = getComputedStyle(element);
    const rect = element.getBoundingClientRect();
    if (rect.width < 96 || rect.height < 52) continue;
    const docHeight = Math.max(document.documentElement.scrollHeight, window.innerHeight);
    if (rect.width >= (document.documentElement.clientWidth || rect.width) * 0.9 && rect.height >= docHeight * 0.85) continue;
    const sides = borderSides(style);
    const fill = hasDistinctFill(element);
    const shadow = hasCardShadow(style);
    if (sides < 2 && !fill && !shadow) continue;
    if (sides < 2 && !shadow && isPageBand(element, style)) continue;
    if (element.tagName === 'A' && (rect.height < 72 || element.closest('header'))) continue;
    boxCandidates.push(element);
  }

  const boxSet = new Set(boxCandidates);
  const boxes = boxCandidates.filter((element) => {
    for (const other of boxSet) {
      if (other !== element && element.contains(other)) return false;
    }
    return true;
  });
  const groupParents = new Set<Element>();
  let cardGroups = 0;
  for (const box of boxes) {
    const parent = box.parentElement;
    if (!parent || groupParents.has(parent)) continue;
    const direct = boxes.filter((item) => item.parentElement === parent).length;
    if (direct >= 3) {
      cardGroups += 1;
      groupParents.add(parent);
    }
  }
  const boxSamples = boxes
    .map((element) => {
      const heading = element.querySelector('h1,h2,h3,h4');
      const text = (heading?.textContent ?? element.textContent ?? '').replace(/\s+/g, ' ').trim();
      return (text || element.tagName.toLowerCase()).slice(0, 72);
    })
    .filter((sample, index, all) => sample && all.indexOf(sample) === index)
    .slice(0, 6);

  const numberedKicker = (text: string): boolean => {
    const trimmed = text.trim();
    if (/^\d{1,2}\s*\/\s*\S/.test(trimmed)) return true;
    if (/^0\d\s*[–—·•|]\s+\S/.test(trimmed)) return true;
    if (/^0\d\s+-\s+\S/.test(trimmed)) return true;
    if (/^0\d\.\s+\S/.test(trimmed) && trimmed.length <= 40) return true;
    return false;
  };
  const shouted = (text: string): boolean => {
    const letters = text.replace(/[^A-Za-z]/g, '');
    return letters.length >= 3 && letters === letters.toUpperCase();
  };

  const labelCandidates: Element[] = [];
  for (const element of document.querySelectorAll('p, span, h2, h3, h4, h5, h6, figcaption, small, li, em, strong, div, a')) {
    if (!visible(element) || element.closest('nav, footer, button')) continue;
    if (element.querySelector('h1, h2, h3, p, ul, ol, li, img, section, article')) continue;
    const rect = element.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) continue;
    const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text.length < 2 || text.length > 48) continue;
    const style = getComputedStyle(element);
    const fontSize = parseFloat(style.fontSize);
    const numbered = numberedKicker(text);
    const uppercase = style.textTransform === 'uppercase' || style.fontVariantCaps === 'small-caps' || shouted(text);
    const tracked = style.letterSpacing !== 'normal' && Math.abs(parseFloat(style.letterSpacing) || 0) >= 0.8;
    const tiny = fontSize <= 15;
    const corner = (style.position === 'absolute' || style.position === 'fixed') && fontSize <= 15;
    const heading = /^H[2-6]$/.test(element.tagName);
    let matched = false;
    if (heading) matched = numbered && fontSize <= 22;
    else if (numbered && fontSize <= 20) matched = true;
    else if (corner && text.length <= 32 && (uppercase || tracked || numbered)) matched = true;
    else if (tiny && (uppercase || tracked)) {
      const next = element.nextElementSibling;
      const prev = element.previousElementSibling;
      const nearHeading = (node: Element | null) => Boolean(node && /^H[1-6]$/.test(node.tagName));
      const parent = element.parentElement;
      matched = nearHeading(next) || nearHeading(prev) || Boolean(parent?.querySelector('h1, h2, h3, img, figure, picture'));
    }
    if (matched) labelCandidates.push(element);
  }

  const microLabels = labelCandidates.filter(
    (element) => !labelCandidates.some((other) => other !== element && other.contains(element)),
  );
  let numberedCount = 0;
  const labelSamples: string[] = [];
  for (const element of microLabels) {
    const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (numberedKicker(text)) numberedCount += 1;
    if (labelSamples.length < 6 && !labelSamples.includes(text.slice(0, 60))) labelSamples.push(text.slice(0, 60));
  }

  return {
    text: document.body?.innerText ?? '',
    h1Text: h1 ? (h1.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 120) : null,
    h1FontSize,
    bodyFontSize: Number.isFinite(bodyFontSize) ? bodyFontSize : null,
    lineLengthCh: lineLengthCh === null ? null : Math.round(lineLengthCh * 10) / 10,
    lineLengthSample,
    fontFamilies: [...fontFamilies].sort(),
    bodyFontFamily,
    bodyFontIsDefault,
    overflow,
    scrollWidth: root.scrollWidth,
    clientWidth: root.clientWidth,
    contrastFailures,
    touchFailures: touchFailures.slice(0, 6),
    minTouchTarget,
    gradientSlop,
    glowSlop,
    glassSlop,
    emojiGrid,
    brokenImages,
    sectionFingerprints,
    boxiness: {
      boxedCount: boxes.length,
      cardGroups,
      samples: boxSamples,
    },
    microLabels: {
      count: microLabels.length,
      numberedCount,
      samples: labelSamples,
    },
  };
}

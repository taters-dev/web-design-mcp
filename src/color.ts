export interface Rgb {
  r: number;
  g: number;
  b: number;
}

export interface Hsl {
  h: number;
  s: number;
  l: number;
}

export function parseHex(input: string): Rgb | null {
  const value = input.trim().toLowerCase();
  const match = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/);
  if (!match) return null;
  const hex = match[1].length === 3 ? [...match[1]].map((char) => char + char).join('') : match[1];
  return {
    r: Number.parseInt(hex.slice(0, 2), 16),
    g: Number.parseInt(hex.slice(2, 4), 16),
    b: Number.parseInt(hex.slice(4, 6), 16),
  };
}

export function formatHex(color: Rgb): string {
  const channel = (value: number) => Math.max(0, Math.min(255, Math.round(value))).toString(16).padStart(2, '0');
  return `#${channel(color.r)}${channel(color.g)}${channel(color.b)}`;
}

export function rgbToHex(color: Rgb): string {
  return formatHex(color);
}

function channelLuminance(value: number): number {
  const scaled = value / 255;
  return scaled <= 0.03928 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
}

export function contrastRatio(foreground: string, background: string): number {
  const front = parseHex(foreground);
  const back = parseHex(background);
  if (!front || !back) return 1;
  const l1 = 0.2126 * channelLuminance(front.r) + 0.7152 * channelLuminance(front.g) + 0.0722 * channelLuminance(front.b);
  const l2 = 0.2126 * channelLuminance(back.r) + 0.7152 * channelLuminance(back.g) + 0.0722 * channelLuminance(back.b);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

export function hexToHsl(input: string): Hsl | null {
  const rgb = parseHex(input);
  if (!rgb) return null;
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  const delta = max - min;
  if (delta < 0.0001) return { h: 0, s: 0, l: lightness };
  const saturation = delta / (1 - Math.abs(2 * lightness - 1));
  let hue = 0;
  if (max === r) hue = ((g - b) / delta) % 6;
  else if (max === g) hue = (b - r) / delta + 2;
  else hue = (r - g) / delta + 4;
  hue *= 60;
  if (hue < 0) hue += 360;
  return { h: hue, s: saturation, l: lightness };
}

/** Bright purple, pink, and cyan. Dark teal and warm clay are not this costume. */
export function isSlopColor(input: string): boolean {
  const hsl = hexToHsl(input);
  if (!hsl || hsl.s < 0.28) return false;
  if (hsl.h >= 255 && hsl.h <= 295 && hsl.s >= 0.35) return true;
  if (hsl.h >= 300 && hsl.h <= 345 && hsl.s >= 0.4) return true;
  if (hsl.h >= 175 && hsl.h <= 200 && hsl.l >= 0.4 && hsl.s >= 0.45) return true;
  return false;
}

export function mixToward(hex: string, target: string, amount: number): string {
  const color = parseHex(hex);
  const goal = parseHex(target);
  if (!color || !goal) return hex;
  const weight = Math.max(0, Math.min(1, amount));
  return formatHex({
    r: color.r + (goal.r - color.r) * weight,
    g: color.g + (goal.g - color.g) * weight,
    b: color.b + (goal.b - color.b) * weight,
  });
}

export interface Oklab {
  L: number;
  a: number;
  b: number;
}

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

function srgbToLinear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(channel: number): number {
  const value = Math.min(1, Math.max(0, channel));
  return value <= 0.0031308 ? 12.92 * value : 1.055 * value ** (1 / 2.4) - 0.055;
}

function linearSrgbToOklab(r: number, g: number, b: number): Oklab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

/** In-gamut sRGB, or null when the OKLab color falls outside the sRGB cube. */
function oklabToSrgb(L: number, c: number, h: number): Rgb | null {
  const hue = (((h % 360) + 360) % 360) * (Math.PI / 180);
  const a = c * Math.cos(hue);
  const b = c * Math.sin(hue);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  const r = 4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s;
  const g = -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s;
  const bl = -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s;
  const eps = 1e-4;
  if ([r, g, bl].some((channel) => channel < -eps || channel > 1 + eps)) return null;
  return {
    r: linearToSrgb(r) * 255,
    g: linearToSrgb(g) * 255,
    b: linearToSrgb(bl) * 255,
  };
}

export function hexToOklab(input: string): Oklab | null {
  const rgb = parseHex(input);
  if (!rgb) return null;
  return linearSrgbToOklab(srgbToLinear(rgb.r), srgbToLinear(rgb.g), srgbToLinear(rgb.b));
}

export function hexToOklch(input: string): Oklch | null {
  const lab = hexToOklab(input);
  if (!lab) return null;
  const c = Math.hypot(lab.a, lab.b);
  let h = (Math.atan2(lab.b, lab.a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: lab.L, c, h };
}

/** OKLCH to hex. Chroma is reduced until the color fits in sRGB. */
export function oklchToHex(l: number, c: number, h: number): string {
  const lightness = Math.min(1, Math.max(0, l));
  const chroma = Math.max(0, c);
  const full = oklabToSrgb(lightness, chroma, h);
  if (full) return formatHex(full);
  let lo = 0;
  let hi = chroma;
  let best = oklabToSrgb(lightness, 0, h);
  for (let step = 0; step < 16; step += 1) {
    const mid = (lo + hi) / 2;
    const rgb = oklabToSrgb(lightness, mid, h);
    if (rgb) {
      best = rgb;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return formatHex(best ?? { r: lightness * 255, g: lightness * 255, b: lightness * 255 });
}

/**
 * Perceptual distance in OKLab, scaled by 100 so the units sit near CIE ΔE.
 * Identical colors are 0. A clearly different accent is usually above 10.
 */
export function deltaE(first: string, second: string): number {
  const a = hexToOklab(first);
  const b = hexToOklab(second);
  if (!a || !b) return 100;
  return Math.hypot(a.L - b.L, a.a - b.a, a.b - b.b) * 100;
}

export function mixOklch(first: string, second: string, amount: number): string {
  const a = hexToOklch(first);
  const b = hexToOklch(second);
  if (!a || !b) return first;
  const weight = Math.max(0, Math.min(1, amount));
  let dh = b.h - a.h;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  const hue = (a.h + dh * weight + 360) % 360;
  return oklchToHex(a.l + (b.l - a.l) * weight, a.c + (b.c - a.c) * weight, hue);
}

/** Move a text color until it clears a contrast ratio against the background. */
export function ensureContrast(foreground: string, background: string, minimum: number): string {
  let color = foreground;
  const back = parseHex(background);
  if (!back) return foreground;
  const backgroundIsLight = channelLuminance(back.r) * 0.2126 + channelLuminance(back.g) * 0.7152 + channelLuminance(back.b) * 0.0722 > 0.4;
  const target = backgroundIsLight ? '#000000' : '#ffffff';
  for (let step = 0; step < 16 && contrastRatio(color, background) < minimum; step += 1) {
    color = mixToward(color, target, 0.22);
  }
  if (contrastRatio(color, background) < minimum) return target;
  return color;
}

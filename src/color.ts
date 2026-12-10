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

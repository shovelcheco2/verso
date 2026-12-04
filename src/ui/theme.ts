type RGB = [number, number, number];

const DEFAULT: RGB = [24, 24, 28];
const SAMPLE = 24;
// Texto branco precisa de contraste >= 7:1 (WCAG AAA), logo luminância <= 0.1.
const MAX_LUMINANCE = 0.1;

let current = '';

function rgbToHsl([r, g, b]: RGB): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): RGB {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255];
}

function luminance([r, g, b]: RGB): number {
  const ch = (c: number) => {
    c /= 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch(r) + 0.7152 * ch(g) + 0.0722 * ch(b);
}

function dominant(img: HTMLImageElement): RGB {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = SAMPLE;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return DEFAULT;
  ctx.drawImage(img, 0, 0, SAMPLE, SAMPLE);
  const data = ctx.getImageData(0, 0, SAMPLE, SAMPLE).data;
  let r = 0, g = 0, b = 0, total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const px: RGB = [data[i], data[i + 1], data[i + 2]];
    const [, s, l] = rgbToHsl(px);
    const w = (0.15 + s) * (l > 0.08 && l < 0.92 ? 1 : 0.1);
    r += px[0] * w; g += px[1] * w; b += px[2] * w; total += w;
  }
  return total > 0 ? [r / total, g / total, b / total] : DEFAULT;
}

function toBackground(rgb: RGB): { bg: RGB; bg2: RGB } {
  let [h, s, l] = rgbToHsl(rgb);
  s = Math.min(s, 0.7);
  l = Math.min(l, 0.32);
  let bg = hslToRgb(h, s, l);
  while (luminance(bg) > MAX_LUMINANCE && l > 0.02) {
    l -= 0.02;
    bg = hslToRgb(h, s, l);
  }
  return { bg, bg2: hslToRgb(h, s * 0.9, l * 0.4) };
}

const css = ([r, g, b]: RGB) => `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;

function apply(rgb: RGB): void {
  const { bg, bg2 } = toBackground(rgb);
  const root = document.documentElement.style;
  root.setProperty('--bg', css(bg));
  root.setProperty('--bg-2', css(bg2));
}

export function applyCoverTheme(url: string | null): void {
  if (url === current) return;
  current = url ?? '';
  if (!url) {
    apply(DEFAULT);
    return;
  }
  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.onload = () => {
    if (url !== current) return;
    try {
      apply(dominant(img));
    } catch {
      apply(DEFAULT);
    }
  };
  img.onerror = () => {
    if (url === current) apply(DEFAULT);
  };
  img.src = url;
}

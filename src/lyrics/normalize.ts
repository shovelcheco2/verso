const VERSION_WORDS =
  'remaster(?:ed)?|version|versão|edit|live|ao vivo|en vivo|mono|stereo|demo|acoustic|acústico|deluxe|bonus|single|re-?recorded|anniversary|explicit|clean';

const SUFFIX_PATTERNS: RegExp[] = [
  new RegExp(`\\s+-\\s+(?:.*\\b(?:${VERSION_WORDS})\\b.*|from\\s.*)$`, 'i'),
  /\s*[([](?:feat\.?|ft\.?|featuring|with|part\.?)\s[^)\]]*[)\]]/gi,
  new RegExp(`\\s*[([][^)\\]]*\\b(?:${VERSION_WORDS})\\b[^)\\]]*[)\\]]`, 'gi'),
];

export function cleanTitle(title: string): string {
  let out = title;
  for (const pattern of SUFFIX_PATTERNS) out = out.replace(pattern, '');
  out = out.trim();
  return out || title.trim();
}

export function compareKey(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

function tokens(s: string): Set<string> {
  return new Set(s.split(' ').filter(Boolean));
}

export function similarity(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (A.size === 0 || B.size === 0) return 0;
  let shared = 0;
  for (const t of A) if (B.has(t)) shared++;
  return (2 * shared) / (A.size + B.size);
}

export function overlap(a: string, b: string): number {
  const A = tokens(a);
  const B = tokens(b);
  if (A.size === 0 || B.size === 0) return 0;
  let shared = 0;
  for (const t of A) if (B.has(t)) shared++;
  return shared / Math.min(A.size, B.size);
}

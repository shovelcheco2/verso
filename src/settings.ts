const SETTINGS_KEY = 'sl.settings';
const OFFSETS_KEY = 'sl.offsets';
const MAX_OFFSETS = 1000;

export interface Settings {
  wake: boolean;
  hinted: boolean;
  localVolume: number;
}

const DEFAULTS: Settings = { wake: true, hinted: false, localVolume: 80 };

export function loadSettings(): Settings {
  try {
    const v = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? '{}') as Partial<Settings>;
    return {
      wake: typeof v.wake === 'boolean' ? v.wake : DEFAULTS.wake,
      hinted: v.hinted === true,
      localVolume:
        typeof v.localVolume === 'number' && v.localVolume >= 0 && v.localVolume <= 100
          ? v.localVolume
          : DEFAULTS.localVolume,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSettings(s: Settings): void {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}

function readOffsets(): Record<string, number> {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(OFFSETS_KEY) ?? '{}');
    return v && typeof v === 'object' ? (v as Record<string, number>) : {};
  } catch {
    return {};
  }
}

// Ajuste manual por faixa, em ms; positivo adianta a letra.
export function getOffset(trackKey: string): number {
  const v = readOffsets()[trackKey];
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

export function setOffset(trackKey: string, ms: number): void {
  const all = readOffsets();
  delete all[trackKey];
  if (ms !== 0) all[trackKey] = ms;
  const keys = Object.keys(all);
  for (const k of keys.slice(0, Math.max(0, keys.length - MAX_OFFSETS))) delete all[k];
  localStorage.setItem(OFFSETS_KEY, JSON.stringify(all));
}

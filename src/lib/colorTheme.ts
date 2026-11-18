export const COLOR_THEME_STORAGE_KEY = 'moneyguia_brand_color';
export const DEFAULT_BRAND_COLOR = '#059669';

export const COLOR_PRESETS = [
  { name: 'Verde', value: '#059669' },
  { name: 'Azul', value: '#2563eb' },
  { name: 'Laranja', value: '#ea580c' },
  { name: 'Violeta', value: '#7c3aed' },
  { name: 'Rosa', value: '#db2777' },
  { name: 'Turquesa', value: '#0f766e' },
] as const;

function normalizeHex(color: string) {
  return /^#[0-9a-f]{6}$/i.test(color) ? color : DEFAULT_BRAND_COLOR;
}

function hexToHsl(hex: string) {
  const red = Number.parseInt(hex.slice(1, 3), 16) / 255;
  const green = Number.parseInt(hex.slice(3, 5), 16) / 255;
  const blue = Number.parseInt(hex.slice(5, 7), 16) / 255;
  const maximum = Math.max(red, green, blue);
  const minimum = Math.min(red, green, blue);
  const delta = maximum - minimum;
  const lightness = (maximum + minimum) / 2;
  let hue = 0;
  let saturation = 0;

  if (delta !== 0) {
    saturation = delta / (1 - Math.abs(2 * lightness - 1));
    switch (maximum) {
      case red:
        hue = ((green - blue) / delta) % 6;
        break;
      case green:
        hue = (blue - red) / delta + 2;
        break;
      default:
        hue = (red - green) / delta + 4;
    }
    hue *= 60;
    if (hue < 0) hue += 360;
  }

  return {
    hue: Math.round(hue),
    saturation: Math.round(saturation * 100),
    lightness: Math.round(lightness * 100),
  };
}

export function applyBrandColor(color: string) {
  const normalized = normalizeHex(color);
  const { hue, saturation, lightness } = hexToHsl(normalized);
  const root = document.documentElement;
  const foreground = lightness > 58 ? '215 28% 17%' : '0 0% 100%';

  root.dataset.brandColor = 'custom';
  root.style.setProperty('--primary', `${hue} ${saturation}% ${lightness}%`);
  root.style.setProperty('--primary-foreground', foreground);
  root.style.setProperty('--accent', `${hue} ${Math.min(saturation, 55)}% 95%`);
  root.style.setProperty('--accent-foreground', `${hue} ${Math.max(saturation, 55)}% ${Math.min(lightness, 35)}%`);
  root.style.setProperty('--ring', `${hue} ${saturation}% ${lightness}%`);
  root.style.setProperty('--sidebar-primary', `${hue} ${saturation}% ${lightness}%`);
  root.style.setProperty('--sidebar-primary-foreground', foreground);
  root.style.setProperty('--sidebar-ring', `${hue} ${saturation}% ${lightness}%`);
  root.style.setProperty('--brand-hue', String(hue));
  root.style.setProperty('--brand-saturation', `${Math.max(saturation, 55)}%`);
  root.style.setProperty('--brand-primary-foreground', foreground);

  const shades: Record<number, number> = {
    50: 97,
    100: 93,
    200: 85,
    300: 73,
    400: 60,
    500: 48,
    600: lightness,
    700: Math.max(lightness - 8, 18),
    800: Math.max(lightness - 15, 14),
    900: Math.max(lightness - 22, 10),
  };

  Object.entries(shades).forEach(([shade, shadeLightness]) => {
    root.style.setProperty(`--brand-${shade}`, `${hue} var(--brand-saturation) ${shadeLightness}%`);
  });
}

export function saveBrandColor(color: string) {
  const normalized = normalizeHex(color);
  localStorage.setItem(COLOR_THEME_STORAGE_KEY, normalized);
  applyBrandColor(normalized);
  return normalized;
}

export function getSavedBrandColor() {
  try {
    return normalizeHex(localStorage.getItem(COLOR_THEME_STORAGE_KEY) || DEFAULT_BRAND_COLOR);
  } catch {
    return DEFAULT_BRAND_COLOR;
  }
}

export function applySavedBrandColor() {
  applyBrandColor(getSavedBrandColor());
}
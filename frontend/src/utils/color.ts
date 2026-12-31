import * as THREE from 'three';

/**
 * Parse hex color to THREE.Color
 */
export function parseHexColor(hex: string): THREE.Color {
  return new THREE.Color(hex.replace('#', '0x'));
}

/**
 * Convert THREE.Color to hex string
 */
export function colorToHex(color: THREE.Color): string {
  return '#' + color.getHexString();
}

/**
 * Convert RGB to HSL
 */
export function rgbToHsl(r: number, g: number, b: number): { h: number; s: number; l: number } {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0, s = 0, l = (max + min) / 2;

  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }

  return { h: h * 360, s: s * 100, l: l * 100 };
}

/**
 * Convert HSL to RGB
 */
export function hslToRgb(h: number, s: number, l: number): { r: number; g: number; b: number } {
  h /= 360; s /= 100; l /= 100;
  let r: number, g: number, b: number;

  if (s === 0) {
    r = g = b = l;
  } else {
    const hue2rgb = (p: number, q: number, t: number) => {
      if (t < 0) t += 1;
      if (t > 1) t -= 1;
      if (t < 1/6) return p + (q - p) * 6 * t;
      if (t < 1/2) return q;
      if (t < 2/3) return p + (q - p) * (2/3 - t) * 6;
      return p;
    };

    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1/3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1/3);
  }

  return { r: Math.round(r * 255), g: Math.round(g * 255), b: Math.round(b * 255) };
}

/**
 * Generate color palette from base color
 */
export function generatePalette(baseColor: string, count: number = 5): string[] {
  const color = parseHexColor(baseColor);
  const { h, s, l } = rgbToHsl(color.r * 255, color.g * 255, color.b * 255);
  const palette: string[] = [];

  for (let i = 0; i < count; i++) {
    const newH = (h + (i * 360 / count)) % 360;
    const { r, g, b } = hslToRgb(newH, s, l);
    palette.push(`#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`);
  }

  return palette;
}

/**
 * Generate sequential color scale
 */
export function generateSequentialScale(
  startColor: string,
  endColor: string,
  steps: number
): string[] {
  const start = parseHexColor(startColor);
  const end = parseHexColor(endColor);
  const scale: string[] = [];

  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const color = start.clone().lerp(end, t);
    scale.push(colorToHex(color));
  }

  return scale;
}

/**
 * Generate diverging color scale
 */
export function generateDivergingScale(
  negativeColor: string,
  neutralColor: string,
  positiveColor: string,
  steps: number
): string[] {
  const half = Math.ceil(steps / 2);
  const negScale = generateSequentialScale(negativeColor, neutralColor, half);
  const posScale = generateSequentialScale(neutralColor, positiveColor, half);
  return [...negScale.slice(0, -1), ...posScale];
}

/**
 * Color interpolation
 */
export function interpolateColor(
  color1: string,
  color2: string,
  t: number
): string {
  const c1 = parseHexColor(color1);
  const c2 = parseHexColor(color2);
  return colorToHex(c1.clone().lerp(c2, t));
}

/**
 * Get contrast color (black or white) for background
 */
export function getContrastColor(bgColor: string): string {
  const color = parseHexColor(bgColor);
  const luminance = 0.299 * color.r + 0.587 * color.g + 0.114 * color.b;
  return luminance > 0.5 ? '#000000' : '#ffffff';
}

/**
 * Terrain color ramps
 */
export const TERRAIN_COLORS = {
  elevation: [
    { elevation: -500, color: '#006994' },   // Deep water
    { elevation: 0, color: '#0096c7' },      // Sea level
    { elevation: 100, color: '#a8d5ba' },    // Lowlands
    { elevation: 500, color: '#7a9e7e' },    // Hills
    { elevation: 1500, color: '#4d6b4f' },   // Mountains
    { elevation: 3000, color: '#8b7355' },   // High mountains
    { elevation: 5000, color: '#c9c9c9' },   // Snow line
    { elevation: 8000, color: '#ffffff' },   // Peak snow
  ],
  slope: [
    { value: 0, color: '#22c55e' },          // Flat
    { value: 10, color: '#84cc16' },         // Gentle
    { value: 20, color: '#eab308' },         // Moderate
    { value: 30, color: '#f97316' },         // Steep
    { value: 45, color: '#ef4444' },         // Very steep
    { value: 90, color: '#7f1d1d' },         // Cliff
  ],
  aspect: [
    { range: [0, 22.5], color: '#ff0000' },     // N
    { range: [22.5, 67.5], color: '#ff8000' },  // NE
    { range: [67.5, 112.5], color: '#ffff00' }, // E
    { range: [112.5, 157.5], color: '#80ff00' },// SE
    { range: [157.5, 202.5], color: '#00ff00' },// S
    { range: [202.5, 247.5], color: '#00ff80' },// SW
    { range: [247.5, 292.5], color: '#00ffff' },// W
    { range: [292.5, 337.5], color: '#0080ff' },// NW
    { range: [337.5, 360], color: '#ff0000' },  // N
  ],
};

/**
 * Get color for elevation value
 */
export function getElevationColor(elevation: number, colorRamp = TERRAIN_COLORS.elevation): string {
  for (let i = 0; i < colorRamp.length - 1; i++) {
    if (elevation >= colorRamp[i].elevation && elevation < colorRamp[i + 1].elevation) {
      const t = (elevation - colorRamp[i].elevation) / (colorRamp[i + 1].elevation - colorRamp[i].elevation);
      return interpolateColor(colorRamp[i].color, colorRamp[i + 1].color, t);
    }
  }
  return colorRamp[colorRamp.length - 1].color;
}
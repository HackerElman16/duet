/**
 * Theme registry: maps theme name to palette + tokens.
 */

import { PALETTES, type Palette } from './palette.js';
import { spacing, radii, sizes, durations, typography, breakpoints } from './tokens.js';

export type ThemeName = 'duet' | 'dark' | 'light' | 'high-contrast' | 'auto';

export interface Theme {
  name: ThemeName;
  palette: Palette;
  spacing: typeof spacing;
  radii: typeof radii;
  sizes: typeof sizes;
  durations: typeof durations;
  typography: typeof typography;
  breakpoints: typeof breakpoints;
}

export const THEMES: Record<ThemeName, Theme> = {
  duet: {
    name: 'duet',
    palette: PALETTES.duet!,
    spacing,
    radii,
    sizes,
    durations,
    typography,
    breakpoints,
  },
  dark: {
    name: 'dark',
    palette: PALETTES.dark!,
    spacing,
    radii,
    sizes,
    durations,
    typography,
    breakpoints,
  },
  light: {
    name: 'light',
    palette: PALETTES.light!,
    spacing,
    radii,
    sizes,
    durations,
    typography,
    breakpoints,
  },
  'high-contrast': {
    name: 'high-contrast',
    palette: PALETTES['high-contrast']!,
    spacing,
    radii,
    sizes,
    durations,
    typography,
    breakpoints,
  },
  auto: {
    name: 'auto',
    palette: PALETTES.duet!,
    spacing,
    radii,
    sizes,
    durations,
    typography,
    breakpoints,
  },
};

export function getTheme(name: ThemeName): Theme {
  return THEMES[name] ?? THEMES.duet;
}

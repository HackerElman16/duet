/**
 * Design tokens: spacing, radii, font sizes (in terminal character cells).
 */

export const spacing = {
  xs: 0,
  sm: 1,
  md: 2,
  lg: 3,
  xl: 4,
};

export const radii = {
  none: 0,
  sm: 1,
  md: 1,
  lg: 2,
};

export const sizes = {
  bannerWidth: 60,
  statusBarHeight: 1,
  maxInputWidth: 120,
  codeBlockIndent: 2,
  messageListPadding: 1,
  diffContextLines: 3,
};

export const durations = {
  bannerFade: 600,
  gradientCycle: 3000,
  spinnerFrame: 80,
  cursorBlink: 530,
};

export const typography = {
  logoFont: 'ANSI Shadow',
  heading: 'bold',
  body: 'default',
  code: 'monospace',
};

export const breakpoints = {
  narrow: 60,
  medium: 100,
  wide: 160,
};

export function box(title?: string, body?: string): string {
  const top = title ? `─[ ${title} ]` : '';
  return top + (body ? `\n${body}` : '');
}

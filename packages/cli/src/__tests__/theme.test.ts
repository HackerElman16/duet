/**
 * Tests for theme tokens and palette.
 */

import { describe, it, expect } from 'vitest';
import { getTheme, THEMES } from '../ui/theme/themes';
import { spacing, sizes } from '../ui/theme/tokens';

describe('theme', () => {
  it('all themes are defined', () => {
    expect(Object.keys(THEMES).length).toBe(5);
  });

  it('getTheme returns the requested theme', () => {
    expect(getTheme('duet').name).toBe('duet');
    expect(getTheme('light').name).toBe('light');
    expect(getTheme('high-contrast').name).toBe('high-contrast');
  });

  it('getTheme falls back to duet', () => {
    // @ts-expect-error - intentional
    const t = getTheme('nonexistent' as never);
    expect(t.name).toBe('duet');
  });

  it('palette has all required keys', () => {
    const t = getTheme('dark');
    expect(t.palette.claude).toBeDefined();
    expect(t.palette.gemini).toBeDefined();
    expect(t.palette.text).toBeDefined();
    expect(t.palette.error).toBeDefined();
  });

  it('tokens are positive numbers', () => {
    expect(spacing.sm).toBeGreaterThan(0);
    expect(sizes.bannerWidth).toBeGreaterThan(0);
  });
});

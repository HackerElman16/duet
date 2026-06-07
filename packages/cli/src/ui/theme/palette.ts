/**
 * Color palette and design tokens. NO_COLOR is respected (returns plain strings).
 */

import { noColor } from '@duet/core/utils/index.js';

const COLOR_ENABLED = !noColor();

export interface Palette {
  brand: string;
  brandAccent: string;
  accent: string;
  dim: string;
  claude: string;
  claudeAccent: string;
  gemini: string;
  geminiAccent: string;
  text: string;
  textMuted: string;
  textDim: string;
  success: string;
  warning: string;
  error: string;
  info: string;
  bg: string;
  bgAlt: string;
  border: string;
  borderMuted: string;
  diffAdd: string;
  diffRemove: string;
  diffContext: string;
  user: string;
  assistant: string;
  system: string;
  thinking: string;
  tool: string;
}

export const DUET_PALETTE: Palette = {
  brand: '#A78BFA',
  accent: '#F472B6',
  brandAccent: '#F472B6',
  claude: '#D97757',
  claudeAccent: '#E8A87C',
  gemini: '#4285F4',
  geminiAccent: '#9B72CB',
  text: '#E5E7EB',
  dim: '#9CA3AF',
  textMuted: '#9CA3AF',
  textDim: '#6B7280',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',
  bg: '#0B0F1A',
  bgAlt: '#111827',
  border: '#374151',
  borderMuted: '#1F2937',
  diffAdd: '#22C55E',
  diffRemove: '#EF4444',
  diffContext: '#6B7280',
  user: '#60A5FA',
  assistant: '#A78BFA',
  system: '#9CA3AF',
  thinking: '#A78BFA',
  tool: '#FBBF24',
};

export const DARK_PALETTE: Palette = {
  brand: '#7DD3FC',
  accent: '#38BDF8',
  brandAccent: '#38BDF8',
  claude: '#D97757',
  claudeAccent: '#E8A87C',
  gemini: '#4285F4',
  geminiAccent: '#9B72CB',
  text: '#E5E7EB',
  dim: '#9CA3AF',
  textMuted: '#9CA3AF',
  textDim: '#6B7280',
  success: '#10B981',
  warning: '#F59E0B',
  error: '#EF4444',
  info: '#3B82F6',
  bg: '#000000',
  bgAlt: '#0A0A0A',
  border: '#262626',
  borderMuted: '#171717',
  diffAdd: '#22C55E',
  diffRemove: '#EF4444',
  diffContext: '#525252',
  user: '#7DD3FC',
  assistant: '#A78BFA',
  system: '#9CA3AF',
  thinking: '#A78BFA',
  tool: '#FBBF24',
};

export const LIGHT_PALETTE: Palette = {
  brand: '#7C3AED',
  accent: '#EC4899',
  brandAccent: '#EC4899',
  claude: '#C2410C',
  claudeAccent: '#EA580C',
  gemini: '#1D4ED8',
  geminiAccent: '#7C3AED',
  text: '#111827',
  dim: '#4B5563',
  textMuted: '#4B5563',
  textDim: '#9CA3AF',
  success: '#059669',
  warning: '#D97706',
  error: '#DC2626',
  info: '#2563EB',
  bg: '#FFFFFF',
  bgAlt: '#F9FAFB',
  border: '#E5E7EB',
  borderMuted: '#F3F4F6',
  diffAdd: '#16A34A',
  diffRemove: '#DC2626',
  diffContext: '#9CA3AF',
  user: '#1D4ED8',
  assistant: '#7C3AED',
  system: '#6B7280',
  thinking: '#7C3AED',
  tool: '#D97706',
};

export const HIGH_CONTRAST_PALETTE: Palette = {
  brand: '#FFFFFF',
  accent: '#FFFF00',
  brandAccent: '#FFFF00',
  claude: '#FF8C00',
  claudeAccent: '#FFD700',
  gemini: '#00BFFF',
  geminiAccent: '#FF00FF',
  text: '#FFFFFF',
  dim: '#E5E5E5',
  textMuted: '#E5E5E5',
  textDim: '#A3A3A3',
  success: '#00FF7F',
  warning: '#FFD700',
  error: '#FF4500',
  info: '#00BFFF',
  bg: '#000000',
  bgAlt: '#0A0A0A',
  border: '#FFFFFF',
  borderMuted: '#666666',
  diffAdd: '#00FF00',
  diffRemove: '#FF0000',
  diffContext: '#888888',
  user: '#00FFFF',
  assistant: '#FFFF00',
  system: '#FFFFFF',
  thinking: '#FFFF00',
  tool: '#FFD700',
};

export const PALETTES: Record<string, Palette> = {
  duet: DUET_PALETTE,
  dark: DARK_PALETTE,
  light: LIGHT_PALETTE,
  'high-contrast': HIGH_CONTRAST_PALETTE,
};

export const hasColor = (): boolean => COLOR_ENABLED;

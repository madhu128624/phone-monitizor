export interface ThemePalette {
  background: string;
  surface: string;
  surfaceElevated: string;
  surfaceMuted: string;
  border: string;
  textPrimary: string;
  textSecondary: string;
  textTertiary: string;
  accent: string;
  accentSoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
}

export const LIGHT_THEME: ThemePalette = {
  background: '#F5F5F7',
  surface: '#FFFFFF',
  surfaceElevated: '#FFFFFF',
  surfaceMuted: '#EFEFF4',
  border: 'rgba(29, 29, 31, 0.08)',
  textPrimary: '#1D1D1F',
  textSecondary: '#86868B',
  textTertiary: '#A1A1A6',
  accent: '#007AFF',
  accentSoft: 'rgba(0, 122, 255, 0.10)',
  success: '#34C759',
  successSoft: 'rgba(52, 199, 89, 0.12)',
  warning: '#FF9500',
  warningSoft: 'rgba(255, 149, 0, 0.12)',
  danger: '#FF3B30',
  dangerSoft: 'rgba(255, 59, 48, 0.11)',
};

export const DARK_THEME: ThemePalette = {
  background: '#101014',
  surface: '#1C1C21',
  surfaceElevated: '#24242B',
  surfaceMuted: '#2C2C34',
  border: 'rgba(245, 245, 247, 0.09)',
  textPrimary: '#F5F5F7',
  textSecondary: '#98989F',
  textTertiary: '#6E6E76',
  accent: '#0A84FF',
  accentSoft: 'rgba(10, 132, 255, 0.16)',
  success: '#30D158',
  successSoft: 'rgba(48, 209, 88, 0.15)',
  warning: '#FF9F0A',
  warningSoft: 'rgba(255, 159, 10, 0.15)',
  danger: '#FF453A',
  dangerSoft: 'rgba(255, 69, 58, 0.16)',
};

export const RADII = {
  sm: 10,
  md: 14,
  lg: 20,
  xl: 24,
  pill: 9999,
} as const;

export const SPACING = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

import { useColorScheme } from 'react-native';

export const lightPalette = {
  background: '#F5F5F7',
  surface: '#FFFFFF',
  surfaceMuted: '#EFEFF4',
  border: 'rgba(29, 29, 31, 0.08)',
  textPrimary: '#1D1D1F',
  textSecondary: '#86868B',
  accent: '#007AFF',
  accentSoft: 'rgba(0, 122, 255, 0.12)',
  success: '#34C759',
  successSoft: 'rgba(52, 199, 89, 0.14)',
  warning: '#FF9500',
  danger: '#FF3B30',
  dangerSoft: 'rgba(255, 59, 48, 0.14)',
};

export const darkPalette = {
  background: '#101014',
  surface: '#1C1C21',
  surfaceMuted: '#2C2C34',
  border: 'rgba(245, 245, 247, 0.1)',
  textPrimary: '#F5F5F7',
  textSecondary: '#98989F',
  accent: '#0A84FF',
  accentSoft: 'rgba(10, 132, 255, 0.18)',
  success: '#30D158',
  successSoft: 'rgba(48, 209, 88, 0.18)',
  warning: '#FF9F0A',
  danger: '#FF453A',
  dangerSoft: 'rgba(255, 69, 58, 0.18)',
};

export function useAppTheme() {
  const scheme = useColorScheme();
  const isDark = scheme === 'dark';
  return {
    isDark,
    colors: isDark ? darkPalette : lightPalette,
  };
}

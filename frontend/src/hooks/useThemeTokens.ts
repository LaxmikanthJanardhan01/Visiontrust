import { useMemo } from 'react';
import { useTheme } from '../app/ThemeContext';

export interface ChartThemeTokens {
  grid: string;
  axis: string;
  tooltipBg: string;
  tooltipBorder: string;
  tooltipText: string;
  series1: string;
  series2: string;
  series3: string;
  series4: string;
}

export function useThemeTokens(): ChartThemeTokens {
  const { resolvedTheme } = useTheme();
  return useMemo(() => {
    if (resolvedTheme === 'dark') {
      return {
        grid: '#232d3d',
        axis: '#8b9bb0',
        tooltipBg: '#151b24',
        tooltipBorder: '#334155',
        tooltipText: '#edf2f7',
        series1: '#22c55e',
        series2: '#38bdf8',
        series3: '#fbbf24',
        series4: '#f87171',
      };
    }
    return {
      grid: '#e2e8f0',
      axis: '#64748b',
      tooltipBg: '#ffffff',
      tooltipBorder: '#cbd5e1',
      tooltipText: '#0f172a',
      series1: '#15803d',
      series2: '#0284c7',
      series3: '#d97706',
      series4: '#dc2626',
    };
  }, [resolvedTheme]);
}

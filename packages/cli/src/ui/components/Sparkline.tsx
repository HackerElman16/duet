/**
 * Sparkline: a tiny text-based sparkline chart for time-series data.
 */

import React from 'react';
import { Text } from 'ink';
import { getTheme } from '../theme/index.js';

const BARS = ['▁', '▂', '▃', '▄', '▅', '▆', '▇', '█'];

export interface SparklineProps {
  values: number[];
  width?: number;
  height?: number;
  color?: string;
  showMinMax?: boolean;
  label?: string;
}

export const Sparkline: React.FC<SparklineProps> = ({ values, width = 40, color, showMinMax = false, label }) => {
  const theme = getTheme('duet');
  const c = color ?? theme.palette.accent;
  if (values.length === 0) return <Text dimColor>no data</Text>;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const data = values.slice(-width);
  const out: string[] = [];
  for (let row = 7; row >= 0; row -= 1) {
    let line = '';
    for (const v of data) {
      const norm = (v - min) / range;
      const idx = Math.min(7, Math.floor(norm * 8));
      line += idx > row ? BARS[idx] : ' ';
    }
    out.push(line);
  }
  return (
    <>
      {label ? <Text>{label}</Text> : null}
      <Text color={c}>{out.join('\n')}</Text>
      {showMinMax ? (
        <Text dimColor>
          min {min.toFixed(2)} max {max.toFixed(2)}
        </Text>
      ) : null}
    </>
  );
};

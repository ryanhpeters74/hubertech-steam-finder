import { formatCount, formatPercent } from './format';

/** Maps a dial's values to positions from 0 to 1 and back. */
export interface DialScale {
  min: number;
  max: number;
  /** Keyboard step, as a position. */
  step: number;
  toPosition(value: number): number;
  /** Rounded to a value worth showing. */
  toValue(position: number): number;
  format(value: number): string;
  /** Shown for an open upper end. */
  maxLabel: string;
}

export const RATING_SCALE: DialScale = {
  min: 65,
  max: 100,
  step: 1 / 35,
  toPosition: (value) => (value - 65) / 35,
  toValue: (position) => Math.round(65 + position * 35),
  format: formatPercent,
  maxLabel: '100%',
};

const LOG_MIN = Math.log10(250);
const LOG_SPAN = Math.log10(500_000) - LOG_MIN;

export const REVIEWS_SCALE: DialScale = {
  min: 250,
  max: 500_000,
  step: 0.02,
  toPosition: (value) => (Math.log10(Math.max(value, 1)) - LOG_MIN) / LOG_SPAN,
  toValue: (position) => Number((10 ** (LOG_MIN + position * LOG_SPAN)).toPrecision(2)),
  format: formatCount,
  maxLabel: '500,000+',
};

/** Accepts "85", "85%", "12,500", "10k" and "1.5m". Returns undefined if it is not a number. */
export function parseAmount(text: string): number | undefined {
  const match = /^(\d+(?:\.\d+)?)([km]?)[%+]?$/i.exec(text.replace(/[\s,]/g, ''));
  if (!match) return undefined;
  const unit = match[2].toLowerCase();
  return Number(match[1]) * (unit === 'k' ? 1e3 : unit === 'm' ? 1e6 : 1);
}

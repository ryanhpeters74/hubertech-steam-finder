const whole = new Intl.NumberFormat('en-US');
const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });
const dollars = new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' });

export const formatCount = (value: number): string => whole.format(value);
export const formatCompact = (value: number): string => compact.format(value);
export const formatPercent = (value: number): string => `${Math.round(value * 10) / 10}%`;

export const formatPrice = (cents: number | null): string =>
  cents === null ? 'No price' : cents === 0 ? 'Free' : dollars.format(cents / 100);

const WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const DECIMAL = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
const CHANGE = new Intl.NumberFormat('en-US', {
  maximumFractionDigits: 0,
  signDisplay: 'exceptZero',
});
const PERCENTAGE = new Intl.NumberFormat('en-US', {
  style: 'percent',
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Such as `1,235`. */
export function formatWhole(value: number): string {
  return WHOLE.format(value);
}

/** Such as `+1,235` or `−1,235`. */
export function formatChange(value: number): string {
  // A real minus sign is as wide as the plus sign.
  return CHANGE.format(value).replace('-', '−');
}

/** Such as `1,234.6`. */
export function formatDecimal(value: number): string {
  return DECIMAL.format(value);
}

/** Such as `12.3%` for 0.1234. */
export function formatPercentage(value: number): string {
  return PERCENTAGE.format(value);
}

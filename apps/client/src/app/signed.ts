/** `value` to a tenth. */
export function tenths(value: number): number {
  return Math.round(value * 10) / 10;
}

/** A number with its sign, as `language` writes it: a plus above 0 and a true minus below. */
export function signed(
  value: number,
  language: string,
  options: Intl.NumberFormatOptions = {},
): string {
  return new Intl.NumberFormat(language, { ...options, signDisplay: 'exceptZero' })
    .format(value)
    .replace('-', '−');
}

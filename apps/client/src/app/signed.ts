/** A whole number with its sign, as `language` writes it: a plus above 0 and a true minus below. */
export function signed(value: number, language: string): string {
  return new Intl.NumberFormat(language, { signDisplay: 'exceptZero' })
    .format(value)
    .replace('-', '−');
}

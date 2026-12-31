/** Odds as the language writes them, the lesser side as 1: `1.7 : 1` or `1 : 2.3`. */
export function oddsText(odds: number, language: string): string {
  const times = new Intl.NumberFormat(language, { maximumFractionDigits: 1 });
  return odds >= 1 ? `${times.format(odds)} : 1` : `1 : ${times.format(1 / odds)}`;
}

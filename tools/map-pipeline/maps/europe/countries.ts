import type { CountryId, LocalizedNames } from '@strategist/core';

interface CountryRow {
  readonly id: CountryId;
  readonly names: LocalizedNames;
  /** The name of its flag in circle-flags' `flags/`, without `.svg`. */
  readonly flag: string;
}

const country = (id: CountryId, en: string, ru: string, flag: string): CountryRow => ({
  id,
  names: { en, ru },
  flag,
});

/** The countries of the stylised modern start map; colours are computed by the pipeline. */
export const COUNTRIES: readonly CountryRow[] = [
  country('ALB', 'Albania', 'Албания', 'al'),
  country('ARM', 'Armenia', 'Армения', 'am'),
  country('AUT', 'Austria', 'Австрия', 'at'),
  country('AZE', 'Azerbaijan', 'Азербайджан', 'az'),
  country('BEL', 'Belgium', 'Бельгия', 'be'),
  country('BGR', 'Bulgaria', 'Болгария', 'bg'),
  country('BLR', 'Belarus', 'Беларусь', 'by'),
  country('CHE', 'Switzerland', 'Швейцария', 'ch'),
  country('CSK', 'Czechoslovakia', 'Чехословакия', 'cz'),
  country('CYP', 'Cyprus', 'Кипр', 'cy'),
  country('DEU', 'Germany', 'Германия', 'de'),
  country('DNK', 'Denmark', 'Дания', 'dk'),
  country('DZA', 'Algeria', 'Алжир', 'dz'),
  country('EGY', 'Egypt', 'Египет', 'eg'),
  country('ESP', 'Spain', 'Испания', 'es'),
  country('EST', 'Estonia', 'Эстония', 'ee'),
  country('FIN', 'Finland', 'Финляндия', 'fi'),
  country('FRA', 'France', 'Франция', 'fr'),
  country('GBR', 'United Kingdom', 'Великобритания', 'gb'),
  country('GEO', 'Georgia', 'Грузия', 'ge'),
  country('GRC', 'Greece', 'Греция', 'gr'),
  country('HUN', 'Hungary', 'Венгрия', 'hu'),
  country('IRL', 'Ireland', 'Ирландия', 'ie'),
  country('IRN', 'Iran', 'Иран', 'ir'),
  country('IRQ', 'Iraq', 'Ирак', 'iq'),
  country('ISL', 'Iceland', 'Исландия', 'is'),
  country('ISR', 'Israel', 'Израиль', 'il'),
  country('ITA', 'Italy', 'Италия', 'it'),
  country('JOR', 'Jordan', 'Иордания', 'jo'),
  country('KAZ', 'Kazakhstan', 'Казахстан', 'kz'),
  country('LBN', 'Lebanon', 'Ливан', 'lb'),
  country('LBY', 'Libya', 'Ливия', 'ly'),
  country('LTU', 'Lithuania', 'Литва', 'lt'),
  country('LVA', 'Latvia', 'Латвия', 'lv'),
  country('MAR', 'Morocco', 'Марокко', 'ma'),
  country('MDA', 'Moldova', 'Молдова', 'md'),
  country('MRT', 'Mauritania', 'Мавритания', 'mr'),
  country('NLD', 'Netherlands', 'Нидерланды', 'nl'),
  country('NOR', 'Norway', 'Норвегия', 'no'),
  country('POL', 'Poland', 'Польша', 'pl'),
  country('PRT', 'Portugal', 'Португалия', 'pt'),
  country('PSE', 'Palestine', 'Палестина', 'ps'),
  country('ROU', 'Romania', 'Румыния', 'ro'),
  country('RUS', 'Russia', 'Россия', 'ru'),
  country('SAU', 'Saudi Arabia', 'Саудовская Аравия', 'sa'),
  country('SWE', 'Sweden', 'Швеция', 'se'),
  country('SYR', 'Syria', 'Сирия', 'sy'),
  country('TUN', 'Tunisia', 'Тунис', 'tn'),
  country('TUR', 'Turkey', 'Турция', 'tr'),
  country('UKR', 'Ukraine', 'Украина', 'ua'),
  country('YUG', 'Yugoslavia', 'Югославия', 'yu'),
];

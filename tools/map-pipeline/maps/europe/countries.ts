import type { CountryId, LocalizedNames } from '@strategist/core';

interface CountryRow {
  readonly id: CountryId;
  readonly names: LocalizedNames;
  /** Its people, named in the plural. */
  readonly nation: LocalizedNames;
  /** The name of its flag in circle-flags' `flags/`, without `.svg`. */
  readonly flag: string;
}

const country = (
  id: CountryId,
  [en, ru]: readonly [string, string],
  [nationEn, nationRu]: readonly [string, string],
  flag: string,
): CountryRow => ({
  id,
  names: { en, ru },
  nation: { en: nationEn, ru: nationRu },
  flag,
});

/** The countries of the stylised modern start map; colours are computed by the pipeline. */
export const COUNTRIES: readonly CountryRow[] = [
  country('ALB', ['Albania', 'Албания'], ['Albanians', 'албанцы'], 'al'),
  country('ARM', ['Armenia', 'Армения'], ['Armenians', 'армяне'], 'am'),
  country('AUT', ['Austria', 'Австрия'], ['Austrians', 'австрийцы'], 'at'),
  country('AZE', ['Azerbaijan', 'Азербайджан'], ['Azerbaijanis', 'азербайджанцы'], 'az'),
  country('BEL', ['Belgium', 'Бельгия'], ['Belgians', 'бельгийцы'], 'be'),
  country('BGR', ['Bulgaria', 'Болгария'], ['Bulgarians', 'болгары'], 'bg'),
  country('BLR', ['Belarus', 'Беларусь'], ['Belarusians', 'белорусы'], 'by'),
  country('CHE', ['Switzerland', 'Швейцария'], ['Swiss', 'швейцарцы'], 'ch'),
  country('CSK', ['Czechoslovakia', 'Чехословакия'], ['Czechoslovaks', 'чехословаки'], 'cz'),
  country('CYP', ['Cyprus', 'Кипр'], ['Cypriots', 'киприоты'], 'cy'),
  country('DEU', ['Germany', 'Германия'], ['Germans', 'немцы'], 'de'),
  country('DNK', ['Denmark', 'Дания'], ['Danes', 'датчане'], 'dk'),
  country('DZA', ['Algeria', 'Алжир'], ['Algerians', 'алжирцы'], 'dz'),
  country('EGY', ['Egypt', 'Египет'], ['Egyptians', 'египтяне'], 'eg'),
  country('ESP', ['Spain', 'Испания'], ['Spaniards', 'испанцы'], 'es'),
  country('EST', ['Estonia', 'Эстония'], ['Estonians', 'эстонцы'], 'ee'),
  country('FIN', ['Finland', 'Финляндия'], ['Finns', 'финны'], 'fi'),
  country('FRA', ['France', 'Франция'], ['French', 'французы'], 'fr'),
  country('GBR', ['United Kingdom', 'Великобритания'], ['British', 'англичане'], 'gb'),
  country('GEO', ['Georgia', 'Грузия'], ['Georgians', 'грузины'], 'ge'),
  country('GRC', ['Greece', 'Греция'], ['Greeks', 'греки'], 'gr'),
  country('HUN', ['Hungary', 'Венгрия'], ['Hungarians', 'венгры'], 'hu'),
  country('IRL', ['Ireland', 'Ирландия'], ['Irish', 'ирландцы'], 'ie'),
  country('IRN', ['Iran', 'Иран'], ['Iranians', 'иранцы'], 'ir'),
  country('IRQ', ['Iraq', 'Ирак'], ['Iraqis', 'иракцы'], 'iq'),
  country('ISL', ['Iceland', 'Исландия'], ['Icelanders', 'исландцы'], 'is'),
  country('ISR', ['Israel', 'Израиль'], ['Israelis', 'израильтяне'], 'il'),
  country('ITA', ['Italy', 'Италия'], ['Italians', 'итальянцы'], 'it'),
  country('JOR', ['Jordan', 'Иордания'], ['Jordanians', 'иорданцы'], 'jo'),
  country('KAZ', ['Kazakhstan', 'Казахстан'], ['Kazakhs', 'казахи'], 'kz'),
  country('LBN', ['Lebanon', 'Ливан'], ['Lebanese', 'ливанцы'], 'lb'),
  country('LBY', ['Libya', 'Ливия'], ['Libyans', 'ливийцы'], 'ly'),
  country('LTU', ['Lithuania', 'Литва'], ['Lithuanians', 'литовцы'], 'lt'),
  country('LVA', ['Latvia', 'Латвия'], ['Latvians', 'латыши'], 'lv'),
  country('MAR', ['Morocco', 'Марокко'], ['Moroccans', 'марокканцы'], 'ma'),
  country('MDA', ['Moldova', 'Молдова'], ['Moldovans', 'молдаване'], 'md'),
  country('MRT', ['Mauritania', 'Мавритания'], ['Mauritanians', 'мавританцы'], 'mr'),
  country('NLD', ['Netherlands', 'Нидерланды'], ['Dutch', 'голландцы'], 'nl'),
  country('NOR', ['Norway', 'Норвегия'], ['Norwegians', 'норвежцы'], 'no'),
  country('POL', ['Poland', 'Польша'], ['Poles', 'поляки'], 'pl'),
  country('PRT', ['Portugal', 'Португалия'], ['Portuguese', 'португальцы'], 'pt'),
  country('PSE', ['Palestine', 'Палестина'], ['Palestinians', 'палестинцы'], 'ps'),
  country('ROU', ['Romania', 'Румыния'], ['Romanians', 'румыны'], 'ro'),
  country('RUS', ['Russia', 'Россия'], ['Russians', 'русские'], 'ru'),
  country('SAU', ['Saudi Arabia', 'Саудовская Аравия'], ['Saudis', 'саудиты'], 'sa'),
  country('SWE', ['Sweden', 'Швеция'], ['Swedes', 'шведы'], 'se'),
  country('SYR', ['Syria', 'Сирия'], ['Syrians', 'сирийцы'], 'sy'),
  country('TUN', ['Tunisia', 'Тунис'], ['Tunisians', 'тунисцы'], 'tn'),
  country('TUR', ['Turkey', 'Турция'], ['Turks', 'турки'], 'tr'),
  country('UKR', ['Ukraine', 'Украина'], ['Ukrainians', 'украинцы'], 'ua'),
  country('YUG', ['Yugoslavia', 'Югославия'], ['Yugoslavs', 'югославы'], 'yu'),
];

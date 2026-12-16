import { named, neRegion, region, whole } from '../../../src/regions.ts';

export const centralNorthern = [
  // Germany
  region('schleswig-holstein', 'Schleswig-Holstein', 'Шлезвиг-Гольштейн', named('DEU', 'Schleswig-Holstein', 'Hamburg')),
  region('mecklenburg', 'Mecklenburg', 'Мекленбург', named('DEU', 'Mecklenburg-Vorpommern')),
  region('lower-saxony', 'Lower Saxony', 'Нижняя Саксония', named('DEU', 'Niedersachsen', 'Bremen')),
  region('brandenburg', 'Brandenburg', 'Бранденбург', named('DEU', 'Brandenburg', 'Berlin')),
  region('westphalia', 'Westphalia and the Lower Rhine', 'Вестфалия и Нижний Рейн', named('DEU', 'Nordrhein-Westfalen')),
  region('hesse', 'Hesse', 'Гессен', named('DEU', 'Hessen')),
  region('palatinate', 'Palatinate and Saar', 'Пфальц и Саар', named('DEU', 'Rheinland-Pfalz', 'Saarland')),
  region('saxony', 'Saxony', 'Саксония', named('DEU', 'Sachsen')),
  region('anhalt', 'Anhalt', 'Анхальт', named('DEU', 'Sachsen-Anhalt')),
  region('thuringia', 'Thuringia', 'Тюрингия', named('DEU', 'Thüringen')),
  region('bavaria', 'Bavaria', 'Бавария', named('DEU', 'Bayern')),
  region('swabia', 'Swabia', 'Швабия', named('DEU', 'Baden-Württemberg')),

  // Switzerland
  region('romandy', 'Romandy', 'Романдия', named('CHE', 'Genève', 'Vaud', 'Valais', 'Neuchâtel', 'Fribourg', 'Jura')),
  region('central-switzerland', 'Central Switzerland', 'Центральная Швейцария', named('CHE', 'Bern', 'Solothurn', 'Basel-Stadt', 'Basel-Landschaft', 'Aargau', 'Lucerne', 'Zug', 'Schwyz', 'Uri', 'Obwalden', 'Nidwalden')),
  region('eastern-switzerland', 'Eastern Switzerland', 'Восточная Швейцария', named('CHE', 'Zürich', 'Schaffhausen', 'Thurgau', 'Sankt Gallen', 'Appenzell Ausserrhoden', 'Appenzell Innerrhoden', 'Glarus', 'Graubünden', 'Ticino'), whole('LIE')),

  // Austria
  region('lower-austria', 'Lower Austria', 'Нижняя Австрия', named('AUT', 'Niederösterreich', 'Wien', 'Burgenland')),
  region('upper-austria', 'Upper Austria', 'Верхняя Австрия', named('AUT', 'Oberösterreich', 'Salzburg')),
  region('inner-austria', 'Inner Austria', 'Внутренняя Австрия', named('AUT', 'Steiermark', 'Kärnten')),
  region('tyrol', 'Tyrol', 'Тироль', named('AUT', 'Tirol', 'Vorarlberg')),

  // Czechoslovakia
  region('bohemia', 'Bohemia', 'Богемия', named('CZE', 'Prague', 'Středočeský', 'Jihočeský', 'Plzeňský', 'Karlovarský', 'Ústecký', 'Liberecký', 'Královéhradecký', 'Pardubický')),
  region('moravia', 'Moravia', 'Моравия', named('CZE', 'Jihomoravský', 'Vysočina', 'Zlínský', 'Olomoucký')),
  region('czech-silesia', 'Czech Silesia', 'Чешская Силезия', named('CZE', 'Moravskoslezský')),
  region('western-slovakia', 'Western Slovakia', 'Западная Словакия', named('SVK', 'Bratislavský', 'Trnavský', 'Nitriansky', 'Trenciansky', 'Žilinský')),
  region('eastern-slovakia', 'Eastern Slovakia', 'Восточная Словакия', named('SVK', 'Banskobystrický', 'Košický', 'Prešov')),

  // Poland
  region('greater-poland', 'Greater Poland', 'Великая Польша', named('POL', 'Greater Poland', 'Lubusz', 'Łódź')),
  region('pomerania', 'Pomerania', 'Померания', named('POL', 'West Pomeranian', 'Pomeranian', 'Kuyavian-Pomeranian')),
  region('warmia-masuria', 'Warmia and Masuria', 'Вармия и Мазуры', named('POL', 'Warmian-Masurian')),
  region('masovia', 'Masovia', 'Мазовия', named('POL', 'Masovian', 'Podlachian')),
  region('silesia', 'Polish Silesia', 'Польская Силезия', named('POL', 'Lower Silesian', 'Opole', 'Silesian')),
  region('lesser-poland', 'Lesser Poland', 'Малая Польша', named('POL', 'Lesser Poland', 'Świętokrzyskie', 'Subcarpathian')),
  region('lublin', 'Lublin', 'Люблинщина', named('POL', 'Lublin')),

  // Hungary
  region('transdanubia', 'Transdanubia', 'Задунайский край', neRegion('HUN', 'Western Transdanubia'), neRegion('HUN', 'Central Transdanubia'), neRegion('HUN', 'Southern Transdanubia')),
  region('central-hungary', 'Central Hungary', 'Центральная Венгрия', neRegion('HUN', 'Central Hungary'), neRegion('HUN', 'Northern Hungary')),
  region('great-plain', 'Great Hungarian Plain', 'Альфёльд', neRegion('HUN', 'Northern Great Plain'), neRegion('HUN', 'Great Southern Plain')),

  // Denmark
  region('jutland', 'Jutland', 'Ютландия', named('DNK', 'Nordjylland', 'Midtjylland', 'Syddanmark')),
  region('zealand', 'Zealand', 'Зеландия', named('DNK', 'Hovedstaden', 'Sjaælland')),
  region('faroe-islands', 'Faroe Islands', 'Фарерские острова', whole('FRO')),

  // Norway
  region('eastern-norway', 'Eastern Norway', 'Восточная Норвегия', named('NOR', 'Oslo', 'Akershus', 'Østfold', 'Vestfold', 'Buskerud', 'Hedmark', 'Oppland', 'Telemark')),
  region('western-norway', 'Western Norway', 'Западная Норвегия', named('NOR', 'Rogaland', 'Hordaland', 'Sogn og Fjordane', 'Møre og Romsdal', 'Aust-Agder', 'Vest-Agder')),
  region('trondelag', 'Trøndelag', 'Трёнделаг', named('NOR', 'Nord-Trøndelag', 'Sør-Trøndelag')),
  region('northern-norway', 'Northern Norway', 'Северная Норвегия', named('NOR', 'Nordland', 'Troms', 'Finnmark')),

  // Sweden
  region('scania', 'Scania', 'Сконе', named('SWE', 'Skåne', 'Blekinge', 'Halland', 'Kronoberg')),
  region('gotaland', 'Götaland', 'Гёталанд', named('SWE', 'Västra Götaland', 'Jönköping', 'Östergötland', 'Kalmar', 'Gotland')),
  region('svealand', 'Svealand', 'Свеаланд', named('SWE', 'Stockholm', 'Uppsala', 'Södermanland', 'Västmanland', 'Orebro', 'Värmland', 'Dalarna')),
  region('norrland', 'Lower Norrland', 'Нижний Норрланд', named('SWE', 'Gävleborg', 'Västernorrland', 'Jämtland')),
  region('upper-norrland', 'Upper Norrland', 'Верхний Норрланд', named('SWE', 'Västerbotten', 'Norrbotten')),

  // Finland
  region('finland-proper', 'Southwest Finland', 'Юго-Западная Финляндия', named('FIN', 'Finland Proper', 'Satakunta'), whole('ALD')),
  region('uusimaa', 'Uusimaa', 'Уусимаа', named('FIN', 'Uusimaa', 'Kymenlaakso')),
  region('tavastia', 'Tavastia', 'Хяме', named('FIN', 'Tavastia Proper', 'Päijät-Häme', 'Pirkanmaa', 'Central Finland')),
  region('savonia', 'Savonia', 'Саво', named('FIN', 'South Karelia', 'North Karelia', 'Southern Savonia', 'Northern Savonia')),
  region('ostrobothnia', 'Ostrobothnia', 'Остроботния', named('FIN', 'Ostrobothnia', 'Southern Ostrobothnia', 'Central Ostrobothnia', 'Northern Ostrobothnia', 'Kainuu')),
  region('lapland', 'Lapland', 'Лапландия', named('FIN', 'Lapland')),

  // Baltic states
  region('estland', 'North Estonia', 'Северная Эстония', named('EST', 'Harju', 'Hiiu', 'Lääne', 'Rapla', 'Järva', 'Lääne-Viru', 'Ida-Viru', 'Saare')),
  region('south-estonia', 'South Estonia', 'Южная Эстония', named('EST', 'Tartu', 'Jõgeva', 'Viljandi', 'Valga', 'Võru', 'Põlva', 'Pärnu')),
  region('courland', 'Courland', 'Курляндия', neRegion('LVA', 'Kurzeme')),
  region('semigallia', 'Semigallia', 'Земгалия', neRegion('LVA', 'Zemgale')),
  region('vidzeme', 'Vidzeme', 'Видземе', neRegion('LVA', 'Vidzeme'), neRegion('LVA', 'Riga')),
  region('latgale', 'Latgale', 'Латгалия', neRegion('LVA', 'Latgale')),
  region('samogitia', 'Samogitia', 'Жемайтия', named('LTU', 'Klaipedos', 'Telšiai', 'Šiauliai', 'Taurages')),
  region('aukstaitija', 'Aukštaitija', 'Аукштайтия', named('LTU', 'Panevezio', 'Utenos', 'Kauno')),
  region('vilnius-region', 'Vilnius Region', 'Виленский край', named('LTU', 'Vilniaus', 'Alytaus', 'Marijampoles')),
];

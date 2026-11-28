import { named, neRegion, region, whole } from '../../../src/regions.ts';

export const southern = [
  // Spain
  region('galicia', 'Galicia', 'Галисия', neRegion('ESP', 'Galicia')),
  region('asturias', 'Asturias and Cantabria', 'Астурия и Кантабрия', neRegion('ESP', 'Asturias'), neRegion('ESP', 'Cantabria')),
  region('basque-country', 'Basque Country and Navarre', 'Страна Басков и Наварра', neRegion('ESP', 'País Vasco'), neRegion('ESP', 'Foral de Navarra'), neRegion('ESP', 'La Rioja')),
  region('aragon', 'Aragon', 'Арагон', neRegion('ESP', 'Aragón')),
  region('catalonia', 'Catalonia', 'Каталония', neRegion('ESP', 'Cataluña'), whole('AND')),
  region('valencia', 'Valencia and Murcia', 'Валенсия и Мурсия', neRegion('ESP', 'Valenciana'), neRegion('ESP', 'Murcia')),
  region('balearic-islands', 'Balearic Islands', 'Балеарские острова', neRegion('ESP', 'Islas Baleares')),
  region('leon', 'León', 'Леон', named('ESP', 'León', 'Zamora', 'Salamanca')),
  region('old-castile', 'Old Castile', 'Старая Кастилия', named('ESP', 'Burgos', 'Palencia', 'Valladolid', 'Soria', 'Segovia', 'Ávila')),
  region('new-castile', 'New Castile', 'Новая Кастилия', neRegion('ESP', 'Castilla-La Mancha'), neRegion('ESP', 'Madrid')),
  region('extremadura', 'Extremadura', 'Эстремадура', neRegion('ESP', 'Extremadura')),
  region('seville', 'Seville', 'Севилья', named('ESP', 'Huelva', 'Sevilla', 'Cádiz', 'Córdoba'), neRegion('ESP', 'Ceuta'), whole('GIB')),
  region('granada', 'Granada', 'Гранада', named('ESP', 'Málaga', 'Granada', 'Jaén', 'Almería'), neRegion('ESP', 'Melilla')),

  // Portugal
  region('northern-portugal', 'Northern Portugal', 'Северная Португалия', neRegion('PRT', 'Norte'), neRegion('PRT', 'Norte, Centro')),
  region('beira', 'Beira', 'Бейра', neRegion('PRT', 'Centro')),
  region('lisbon', 'Lisbon', 'Лиссабон', neRegion('PRT', 'Lisbon')),
  region('alentejo', 'Alentejo and Algarve', 'Алентежу и Алгарве', neRegion('PRT', 'Alentejo'), neRegion('PRT', 'Algarve')),

  // Italy
  region('piedmont', 'Piedmont and Liguria', 'Пьемонт и Лигурия', neRegion('ITA', 'Piemonte'), neRegion('ITA', "Valle d'Aosta"), neRegion('ITA', 'Liguria')),
  region('lombardy', 'Lombardy', 'Ломбардия', neRegion('ITA', 'Lombardia')),
  region('south-tyrol', 'Trentino-South Tyrol', 'Трентино — Южный Тироль', neRegion('ITA', 'Trentino-Alto Adige')),
  region('venetia', 'Venetia', 'Венето', neRegion('ITA', 'Veneto'), neRegion('ITA', 'Friuli-Venezia Giulia')),
  region('emilia', 'Emilia-Romagna', 'Эмилия-Романья', neRegion('ITA', 'Emilia-Romagna'), whole('SMR')),
  region('tuscany', 'Tuscany', 'Тоскана', neRegion('ITA', 'Toscana')),
  region('latium', 'Latium and Umbria', 'Лацио и Умбрия', neRegion('ITA', 'Lazio'), neRegion('ITA', 'Umbria'), whole('VAT')),
  region('marche', 'Marche', 'Марке', neRegion('ITA', 'Marche')),
  region('abruzzo', 'Abruzzo and Molise', 'Абруцци и Молизе', neRegion('ITA', 'Abruzzo'), neRegion('ITA', 'Molise')),
  region('campania', 'Campania', 'Кампания', neRegion('ITA', 'Campania')),
  region('apulia', 'Apulia', 'Апулия', neRegion('ITA', 'Apulia')),
  region('calabria', 'Calabria and Basilicata', 'Калабрия и Базиликата', neRegion('ITA', 'Calabria'), neRegion('ITA', 'Basilicata')),
  region('sicily', 'Sicily', 'Сицилия', neRegion('ITA', 'Sicily')),
  region('sardinia', 'Sardinia', 'Сардиния', neRegion('ITA', 'Sardegna')),

  // Greece
  region('greek-macedonia', 'Greek Macedonia', 'Греческая Македония', named('GRC', 'Kentriki Makedonia', 'Dytiki Makedonia', 'Ayion Oros')),
  region('western-thrace', 'Western Thrace', 'Западная Фракия', named('GRC', 'Anatoliki Makedonia kai Thraki')),
  region('epirus', 'Epirus and the Ionian Islands', 'Эпир и Ионические острова', named('GRC', 'Ipeiros', 'Ionioi Nisoi')),
  region('thessaly', 'Thessaly', 'Фессалия', named('GRC', 'Thessalia')),
  region('central-greece', 'Attica and Central Greece', 'Аттика и Средняя Греция', named('GRC', 'Stereá Elláda', 'Attiki')),
  region('peloponnese', 'Peloponnese', 'Пелопоннес', named('GRC', 'Peloponnisos', 'Dytiki Ellada')),
  region('aegean-islands', 'Aegean Islands', 'Эгейские острова', named('GRC', 'Notio Aigaio', 'Voreio Aigaio')),
  region('crete', 'Crete', 'Крит', named('GRC', 'Kriti')),

  // Albania
  region('northern-albania', 'Northern Albania', 'Северная Албания', named('ALB', 'Shkodër', 'Kukës', 'Lezhë', 'Dibër', 'Durrës', 'Tiranë', 'Elbasan')),
  region('southern-albania', 'Southern Albania', 'Южная Албания', named('ALB', 'Berat', 'Fier', 'Gjirokastër', 'Korçë', 'Vlorë')),

  // Yugoslavia
  region('carniola', 'Carniola', 'Крайна', ...['Osrednjeslovenska', 'Gorenjska', 'Jugovzhodna Slovenija', 'Notranjsko-kraška', 'Obalno-kraška', 'Goriška', 'Zasavska', 'Spodnjeposavska'].map((name) => neRegion('SVN', name))),
  region('lower-styria', 'Lower Styria', 'Нижняя Штирия', ...['Podravska', 'Savinjska', 'Pomurska', 'Koroška'].map((name) => neRegion('SVN', name))),
  region('croatia-proper', 'Croatia Proper', 'Собственно Хорватия', named('HRV', 'Grad Zagreb', 'Zagrebacka', 'Krapinsko-Zagorska', 'Varaždinska', 'Medimurska', 'Koprivničko-Križevačka', 'Bjelovarsko-bilogorska', 'Sisacko-Moslavacka', 'Karlovacka')),
  region('slavonia', 'Slavonia', 'Славония', named('HRV', 'Osjecko-Baranjska', 'Vukovarsko-Srijemska', 'Brodsko-Posavska', 'Viroviticko-Podravska')),
  region('istria', 'Istria and Kvarner', 'Истрия и Кварнер', named('HRV', 'Istarska', 'Primorsko-Goranska', 'Licko-Senjska')),
  region('dalmatia', 'Dalmatia', 'Далмация', named('HRV', 'Zadarska', 'Šibensko-Kninska', 'Splitsko-Dalmatinska', 'Dubrovacko-Neretvanska')),
  region('bosnia', 'Bosnia', 'Босния', named('BIH', 'Bosnian Podrinje', 'Central Bosnia', 'Sarajevo', 'Tuzla', 'Una-Sana', 'Zenica-Doboj', 'Banja Luka', 'Bijeljina', 'Brčko Distrikt', 'Doboj', 'Foča', 'Posavina', 'Sarajevo-romanija', 'Vlasenica')),
  region('herzegovina', 'Herzegovina', 'Герцеговина', named('BIH', 'Herzegovina-Neretva', 'West Herzegovina', 'West Bosnia', 'Trebinje')),
  region('vojvodina', 'Vojvodina', 'Воеводина', named('SRB', 'Severno-Backi', 'Zapadno-Backi', 'Južno-Backi', 'Severno-Banatski', 'Srednje-Banatski', 'Južno-Banatski', 'Sremski')),
  region('sumadija', 'Šumadija', 'Шумадия', named('SRB', 'Grad Beograd', 'Šumadijski', 'Podunavski', 'Branicevski', 'Pomoravski', 'Kolubarski', 'Macvanski', 'Moravicki', 'Zlatiborski', 'Raški', 'Borski', 'Zajecarski')),
  region('southern-serbia', 'Southern Serbia', 'Южная Сербия', named('SRB', 'Nišavski', 'Pirotski', 'Toplicki', 'Jablanicki', 'Pcinjski')),
  region('kosovo', 'Kosovo', 'Косово', whole('KOS')),
  region('montenegro', 'Montenegro', 'Черногория', whole('MNE')),
  region('vardar-macedonia', 'Vardar Macedonia', 'Вардарская Македония', whole('MKD')),

  // Bulgaria
  region('moesia', 'Moesia', 'Мёзия', named('BGR', 'Vidin', 'Montana', 'Vratsa', 'Pleven', 'Lovech', 'Gabrovo', 'Veliko Tarnovo', 'Ruse')),
  region('southern-dobruja', 'Southern Dobruja', 'Южная Добруджа', named('BGR', 'Razgrad', 'Targovishte', 'Shumen', 'Silistra', 'Dobrich', 'Varna')),
  region('upper-thrace', 'Upper Thrace', 'Верхняя Фракия', named('BGR', 'Plovdiv', 'Pazardzhik', 'Stara Zagora', 'Haskovo', 'Kardzhali', 'Smolyan', 'Sliven', 'Yambol', 'Burgas')),
  region('sofia', 'Sofia', 'София', named('BGR', 'Grad Sofiya', 'Sofia', 'Pernik', 'Kyustendil', 'Blagoevgrad')),

  // Romania and Moldova
  region('oltenia', 'Oltenia', 'Олтения', named('ROU', 'Dolj', 'Gorj', 'Mehedinti', 'Olt', 'Vâlcea')),
  region('muntenia', 'Muntenia', 'Мунтения', named('ROU', 'Arges', 'Bucharest', 'Calarasi', 'Dâmbovita', 'Giurgiu', 'Ialomita', 'Ilfov', 'Prahova', 'Teleorman', 'Buzau', 'Braila')),
  region('moldavia', 'Moldavia', 'Молдавия', named('ROU', 'Bacau', 'Botosani', 'Galati', 'Iasi', 'Neamt', 'Suceava', 'Vaslui', 'Vrancea')),
  region('northern-dobruja', 'Northern Dobruja', 'Северная Добруджа', named('ROU', 'Constanta', 'Tulcea')),
  region('transylvania', 'Transylvania', 'Трансильвания', named('ROU', 'Alba', 'Brasov', 'Cluj', 'Covasna', 'Harghita', 'Hunedoara', 'Mures', 'Sibiu', 'Bistrita-Nasaud', 'Salaj')),
  region('banat', 'Banat and Crișana', 'Банат и Кришана', named('ROU', 'Timis', 'Caras-Severin', 'Arad', 'Bihor', 'Satu Mare', 'Maramures')),
  region('moldova', 'Moldova', 'Молдова', whole('MDA')),
];

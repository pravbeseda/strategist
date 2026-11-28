import { named, neRegion, region, unitCode, whole } from '../../../src/regions.ts';
import { GOLAN, CYPRUS_BUFFER_ZONE } from '../patches.ts';

export const nearEastAfrica = [
  // Turkey
  region('eastern-thrace', 'Eastern Thrace', 'Восточная Фракия', named('TUR', 'Edirne', 'Kirklareli', 'Tekirdag', 'Istanbul')),
  region('bithynia', 'Bithynia', 'Вифиния', named('TUR', 'Kocaeli', 'Sakarya', 'Yalova', 'Bursa', 'Bilecik', 'Düzce', 'Bolu', 'Çanakkale', 'Balikesir')),
  region('ionia', 'Ionia', 'Иония', named('TUR', 'Izmir', 'Manisa', 'Aydin', 'Mugla', 'Denizli', 'Usak', 'Kütahya', 'Afyonkarahisar')),
  region('pamphylia', 'Pamphylia', 'Памфилия', named('TUR', 'Antalya', 'Burdur', 'Isparta')),
  region('lycaonia', 'Lycaonia', 'Ликаония', named('TUR', 'Konya', 'Karaman')),
  region('galatia', 'Galatia', 'Галатия', named('TUR', 'Ankara', 'Eskisehir', 'Kinkkale', 'Çankiri', 'Kirsehir', 'Yozgat')),
  region('cappadocia', 'Cappadocia', 'Каппадокия', named('TUR', 'Aksaray', 'Nevsehir', 'Kayseri', 'Nigde', 'Sivas')),
  region('paphlagonia', 'Paphlagonia', 'Пафлагония', named('TUR', 'Zinguldak', 'Bartın', 'Karabük', 'Kastamonu', 'Sinop', 'Çorum')),
  region('pontus', 'Pontus', 'Понт', named('TUR', 'Samsun', 'Amasya', 'Tokat', 'Ordu', 'Giresun', 'Trabzon', 'Rize', 'Artvin', 'Gümüshane', 'Bayburt')),
  region('cilicia', 'Cilicia', 'Киликия', named('TUR', 'Mersin', 'Adana', 'Osmaniye', 'Hatay', 'K. Maras', 'Gaziantep', 'Kilis')),
  region('upper-euphrates', 'Upper Euphrates', 'Верхний Евфрат', named('TUR', 'Malatya', 'Elazig', 'Tunceli', 'Bingöl', 'Erzincan')),
  region('erzurum', 'Erzurum', 'Эрзурум', named('TUR', 'Erzurum', 'Kars', 'Ardahan', 'Agri', 'Iğdir')),
  region('van', 'Lake Van', 'Ван', named('TUR', 'Van', 'Hakkari', 'Bitlis', 'Mus', 'Siirt')),
  region('upper-mesopotamia', 'Upper Mesopotamia', 'Верхняя Месопотамия', named('TUR', 'Diyarbakir', 'Mardin', 'Batman', 'Sirnak', 'Sanliurfa', 'Adiyaman')),

  // Cyprus, united
  region('cyprus', 'Cyprus', 'Кипр', whole('CYP'), whole('CYN'), whole('WSB'), whole('ESB'), unitCode(CYPRUS_BUFFER_ZONE)),

  // South Caucasus
  region('abkhazia', 'Abkhazia', 'Абхазия', named('GEO', 'Abkhazia')),
  region('western-georgia', 'Western Georgia', 'Западная Грузия', named('GEO', 'Imereti', 'Samegrelo-Zemo Svaneti', 'Guria', 'Ajaria', 'Racha-Lechkhumi-Kvemo Svaneti')),
  region('kartli', 'Kartli', 'Картли', named('GEO', 'Tbilisi', 'Shida Kartli', 'Kvemo Kartli', 'Mtskheta-Mtianeti', 'Samtskhe-Javakheti')),
  region('kakheti', 'Kakheti', 'Кахетия', named('GEO', 'Kakheti')),
  region('armenia', 'Armenia', 'Армения', whole('ARM')),
  region('shirvan', 'Shirvan', 'Ширван', neRegion('AZE', 'Absheron Economic Region'), neRegion('AZE', 'Daghlig Shirvan Economic Region'), neRegion('AZE', 'Guba-Khachmaz Economic Region')),
  region('arran', 'Arran and Lankaran', 'Арран и Ленкорань', neRegion('AZE', 'Aran Economic Region'), neRegion('AZE', 'Lankaran Economic Region')),
  region('ganja', 'Ganja and Karabakh', 'Гянджа и Карабах', neRegion('AZE', 'Ganja-Gazakh Economic Region'), neRegion('AZE', 'Yukhari Garabakh Economic Region'), neRegion('AZE', 'Kalbajar-Lachin Economic Region'), neRegion('AZE', 'Shaki-Zaqatala Economic Region')),
  region('nakhchivan', 'Nakhchivan', 'Нахичевань', neRegion('AZE', 'Naxçıvan Autonomous Republic')),

  // Levant
  region('aleppo', 'Aleppo', 'Халеб', named('SYR', 'Aleppo', 'Idlib')),
  region('jazira', 'Jazira', 'Джазира', named('SYR', 'Hasaka (Al Haksa)', 'Dayr Az Zawr', 'Ar Raqqah')),
  region('orontes', 'Orontes and the Coast', 'Оронт и побережье', named('SYR', 'Lattakia', 'Tartus', 'Hamah', 'Homs (Hims)')),
  region('damascus', 'Damascus', 'Дамаск', named('SYR', 'Damascus', 'Rif Dimashq', 'Dar`a', "As Suwayda'", 'Quneitra', 'UNDOF'), unitCode(GOLAN)),
  region('lebanon', 'Lebanon', 'Ливан', whole('LBN')),
  region('israel', 'Israel', 'Израиль', whole('ISR')),
  region('palestine', 'Palestine', 'Палестина', whole('PSX')),
  region('northern-jordan', 'Northern Jordan', 'Северная Иордания', named('JOR', 'Irbid', 'Ajlun', 'Jarash', 'Mafraq', 'Balqa', 'Amman', 'Zarqa', 'Madaba')),
  region('southern-jordan', 'Southern Jordan', 'Южная Иордания', named('JOR', 'Karak', 'Tafilah', 'Ma`an', 'Aqaba')),

  // Iraq, Iran, Saudi Arabia (clipped by the frame)
  region('iraqi-kurdistan', 'Iraqi Kurdistan', 'Иракский Курдистан', neRegion('IRQ', 'Kurdistan')),
  region('mosul', 'Mosul', 'Мосул', named('IRQ', 'Ninawa', "At-Ta'mim", 'Sala ad-Din', 'Diyala')),
  region('anbar', 'Anbar', 'Анбар', named('IRQ', 'Al-Anbar')),
  region('baghdad', 'Baghdad', 'Багдад', named('IRQ', 'Baghdad', 'Babil', "Karbala'", 'An-Najaf', 'Wasit', 'Al-Qādisiyyah')),
  region('basra', 'Basra', 'Басра', named('IRQ', 'Al-Basrah', 'Dhi-Qar', 'Maysan', 'Al-Muthannia')),
  region('iranian-azerbaijan', 'Iranian Azerbaijan', 'Иранский Азербайджан', named('IRN', 'East Azarbaijan', 'West Azarbaijan', 'Ardebil', 'Zanjan', 'Qazvin', 'Gilan')),
  region('zagros', 'Zagros', 'Загрос', named('IRN', 'Kordestan', 'Kermanshah', 'Hamadan', 'Ilam', 'Lorestan')),
  region('northern-hejaz', 'Northern Hejaz', 'Северный Хиджаз', named('SAU', 'Tabuk', 'Al Madinah')),
  region('jawf', 'Al-Jawf', 'Эль-Джауф', named('SAU', 'Al Jawf', 'Al Hudud ash Shamaliyah')),
  region('nejd', 'Nejd', 'Неджд', named('SAU', "Ha'il", 'Al Quassim', 'Ar Riyad', 'Ash Sharqiyah')),

  // North Africa
  region('nile-delta', 'Nile Delta', 'Дельта Нила', named('EGY', 'Al Buhayrah', 'Kafr ash Shaykh', 'Ad Daqahliyah', 'Dumyat', 'Al Gharbiyah', 'Al Minufiyah', 'Al Qalyubiyah', 'Ash Sharqiyah', 'Al Iskandariyah')),
  region('middle-egypt', 'Cairo and Middle Egypt', 'Каир и Средний Египет', named('EGY', 'Al Qahirah', 'Al Jizah', 'Al Fayyum', 'Bani Suwayf', 'Al Minya', 'Al Wadi at Jadid')),
  region('sinai', 'Sinai and the Canal', 'Синай и канал', named('EGY', "Shamal Sina'", "Janub Sina'", 'As Suways', 'Al Isma`iliyah', 'Bur Sa`id')),
  region('western-desert', 'Western Desert', 'Западная пустыня', named('EGY', 'Matruh')),
  region('eastern-desert', 'Eastern Desert', 'Восточная пустыня', named('EGY', 'Al Bahr al Ahmar')),
  region('tripolitania', 'Tripolitania', 'Триполитания', named('LBY', "Tajura' wa an Nawahi al Arba", 'Al Jifarah', 'Az Zawiyah', 'An Nuqat al Khams', 'Al Marqab', 'Mizdah', 'Ghadamis', 'Misratah')),
  region('sirtica', 'Sirtica', 'Сиртика', named('LBY', 'Surt', 'Al Jufrah')),
  region('fezzan', 'Fezzan', 'Феццан', named('LBY', "Ash Shati'", 'Ghat')),
  region('cyrenaica', 'Cyrenaica', 'Киренаика', named('LBY', 'Benghazi', 'Al Marj', 'Al Jabal al Akhdar', 'Al Qubbah', 'Ajdabiya', 'Al Butnan')),
  region('northern-tunisia', 'Northern Tunisia', 'Северный Тунис', named('TUN', 'Tunis', 'Ben Arous (Tunis Sud)', 'Manubah', 'Bizerte', 'Béja', 'Jendouba', 'Le Kef', 'Siliana', 'Zaghouan', 'Nabeul')),
  region('sahel', 'Sahel', 'Сахель', named('TUN', 'Sousse', 'Monastir', 'Mahdia', 'Sfax', 'Kairouan', 'Sidi Bou Zid', 'Kassérine')),
  region('southern-tunisia', 'Southern Tunisia', 'Южный Тунис', named('TUN', 'Gabès', 'Médenine', 'Tataouine', 'Kebili', 'Tozeur', 'Gafsa')),
  region('oranie', 'Oran', 'Оран', named('DZA', 'Oran', 'Aïn Témouchent', 'Tlemcen', 'Sidi Bel Abbès', 'Mascara', 'Mostaganem', 'Relizane', 'Saïda', 'Tiaret')),
  region('algiers', 'Algiers', 'Алжир и Митиджа', named('DZA', 'Alger', 'Blida', 'Boumerdès', 'Tipaza', 'Médéa', 'Aïn Defla', 'Chlef', 'Tissemsilt')),
  region('kabylia', 'Kabylia', 'Кабилия', named('DZA', 'Tizi Ouzou', 'Béjaïa', 'Bouira', 'Bordj Bou Arréridj')),
  region('constantine', 'Constantine', 'Константина', named('DZA', 'Constantine', 'Mila', 'Jijel', 'Skikda', 'Annaba', 'El Tarf', 'Guelma', 'Souk Ahras', 'Oum el Bouaghi', 'Khenchela', 'Batna', 'Sétif', 'Tébessa')),
  region('high-plateaus', 'High Plateaus', 'Высокие плато', named('DZA', 'Djelfa', "M'Sila", 'Laghouat', 'El Bayadh', 'Naâma', 'Biskra')),
  region('saoura', 'Saoura', 'Саура', named('DZA', 'Béchar', 'Tindouf', 'Adrar')),
  region('grand-erg', 'Grand Erg', 'Большой Эрг', named('DZA', 'Ghardaïa', 'Ouargla', 'El Oued', 'Illizi', 'Tamanghasset')),
  region('rif', 'Rif and Oriental', 'Риф и Восток', named('MAR', 'Tanger - Tétouan', 'Taza - Al Hoceima - Taounate', 'Oriental')),
  region('fes', 'Fez and Meknes', 'Фес и Мекнес', named('MAR', 'Fès - Boulemane', 'Meknès - Tafilalet', 'Gharb - Chrarda - Béni Hssen')),
  region('atlantic-morocco', 'Rabat and Casablanca', 'Рабат и Касабланка', named('MAR', 'Rabat - Salé - Zemmour - Zaer', 'Grand Casablanca', 'Chaouia - Ouardigha', 'Doukkala - Abda', 'Tadla - Azilal')),
  region('marrakesh', 'Marrakesh and Sous', 'Марракеш и Сус', named('MAR', 'Marrakech - Tensift - Al Haouz', 'Souss - Massa - Draâ', 'Guelmim - Es-Semara')),
  // The south-west corner of the frame: Mauritania with the clipped pieces of Western Sahara and Mali.
  region('northern-mauritania', 'Northern Mauritania', 'Северная Мавритания', whole('MRT'), whole('SAH'), whole('MLI')),
];

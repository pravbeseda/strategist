import { named, region, unitCode } from '../../../src/regions.ts';

export const eastern = [
  // Russia
  region('moscow', 'Moscow', 'Москва', named('RUS', 'Moskva', 'Moskovskaya', 'Tula', "Ryazan'", 'Kaluga')),
  region('upper-volga', 'Upper Volga', 'Верхнее Поволжье', named('RUS', "Tver'", "Yaroslavl'", 'Kostroma', 'Ivanovo', 'Vladimir')),
  region('smolensk', 'Smolensk', 'Смоленщина', named('RUS', 'Smolensk', 'Bryansk')),
  region('chernozemye', 'Black Earth', 'Черноземье', named('RUS', 'Kursk', 'Belgorod', 'Voronezh', 'Lipetsk', 'Orel', 'Tambov')),
  region('novgorod', 'Novgorod and Pskov', 'Новгород и Псков', named('RUS', 'Novgorod', 'Pskov')),
  region('petersburg', 'Saint Petersburg', 'Санкт-Петербург', named('RUS', 'City of St. Petersburg', 'Leningrad')),
  region('karelia', 'Karelia and Kola', 'Карелия и Кольский край', named('RUS', 'Karelia', 'Murmansk')),
  region('pomorye', 'Pomorye', 'Поморье', named('RUS', "Arkhangel'sk", 'Nenets', 'Vologda')),
  region('komi', 'Komi', 'Коми', named('RUS', 'Komi')),
  region('kaliningrad', 'Kaliningrad', 'Калининград', named('RUS', 'Kaliningrad')),
  region('nizhny-novgorod', 'Nizhny Novgorod', 'Нижний Новгород', named('RUS', 'Nizhegorod', 'Chuvash', 'Mariy-El', 'Mordovia')),
  region('vyatka', 'Vyatka', 'Вятка', named('RUS', 'Kirov', 'Udmurt')),
  region('middle-volga', 'Middle Volga', 'Среднее Поволжье', named('RUS', 'Tatarstan', "Ul'yanovsk", 'Samara', 'Penza')),
  region('lower-volga', 'Lower Volga', 'Нижнее Поволжье', named('RUS', 'Saratov', 'Volgograd', "Astrakhan'", 'Kalmyk')),
  region('don', 'Don', 'Дон', named('RUS', 'Rostov')),
  region('kuban', 'Kuban', 'Кубань', named('RUS', 'Krasnodar', 'Adygey')),
  region('north-caucasus', 'North Caucasus', 'Северный Кавказ', named('RUS', "Stavropol'", 'Karachay-Cherkess', 'Kabardin-Balkar', 'North Ossetia', 'Ingush', 'Chechnya', 'Dagestan')),
  region('perm', 'Perm', 'Пермь', named('RUS', "Perm'")),
  region('southern-urals', 'Southern Urals', 'Южный Урал', named('RUS', 'Bashkortostan', 'Orenburg')),
  // The clipped edge of Kazakhstan's Qostanay region is surrounded by Russia and goes with it.
  region('urals', 'Urals', 'Урал', named('RUS', 'Sverdlovsk', 'Chelyabinsk', 'Kurgan'), unitCode('KAZ-3196')),
  region('yugra', 'Yugra', 'Югра', named('RUS', 'Khanty-Mansiy', "Tyumen'", 'Yamal-Nenets')),

  // Belarus
  region('black-ruthenia', 'Black Ruthenia', 'Чёрная Русь', named('BLR', 'Grodno')),
  region('polesia', 'Polesia', 'Полесье', named('BLR', 'Brest', 'Gomel')),
  region('minsk', 'Minsk', 'Минщина', named('BLR', 'Minsk', 'City of Minsk')),
  region('vitebsk', 'Vitebsk', 'Витебщина', named('BLR', 'Vitebsk')),
  region('mogilev', 'Mogilev', 'Могилёвщина', named('BLR', 'Mogilev')),

  // Ukraine, within its 1991 borders
  region('eastern-galicia', 'Galicia and Transcarpathia', 'Галиция и Закарпатье', named('UKR', "L'viv", "Ivano-Frankivs'k", "Ternopil'", 'Transcarpathia')),
  region('volhynia', 'Volhynia', 'Волынь', named('UKR', 'Volyn', 'Rivne', 'Zhytomyr')),
  region('podolia', 'Podolia and Bukovina', 'Подолье и Буковина', named('UKR', "Khmel'nyts'kyy", 'Vinnytsya', 'Chernivtsi')),
  region('kyiv', 'Kyiv', 'Киевщина', named('UKR', 'Kiev', 'Kiev City', 'Cherkasy')),
  region('siveria', 'Siveria', 'Северщина', named('UKR', 'Chernihiv', 'Sumy')),
  region('poltava', 'Poltava', 'Полтавщина', named('UKR', 'Poltava')),
  region('sloboda-ukraine', 'Sloboda Ukraine', 'Слобожанщина', named('UKR', 'Kharkiv')),
  region('zaporizhzhia', 'Zaporizhzhia', 'Запорожье', named('UKR', "Dnipropetrovs'k", 'Zaporizhzhya')),
  region('donbas', 'Donbas', 'Донбасс', named('UKR', "Donets'k", "Luhans'k")),
  region('southern-ukraine', 'Southern Ukraine', 'Южная Украина', named('UKR', 'Odessa', 'Mykolayiv', 'Kherson', 'Kirovohrad')),
  // Natural Earth lists Crimea and Sevastopol under Russia; the ownership overrides give them to Ukraine.
  region('crimea', 'Crimea', 'Крым', unitCode('RUS-283'), unitCode('RUS-5482')),

  // Kazakhstan
  region('west-kazakhstan', 'West Kazakhstan', 'Западный Казахстан', named('KAZ', 'West Kazakhstan', 'Atyrau')),
  region('aktobe', 'Aktobe', 'Актобе', named('KAZ', 'Aqtöbe')),
  region('mangyshlak', 'Mangyshlak', 'Мангышлак', named('KAZ', 'Mangghystau')),
];

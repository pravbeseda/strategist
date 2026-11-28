import { named, neRegion, region, whole } from '../../../src/regions.ts';

export const western = [
  // United Kingdom
  region('south-east-england', 'South East England', 'Юго-Восточная Англия', neRegion('GBR', 'South East'), neRegion('GBR', 'Greater London')),
  region('east-anglia', 'East Anglia', 'Восточная Англия', neRegion('GBR', 'East')),
  region('west-country', 'West Country', 'Западная Англия', neRegion('GBR', 'South West'), whole('JEY'), whole('GGY')),
  region('midlands', 'Midlands', 'Мидлендс', neRegion('GBR', 'West Midlands'), neRegion('GBR', 'East Midlands')),
  region('yorkshire', 'Yorkshire', 'Йоркшир', neRegion('GBR', 'Yorkshire and the Humber')),
  region('north-west-england', 'North West England', 'Северо-Западная Англия', neRegion('GBR', 'North West'), whole('IMN')),
  region('northumbria', 'Northumbria', 'Нортумбрия', neRegion('GBR', 'North East')),
  region('wales', 'Wales', 'Уэльс', neRegion('GBR', 'East Wales'), neRegion('GBR', 'West Wales and the Valleys')),
  region('scottish-lowlands', 'Scottish Lowlands', 'Шотландская низменность', neRegion('GBR', 'Eastern'), neRegion('GBR', 'South Western')),
  region('scottish-highlands', 'Scottish Highlands', 'Шотландское высокогорье', neRegion('GBR', 'Highlands and Islands'), neRegion('GBR', 'North Eastern')),
  region('northern-ireland', 'Northern Ireland', 'Северная Ирландия', neRegion('GBR', 'Northern Ireland')),

  // Ireland
  region('leinster', 'Leinster', 'Ленстер', named('IRL', 'Dublin', 'Dún Laoghaire–Rathdown', 'Fingal', 'South Dublin', 'Kildare', 'Meath', 'Wicklow', 'Louth', 'Laoighis', 'Longford', 'Offaly', 'Westmeath', 'Carlow', 'Kilkenny', 'Wexford')),
  region('munster', 'Munster', 'Мунстер', named('IRL', 'Clare', 'Limerick', 'North Tipperary', 'South Tipperary', 'Waterford', 'Cork', 'Kerry')),
  region('connacht', 'Connacht', 'Коннахт', named('IRL', 'Galway', 'Mayo', 'Roscommon', 'Sligo', 'Leitrim')),
  region('donegal', 'Donegal', 'Донегол', named('IRL', 'Donegal', 'Cavan', 'Monaghan')),

  // Low Countries
  region('holland', 'Holland', 'Голландия', named('NLD', 'Noord-Holland', 'Zuid-Holland', 'Utrecht', 'Flevoland')),
  region('brabant', 'Brabant and Limburg', 'Брабант и Лимбург', named('NLD', 'Zeeland', 'Noord-Brabant', 'Limburg')),
  region('guelders', 'Guelders and Overijssel', 'Гелдерн и Оверэйссел', named('NLD', 'Gelderland', 'Overijssel')),
  region('frisia', 'Frisia', 'Фрисландия', named('NLD', 'Friesland', 'Groningen', 'Drenthe')),
  region('flanders', 'Flanders', 'Фландрия', neRegion('BEL', 'Flemish'), neRegion('BEL', 'Capital Region')),
  region('wallonia', 'Wallonia and Luxembourg', 'Валлония и Люксембург', neRegion('BEL', 'Walloon'), whole('LUX')),

  // France
  region('ile-de-france', 'Île-de-France', 'Иль-де-Франс', named('FRA', 'Paris', 'Hauts-de-Seine', 'Seine-Saint-Denis', 'Val-de-Marne', 'Essonne', 'Yvelines', "Val-d'Oise", 'Seien-et-Marne')),
  region('normandy', 'Normandy', 'Нормандия', named('FRA', 'Calvados', 'Eure', 'Manche', 'Orne', 'Seine-Maritime')),
  region('brittany', 'Brittany', 'Бретань', named('FRA', "Côtes-d'Armor", 'Finistère', 'Ille-et-Vilaine', 'Morbihan')),
  region('picardy', 'Picardy and Flanders', 'Пикардия и Фландрия', named('FRA', 'Aisne', 'Oise', 'Somme', 'Nord', 'Pas-de-Calais')),
  region('champagne', 'Champagne', 'Шампань', named('FRA', 'Ardennes', 'Aube', 'Marne', 'Haute-Marne')),
  region('lorraine', 'Lorraine', 'Лотарингия', named('FRA', 'Meurthe-et-Moselle', 'Meuse', 'Moselle', 'Vosges')),
  region('alsace', 'Alsace', 'Эльзас', named('FRA', 'Bas-Rhin', 'Haute-Rhin')),
  region('burgundy', 'Burgundy', 'Бургундия', named('FRA', "Côte-d'Or", 'Nièvre', 'Saône-et-Loire', 'Yonne')),
  region('franche-comte', 'Franche-Comté', 'Франш-Конте', named('FRA', 'Doubs', 'Jura', 'Haute-Saône', 'Territoire de Belfort')),
  region('orleanais', 'Orléanais', 'Орлеане', named('FRA', 'Cher', 'Eure-et-Loir', 'Indre', 'Indre-et-Loire', 'Loir-et-Cher', 'Loiret')),
  region('anjou', 'Anjou and Maine', 'Анжу и Мэн', named('FRA', 'Loire-Atlantique', 'Maine-et-Loire', 'Mayenne', 'Sarthe', 'Vendée')),
  region('poitou', 'Poitou', 'Пуату', named('FRA', 'Charente', 'Charente-Maritime', 'Deux-Sèvres', 'Vienne')),
  region('auvergne', 'Auvergne and Limousin', 'Овернь и Лимузен', named('FRA', 'Allier', 'Cantal', 'Haute-Loire', 'Puy-de-Dôme', 'Corrèze', 'Creuse', 'Haute-Vienne')),
  region('aquitaine', 'Guyenne and Gascony', 'Гиень и Гасконь', named('FRA', 'Dordogne', 'Gironde', 'Lot-et-Garonne', 'Landes', 'Pyrénées-Atlantiques', 'Gers', 'Hautes-Pyrénées')),
  region('toulousain', 'Toulousain', 'Тулузен', named('FRA', 'Haute-Garonne', 'Ariège', 'Tarn', 'Tarn-et-Garonne', 'Lot', 'Aveyron')),
  region('languedoc', 'Languedoc', 'Лангедок', named('FRA', 'Aude', 'Gard', 'Hérault', 'Lozère', 'Pyrénées-Orientales')),
  region('lyonnais', 'Lyonnais', 'Лионне', named('FRA', 'Rhône', 'Loire', 'Ain')),
  region('dauphine', 'Dauphiné', 'Дофине', named('FRA', 'Isère', 'Drôme', 'Hautes-Alpes', 'Ardèche')),
  region('savoy', 'Savoy', 'Савойя', named('FRA', 'Savoie', 'Haute-Savoie')),
  region('provence', 'Provence', 'Прованс', named('FRA', 'Alpes-Maritimes', 'Alpes-de-Haute-Provence', 'Bouches-du-Rhône', 'Var', 'Vaucluse'), whole('MCO')),
  region('corsica', 'Corsica', 'Корсика', named('FRA', 'Corse-du-Sud', 'Haute-Corse')),

  // Iceland
  region('iceland', 'Iceland', 'Исландия', whole('ISL')),
];

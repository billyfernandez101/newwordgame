/**
 * Which city is each country's capital, for data/datasets/world_capitals.json.
 * This list is the human-curated part; coordinates are fetched from Wikipedia by
 * scripts/build-world-capitals.ts. Every prompt built on it starts as verified: false.
 *
 * Scope: the 193 UN member states, plus Vatican City and Palestine (UN observer states).
 * Countries with more than one capital get one entry per capital (see `role`).
 *
 * Choices a human should confirm (also printed by the build script):
 *  - Bolivia: Sucre (constitutional) and La Paz (seat of government).
 *  - South Africa: Pretoria (executive), Cape Town (legislative), Bloemfontein (judicial).
 *  - Netherlands: Amsterdam (constitutional) and The Hague (seat of government).
 *  - Malaysia: Kuala Lumpur (official) and Putrajaya (administrative).
 *  - Sri Lanka: Sri Jayawardenepura Kotte (legislative) and Colombo (executive and judicial).
 *  - Côte d'Ivoire: Yamoussoukro (official) and Abidjan (seat of government in practice).
 *  - Benin: Porto-Novo (official) and Cotonou (seat of government).
 *  - Eswatini: Mbabane (executive) and Lobamba (legislative and royal).
 *  - Montenegro: Podgorica (capital) and Cetinje (constitutional "Old Royal Capital").
 *  - Israel and Palestine: one "Jerusalem" entry tagged with both (Israel's proclaimed capital,
 *    limited recognition; Palestine's proclaimed capital). Ramallah (Palestine's administrative seat) is
 *    pending: its Wikipedia article has no coordinates (see the PS entry below).
 *  - Left out: Bujumbura (Burundi's economic capital; Gitega is the capital), Dar es Salaam (Tanzania;
 *    Dodoma is the capital), Valparaíso (Chile's legislature, not a capital), Nusantara (Indonesia's
 *    designated future capital; Jakarta is still the capital), Port Sudan (Sudan's wartime
 *    administrative seat; Khartoum is the capital), Tel Aviv.
 *  - Nauru has no official capital; Yaren is the de facto seat. Switzerland's Bern is the "federal city".
 */

export interface CapitalSpec {
  /** Display name (the canonical answer). */
  name: string;
  /** Wikipedia article title to read coordinates from (redirects are followed). */
  wiki: string;
  aliases?: string[];
  /** Only for countries with more than one capital. */
  role?: string;
}

export interface CountrySpec {
  /** ISO 3166-1 alpha-2 code; becomes the `country:XX` tag. */
  iso: string;
  country: string;
  status: 'un' | 'observer';
  capitals: CapitalSpec[];
}

const c = (name: string, wiki = name, aliases?: string[], role?: string): CapitalSpec => ({ name, wiki, aliases, role });
const un = (iso: string, country: string, ...capitals: CapitalSpec[]): CountrySpec => ({ iso, country, status: 'un', capitals });

export const COUNTRIES: CountrySpec[] = [
  un('AF', 'Afghanistan', c('Kabul')),
  un('AL', 'Albania', c('Tirana')),
  un('DZ', 'Algeria', c('Algiers')),
  un('AD', 'Andorra', c('Andorra la Vella')),
  un('AO', 'Angola', c('Luanda')),
  un('AG', 'Antigua and Barbuda', c("St. John's", "St. John's, Antigua and Barbuda", ['saint johns', "saint john's", 'st johns'])),
  un('AR', 'Argentina', c('Buenos Aires')),
  un('AM', 'Armenia', c('Yerevan')),
  un('AU', 'Australia', c('Canberra')),
  un('AT', 'Austria', c('Vienna')),
  un('AZ', 'Azerbaijan', c('Baku')),
  un('BS', 'Bahamas', c('Nassau', 'Nassau, Bahamas')),
  un('BH', 'Bahrain', c('Manama')),
  un('BD', 'Bangladesh', c('Dhaka')),
  un('BB', 'Barbados', c('Bridgetown')),
  un('BY', 'Belarus', c('Minsk')),
  un('BE', 'Belgium', c('Brussels')),
  un('BZ', 'Belize', c('Belmopan')),
  un('BJ', 'Benin', c('Porto-Novo', 'Porto-Novo', [], 'official capital'), c('Cotonou', 'Cotonou', [], 'seat of government')),
  un('BT', 'Bhutan', c('Thimphu')),
  un('BO', 'Bolivia', c('Sucre', 'Sucre', [], 'constitutional capital'), c('La Paz', 'La Paz', [], 'seat of government')),
  un('BA', 'Bosnia and Herzegovina', c('Sarajevo')),
  un('BW', 'Botswana', c('Gaborone')),
  un('BR', 'Brazil', c('Brasília')),
  un('BN', 'Brunei', c('Bandar Seri Begawan')),
  un('BG', 'Bulgaria', c('Sofia')),
  un('BF', 'Burkina Faso', c('Ouagadougou')),
  un('BI', 'Burundi', c('Gitega')),
  un('CV', 'Cabo Verde', c('Praia')),
  un('KH', 'Cambodia', c('Phnom Penh')),
  un('CM', 'Cameroon', c('Yaoundé')),
  un('CA', 'Canada', c('Ottawa')),
  un('CF', 'Central African Republic', c('Bangui')),
  un('TD', 'Chad', c("N'Djamena", "N'Djamena", ['ndjamena'])),
  un('CL', 'Chile', c('Santiago')),
  un('CN', 'China', c('Beijing', 'Beijing', ['peking'])),
  un('CO', 'Colombia', c('Bogotá')),
  un('KM', 'Comoros', c('Moroni', 'Moroni, Comoros')),
  un('CG', 'Congo', c('Brazzaville')),
  un('CD', 'DR Congo', c('Kinshasa')),
  un('CR', 'Costa Rica', c('San José', 'San José, Costa Rica')),
  un('CI', "Côte d'Ivoire", c('Yamoussoukro', 'Yamoussoukro', [], 'official capital'), c('Abidjan', 'Abidjan', [], 'seat of government')),
  un('HR', 'Croatia', c('Zagreb')),
  un('CU', 'Cuba', c('Havana')),
  un('CY', 'Cyprus', c('Nicosia')),
  un('CZ', 'Czechia', c('Prague')),
  un('DK', 'Denmark', c('Copenhagen')),
  un('DJ', 'Djibouti', c('Djibouti', 'Djibouti (city)', ['djibouti city'])),
  un('DM', 'Dominica', c('Roseau')),
  un('DO', 'Dominican Republic', c('Santo Domingo')),
  un('EC', 'Ecuador', c('Quito')),
  un('EG', 'Egypt', c('Cairo')),
  un('SV', 'El Salvador', c('San Salvador')),
  un('GQ', 'Equatorial Guinea', c('Malabo')),
  un('ER', 'Eritrea', c('Asmara')),
  un('EE', 'Estonia', c('Tallinn')),
  un('SZ', 'Eswatini', c('Mbabane', 'Mbabane', [], 'executive capital'), c('Lobamba', 'Lobamba', [], 'legislative and royal capital')),
  un('ET', 'Ethiopia', c('Addis Ababa')),
  un('FJ', 'Fiji', c('Suva')),
  un('FI', 'Finland', c('Helsinki')),
  un('FR', 'France', c('Paris')),
  un('GA', 'Gabon', c('Libreville')),
  un('GM', 'Gambia', c('Banjul')),
  un('GE', 'Georgia', c('Tbilisi')),
  un('DE', 'Germany', c('Berlin')),
  un('GH', 'Ghana', c('Accra')),
  un('GR', 'Greece', c('Athens')),
  un('GD', 'Grenada', c("St. George's", "St. George's, Grenada", ['saint georges', "saint george's", 'st georges'])),
  un('GT', 'Guatemala', c('Guatemala City')),
  un('GN', 'Guinea', c('Conakry')),
  un('GW', 'Guinea-Bissau', c('Bissau')),
  un('GY', 'Guyana', c('Georgetown', 'Georgetown, Guyana')),
  un('HT', 'Haiti', c('Port-au-Prince')),
  un('HN', 'Honduras', c('Tegucigalpa')),
  un('HU', 'Hungary', c('Budapest')),
  un('IS', 'Iceland', c('Reykjavík')),
  un('IN', 'India', c('New Delhi', 'New Delhi', ['delhi'])),
  un('ID', 'Indonesia', c('Jakarta')),
  un('IR', 'Iran', c('Tehran')),
  un('IQ', 'Iraq', c('Baghdad')),
  un('IE', 'Ireland', c('Dublin')),
  // Israel's entry is shared with Palestine (one Jerusalem entity tagged with both); see SHARED below.
  un('IL', 'Israel'),
  un('IT', 'Italy', c('Rome')),
  un('JM', 'Jamaica', c('Kingston', 'Kingston, Jamaica')),
  un('JP', 'Japan', c('Tokyo')),
  un('JO', 'Jordan', c('Amman')),
  un('KZ', 'Kazakhstan', c('Astana', 'Astana', ['nur sultan'])),
  un('KE', 'Kenya', c('Nairobi')),
  un('KI', 'Kiribati', c('Tarawa', 'South Tarawa', ['south tarawa'])),
  un('KP', 'North Korea', c('Pyongyang')),
  un('KR', 'South Korea', c('Seoul')),
  un('KW', 'Kuwait', c('Kuwait City')),
  un('KG', 'Kyrgyzstan', c('Bishkek')),
  un('LA', 'Laos', c('Vientiane')),
  un('LV', 'Latvia', c('Riga')),
  un('LB', 'Lebanon', c('Beirut')),
  un('LS', 'Lesotho', c('Maseru')),
  un('LR', 'Liberia', c('Monrovia')),
  un('LY', 'Libya', c('Tripoli', 'Tripoli, Libya')),
  un('LI', 'Liechtenstein', c('Vaduz')),
  un('LT', 'Lithuania', c('Vilnius')),
  un('LU', 'Luxembourg', c('Luxembourg City', 'Luxembourg City', ['luxembourg'])),
  un('MG', 'Madagascar', c('Antananarivo')),
  un('MW', 'Malawi', c('Lilongwe')),
  un('MY', 'Malaysia', c('Kuala Lumpur', 'Kuala Lumpur', ['kl'], 'official capital'), c('Putrajaya', 'Putrajaya', [], 'administrative capital')),
  un('MV', 'Maldives', c('Malé')),
  un('ML', 'Mali', c('Bamako')),
  un('MT', 'Malta', c('Valletta')),
  un('MH', 'Marshall Islands', c('Majuro')),
  un('MR', 'Mauritania', c('Nouakchott')),
  un('MU', 'Mauritius', c('Port Louis')),
  un('MX', 'Mexico', c('Mexico City')),
  un('FM', 'Micronesia', c('Palikir')),
  un('MD', 'Moldova', c('Chișinău')),
  un('MC', 'Monaco', c('Monaco')),
  un('MN', 'Mongolia', c('Ulaanbaatar', 'Ulaanbaatar', ['ulan bator'])),
  un('ME', 'Montenegro', c('Podgorica', 'Podgorica', [], 'capital'), c('Cetinje', 'Cetinje', [], 'Old Royal Capital')),
  un('MA', 'Morocco', c('Rabat')),
  un('MZ', 'Mozambique', c('Maputo')),
  un('MM', 'Myanmar', c('Naypyidaw', 'Naypyidaw', ['nay pyi taw', 'naypyitaw'])),
  un('NA', 'Namibia', c('Windhoek')),
  un('NR', 'Nauru', c('Yaren', 'Yaren District')),
  un('NP', 'Nepal', c('Kathmandu')),
  un('NL', 'Netherlands', c('Amsterdam', 'Amsterdam', [], 'constitutional capital'), c('The Hague', 'The Hague', ['den haag'], 'seat of government')),
  un('NZ', 'New Zealand', c('Wellington')),
  un('NI', 'Nicaragua', c('Managua')),
  un('NE', 'Niger', c('Niamey')),
  un('NG', 'Nigeria', c('Abuja')),
  un('MK', 'North Macedonia', c('Skopje')),
  un('NO', 'Norway', c('Oslo')),
  un('OM', 'Oman', c('Muscat')),
  un('PK', 'Pakistan', c('Islamabad')),
  un('PW', 'Palau', c('Ngerulmud')),
  un('PA', 'Panama', c('Panama City')),
  un('PG', 'Papua New Guinea', c('Port Moresby')),
  un('PY', 'Paraguay', c('Asunción')),
  un('PE', 'Peru', c('Lima')),
  un('PH', 'Philippines', c('Manila')),
  un('PL', 'Poland', c('Warsaw')),
  un('PT', 'Portugal', c('Lisbon')),
  un('QA', 'Qatar', c('Doha')),
  un('RO', 'Romania', c('Bucharest')),
  un('RU', 'Russia', c('Moscow')),
  un('RW', 'Rwanda', c('Kigali')),
  un('KN', 'Saint Kitts and Nevis', c('Basseterre')),
  un('LC', 'Saint Lucia', c('Castries')),
  un('VC', 'Saint Vincent and the Grenadines', c('Kingstown')),
  un('WS', 'Samoa', c('Apia')),
  un('SM', 'San Marino', c('San Marino', 'City of San Marino', ['city of san marino'])),
  un('ST', 'São Tomé and Príncipe', c('São Tomé')),
  un('SA', 'Saudi Arabia', c('Riyadh')),
  un('SN', 'Senegal', c('Dakar')),
  un('RS', 'Serbia', c('Belgrade')),
  un('SC', 'Seychelles', c('Victoria', 'Victoria, Seychelles')),
  un('SL', 'Sierra Leone', c('Freetown')),
  un('SG', 'Singapore', c('Singapore')),
  un('SK', 'Slovakia', c('Bratislava')),
  un('SI', 'Slovenia', c('Ljubljana')),
  un('SB', 'Solomon Islands', c('Honiara')),
  un('SO', 'Somalia', c('Mogadishu')),
  un('ZA', 'South Africa',
    c('Pretoria', 'Pretoria', [], 'executive capital'),
    c('Cape Town', 'Cape Town', [], 'legislative capital'),
    c('Bloemfontein', 'Bloemfontein', [], 'judicial capital')),
  un('SS', 'South Sudan', c('Juba')),
  un('ES', 'Spain', c('Madrid')),
  un('LK', 'Sri Lanka',
    c('Sri Jayawardenepura Kotte', 'Sri Jayawardenepura Kotte', ['kotte'], 'legislative capital'),
    c('Colombo', 'Colombo', [], 'executive and judicial capital')),
  un('SD', 'Sudan', c('Khartoum')),
  un('SR', 'Suriname', c('Paramaribo')),
  un('SE', 'Sweden', c('Stockholm')),
  un('CH', 'Switzerland', c('Bern')),
  un('SY', 'Syria', c('Damascus')),
  un('TJ', 'Tajikistan', c('Dushanbe')),
  un('TZ', 'Tanzania', c('Dodoma')),
  un('TH', 'Thailand', c('Bangkok')),
  un('TL', 'Timor-Leste', c('Dili')),
  un('TG', 'Togo', c('Lomé')),
  un('TO', 'Tonga', c("Nuku'alofa", 'Nukuʻalofa', ['nukualofa'])),
  un('TT', 'Trinidad and Tobago', c('Port of Spain')),
  un('TN', 'Tunisia', c('Tunis')),
  un('TR', 'Türkiye', c('Ankara')),
  un('TM', 'Turkmenistan', c('Ashgabat')),
  un('TV', 'Tuvalu', c('Funafuti')),
  un('UG', 'Uganda', c('Kampala')),
  un('UA', 'Ukraine', c('Kyiv', 'Kyiv', ['kiev'])),
  un('AE', 'United Arab Emirates', c('Abu Dhabi')),
  un('GB', 'United Kingdom', c('London')),
  un('US', 'United States', c('Washington, D.C.', 'Washington, D.C.', ['washington', 'washington dc'])),
  un('UY', 'Uruguay', c('Montevideo')),
  un('UZ', 'Uzbekistan', c('Tashkent')),
  un('VU', 'Vanuatu', c('Port Vila')),
  un('VE', 'Venezuela', c('Caracas')),
  un('VN', 'Vietnam', c('Hanoi')),
  un('YE', 'Yemen', c('Sanaa', 'Sanaa', ["sana'a"])),
  un('ZM', 'Zambia', c('Lusaka')),
  un('ZW', 'Zimbabwe', c('Harare')),

  { iso: 'VA', country: 'Vatican City', status: 'observer', capitals: [c('Vatican City', 'Vatican City', ['vatican'])] },
  // Ramallah (Palestine's administrative seat) is left out for now: its English Wikipedia article carries no
  // coordinates (checked 2026-12-02, revision 1378290309), and no other source was reachable. Add it back with
  // c('Ramallah', 'Ramallah', [], 'administrative seat') once the article (or another approved source) has them.
  { iso: 'PS', country: 'Palestine', status: 'observer', capitals: [] },
];

/** One entity that serves as a capital for several countries. */
export const SHARED: { capital: CapitalSpec; isos: string[] }[] = [
  { capital: c('Jerusalem', 'Jerusalem', [], 'proclaimed capital (limited recognition)'), isos: ['IL', 'PS'] },
];

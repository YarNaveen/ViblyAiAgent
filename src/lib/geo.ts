/**
 * Countries and their states / regions for the Discovery search. Country names come from the
 * browser's own (Intl) list, so every country is included; states are listed for the countries
 * we work in most (others get a free-text box).
 */
const CODES = "AD AE AF AG AI AL AM AO AQ AR AS AT AU AW AX AZ BA BB BD BE BF BG BH BI BJ BL BM BN BO BQ BR BS BT BV BW BY BZ CA CC CD CF CG CH CI CK CL CM CN CO CR CU CV CW CX CY CZ DE DJ DK DM DO DZ EC EE EG EH ER ES ET FI FJ FK FM FO FR GA GB GD GE GF GG GH GI GL GM GN GP GQ GR GS GT GU GW GY HK HM HN HR HT HU ID IE IL IM IN IO IQ IR IS IT JE JM JO JP KE KG KH KI KM KN KP KR KW KY KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MF MG MH MK ML MM MN MO MP MQ MR MS MT MU MV MW MX MY MZ NA NC NE NF NG NI NL NO NP NR NU NZ OM PA PE PF PG PH PK PL PM PN PR PS PT PW PY QA RE RO RS RU RW SA SB SC SD SE SG SH SI SJ SK SL SM SN SO SR SS ST SV SX SY SZ TC TD TF TG TH TJ TK TL TM TN TO TR TT TV TW TZ UA UG UM US UY UZ VA VC VE VG VI VN VU WF WS YE YT ZA ZM ZW".split(" ");

const names = (() => {
  try { return new Intl.DisplayNames(["en"], { type: "region" }); } catch { return null; }
})();
export const countryName = (code: string) => names?.of(code) || code;

/** Every country, India first, then A to Z. */
export const COUNTRIES: { code: string; name: string }[] = (() => {
  const all = CODES.map((code) => ({ code, name: countryName(code) })).filter((c) => c.name && c.name !== c.code);
  all.sort((a, b) => a.name.localeCompare(b.name));
  const i = all.findIndex((c) => c.code === "IN");
  return i > 0 ? [all[i], ...all.slice(0, i), ...all.slice(i + 1)] : all;
})();

const ALIASES: Record<string, string> = { usa: "US", "u.s.a.": "US", us: "US", america: "US", uk: "GB", "great britain": "GB", england: "GB", uae: "AE", "u.a.e.": "AE", "south korea": "KR", "north korea": "KP", russia: "RU", vietnam: "VN", "czech republic": "CZ", turkey: "TR", "ivory coast": "CI" };

/** "India", "USA", "United States", "IN" → "IN". */
export function countryCode(country: string): string | undefined {
  const t = (country || "").trim();
  if (!t) return undefined;
  if (/^[A-Za-z]{2}$/.test(t) && CODES.includes(t.toUpperCase())) return t.toUpperCase();
  const l = t.toLowerCase();
  return ALIASES[l] || COUNTRIES.find((c) => c.name.toLowerCase() === l)?.code;
}

export const STATES: Record<string, string[]> = {
  IN: ["Andhra Pradesh", "Arunachal Pradesh", "Assam", "Bihar", "Chhattisgarh", "Goa", "Gujarat", "Haryana", "Himachal Pradesh", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Manipur", "Meghalaya", "Mizoram", "Nagaland", "Odisha", "Punjab", "Rajasthan", "Sikkim", "Tamil Nadu", "Telangana", "Tripura", "Uttar Pradesh", "Uttarakhand", "West Bengal", "Andaman and Nicobar Islands", "Chandigarh", "Dadra and Nagar Haveli and Daman and Diu", "Delhi", "Jammu and Kashmir", "Ladakh", "Lakshadweep", "Puducherry"],
  US: ["Alabama", "Alaska", "Arizona", "Arkansas", "California", "Colorado", "Connecticut", "Delaware", "District of Columbia", "Florida", "Georgia", "Hawaii", "Idaho", "Illinois", "Indiana", "Iowa", "Kansas", "Kentucky", "Louisiana", "Maine", "Maryland", "Massachusetts", "Michigan", "Minnesota", "Mississippi", "Missouri", "Montana", "Nebraska", "Nevada", "New Hampshire", "New Jersey", "New Mexico", "New York", "North Carolina", "North Dakota", "Ohio", "Oklahoma", "Oregon", "Pennsylvania", "Rhode Island", "South Carolina", "South Dakota", "Tennessee", "Texas", "Utah", "Vermont", "Virginia", "Washington", "West Virginia", "Wisconsin", "Wyoming"],
  CA: ["Alberta", "British Columbia", "Manitoba", "New Brunswick", "Newfoundland and Labrador", "Northwest Territories", "Nova Scotia", "Nunavut", "Ontario", "Prince Edward Island", "Quebec", "Saskatchewan", "Yukon"],
  AU: ["Australian Capital Territory", "New South Wales", "Northern Territory", "Queensland", "South Australia", "Tasmania", "Victoria", "Western Australia"],
  GB: ["England", "Northern Ireland", "Scotland", "Wales"],
  AE: ["Abu Dhabi", "Ajman", "Dubai", "Fujairah", "Ras Al Khaimah", "Sharjah", "Umm Al Quwain"],
  NP: ["Bagmati", "Gandaki", "Karnali", "Koshi", "Lumbini", "Madhesh", "Sudurpashchim"],
  LK: ["Central", "Eastern", "North Central", "North Western", "Northern", "Sabaragamuwa", "Southern", "Uva", "Western"],
  BD: ["Barishal", "Chattogram", "Dhaka", "Khulna", "Mymensingh", "Rajshahi", "Rangpur", "Sylhet"],
  PK: ["Balochistan", "Gilgit-Baltistan", "Islamabad Capital Territory", "Khyber Pakhtunkhwa", "Punjab", "Sindh", "Azad Kashmir"],
  MY: ["Johor", "Kedah", "Kelantan", "Kuala Lumpur", "Labuan", "Malacca", "Negeri Sembilan", "Pahang", "Penang", "Perak", "Perlis", "Putrajaya", "Sabah", "Sarawak", "Selangor", "Terengganu"],
  SA: ["Al Bahah", "Al Jawf", "Asir", "Eastern Province", "Ha'il", "Jazan", "Makkah", "Madinah", "Najran", "Northern Borders", "Qassim", "Riyadh", "Tabuk"],
  DE: ["Baden-Württemberg", "Bavaria", "Berlin", "Brandenburg", "Bremen", "Hamburg", "Hesse", "Lower Saxony", "Mecklenburg-Vorpommern", "North Rhine-Westphalia", "Rhineland-Palatinate", "Saarland", "Saxony", "Saxony-Anhalt", "Schleswig-Holstein", "Thuringia"],
  ZA: ["Eastern Cape", "Free State", "Gauteng", "KwaZulu-Natal", "Limpopo", "Mpumalanga", "North West", "Northern Cape", "Western Cape"],
  NZ: ["Auckland", "Bay of Plenty", "Canterbury", "Gisborne", "Hawke's Bay", "Manawatū-Whanganui", "Marlborough", "Nelson", "Northland", "Otago", "Southland", "Taranaki", "Tasman", "Waikato", "Wellington", "West Coast"],
  QA: ["Al Daayen", "Al Khor", "Al Rayyan", "Al Shamal", "Al Wakrah", "Doha", "Umm Salal", "Al-Shahaniya"],
  OM: ["Ad Dakhiliyah", "Ad Dhahirah", "Al Batinah North", "Al Batinah South", "Al Buraimi", "Al Wusta", "Ash Sharqiyah North", "Ash Sharqiyah South", "Dhofar", "Muscat", "Musandam"],
  KW: ["Al Ahmadi", "Al Asimah", "Al Farwaniyah", "Al Jahra", "Hawalli", "Mubarak Al-Kabeer"],
  BH: ["Capital", "Muharraq", "Northern", "Southern"],
};

/** A box around some countries, so place suggestions come from inside them. [west, south, east, north] */
export const BBOX: Record<string, string> = { IN: "68.1,6.5,97.4,35.7", AE: "51.5,22.6,56.4,26.1", GB: "-8.7,49.8,1.8,60.9", US: "-125,24.4,-66.9,49.4", AU: "112.9,-43.7,153.6,-10.6", CA: "-141,41.7,-52.6,83.1", NP: "80,26.3,88.2,30.5", LK: "79.6,5.9,81.9,9.9", BD: "88,20.7,92.7,26.6", SG: "103.6,1.2,104.1,1.5", MY: "99.6,0.8,119.3,7.4" };

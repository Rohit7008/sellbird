// Formatting helpers. countryCode() only answers when the address makes the country certain.

const COUNTRIES = {
  india: 'IN', bharat: 'IN', 'united states': 'US', usa: 'US', us: 'US', 'united states of america': 'US', america: 'US',
  'united kingdom': 'GB', uk: 'GB', 'great britain': 'GB', britain: 'GB', germany: 'DE', deutschland: 'DE',
  'united arab emirates': 'AE', uae: 'AE', france: 'FR', spain: 'ES', españa: 'ES', italy: 'IT', italia: 'IT',
  netherlands: 'NL', 'the netherlands': 'NL', holland: 'NL', belgium: 'BE', switzerland: 'CH', austria: 'AT',
  portugal: 'PT', ireland: 'IE', sweden: 'SE', norway: 'NO', denmark: 'DK', finland: 'FI', poland: 'PL',
  'czech republic': 'CZ', czechia: 'CZ', greece: 'GR', turkey: 'TR', türkiye: 'TR', russia: 'RU', ukraine: 'UA',
  romania: 'RO', hungary: 'HU', canada: 'CA', mexico: 'MX', méxico: 'MX', brazil: 'BR', brasil: 'BR',
  argentina: 'AR', chile: 'CL', colombia: 'CO', peru: 'PE', australia: 'AU', 'new zealand': 'NZ',
  singapore: 'SG', malaysia: 'MY', indonesia: 'ID', philippines: 'PH', thailand: 'TH', vietnam: 'VN', 'viet nam': 'VN',
  japan: 'JP', 'south korea': 'KR', korea: 'KR', china: 'CN', 'hong kong': 'HK', taiwan: 'TW', pakistan: 'PK',
  bangladesh: 'BD', 'sri lanka': 'LK', nepal: 'NP', 'saudi arabia': 'SA', qatar: 'QA', kuwait: 'KW', bahrain: 'BH',
  oman: 'OM', israel: 'IL', egypt: 'EG', nigeria: 'NG', kenya: 'KE', 'south africa': 'ZA', morocco: 'MA', ghana: 'GH',
};

// Regions whose name belongs to exactly one country (Georgia: US state or country; Punjab: India or Pakistan).
const REGIONS = {
  US: ['alabama', 'alaska', 'arizona', 'arkansas', 'california', 'colorado', 'connecticut', 'delaware', 'florida',
    'hawaii', 'idaho', 'illinois', 'indiana', 'iowa', 'kansas', 'kentucky', 'louisiana', 'maine', 'maryland',
    'massachusetts', 'michigan', 'minnesota', 'mississippi', 'missouri', 'montana', 'nebraska', 'nevada',
    'new hampshire', 'new jersey', 'new mexico', 'new york', 'north carolina', 'north dakota', 'ohio', 'oklahoma',
    'oregon', 'pennsylvania', 'rhode island', 'south carolina', 'south dakota', 'tennessee', 'texas', 'utah',
    'vermont', 'virginia', 'washington', 'west virginia', 'wisconsin', 'wyoming', 'district of columbia'],
  IN: ['maharashtra', 'maharastra', 'karnataka', 'tamil nadu', 'kerala', 'gujarat', 'rajasthan', 'uttar pradesh', 'madhya pradesh',
    'west bengal', 'telangana', 'andhra pradesh', 'bihar', 'odisha', 'haryana', 'assam', 'jharkhand',
    'chhattisgarh', 'uttarakhand', 'himachal pradesh', 'goa', 'tripura', 'meghalaya', 'manipur', 'nagaland',
    'mizoram', 'arunachal pradesh', 'sikkim', 'delhi', 'new delhi', 'jammu and kashmir', 'ladakh', 'puducherry',
    'chandigarh'],
  AE: ['dubai', 'abu dhabi', 'sharjah', 'ajman', 'ras al khaimah', 'fujairah', 'umm al quwain'],
  DE: ['bavaria', 'bayern', 'baden-württemberg', 'berlin', 'brandenburg', 'hamburg', 'hesse', 'hessen',
    'lower saxony', 'niedersachsen', 'north rhine-westphalia', 'nordrhein-westfalen', 'saxony', 'sachsen',
    'thuringia', 'thüringen', 'schleswig-holstein', 'rhineland-palatinate', 'saarland', 'bremen'],
  GB: ['england', 'scotland', 'wales', 'northern ireland'],
};
const REGION_CODE = Object.fromEntries(Object.entries(REGIONS).flatMap(([cc, names]) => names.map((n) => [n, cc])));

/** ISO alpha-2 code when the last part of the address names a country or an unambiguous region, else ''.
 *  A city on its own ("Mumbai") gives '': it is not in either table. */
export function countryCode(location) {
  const parts = String(location || '').split(',').map((p) => p.trim().toLowerCase()).filter(Boolean);
  if (!parts.length) return '';
  const last = parts[parts.length - 1].replace(/\s+\d[\d\s-]*$/, '');   // drop a trailing postcode
  return COUNTRIES[last] || REGION_CODE[last] || '';
}

const NUM = new Intl.NumberFormat('en');

export function plural(n, one, many) {
  return `${NUM.format(n)} ${n === 1 ? one : many}`;
}

export function relTime(iso, now = new Date()) {
  if (!iso) return '';
  const t = new Date(String(iso).replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? '' : 'Z'));
  if (Number.isNaN(t.getTime())) return '';
  const s = (now - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400 && now.getUTCDate() === t.getUTCDate()) return `${Math.floor(s / 3600)} h ago`;
  if (s < 172800) return 'yesterday';
  return t.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

// Exact date and time in the reader's own zone, e.g. "12 Mar 2026, 14:05".
export function dateTime(iso) {
  if (!iso) return '';
  const t = new Date(String(iso).replace(' ', 'T') + (/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? '' : 'Z'));
  if (Number.isNaN(t.getTime())) return '';
  return t.toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

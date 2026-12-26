const unitMap = {
  //metric
  km: 'km',
  kms: 'km',
  kilometer: 'km',
  kilometers: 'km',
  kilometre: 'km',
  kilometres: 'km',
  klick: 'km',
  klicks: 'km',
  m: 'm',
  meter: 'm',
  meters: 'm',
  metre: 'm',
  metres: 'm',
  mtr: 'm',
  mtrs: 'm',
  cm: 'cm',
  cms: 'cm',
  centimeter: 'cm',
  centimeters: 'cm',
  centimetre: 'cm',
  centimetres: 'cm',
  c: 'C',
  celsius: 'C',
  celcius: 'C',
  centigrade: 'C',
  g: 'g',
  gms: 'g',
  gramme: 'g',
  grammes: 'g',
  gram: 'g',
  grams: 'g',
  kg: 'kg',
  kgs: 'kg',
  kilo: 'kg',
  kilos: 'kg',
  kilogramme: 'kg',
  kilogrammes: 'kg',
  kilogram: 'kg',
  kilograms: 'kg',
  'km/h': 'km/h',
  kmh: 'km/h',
  kph: 'km/h',
  kmph: 'km/h',
  'km/hr': 'km/h',
  'km/t': 'km/h',
  'km/hour': 'km/h',
  'km per hour': 'km/h',
  'km an hour': 'km/h',
  'kilometers per hour': 'km/h',
  'kilometers an hour': 'km/h',
  'kilometres per hour': 'km/h',
  'kilometres an hour': 'km/h',

  //imperial
  mi: 'mi',
  mile: 'mi',
  miles: 'mi',
  ft: 'ft',
  foot: 'ft',
  feet: 'ft',
  in: 'in',
  inch: 'in',
  inches: 'in',
  f: 'F',
  fahrenheit: 'F',
  farenheit: 'F',
  farenheight: 'F',
  fahrenheight: 'F',
  farhenheit: 'F',
  oz: 'oz',
  ounce: 'oz',
  ounces: 'oz',
  lb: 'lb',
  lbs: 'lb',
  pound: 'lb',
  pounds: 'lb',
  mph: 'mph',
  'mi/h': 'mph',
  'mi/hr': 'mph',
  'miles/hour': 'mph',
  'miles per hour': 'mph',
  'miles an hour': 'mph',
};

const conversions = {
  km: value => value / 1.609344,       // to miles
  m: value => value / 0.3048,          // to feet
  cm: value => value / 2.54,           // to inches
  mi: value => value * 1.609344,       // to kilometers
  ft: value => value * 0.3048,         // to meters
  in: value => value * 2.54,           // to cm
  C: value => value * 1.8 + 32,        // to fahrenheit
  F: value => (value - 32) / 1.8,      // to celsius
  g: value => value / 28.349523125,    // to ounces
  kg: value => value / 0.45359237,     // to pounds
  oz: value => value * 28.349523125,   // to grams
  lb: value => value * 0.45359237,     // to kilograms
  'km/h': value => value / 1.609344,   // to mph
  mph: value => value * 1.609344,      // to km/h
};

// units that we are converting to
const conversionUnit = {
  km: "mi",
  m: "ft",
  cm: "in",
  C: "°F",
  mi: "km",
  ft: "m",
  in: "cm",
  F: "°C",
  g: "oz",
  kg: "lb",
  oz: "g",
  lb: "kg",
  'km/h': "mph",
  mph: "km/h",
};

// Text that is not prose: code blocks, Discord's own markup (<@id>, <:emoji:id>, <t:time>) and links.
const notProse = /```[\s\S]*?(?:```|$)|<(?:a?:|[@#/]|t:)[^>\n]{0,100}>|\bhttps?:\/\/\S+|\bwww\.\S+|(?<![\w.-])(?:[\w-]+\.)+[a-z]{2,}\/\S*/gi;

// the word or sign for degrees between a number and C or F, also in some other languages
const degrees = /(?<=\d[ \t\u00a0\u202f]?)-?(?:[°º˚]|deg(?:ree)?s?\.?|grad(?:er|en|os|i)?|degrés)[ \t\u00a0\u202f-]?(?=[cf]\b|cel|cent|fahr|far[eh])/gi;

const space = '[ \\t\\u00a0\\u202f]';
const number = [
  '\\d{1,2}(?:,\\d{2})+,\\d{3}(?:\\.\\d+)?',                         // 1,00,000 (India)
  '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?',                             // 40,000 or 1,234.5
  '\\d{1,3}(?:\\.\\d{3})+(?:,\\d+)?',                             // 40.000 or 1.234,5
  "\\d{1,3}(?:[ \\u00a0\\u202f'’]\\d{3})+(?:[.,]\\d+)?",          // 40 000 or 40'000
  '(?:\\d{1,3} )?\\d{1,2}/(?:2|3|4|8|16)',                        // 1/2 or 1 1/2
  '\\d{1,15}(?:[.,]\\d{1,15})?',                                  // 40, 1.5 or 1,5
  '(?<!\\.)\\.\\d{1,15}',                                         // .5
].join('|');
const signed = `[-−]?(?:${number})`;
const unitPattern = Object.keys(unitMap)
  .sort((a, b) => b.length - a.length) // longest first to avoid partial matches
  .join('|');

const regexp = new RegExp(
  // not in the middle of a word, a price, a date, a time or a longer number
  '(?<![\\p{L}\\p{N}_#$£€])(?<![\\p{L}\\p{N}_][-−–])(?<!\\d[.,:/\'’])(?!000)' +
  '(?:' +
    `(?<feet>\\d{1,2})(?:['’′]|${space}?(?:ft\\.?|foot|feet))${space}?(?<inches>\\d|1[01])` +
      `(?:["”″]|''|${space}?(?:inches|inch|in)(?![\\p{L}\\p{N}_])|(?![\\d.,/:'"%-]{0,9}\\d|[\\p{L}_])(?:(?<=['’′]\\d{1,2})|(?!${space}[\\p{L}_])))` +
    `|(?<pounds>\\d{1,3})${space}?(?:lbs?|pounds?),?${space}?(?:and${space})?(?<ounces>1[0-5]|\\d)${space}?(?:oz|ounces?)(?![\\p{L}\\p{N}_])` +
    `|(?<from>${signed})(?:(?:[-–—]|${space}[-–—]${space}|${space}(?<joiner>to|or|(?<=(?:\\bbetween${space}|[(/])[-−\\d.,]{1,15}${space})and)${space})(?<to>${signed}))?` +
      `(?:(?<kilo>k)${space}|${space}{0,2}|(?<hyphen>-))(?<unit>${unitPattern})` +
      "(?![\\p{L}\\p{N}_²³^]|/\\p{L}|\\.(?:jpe?g|png|gif|webp|mp[34]|mov|pdf|txt|zip|com|net|org)|['’]\\p{L})" +
  ')',
  'giu'
);

// "5 C to 10 C" is the same as "5 to 10 C"
const repeatedUnit = new RegExp(
  `(?<=\\d)${space}?(${unitPattern})(?=${space}?(?:[-–—]|to${space})${space}?[-−]?\\d[\\d.,]{0,15}${space}?\\1(?![\\p{L}\\p{N}_]))`,
  'giu'
);

/**
 * The values that a written number can have, the most likely one first. "1,250" and "1.250" have two:
 * countries disagree on which of them is 1250. With three zeros it is always a thousand, nobody writes 40.000 for 40.
 */
function readNumber(text) {
  const sign = /^[-−]/.test(text) ? -1 : 1;
  const digits = text.replace(/^[-−]/, '').replace(/(\d)[\u00a0\u202f'’](?=\d)/g, '$1 ');

  const fraction = /^(?:(\d+) )?(\d+)\/(\d+)$/.exec(digits);
  if (fraction) {
    if (Number(fraction[2]) >= Number(fraction[3])) return []; // a date or a score
    return [sign * Number((Number(fraction[1] ?? 0) + fraction[2] / fraction[3]).toFixed(4))];
  }

  const plain = digits.replace(/ /g, '');
  const separators = plain.match(/[.,]/g) ?? [];
  const last = separators.at(-1);
  const asDecimal = plain.replace(/[.,](?=.*[.,])/g, '').replace(',', '.');
  const asThousands = plain.replace(/[.,]/g, '');
  const values = () => {
    if (separators.length === 0) return [plain];
    if (separators.length > 1) return [separators.every(s => s === last) ? asThousands : asDecimal];
    if (digits.includes(' ') || !/^[1-9]\d{0,2}[.,]\d{3}$/.test(plain)) return [asDecimal];
    if (plain.endsWith('000')) return [asThousands];
    return last === ',' ? [asThousands, asDecimal] : [asDecimal, asThousands];
  };
  return values().map(value => sign * Number(value));
}

/** Short units are also ordinary words and names: "5 in my bag", "5G", "7-in-1". */
function isWord(rawUnit, spaced, hyphen, rest) {
  if (rawUnit === 'M' || rawUnit === 'G') return true;
  if (!/^(?:in|m|c|f|g)$/i.test(rawUnit)) return false;
  if (hyphen || /^-(?!ish)[\p{L}\p{N}]/iu.test(rest)) return true;
  return rawUnit.toLowerCase() === 'in' && spaced
    && /^\s+[\p{L}\p{N}_]/u.test(rest)
    && !/^\s+(?:x|by|and|or|to|of|wide|tall|long|deep|high|thick|vs|diameter|radius|display|screen|monitor|tv|tablet|laptop|pizza|snow|rain)(?![\p{L}\p{N}_])/iu.test(rest);
}

// one unit of each kind, to compare measurements: meters, kilograms, km/h and °C
const comparable = {
  km: ['length', v => v * 1000], m: ['length', v => v], cm: ['length', v => v / 100],
  mi: ['length', v => v * 1609.344], ft: ['length', v => v * 0.3048], in: ['length', v => v * 0.0254],
  g: ['weight', v => v / 1000], kg: ['weight', v => v], oz: ['weight', v => v * 0.028349523125], lb: ['weight', conversions.lb],
  'km/h': ['speed', v => v], mph: ['speed', conversions.mph],
  C: ['temperature', v => v], F: ['temperature', conversions.F],
};
const metric = new Set(['km', 'm', 'cm', 'g', 'kg', 'km/h', 'C']);

// what stands between two measurements that are the same one: "20 °C (68 °F)", "90F/32C", "5 km or 3 miles"
const betweenSame = /^\s*(?:[([/=≈|~]|or\s|aka\s|is\s)\s*(?:about\s|around\s|approx\.?\s|[=≈~])?\s*$/i;

/** Are these the same measurement in both systems? Rounded numbers count too. */
function sameMeasurement(a, b) {
  const [kind, toBase] = comparable[a.unit];
  const [otherKind, otherToBase] = comparable[b.unit];
  if (kind !== otherKind || metric.has(a.unit) === metric.has(b.unit)) return false;
  const close = (x, y) => Math.abs(x - y) <= (kind === 'temperature' ? 2.5 : 0.04 * Math.abs(x));
  return a.readings.some(values => b.readings.some(others =>
    values.length === others.length && values.every((v, i) => close(toBase(v), otherToBase(others[i])))));
}

/** In "1.500-2.000 km" the second number has only one meaning, and that also settles the first. */
function settleRange(ends) {
  const known = ends.find(values => values.length === 1)?.[0];
  if (known === undefined) return ends;
  const distance = value => Math.abs(Math.log(Math.abs(value / known)));
  return ends.map(values => [values.reduce((a, b) => (distance(b) < distance(a) ? b : a))]);
}

function round(value) {
  const rounded = Math.round(value * 100) / 100;
  return rounded === 0 && value !== 0 ? Number(value.toPrecision(2)) : rounded;
}

function extractAndConvert(text) {
  const prose = text
    .replace(notProse, '|')
    .replace(/℃/g, ' C')
    .replace(/℉/g, ' F')
    .replace(degrees, ' ')
    .replace(/(?<!\d\s?)\b(?:minus|negative) (?=\.?\d)/gi, '-')
    .replace(repeatedUnit, '');

  const found = [...prose.matchAll(regexp)].flatMap(match => {
    const place = { start: match.index, end: match.index + match[0].length };
    const { feet, inches, pounds, ounces, from, joiner = 'to', to, kilo, hyphen, unit: rawUnit } = match.groups;
    if (feet) {
      const value = Number(feet) + inches / 12;
      return [{ ...place, unit: 'ft', readings: [[value]], line: `${feet} ft ${inches} in = ${round(conversions.ft(value))} m` }];
    }
    if (pounds) {
      const value = Number(pounds) + ounces / 16;
      return [{ ...place, unit: 'lb', readings: [[value]], line: `${pounds} lb ${ounces} oz = ${round(conversions.lb(value))} kg` }];
    }

    const beforeUnit = match[0].slice(0, -rawUnit.length);
    if (isWord(rawUnit, /\s$/.test(beforeUnit), hyphen, prose.slice(match.index + match[0].length))) return [];

    const unit = unitMap[rawUnit.toLowerCase()];
    const written = [from, to].filter(Boolean).map(readNumber);
    if (written.some(values => values.length === 0)) return [];
    const ends = settleRange(written);
    const readings = ends[0].map((_, i) => ends.map(end => end[i] * (kilo ? 1000 : 1)));
    const line = readings.map(values => {
      const converted = values.map(value => round(conversions[unit](value)));
      const join = numbers => numbers.join(` ${joiner.toLowerCase()} `);
      return `${join(values)} ${unit} = ${join(converted)} ${conversionUnit[unit]}`;
    }).join(', or ');
    return [{ ...place, unit, readings, line }];
  });

  const alreadyConverted = (a, b) => a && b
    && betweenSame.test(prose.slice(a.end, b.start)) && sameMeasurement(a, b);
  return found
    .filter((m, i) => !alreadyConverted(found[i - 1], m) && !alreadyConverted(m, found[i + 1]))
    .map(({ line }) => line);
}

function make(text) {
  return extractAndConvert(text).map(line => `${line}\n`).join('');
}

exports.make = make;
exports.unitMap = unitMap;
exports.conversions = conversions;
exports.conversionUnit = conversionUnit;

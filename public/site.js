/* Event settings and rules, shared by the web pages and the server functions.
   Change a fee, date or category here and the entry form follows. The dates, fees
   and categories written in index.html and entry.html are ordinary text, so edit those too. */

// Set to true to close entries early, for example when the event is full.
const CLOSE_ENTRIES_NOW = false;

const EVENT_NAME = 'Western Area Closed 2027 (The Peter Murphy)';
const EVENT_DAY = Date.UTC(2027, 3, 25);       // 25 April 2027 (months count from 0)
const LAST_ENTRY_DAY = Date.UTC(2027, 3, 12);  // 12 April 2027
const FEES = [25, 40];                         // one age band, or Cadet and Junior for the same player
const MIN_AGE = 8;
const DAY = 864e5;

// Cadet and Junior overlap, so players born 2010 to 2012 can enter either or both.
// Birth years, and the upper limit in kg of each weight category. Anyone heavier than the last limit is in the "over" category.
const BANDS = [
  { name: 'Minor', from: 2015, to: 2019, Male: ['A1', [27, 30, 34, 38, 42, 46, 50, 55]], Female: ['A2', [25, 28, 32, 36, 40, 44, 48, 52]] },
  { name: 'Pre-cadet', from: 2013, to: 2014, Male: ['P1', [30, 34, 38, 42, 46, 50, 55, 60, 66]], Female: ['P2', [32, 36, 40, 44, 48, 52, 57, 63]] },
  { name: 'Cadet', from: 2010, to: 2012, Male: ['C1', [38, 42, 46, 50, 55, 60, 66, 73, 81, 90]], Female: ['C2', [40, 44, 48, 52, 57, 63, 70]] },
  { name: 'Junior', from: 2007, to: 2012, Male: ['J1', [55, 60, 66, 73, 81, 90, 100]], Female: ['J2', [44, 48, 52, 57, 63, 70, 78]] },
];

// Today's date in the UK, whatever the time zone of the visitor or server
const ukToday = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', year: 'numeric', month: 'numeric', day: 'numeric' }).formatToParts(new Date()).map(x => [x.type, +x.value]));
  return Date.UTC(p.year, p.month - 1, p.day);
};
const entriesClosed = () => CLOSE_ENTRIES_NOW || ukToday() > LAST_ENTRY_DAY;

// Turns "2016-04-30" into a time, or null if it is not a real date
const parseDate = s => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || '');
  if (!m) return null;
  const t = Date.UTC(+m[1], m[2] - 1, +m[3]);
  return new Date(t).toISOString().slice(0, 10) === s ? t : null;
};
const ageOnDay = dob => {
  const t = parseDate(dob);
  if (t === null) return null;
  const b = new Date(t), e = new Date(EVENT_DAY);
  let age = e.getUTCFullYear() - b.getUTCFullYear();
  if (e.getUTCMonth() < b.getUTCMonth() || (e.getUTCMonth() === b.getUTCMonth() && e.getUTCDate() < b.getUTCDate())) age--;
  return age;
};
// Every age band a player can enter, from their date of birth
const bandsFor = dob => {
  if (parseDate(dob) === null || ageOnDay(dob) < MIN_AGE) return [];
  const y = +dob.slice(0, 4);
  return BANDS.filter(b => y >= b.from && y <= b.to);
};
// The price for one player entering this many age bands
const feeFor = bands => FEES[bands - 1] || 0;
// For example { group: 'P1', weight: 'U38 kg' }
const categoryFor = (band, sex, kg) => {
  const [group, limits] = band[sex], top = limits.find(l => kg <= l);
  return { group, weight: top ? `U${top} kg` : `O${limits.at(-1)} kg` };
};

// For example "Cadet C1 U60 kg + Junior J1 U60 kg"
const eventsText = player => player.events.map(e => `${e.name} ${e.group} ${e.weight}`).join(' + ');

if (typeof module !== 'undefined') module.exports = { EVENT_NAME, EVENT_DAY, MIN_AGE, BANDS, entriesClosed, parseDate, ageOnDay, bandsFor, feeFor, categoryFor, eventsText };

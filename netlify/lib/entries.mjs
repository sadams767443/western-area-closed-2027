import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { getStore } from '@netlify/blobs';
import site from '../../public/site.js';

export const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
export const readJson = async req => { try { return (await req.json()) || {}; } catch { return {}; } };

// Netlify normally connects storage by itself. If the log ever shows
// "MissingBlobsEnvironmentError", set the two variables below (see README).
const openStore = name => {
  const { NETLIFY_SITE_ID: siteID, NETLIFY_API_TOKEN: token } = process.env;
  return siteID && token ? getStore({ name, siteID, token }) : getStore({ name, consistency: 'strong' });
};
export const entriesStore = () => openStore('western-area-closed-2027');
// True the first time it is called for an entry, and false after that
export const claimOnce = async id => (await openStore('western-area-closed-2027-emails').set(id, 'sent', { onlyIfNew: true })).modified;
export const releaseClaim = id => openStore('western-area-closed-2027-emails').delete(id);
export const validId = id => typeof id === 'string' && /^[0-9a-f]{32}$/.test(id);
// Entries made before double entry was added hold one age band on the player instead of a list
const upgrade = entry => {
  entry?.players.forEach(p => {
    p.events ??= [{ name: p.ageBand, group: p.group, weight: p.weightCategory }];
    for (const k of ['ageBand', 'group', 'weightCategory']) delete p[k];
  });
  return entry;
};
export const loadEntry = async id => (validId(id) ? upgrade(await entriesStore().get(id, { type: 'json' })) : null);
export const saveEntry = entry => entriesStore().setJSON(entry.entryId, entry);
export const allEntries = async () => {
  const store = entriesStore(), { blobs } = await store.list();
  const entries = await Promise.all(blobs.map(b => store.get(b.key, { type: 'json' })));
  return entries.filter(Boolean).map(upgrade).sort((a, b) => a.createdAt.localeCompare(b.createdAt));
};

// Returns an error response, or null if the admin key is right
export const refuseAdmin = req => {
  if (!process.env.ADMIN_SECRET) return json({ error: 'ADMIN_SECRET has not been set in Netlify.' }, 500);
  const hash = s => createHash('sha256').update(s).digest();
  const ok = timingSafeEqual(hash(req.headers.get('x-admin-key') || ''), hash(process.env.ADMIN_SECRET));
  return ok ? null : json({ error: 'That admin key is not right.' }, 401);
};

const text = (v, max = 120) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f]+/g, ' ').trim().slice(0, max) : '');
class BadEntry extends Error {}
export const isBadEntry = err => err instanceof BadEntry;
const need = (v, what) => { if (!v) throw new BadEntry(`Please check: ${what}.`); return v; };

// Builds a clean entry from what was sent. Only these fields are kept, and categories
// and fees are worked out here, so neither can be set from the browser.
export const cleanDetails = body => {
  const p = body.contact || {}, c = body.coach || {};
  const contact = {
    name: need(text(p.name), 'contact name'), club: need(text(p.club), 'club name'), county: need(text(p.county), 'county'),
    clubCoach: need(text(p.clubCoach), 'club coach'), phone: need(text(p.phone, 40), 'contact number'),
    email: need(text(p.email, 200), 'email address'), supportRequest: text(p.supportRequest, 1000),
  };
  if (!/^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(contact.email)) throw new BadEntry('Please check the email address.');
  // Matside accreditation is optional, but needs all four details if it is asked for
  const coach = [c.name, c.licenceNumber, c.club, c.phone].some(v => text(v)) ? {
    name: need(text(c.name), 'coach name'), licenceNumber: need(text(c.licenceNumber, 40), 'coach licence number'),
    club: need(text(c.club), 'coach club'), phone: need(text(c.phone, 40), 'coach contact number'),
  } : null;
  const spectators = Number(body.spectators || 0);
  if (!Number.isInteger(spectators) || spectators < 0 || spectators > 100) throw new BadEntry('Please check the number of spectators.');
  if (!Array.isArray(body.players) || !body.players.length || body.players.length > 60) throw new BadEntry('Please enter between 1 and 60 players.');
  const players = body.players.map((x, i) => {
    const who = `player ${i + 1}, `, q = x || {}, weight = Number(q.weight), bands = site.bandsFor(q.dob);
    if (!bands.length) throw new BadEntry(`Player ${i + 1} is outside the age bands for this event. Players must be born from 2007 to 2019 and at least ${site.MIN_AGE} on the day.`);
    if (!(weight >= 10 && weight <= 200)) throw new BadEntry(`Please check: ${who}weight.`);
    const sex = need(['Male', 'Female'].find(s => s === q.sex), who + 'gender');
    // With only one age band open to a player there is nothing to choose
    const wanted = Array.isArray(q.events) ? q.events : bands.length === 1 ? [bands[0].name] : [];
    if (!wanted.length) throw new BadEntry(`Player ${i + 1}: please choose ${bands.map(b => b.name).join(', ')}${bands.length > 1 ? ' or both' : ''}. If you can't see a choice, refresh the page.`);
    if (wanted.some(n => !bands.some(b => b.name === n))) throw new BadEntry(`Player ${i + 1} is not the right age for ${wanted.filter(n => !bands.some(b => b.name === n)).join(' or ')}.`);
    const events = bands.filter(b => wanted.includes(b.name)).map(b => ({ name: b.name, ...site.categoryFor(b, sex, weight) }));
    return {
      firstName: need(text(q.firstName), who + 'first name'), lastName: need(text(q.lastName), who + 'last name'),
      sex, dob: q.dob, weight, grade: need(text(q.grade, 40), who + 'grade'),
      licenceNumber: need(text(q.licenceNumber, 40), who + 'licence number'),
      licenceExpiry: need(site.parseDate(q.licenceExpiry) !== null && q.licenceExpiry, who + 'licence expiry date'),
      ageAtEvent: site.ageOnDay(q.dob), events, feeGBP: site.feeFor(events.length),
    };
  });
  return { contact, coach, spectators, players };
};

// The free player code in FREE_PLAYER_CODES takes one single entry fee off each entry. It can be used
// on any number of entries. More than one code can be set, separated by commas.
export const tidyCode = code => text(code, 60).toUpperCase();
export const codeIsValid = code => {
  const tidy = tidyCode(code);
  return !!tidy && (process.env.FREE_PLAYER_CODES || '').split(',').map(tidyCode).includes(tidy);
};
export const totalFor = (players, free) => players.reduce((sum, p) => sum + p.feeGBP, 0) - (free ? site.feeFor(1) : 0);

export const newIds = () => {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  return { entryId: randomBytes(16).toString('hex'), reference: 'WAC-' + [...randomBytes(6)].map(n => chars[n % chars.length]).join('') };
};
export const markPaid = (entry, amount, via) => Object.assign(entry, { status: 'paid', paidAt: new Date().toISOString(), amountPaidGBP: amount, confirmedVia: via });

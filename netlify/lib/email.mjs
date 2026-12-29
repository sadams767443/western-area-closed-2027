import site from '../../public/site.js';
import { claimOnce, releaseClaim, saveEntry } from './entries.mjs';

const ORGANISER = 'westernareaclosed@gmail.com';

const NEEDED = ['PUBLIC_KEY', 'PRIVATE_KEY', 'SERVICE_ID', 'ENTRANT_TEMPLATE', 'ORGANISER_TEMPLATE'];
export const missingSettings = () => NEEDED.map(k => 'EMAILJS_' + k).filter(k => !process.env[k]);
export const emailsReady = () => !missingSettings().length;

// Sends both emails once, through EmailJS, after an entry is paid. Does nothing until EmailJS is set up,
// and a failed email never stops an entry. If one fails, the reason is kept in entry.emailProblem for the
// admin page. "again" sends both even if they have gone before.
export const sendEmails = async (entry, again = false) => {
  const e = process.env;
  if (entry.status !== 'paid' || (entry.emailedAt && !again) || !emailsReady()) return;
  if (again) await releaseClaim(entry.entryId);
  // Stripe and the thank-you page can both report a payment at the same moment
  if (!(await claimOnce(entry.entryId))) return;
  const p = entry.contact, c = entry.coach;
  const params = {
    event_name: site.EVENT_NAME, entry_id: entry.reference, parent_name: p.name, parent_email: p.email, parent_phone: p.phone,
    club: p.club, player_count: entry.players.length, total_paid: `£${entry.totalGBP.toFixed(2)}`,
    player_lines: entry.players.map(x => `${x.firstName} ${x.lastName}: ${x.ageBand}, ${x.group} ${x.sex}, ${x.weightCategory} (${x.weight}kg, ${x.grade})`).join('\n'),
    county: p.county, club_coach: p.clubCoach, spectators: entry.spectators,
    coach_request: c ? `${c.name}, licence ${c.licenceNumber}, ${c.club}, ${c.phone}` : 'None',
    payment_info: entry.amountPaidGBP === 0 ? 'Free entry, nothing to pay.' : 'Payment received. Thank you.',
  };
  // EmailJS accepts one email a second, so send one at a time and retry if it is busy
  const pause = ms => new Promise(done => setTimeout(done, ms));
  const send = async (template_id, extra) => {
    for (let tries = 1; ; tries++) {
      const r = await fetch('https://api.emailjs.com/api/v1.0/email/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ service_id: e.EMAILJS_SERVICE_ID, template_id, user_id: e.EMAILJS_PUBLIC_KEY, accessToken: e.EMAILJS_PRIVATE_KEY, template_params: { ...params, ...extra } }),
      });
      if (r.ok) return true;
      if (r.status !== 429 || tries === 6) throw new Error(`EmailJS ${r.status}: ${await r.text()}`);
      await pause(700 + Math.random() * 900);
    }
  };
  const problems = [];
  const attempt = (who, ...email) => send(...email).catch(err => {
    console.error('Email not sent for', entry.reference, err.message);
    problems.push(`${who} email: ${err.message.slice(0, 300)}`);
    return false;
  });
  const sent = await attempt('Entrant', e.EMAILJS_ENTRANT_TEMPLATE, { to_email: p.email, support_request: p.supportRequest || 'None requested' });
  if (!sent) await releaseClaim(entry.entryId); // so it can be tried again from the admin page
  await pause(1100);
  await attempt('Organiser', e.EMAILJS_ORGANISER_TEMPLATE, { to_email: ORGANISER, support_request: p.supportRequest ? 'Yes: see the admin page' : 'None requested' });
  if (sent) entry.emailedAt = new Date().toISOString();
  entry.emailProblem = problems.join(' ');
  await saveEntry(entry);
};

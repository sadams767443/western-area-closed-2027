{
const $ = i => document.getElementById(i);
// Everything people typed is added as text, never as HTML, so it cannot run as code here
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const call = async (name, body) => {
  const r = await fetch('/.netlify/functions/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Admin-Key': $('key').value.trim() }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || 'Something went wrong. Please try again.');
  return r;
};
const say = (t, bad) => { $('msg').textContent = t; $('msg').className = bad ? 'err' : 'age'; $('msg').hidden = !t; };
const field = (label, value, opts) => {
  let input;
  if (Array.isArray(opts)) {
    input = el('select', {}, ...[...new Set([...opts, value])].map(o => el('option', { value: o, textContent: o })));
    input.value = value;
  } else input = el('input', { type: opts || 'text', value: value ?? '' });
  if (opts === 'number') input.step = '0.1';
  return { node: el('div', {}, el('label', {}, label, input)), get: () => input.value.trim() };
};
const GRADES = [...$('grades').content.querySelectorAll('option')].map(o => o.textContent);

const card = e => {
  const pay = e.status === 'paid' ? `Paid £${e.amountPaidGBP}` : `Owes £${e.totalGBP}`;
  const edit = el('button', { className: 'btn', type: 'button', textContent: 'Edit entry' });
  const node = el('div', { className: 'panel' },
    el('h2', { textContent: `${e.contact.name}, ${e.contact.club}` }),
    el('p', {}, el('strong', { textContent: `${e.reference}: ${e.status}. ` }), pay + (e.freePlayerCode ? `, with free player code ${e.freePlayerCode}` : '')),
    el('p', { textContent: `${e.contact.email}, ${e.contact.phone}. ${e.contact.county}. Club coach: ${e.contact.clubCoach}. Spectators: ${e.spectators}.` }),
    el('ul', {}, ...e.players.map(p => el('li', { textContent: `${p.firstName} ${p.lastName}: ${p.sex}, ${eventsText(p)} (${p.weight}kg, ${p.grade})` }))),
    e.coach ? el('p', { textContent: `Matside accreditation: ${e.coach.name}, licence ${e.coach.licenceNumber}, ${e.coach.club}, ${e.coach.phone}` }) : '',
    e.status === 'paid' ? el('p', { textContent: e.emailedAt ? `Confirmation email accepted by EmailJS on ${new Date(e.emailedAt).toLocaleString('en-GB', { timeZone: 'Europe/London', dateStyle: 'medium', timeStyle: 'short' })}.` : 'Confirmation email not sent.' }) : '',
    e.status === 'paid' && e.emailProblem ? el('p', { className: 'err', textContent: e.emailProblem }) : '',
    e.contact.supportRequest ? el('p', { textContent: 'Support needed: ' + e.contact.supportRequest }) : '',
    e.status === 'paid' && e.amountPaidGBP !== e.totalGBP ? el('p', { className: 'err', textContent: `Fees now come to £${e.totalGBP}, but £${e.amountPaidGBP} was paid.` }) : '', edit);
  const swap = (body, status) => call('admin-update-entry', { entryId: e.entryId, entry: { ...body, status } }).then(r => r.json()).then(d => { node.replaceWith(card(d.entry)); say('Saved.'); });
  if (e.status === 'pending') {
    const paid = el('button', { className: 'btn add', type: 'button', textContent: 'Mark as paid', style: 'width:auto;margin-left:10px' });
    paid.onclick = () => { paid.disabled = true; swap(e, 'paid').catch(x => { say(x.message, true); paid.disabled = false; }); };
    node.append(paid);
  }
  if (e.status === 'paid') {
    const again = el('button', { className: 'btn add', type: 'button', textContent: 'Send emails again', style: 'width:auto;margin-left:10px' });
    again.onclick = () => {
      again.disabled = true; say('Sending the emails');
      call('admin-resend-emails', { entryId: e.entryId }).then(r => r.json())
        .then(d => { node.replaceWith(card(d.entry)); d.entry.emailProblem ? say(d.entry.emailProblem, true) : say(`EmailJS accepted both emails for ${d.entry.reference}.`); })
        .catch(x => { say(x.message, true); again.disabled = false; });
    };
    node.append(again);
  }
  edit.onclick = () => {
    const p = e.contact, status = field('Status', e.status, ['pending', 'paid', 'cancelled']);
    const pf = { name: field('Name', p.name), club: field('Club', p.club), county: field('County', p.county), clubCoach: field('Club coach', p.clubCoach), phone: field('Contact number', p.phone), email: field('Email', p.email, 'email'), supportRequest: field('Support needed', p.supportRequest) };
    const c = e.coach || {}, cf = { name: field('Coach name', c.name), licenceNumber: field('Coach licence', c.licenceNumber), club: field('Coach club', c.club), phone: field('Coach number', c.phone) };
    const spectators = field('Spectators', e.spectators, 'number');
    const players = e.players.map(x => ({ firstName: field('First name', x.firstName), lastName: field('Last name', x.lastName), sex: field('Gender', x.sex, ['Male', 'Female']), dob: field('Date of birth', x.dob, 'date'), events: field('Age band', x.events.map(v => v.name).join(' and '), ['Minor', 'Pre-cadet', 'Cadet', 'Junior', 'Cadet and Junior']), weight: field('Weight (kg)', x.weight, 'number'), grade: field('Grade', x.grade, GRADES), licenceNumber: field('Licence number', x.licenceNumber), licenceExpiry: field('Licence expiry', x.licenceExpiry, 'date') }));
    const grid = o => el('div', { className: 'g' }, ...Object.values(o).map(f => f.node)), read = o => Object.fromEntries(Object.entries(o).map(([k, f]) => [k, f.get()]));
    const save = el('button', { className: 'btn', type: 'submit', textContent: 'Save changes' }), cancel = el('button', { className: 'btn add', type: 'button', textContent: 'Cancel', style: 'width:auto;margin-left:10px' }), err = el('div', { className: 'err', hidden: true });
    err.setAttribute('role', 'alert');
    const form = el('form', { className: 'panel', noValidate: true }, el('h2', { textContent: 'Editing ' + e.reference }), grid({ status, ...pf, spectators }), el('h3', { textContent: 'Matside coach (leave all four empty if none)', style: 'margin-top:22px' }), grid(cf),
      ...players.flatMap((x, i) => [el('h3', { textContent: `Player ${i + 1}`, style: 'margin-top:22px' }), grid(x)]), err, el('p', { style: 'margin-top:20px' }, save, cancel));
    cancel.onclick = () => form.replaceWith(node);
    form.onsubmit = ev => {
      ev.preventDefault(); save.disabled = true; err.hidden = true;
      call('admin-update-entry', { entryId: e.entryId, entry: { status: status.get(), contact: read(pf), coach: read(cf), spectators: Number(spectators.get()), players: players.map(x => { const r = read(x); return { ...r, events: r.events.split(' and ') }; }) } })
        .then(r => r.json()).then(d => { form.replaceWith(card(d.entry)); say('Saved.'); })
        .catch(x => { err.textContent = x.message; err.hidden = false; save.disabled = false; });
    };
    node.replaceWith(form);
  };
  return node;
};
$('find').onsubmit = async ev => {
  ev.preventDefault(); say('Searching'); $('results').replaceChildren();
  try {
    const { entries } = await (await call('admin-search-entries', { q: $('q').value })).json(), live = entries.filter(e => e.status !== 'cancelled');
    const players = live.flatMap(e => e.players), count = b => players.filter(p => p.events.some(v => v.name === b)).length;
    say(`${entries.length} ${entries.length === 1 ? 'entry' : 'entries'}. Not counting cancelled ones: ${players.length} ${players.length === 1 ? 'player' : 'players'} (entered in ${['Minor', 'Pre-cadet', 'Cadet', 'Junior'].map(b => `${b} ${count(b)}`).join(', ')}) and ${live.reduce((n, e) => n + e.spectators, 0)} spectators.`);
    $('results').replaceChildren(...entries.map(card));
  } catch (x) { say(x.message, true); }
};
$('export').onclick = async () => {
  say('Preparing the spreadsheet');
  try {
    const url = URL.createObjectURL(await (await call('export-entries', {})).blob());
    el('a', { href: url, download: 'western-area-closed-entries.xlsx' }).click(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    say('Spreadsheet downloaded.');
  } catch (x) { say(x.message, true); }
};
}

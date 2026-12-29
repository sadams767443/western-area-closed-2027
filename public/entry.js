{
const $ = i => document.getElementById(i), box = $('players');
const get = (p, n) => p.querySelector(`[data-f=${n}]`);
const val = (p, n) => get(p, n).value.trim().replace(/\s+/g, ' ');
const all = () => [...box.children];

// Joins three date boxes into "2016-04-30". Empty until all three are chosen.
const readDate = (p, n) => {
  const [d, m, y] = ['D', 'M', 'Y'].map(k => val(p, n + k));
  return d && m && y ? `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}` : '';
};
const kg = p => +val(p, 'weight').replace(',', '.').replace(/\s*kg$/i, '');
const weightOk = w => w >= 10 && w <= 200;
const picked = p => [...p.querySelectorAll('.events input:checked')].map(x => x.value);
const check = p => {
  const dob = readDate(p, 'dob'), age = ageOnDay(dob), sex = val(p, 'gender'), w = kg(p);
  if (!dob) return { msg: 'Enter date of birth, gender and weight to see the category.' };
  if (age === null) return { msg: 'That date of birth is not a real date.', bad: true };
  const bands = bandsFor(dob);
  if (!bands.length) return { msg: age < MIN_AGE ? `Aged ${age} on 25 April 2027. Players must be at least ${MIN_AGE} on the day, so this player cannot be entered.` : 'This player is outside the age bands for this event.', bad: true };
  if (!sex || !weightOk(w)) return { msg: `Age band: ${bands.map(b => b.name).join(' or ')}. Add gender and weight to see the weight category.` };
  return { msg: '', events: bands.map(b => ({ name: b.name, ...categoryFor(b, sex, w) })) };
};
// Shows a tick box for each age band the player can enter, keeping any already ticked
const drawEvents = (p, events = []) => {
  const set = p.querySelector('.events'), key = JSON.stringify(events);
  set.hidden = !events.length; set.querySelector('.hint').hidden = events.length < 2;
  if (set.dataset.key === key) return;
  // Remember a choice between two bands while the weight or date is being corrected. A band that was
  // ticked automatically, because it was the only one, does not count as a choice.
  if (set.querySelectorAll('.check').length > 1) set.dataset.chosen = picked(p).join();
  const had = (set.dataset.chosen || '').split(','); set.dataset.key = key;
  set.querySelectorAll('.check').forEach(x => x.remove());
  for (const e of events) {
    const label = document.createElement('label'), input = document.createElement('input'), text = document.createElement('span'), name = document.createElement('strong');
    label.className = 'check'; input.type = 'checkbox'; input.value = e.name; input.checked = events.length === 1 || had.includes(e.name);
    name.textContent = e.name; text.append(name, `, ${e.group} ${e.weight}`); label.append(input, text); set.append(label);
  }
};
const row = (a, b) => {
  const r = document.createElement('div'); r.className = 'row';
  for (const t of [a, b]) { const s = document.createElement('span'); s.textContent = t; r.append(s); }
  return r;
};
const update = () => {
  let due = 0; $('sum').replaceChildren();
  all().forEach((p, i) => {
    const c = check(p), a = p.querySelector('.age'), exp = parseDate(readDate(p, 'exp'));
    drawEvents(p, c.events);
    const names = c.events ? picked(p) : [], fee = feeFor(names.length);
    let msg = c.msg || (fee ? `${names.join(' and ')}: £${fee}. Weight categories are confirmed at weigh-in.` : c.events.length > 1 ? 'Tick Cadet, Junior or both.' : 'Tick the age band to enter this player.');
    if (exp !== null && exp < EVENT_DAY) msg += ' The licence runs out before the event, so please renew it in time and bring the new one.';
    if (a.textContent !== msg) a.textContent = msg;
    a.className = 'age' + (fee ? ' ok' : c.bad ? ' bad' : '');
    p.querySelector('h2').textContent = `Player ${i + 1}`;
    p.querySelector('.rm').hidden = all().length === 1;
    p.querySelector('.rm').setAttribute('aria-label', `Remove player ${i + 1}`);
    const name = `${val(p, 'first')} ${val(p, 'last')}`.trim() || `Player ${i + 1}`;
    $('sum').append(row(fee ? `${name}: ${eventsText({ events: c.events.filter(e => names.includes(e.name)) })}` : name, fee ? `£${fee}` : '–'));
    due += fee;
  });
  const watching = +$('spectators').value;
  if (watching > 0 && $('spectators').checkValidity()) $('sum').append(row(`Spectators: ${watching}`, 'Free'));
  const off = freeCode && due ? feeFor(1) : 0;
  if (off) $('sum').append(row('Free player code', `-£${off}`));
  $('total').textContent = `£${due - off}`;
  if (!$('send').disabled) label();
};
let freeCode = '';   // set once the server has accepted a code
// Asks the server whether entries can be taken. The answer is no until Stripe is set up.
let live = false;
const checkLive = async () => {
  try {
    const r = await fetch('/.netlify/functions/save-entry'), d = await r.json();
    live = r.ok && d.payments === true;
    if (d.open === false) showClosed();
  } catch { live = false; }
  $('preview').hidden = live;
  return live;
};
const label = () => { $('send').textContent = $('total').textContent === '£0' && freeCode ? 'Send entry' : 'Continue to payment'; };
const applyCode = async () => {
  const code = $('free_code').value.trim();
  freeCode = '';
  if (!code) { $('fmsg').textContent = ''; update(); return true; }
  $('fmsg').textContent = 'Checking';
  if (!live && !(await checkLive())) { $('fmsg').textContent = 'Codes can be used once online entry opens.'; return false; }
  try {
    const { valid } = await post('apply-discount', { code });
    if ($('free_code').value.trim() !== code) return false;
    freeCode = valid ? code : ''; $('fmsg').textContent = valid ? `Code applied. £${feeFor(1)} off for one player.` : 'That code is not valid.';
  } catch { $('fmsg').textContent = 'We could not check that code. Please try again.'; }
  update(); return !!freeCode;
};
const add = focus => {
  box.append($('tpl').content.cloneNode(true)); update();
  if (focus) get(box.lastElementChild, 'first').focus();
};
const problem = (els, msg) => {
  els.forEach(e => { e.classList.add('bad-field'); e.setAttribute('aria-invalid', 'true'); });
  $('err').textContent = msg; $('err').hidden = false; els[0]?.focus();
};
const clear = e => { e.classList.remove('bad-field'); e.removeAttribute('aria-invalid'); };
const post = async (name, body) => {
  const r = await fetch('/.netlify/functions/' + name, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error(data.error || 'We could not reach the entry system.'), data);
  return data;
};
const showClosed = () => { $('form').hidden = true; $('intro').hidden = true; $('closed').hidden = false; $('title').textContent = 'Entries closed'; };
// Also closes the form for anyone who still has it open at the deadline
const checkClosed = () => { if (entriesClosed()) showClosed(); };
setInterval(checkClosed, 30000);

$('add').onclick = () => add(true);
box.addEventListener('click', e => { if (e.target.matches('.rm')) { e.target.closest('.player').remove(); update(); $('add').focus(); } });
$('form').addEventListener('input', e => {
  clear(e.target); $('err').hidden = true;
  if (e.target === $('free_code')) { freeCode = ''; $('fmsg').textContent = ''; }
  update();
});
$('apply').onclick = applyCode;
$('free_code').addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); applyCode(); } });
$('acc').addEventListener('change', () => {
  const on = $('acc').checked;
  $('accbox').hidden = !on;
  document.querySelectorAll('[data-c]').forEach(x => { x.required = on; });
  if (on && !$('coach_club').value) $('coach_club').value = $('club').value;
});

$('form').addEventListener('submit', async e => {
  e.preventDefault(); $('err').hidden = true;
  const form = $('form');
  form.querySelectorAll('.bad-field').forEach(clear);
  if (entriesClosed()) return showClosed();
  const empty = [...form.querySelectorAll('[required]')].filter(x => x.type === 'checkbox' ? !x.checked : !x.value.trim());
  if (empty.length) return problem(empty, 'Please complete the boxes marked in red, including the agreement tick box at the end.');
  if (!$('email').checkValidity()) return problem([$('email')], 'Please check the email address.');
  if (!$('spectators').checkValidity()) return problem([$('spectators')], 'Please enter the number of spectators as a whole number from 0 to 100.');
  const players = [];
  for (const [i, p] of all().entries()) {
    const c = check(p), weight = kg(p), exp = readDate(p, 'exp');
    if (c.bad) return problem([get(p, 'dobD')], `Player ${i + 1}: ${c.msg}`);
    if (!weightOk(weight)) return problem([get(p, 'weight')], `Player ${i + 1}: please enter the weight in kilograms, for example 32.5.`);
    const names = picked(p);
    if (!names.length) { problem([], `Player ${i + 1}: please tick ${c.events.length > 1 ? 'Cadet, Junior or both' : 'the age band'}.`); p.querySelector('.events input').focus(); return; }
    if (parseDate(exp) === null) return problem([get(p, 'expD')], `Player ${i + 1}: that licence expiry date is not a real date.`);
    players.push({ firstName: val(p, 'first'), lastName: val(p, 'last'), sex: val(p, 'gender'), dob: readDate(p, 'dob'), weight, grade: val(p, 'grade'), events: names, licenceNumber: val(p, 'licence'), licenceExpiry: exp });
  }
  $('send').disabled = true; $('send').textContent = 'Sending';
  if (!live && !(await checkLive())) {
    $('send').disabled = false; label();
    return problem([], 'The form is complete, but online entry is not open yet, so nothing has been sent.');
  }
  let entryId;
  try {
    if (!freeCode && !(await applyCode())) throw new Error('Please correct the free player code, or clear the box.');
    const v = i => $(i).value.trim();
    let total;
    ({ entryId, total } = await post('save-entry', {
      contact: { name: v('contact_name'), club: v('club'), county: v('county'), clubCoach: v('club_coach'), phone: v('phone'), email: v('email'), supportRequest: v('support') },
      coach: $('acc').checked ? { name: v('coach_name'), licenceNumber: v('coach_licence'), club: v('coach_club'), phone: v('coach_phone') } : null,
      spectators: +$('spectators').value || 0,
      players, freePlayerCode: freeCode, website: v('website'),
    }));
    // A free player on their own leaves nothing to pay, so skip the payment page
    if (total === 0) { location.href = `/thankyou.html?entry_id=${entryId}`; return; }
    location.href = (await post('create-stripe-checkout', { entryId })).url;
  } catch (err) {
    if (err.closed) return showClosed();
    // The entry is already saved, so show its page, which has a button to try paying again
    if (entryId) { location.href = `/thankyou.html?entry_id=${entryId}`; return; }
    problem([], `${err.message} Your entry has not been sent. If you need help, email events@wajudo.org.uk.`);
    $('send').disabled = false; label();
  }
});
// Coming back from the payment page with the browser's Back button
addEventListener('pageshow', () => { $('send').disabled = false; label(); checkClosed(); });
add(false);
checkLive();
checkClosed();
}

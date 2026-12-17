/* What Would SB Do? · front end
   Same Supabase RPC contract as before: wwsd_create_room_v2, wwsd_join_room, wwsd_get_state,
   wwsd_submit, wwsd_host_advance, wwsd_self_advance, wwsd_catalog_count. */

const DEMO = window.WWSD_DEMO_SCENARIOS || [];
const appEl = document.getElementById('app');
const STORAGE = 'wwsd_live_session_v1';
const SETTINGS = 'wwsd_live_settings_v1';
const params = new URLSearchParams(location.search);
const IS_HOST_PAGE = params.has('host');

/* ---------- art direction ---------- */
const THEME_ART = {
  riddle: 'riddle-clerk', chaos: 'grin-auditor', meeting: 'meeting-rope', clock: 'deadline-wraith',
  data: 'data-phantom', people: 'team-rescue', ai: 'boardroom', paper: 'boardroom',
  contract: 'contract-baron', final: 'boardroom'
};
const CASE_ART = {
  talent_deck: 'talent', pegasus_ramp: 'pegasus', dashboard_truth: 'dashboard', receipts_tracker: 'receipts',
  demo_calendar: 'deadline-wraith', demo_document: 'riddle-clerk'
};
const OPPONENT = {
  riddle: 'The Riddle Clerk', chaos: 'The Grin Auditor', clock: 'The Deadline Wraith', data: 'The Data Phantom',
  contract: 'The Contract Baron', paper: 'The Paper Titan', ai: 'The Paper Titan', final: 'The Paper Titan'
};
const themeOf = id => (window.WWSD_VISUAL_THEMES || {})[id] || (id === 'demo_calendar' ? 'clock' : id === 'demo_document' ? 'riddle' : 'paper');
const artOf = (id, size = '') => `art-${CASE_ART[id] || THEME_ART[themeOf(id)] || 'boardroom'}${size}.webp`;
const revealArtOf = id => id === 'apocalypse' ? 'art-victory.webp' : artOf(id);

/* ---------- helpers ---------- */
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const settings = () => { try { return JSON.parse(localStorage.getItem(SETTINGS) || '{}'); } catch { return {}; } };
const saveSettings = patch => { try { localStorage.setItem(SETTINGS, JSON.stringify({ ...settings(), ...patch })); } catch {} };
const cfg = window.WWSD_CONFIG || {};
const LETTERS = 'ABCD';

const A = {
  view: 'home', client: null, live: false, host: false, room: null, roomCode: '', roomId: '',
  playerToken: null, hostToken: null, state: null,
  demoStage: 'lobby', demoRound: 0, demoVotes: {},
  draftSay: null, draftThink: null,
  tone: settings().language === 'unfiltered' ? 'unfiltered' : 'safe',
  busy: false, channel: null, poll: null, inFlight: false,
  config: { url: settings().url || cfg.url || '', anonKey: settings().anonKey || cfg.anonKey || '' },
  createMode: 'live', createRounds: 10, catalogCount: null, catalogError: false, hostName: '',
  lastKey: '', lastRanks: {}
};
const linked = () => Boolean(A.config.url && A.config.anonKey);
let pendingAdmission = null;
function requestAdmission(intent) {
  pendingAdmission = intent;
  document.getElementById('admission').showModal();
}
async function acceptAdmission() {
  const intent = pendingAdmission;
  pendingAdmission = null;
  document.getElementById('admission').close();
  if (!intent) return;
  await task(async () => {
    if (intent.kind === 'create') {
      A.hostName = intent.name;
      const r = await rpc('wwsd_create_room_v2', { p_mode: intent.mode, p_rounds: intent.rounds });
      const p = await rpc('wwsd_join_room', { p_code: r.code, p_name: intent.name });
      await enterLive({ ...r, ...p }, true, intent.name);
    } else {
      const r = await rpc('wwsd_join_room', { p_code: intent.code, p_name: intent.name });
      await enterLive(r, false, intent.name);
    }
  });
}

function tone(value) {
  let s = String(value ?? '');
  if (A.tone === 'safe') {
    s = s.replace(/how the heck/gi, 'how on earth').replace(/what the heck/gi, 'what on earth')
      .replace(/where the heck/gi, 'where on earth').replace(/who the heck/gi, 'who on earth')
      .replace(/hecking /gi, 'entire ').replace(/read the email, bro/gi, 'please read the email')
      .replace(/trust me bro/gi, 'unverified confidence').replace(/special snowflake/gi, 'uniquely specialized')
      .replace(/crying tears of bureaucratic joy/gi, 'quietly celebrating');
  }
  return esc(s);
}

function splitTime(label) {
  const [time, ...rest] = String(label || '').split('·').map(x => x.trim());
  return { time: time || '', where: rest.join(' · ') };
}
function minutesOf(label) {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)/i.exec(String(label || ''));
  if (!m) return null;
  let h = +m[1] % 12; if (m[3].toUpperCase() === 'PM') h += 12;
  return h * 60 + +m[2];
}

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('on');
  clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 2200);
}
function fail(msg) { toast(msg); }

/* ---------- demo room ---------- */
function demoPublic(s) { return { id: s.id, title: s.title, time: s.time, story: s.story, art: s.art, say: s.say.map(v => ({ text: v.text })), think: s.think.map(v => ({ text: v.text })) }; }
function demoReveal(s) { return { say: s.say.map((x, idx) => ({ idx, points: x.points })), think: s.think.map((x, idx) => ({ idx, points: x.points })), real_say: s.real_say, real_think: s.real_think, roast: s.roast, twist: s.twist || null }; }
function demoLeaders() {
  const mine = Object.entries(A.demoVotes).reduce((sum, [i, v]) => sum + DEMO[+i].say[v.say].points + DEMO[+i].think[v.think].points + (v.say !== null ? 90 : 0), 0);
  const base = [['Priya', 640, 1360], ['Marcus', 560, 1180], ['Dana', 520, 1020], ['Theo', 260, 770], ['Ines', 250, 520]];
  const r = A.demoRound + (A.demoStage === 'leaderboard' || A.demoStage === 'finished' ? 1 : 0);
  const rows = base.map(([name, a, b], i) => ({ name, id: 'd' + i, score: r === 0 ? 0 : r === 1 ? a : b }));
  rows.push({ name: 'You', id: 'demo-me', score: mine });
  return rows.sort((a, b) => b.score - a.score);
}
function makeDemoRoom() {
  const s = DEMO[A.demoRound];
  const v = A.demoVotes[A.demoRound];
  return {
    code: '482619', room_id: 'demo', mode: 'live', stage: A.demoStage, round_idx: A.demoRound, total_rounds: DEMO.length,
    players_count: 6, votes_count: v ? 6 : 5, host: true, demo: true, leaderboard: demoLeaders(),
    question: demoPublic(s), submitted: !!v, my_answers: v || null,
    distribution: { say: [3, 1, 0, 2].map((count, idx) => ({ idx, count })), think: [2, 3, 0, 1].map((count, idx) => ({ idx, count })) },
    reveal: demoReveal(s), review: []
  };
}
function demoAdvance() {
  const order = ['lobby', 'question', 'votes', 'reveal', 'leaderboard'];
  if (A.demoStage === 'leaderboard') {
    if (A.demoRound + 1 >= DEMO.length) A.demoStage = 'finished';
    else { A.demoRound++; A.demoStage = 'question'; A.draftSay = null; A.draftThink = null; }
  } else if (A.demoStage !== 'finished') A.demoStage = order[order.indexOf(A.demoStage) + 1];
  A.state = makeDemoRoom(); render();
}

/* ---------- option order (stable shuffle per room) ---------- */
function optionOrder(q, layer) {
  const order = (q[layer] || []).map((_, i) => i);
  let hash = 2166136261;
  for (const ch of `${A.state?.room_id || A.roomId || 'demo'}:${q.id}:${layer}`) hash = Math.imul(hash ^ ch.charCodeAt(0), 16777619) >>> 0;
  for (let i = order.length - 1; i > 0; i--) {
    hash = (hash + 0x6D2B79F5) >>> 0; let v = hash;
    v = Math.imul(v ^ (v >>> 15), v | 1); v ^= v + Math.imul(v ^ (v >>> 7), v | 61);
    const j = ((v ^ (v >>> 14)) >>> 0) % (i + 1);[order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/* ---------- delight: primary CTA with a win label and a looping icon ---------- */
const ICONS = {
  lens: '<svg class="cta-icon icon-lens" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><g class="lens"><circle cx="10" cy="10" r="6"/><path d="M14.5 14.5 20 20"/></g></svg>',
  lock: '<svg class="cta-icon icon-lock" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path class="shackle" d="M8 11V8a4 4 0 0 1 8 0v3"/><rect x="5" y="11" width="14" height="10"/><path d="M12 15v2"/></svg>'
};
function cta(action, label, win, icon, disabled = false) {
  return `<button class="btn big cta" data-action="${action}" aria-label="${esc(label)}" ${disabled ? 'disabled' : ''}><span class="cta-labels"><span class="l-rest">${esc(label)}</span><span class="l-win" aria-hidden="true">${esc(win)}</span></span>${ICONS[icon]}</button>`;
}

/* ---------- shared pieces ---------- */
function masthead(right = '') {
  return `<header class="mast">
    <a class="brand" href="${IS_HOST_PAGE ? '?host=1' : './'}" data-action="home" aria-label="What Would SB Do? home">
      <span class="wordmark">WWSD</span><span class="brand-sub">What Would SB Do?</span>
    </a>
    <div class="mast-right">${right}
      <button class="tone" data-action="tone" aria-pressed="${A.tone === 'unfiltered'}" aria-label="Language: ${A.tone === 'safe' ? 'office-safe' : 'unfiltered'}. Switch">${A.tone === 'safe' ? 'Office-safe' : 'Unfiltered'}</button>
    </div>
  </header>`;
}
function foot() {
  return `<footer class="foot"><button class="link" data-action="about">About</button>${IS_HOST_PAGE ? '<a class="link" href="./">Player entrance</a>' : '<a class="link" href="?host=1">Host a game</a>'}</footer>`;
}

function dayline(q, s) {
  const m = minutesOf(q?.time);
  if (m === null) return '';
  const start = 8 * 60, end = 17 * 60;
  const pct = Math.max(0, Math.min(100, (m - start) / (end - start) * 100));
  const ticks = [8, 10, 12, 14, 16].map(h => `<span style="left:${(h * 60 - start) / (end - start) * 100}%">${h > 12 ? h - 12 : h}${h >= 12 ? 'p' : 'a'}</span>`).join('');
  return `<div class="dayline" aria-label="Time of day ${esc(splitTime(q.time).time)}"><div class="dayline-track"><i style="--p:${(pct / 100).toFixed(3)}"></i><b style="left:${pct}%"></b></div><div class="dayline-ticks">${ticks}<span style="left:100%">5p</span></div></div>`;
}

function caseHeader(s, q) {
  const { time, where } = splitTime(q.time);
  const n = Math.min(s.round_idx + 1, s.total_rounds);
  return `<div class="casehead"><span class="caption amber">${esc(time)}</span><span class="caption">${esc(where)}</span><span class="casecount">Case ${n} of ${s.total_rounds}</span></div>`;
}

function scenePanel(s, q, size = 'full') {
  const theme = themeOf(q.id);
  const opp = OPPONENT[theme];
  return `<section class="scene scene-${size} theme-${theme}">
    <figure class="panel-art"><img src="${artOf(q.id, size === 'full' ? '' : '-sm')}" alt="" width="${size === 'full' ? 1600 : 800}" height="${size === 'full' ? 900 : 450}">
      <span class="sfx">${tone(q.art)}</span>
      ${opp ? `<span class="opponent">vs. ${esc(opp)}</span>` : ''}
    </figure>
    <div class="scene-text">
      ${caseHeader(s, q)}
      <h1 class="case-title">${tone(q.title)}</h1>
      ${size === 'full' ? `<p class="narration">${tone(q.story)}</p>` : ''}
    </div>
  </section>`;
}

/* Speech balloon (say) and thought cloud (think) */
function balloon(layer, inner, extra = '') {
  const say = layer === 'say';
  return `<section class="balloon ${say ? 'speech' : 'thought'} ${extra}">
    <header class="balloon-head"><span class="balloon-kicker">${say ? 'SB says' : 'SB thinks'}</span><span class="balloon-q">${say ? 'What does he say or do?' : "What's he really thinking?"}</span></header>
    ${inner}
    ${say ? '<span class="tail" aria-hidden="true"></span>' : '<span class="puffs" aria-hidden="true"><i></i><i></i><i></i></span>'}
  </section>`;
}

function choiceList(q, layer, canVote) {
  const sel = layer === 'say' ? A.draftSay : A.draftThink;
  return `<div class="choices" role="radiogroup" aria-label="${layer === 'say' ? 'What SB says' : 'What SB thinks'}">${optionOrder(q, layer).map((src, i) =>
    `<label class="choice ${sel === src ? 'on' : ''} ${canVote ? '' : 'is-disabled'}" for="opt-${layer}-${src}">
      <input class="sr-only" type="radio" id="opt-${layer}-${src}" name="${layer}" value="${src}" data-option="${layer}" ${sel === src ? 'checked' : ''} ${canVote ? '' : 'disabled'}>
      <span class="key" aria-hidden="true">${LETTERS[i]}</span><span class="txt">${tone(q[layer][src].text)}</span></label>`).join('')}</div>`;
}

function barList(q, layer, dist, reveal, mine) {
  const rows = dist?.[layer] || [];
  const total = Math.max(1, rows.reduce((a, x) => a + x.count, 0));
  return `<div class="bars">${optionOrder(q, layer).map((src, i) => {
    const n = rows.find(x => x.idx === src)?.count || 0;
    const pts = reveal ? (reveal[layer].find(x => x.idx === src)?.points || 0) : null;
    const cls = pts === 500 ? 'exact' : pts === 250 ? 'close' : reveal ? 'miss' : '';
    const pct = Math.round(n / total * 100);
    return `<div class="bar ${cls} ${mine === src ? 'mine' : ''}">
      <div class="bar-row"><span class="key">${LETTERS[i]}</span><span class="txt">${tone(q[layer][src].text)}</span><span class="pct">${pct}%</span></div>
      <div class="bar-track"><i style="--s:${(pct / 100).toFixed(3)}"></i></div>
      ${pts === 500 || pts === 250 || mine === src ? `<div class="tags">${pts === 500 ? '<span class="verdict">Exact</span>' : pts === 250 ? '<span class="verdict">Close</span>' : ''}${mine === src ? '<span class="you-tag">Your pick</span>' : ''}</div>` : ''}
    </div>`;
  }).join('')}</div>`;
}

function myRoundScore(s) {
  const r = s.reveal, m = s.my_answers;
  if (!r || !m) return null;
  const sp = r.say.find(x => x.idx === m.say)?.points || 0;
  const tp = r.think.find(x => x.idx === m.think)?.points || 0;
  return { sp, tp, total: sp + tp };
}
const pointWord = p => p === 500 ? 'Exact' : p === 250 ? 'Close' : 'Miss';

/* ---------- home: host desk ---------- */
function pageHostHome() {
  const max = A.catalogCount ?? 10;
  const rounds = Math.min(A.createRounds, max);
  const villains = [['contract-baron', 'The Contract Baron'], ['data-phantom', 'The Data Phantom'], ['deadline-wraith', 'The Deadline Wraith'], ['riddle-clerk', 'The Riddle Clerk'], ['grin-auditor', 'The Grin Auditor']];
  const status = !linked() ? 'Not connected. The demo still works.' : A.catalogError ? 'Can’t reach the case bank. Check your connection and reload, or play the demo.' : A.catalogCount === null ? 'Opening the case bank…' : `${A.catalogCount} cases on file`;
  return `${masthead()}
  <main class="cover">
    <section class="cover-art" aria-hidden="true"><div class="burst"></div><img src="art-sb-hero.webp" alt="" width="1000" height="1234"></section>
    <section class="cover-copy">
      <p class="issue">No. 01 <span>Bureaucracy Noir</span></p>
      <h1 class="cover-title">What<br>Would<br><em>SB</em> Do?</h1>
      <p class="cover-dek">One workday. A stack of cases. Guess what he says, and what he’s really thinking.</p>
      <form class="desk" data-form="create" onsubmit="return false">
        <fieldset class="seg"><legend class="sr-only">Pace</legend>
          <label class="${A.createMode === 'live' ? 'on' : ''}" for="mode-live"><input class="sr-only" type="radio" id="mode-live" name="mode" value="live" data-mode ${A.createMode === 'live' ? 'checked' : ''}><b>Live</b><small>You run the reveals on the big screen</small></label>
          <label class="${A.createMode === 'self' ? 'on' : ''}" for="mode-self"><input class="sr-only" type="radio" id="mode-self" name="mode" value="self" data-mode ${A.createMode === 'self' ? 'checked' : ''}><b>Self-paced</b><small>Everyone plays on their own time</small></label>
        </fieldset>
        <div class="desk-row">
          <div class="field"><span class="label" id="casesLabel">Cases</span>
            <div class="stepper" role="group" aria-labelledby="casesLabel"><button type="button" data-action="rounds" data-value="-1" aria-label="Fewer cases" ${rounds <= 2 ? 'disabled' : ''}>−</button><output id="roundOut" aria-live="polite">${rounds}</output><button type="button" data-action="rounds" data-value="1" aria-label="More cases" ${rounds >= max ? 'disabled' : ''}>+</button></div>
          </div>
          <div class="field grow"><label class="label" for="hostName">Your name (you play too)</label><input id="hostName" maxlength="24" placeholder="Host" value="${esc(A.hostName)}" autocomplete="nickname"></div>
        </div>
        ${cta('create', 'Open the case file', 'Let’s crack it', 'lens', A.catalogCount === null || A.busy)}
        <p class="desk-status">${esc(status)} <span class="sep">/</span> <button type="button" class="link" data-action="demo">Play the two-case demo</button></p>
      </form>
    </section>
  </main>
  <section class="issue-strip" aria-label="In this issue">
    <h2 class="strip-title">In this issue</h2>
    <div class="strip">${villains.map(([f, n]) => `<figure><img src="art-${f}-sm.webp" alt="${esc(n)}" width="800" height="450" loading="lazy"><figcaption>${esc(n)}</figcaption></figure>`).join('')}</div>
  </section>
  ${foot()}`;
}

/* ---------- home: player entrance ---------- */
function pagePlayerHome() {
  return `${masthead()}
  <main class="entrance">
    <section class="entrance-art" aria-hidden="true"><div class="burst"></div><img src="art-sb-hero.webp" alt="" width="1000" height="1234"></section>
    <section class="entrance-card">
      <p class="issue">No. 01 <span>Bureaucracy Noir</span></p>
      <h1 class="cover-title small">What Would <em>SB</em> Do?</h1>
      <form class="join" onsubmit="return false">
        <div class="field"><label class="label" for="joinCode">Game PIN</label><input class="pin" id="joinCode" inputmode="numeric" pattern="[0-9]*" maxlength="6" placeholder="000000" autocomplete="off" aria-describedby="joinCodeErr" value="${esc(params.get('room') || '')}"><p class="field-error" id="joinCodeErr" hidden></p></div>
        <div class="field"><label class="label" for="joinName">Your name</label><input id="joinName" maxlength="24" placeholder="The Spreadsheet Detective" autocomplete="nickname" aria-describedby="joinNameErr"><p class="field-error" id="joinNameErr" hidden></p></div>
        ${cta('join', 'Take the case', 'I’m on it', 'lens', A.busy)}
      </form>
    </section>
  </main>
  ${foot()}`;
}

function pageConfig() {
  return `${masthead()}<main class="sheet narrow">
    <h1 class="sheet-title">Connection</h1>
    <p class="lede">Your Supabase project URL and public (anon or publishable) key. These are saved on this device only.</p>
    <div class="field"><label class="label" for="configUrl">Project URL</label><input id="configUrl" type="url" inputmode="url" autocomplete="off" value="${esc(A.config.url)}" placeholder="https://your-project.supabase.co"></div>
    <div class="field"><label class="label" for="configKey">Public key</label><textarea id="configKey" rows="3" autocomplete="off" placeholder="sb_publishable_…"></textarea></div>
    <p class="fine">Never paste the service_role key here.</p>
    <div class="row"><button class="btn" data-action="saveConfig">Save connection</button><button class="btn ghost" data-action="home">Cancel</button></div>
  </main>${foot()}`;
}

/* ---------- room ---------- */
function roomTop(s) {
  const chips = s.stage === 'lobby' ? '' :
    `<span class="chip mono">PIN ${esc(s.code)}</span><span class="chip">${s.players_count} ${s.players_count === 1 ? 'player' : 'players'}</span>`;
  return masthead(chips + (s.demo ? '<span class="chip amber">Demo</span>' : ''));
}

function hostBar(s) {
  if (!(s.host && s.mode === 'live')) return '';
  const last = s.round_idx + 1 >= s.total_rounds;
  const label = { lobby: 'Start the day', question: 'Close voting', votes: 'Reveal', reveal: 'Rankings', leaderboard: last ? 'Final review' : 'Next case' }[s.stage];
  if (!label) return '';
  const steps = [['question', 'Vote'], ['votes', 'Room'], ['reveal', 'Reveal'], ['leaderboard', 'Rankings']];
  const status = s.stage === 'question' ? `<span class="hb-count"><b>${s.votes_count}</b> of ${s.players_count} locked in</span>` : '';
  return `<div class="hostbar"><div class="hb-steps">${s.stage === 'lobby' ? '<span class="on">Lobby</span>' : steps.map(([k, v]) => `<span class="${s.stage === k ? 'on' : ''}">${v}</span>`).join('')}</div>${status}<button class="btn" data-action="advance" ${A.busy ? 'disabled' : ''}>${label}</button></div>`;
}

const joinBase = () => location.origin + location.pathname.replace(/index\.html$/, '');
const inviteLink = code => joinBase() + '?room=' + encodeURIComponent(code);
/* Scannable version of the invite link, drawn as one SVG path. Live rooms only: the demo PIN leads nowhere. */
function joinQr(s) {
  if (!A.live || typeof qrcode !== 'function' || !location.protocol.startsWith('http')) return '';
  const qr = qrcode(0, 'M'); qr.addData(inviteLink(s.code)); qr.make();
  const n = qr.getModuleCount(), quiet = 4, size = n + quiet * 2;
  let d = '';
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (qr.isDark(y, x)) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
  return `<figure class="lobby-qr"><svg viewBox="0 0 ${size} ${size}" role="img" aria-label="QR code to join game ${esc(s.code)}" shape-rendering="crispEdges"><path d="${d}" fill="currentColor"/></svg><figcaption class="label">Scan to join</figcaption></figure>`;
}

function lobbyStage(s) {
  const url = joinBase();
  const names = (s.leaderboard || []).map(p => `<li>${esc(p.name)}</li>`).join('');
  if (s.mode === 'self' && s.host) {
    return `<main class="lobby"><section class="lobby-pin"><p class="label">Game PIN</p><p class="bigpin">${esc(s.code)}</p>${location.protocol.startsWith('http') ? `<p class="lobby-url">${esc(url.replace(/^https?:\/\//, ''))}</p>` : ''}${joinQr(s)}
      <div class="row center"><button class="btn ghost small" data-action="copyInvite">Copy invite link</button></div></section>
      <section class="lobby-room"><h1 class="sheet-title">Self-paced room</h1><p class="lede">Players start as soon as they join and move through ${s.total_rounds} cases at their own speed. The board below fills in as they go.</p>${leaderboard(s)}</section></main>`;
  }
  if (!s.host) {
    return `<main class="waitcard"><p class="issue">You’re on the case</p><h1 class="sheet-title">${esc(A.room?.name || 'Detective')}, sit tight.</h1><p class="lede">The host will start the day shortly. Keep this screen open.</p><div class="dots"><i></i><i></i><i></i></div></main>`;
  }
  return `<main class="lobby">
    <section class="lobby-pin"><p class="label">${location.protocol.startsWith('http') ? `Join at ${esc(url.replace(/^https?:\/\//, ''))}` : 'Game PIN'}</p><p class="bigpin">${esc(s.code)}</p>${joinQr(s)}
      <div class="row center"><button class="btn ghost small" data-action="copyPin">Copy PIN</button><button class="btn ghost small" data-action="copyInvite">Copy invite link</button></div></section>
    <section class="lobby-room"><h1 class="sheet-title">In the room</h1><p class="label num">${s.players_count} ${s.players_count === 1 ? 'detective' : 'detectives'} so far</p><ul class="names">${names || '<li class="empty">No one yet. Put the PIN on the big screen.</li>'}</ul>
      <p class="lede">${s.total_rounds} cases, played in order from morning to the 4:59 PM final boss.</p></section>
  </main>`;
}

function questionStage(s, q, controller) {
  const canVote = !s.submitted && (A.live ? !!A.playerToken : true);
  const ready = A.draftSay !== null && A.draftThink !== null;
  if (controller) {
    if (!canVote) return lockedCard(s);
    return `<main class="pad">${scenePanel(s, q, 'compact')}<p class="narration">${tone(q.story)}</p>
      ${balloon('say', choiceList(q, 'say', true))}${balloon('think', choiceList(q, 'think', true))}
      <div class="lockbar">${ready ? cta('submit', 'Lock it in', 'Final answer', 'lock') : '<button class="btn big" disabled>Pick one of each</button>'}</div></main>`;
  }
  return `<main class="stage">${scenePanel(s, q)}${dayline(q, s)}
    <div class="balloons">${balloon('say', choiceList(q, 'say', canVote))}${balloon('think', choiceList(q, 'think', canVote))}</div>
    ${canVote ? `<div class="row end"><button class="btn ${s.host && s.mode === 'live' ? 'ghost' : ''}" data-action="submit" ${ready ? '' : 'disabled'}>${ready ? 'Lock in my answers' : 'Pick one of each to lock in'}</button></div>`
      : s.submitted ? '<p class="fine right">Your answers are locked.</p>' : ''}</main>`;
}

function lockedCard(s) {
  const m = s.my_answers;
  const q = s.question;
  const letter = (layer, src) => q ? LETTERS[optionOrder(q, layer).indexOf(src)] : '';
  return `<main class="waitcard"><span class="stamp">Locked</span><h1 class="sheet-title">Eyes on the big screen.</h1>
    ${m ? `<p class="lede">You said <b>${letter('say', m.say)}</b> and thought <b>${letter('think', m.think)}</b>.</p>` : '<p class="lede">The room is voting.</p>'}</main>`;
}

function votesStage(s, q, controller) {
  if (controller) return `<main class="waitcard"><p class="issue">Voting closed</p><h1 class="sheet-title">The room has spoken.</h1><p class="lede">Watch the big screen for SB’s answer.</p></main>`;
  return `<main class="stage">${scenePanel(s, q, 'compact')}
    <div class="balloons">${balloon('say', barList(q, 'say', s.distribution, null, s.my_answers?.say))}${balloon('think', barList(q, 'think', s.distribution, null, s.my_answers?.think))}</div>
    <p class="fine center">That’s how the room voted. Has the room actually met SB?</p></main>`;
}

function verdictPanel(q, r) {
  return `<section class="verdict-panel theme-${themeOf(q.id)}"><img src="${revealArtOf(q.id)}" alt="" width="1600" height="900">
    <div class="verdict-copy"><span class="stamp">Case closed</span><p class="roast">${tone(r.roast)}</p></div></section>`;
}

function revealStage(s, q, controller) {
  const r = s.reveal; const sc = myRoundScore(s);
  const roomVote = layer => controller ? '' : `<div class="room-vote"><p class="label">How the room voted</p>${barList(q, layer, s.distribution, r, s.my_answers?.[layer])}</div>`;
  const quotes = `<div class="balloons">
    ${balloon('say', `<p class="quote">${tone(r.real_say)}</p>${roomVote('say')}`, 'reveal')}
    ${balloon('think', `<p class="quote">${tone(r.real_think)}</p>${roomVote('think')}`, 'reveal')}</div>`;
  const cut = r.twist ? `<details class="cut"><summary>Director’s cut</summary><p>${tone(r.twist)}</p></details>` : '';
  const mine = sc ? `<div class="score-strip"><span class="plus">+${sc.total}</span><span>Said: <b>${pointWord(sc.sp)}</b></span><span>Thought: <b>${pointWord(sc.tp)}</b></span>${s.mode === 'live' && sc.total ? '<span class="fine">plus any speed bonus</span>' : ''}</div>` : '';
  const next = s.mode === 'self' && A.playerToken ? `<div class="lockbar"><button class="btn big" data-action="selfNext">${s.round_idx + 1 >= s.total_rounds ? 'See my review' : 'Next case'}</button></div>` : '';
  const head = `<header class="reveal-head">${caseHeader(s, q)}<h1 class="case-title">${tone(q.title)}</h1></header>`;
  if (controller) return `<main class="pad">${head}${mine || ''}${verdictPanel(q, r)}${quotes}${cut}</main>`;
  return `<main class="stage">${head}${verdictPanel(q, r)}${mine}${quotes}${cut}${next}</main>`;
}

function leaderboard(s, limit = 50, moves = true) {
  const rows = (s.leaderboard || []).slice(0, limit);
  const me = A.live ? A.room?.player_id : 'demo-me';
  if (!rows.length) return `<div class="board-empty"><p>No one has joined yet.</p><p class="fine">Share the PIN and names will appear here as people join.</p>${A.state?.host ? '<div class="row center"><button class="btn ghost small" data-action="copyInvite">Copy invite link</button></div>' : ''}</div>`;
  return `<ol class="board">${rows.map((p, i) => {
    const prev = moves ? A.lastRanks[p.id] : undefined; const move = prev === undefined ? 0 : prev - i;
    return `<li class="lb-row ${p.id === me ? 'me' : ''} ${i === 0 ? 'top' : ''}" data-id="${esc(p.id)}"><span class="rank">${i + 1}</span><span class="who">${esc(p.name)}${p.id === me ? ' <small>you</small>' : ''}</span>${move > 0 ? `<span class="move up"><span aria-hidden="true">▲</span>${move}<span class="sr-only"> places up</span></span>` : move < 0 ? `<span class="move down"><span aria-hidden="true">▼</span>${-move}<span class="sr-only"> places down</span></span>` : '<span class="move"></span>'}<span class="pts">${Number(p.score || 0).toLocaleString()}</span></li>`;
  }).join('')}</ol>`;
}

function boardStage(s, q, controller) {
  const nextQ = s.round_idx + 1 < s.total_rounds;
  if (controller) {
    const rows = s.leaderboard || []; const i = rows.findIndex(p => p.id === A.room?.player_id);
    return `<main class="waitcard"><p class="issue">After case ${s.round_idx + 1}</p>${i >= 0 ? `<h1 class="bigrank"><span class="sr-only">You are </span>#${i + 1}</h1><p class="lede">${Number(rows[i].score).toLocaleString()} points · ${rows.length} players</p>` : '<h1 class="sheet-title">Rankings</h1>'}${leaderboard(s, 5)}</main>`;
  }
  return `<main class="stage board-stage"><header class="board-head"><p class="issue">${nextQ ? `After case ${s.round_idx + 1} of ${s.total_rounds}` : 'Before the final review'}</p><h1 class="sheet-title">Who actually knows SB?</h1></header>${leaderboard(s, 12)}</main>`;
}

const TITLES = {
  first: 'Chief Circus Officer',
  ai: 'Director of Unnecessary AI Workshops', meeting: 'VP of Meeting Referendums', approval: 'Senior Approval Approval Specialist',
  low: 'VP of Premature Escalations', mid: 'Director of Meetings That Could Be Emails', high: 'Keeper of the Missing Standard Work', top: 'Executive Vice President of Common Sense'
};
function titleFor(score, rank, review = []) {
  if (rank === 1) return TITLES.first;
  const misses = review.filter(x => x.say_points + x.think_points < 500).map(x => x.scenario_id);
  if (misses.includes('ai')) return TITLES.ai;
  if (misses.includes('meeting')) return TITLES.meeting;
  if (misses.includes('approval')) return TITLES.approval;
  if (score < 2700) return TITLES.low; if (score < 4800) return TITLES.mid; if (score < 7200) return TITLES.high; return TITLES.top;
}
function myFinal(s) {
  const rows = s.leaderboard || []; const id = A.live ? A.room?.player_id : 'demo-me';
  const me = rows.find(x => x.id === id); const rank = me ? rows.indexOf(me) + 1 : 0;
  return { me, rank, score: me?.score || 0, total: rows.length, title: titleFor(me?.score || 0, rank, s.review || []) };
}

function finishedStage(s) {
  const f = myFinal(s);
  const verdict = f.rank === 1 ? 'Exceptional instincts. Unfortunately, you now own everyone else’s problems.'
    : f.score < 3000 ? 'Strong enthusiasm. Recommended next step: a meeting about why every meeting was necessary.'
    : 'Capable of surviving a cross-functional initiative with only minor emotional damage.';
  const misses = (s.review || []).filter(x => x.say_points + x.think_points < 750).slice(0, 3);
  const review = f.me ? `<section class="review-card">
      <p class="issue">Performance review · Confidential-ish</p>
      <h1 class="review-title">${esc(f.title)}</h1>
      <p class="review-score">${Number(f.score).toLocaleString()}<small>points</small></p>
      <p class="review-rank">${f.rank ? `#${f.rank} of ${f.total}` : ''}</p>
      <p class="lede">${esc(verdict)}</p>
      ${misses.length ? `<div class="growth"><p class="label">Development opportunities</p>${misses.map(x => `<p>${esc(x.title)}</p>`).join('')}</div>` : ''}
      <div class="row center"><button class="btn" data-action="shareCard">Share my review</button><button class="btn ghost" data-action="copyResult">Copy as text</button></div>
    </section>` : `<section class="review-card"><p class="issue">End of day</p><h1 class="review-title">The circus is closed.</h1></section>`;
  return `<main class="stage finale"><section class="verdict-panel theme-final"><img src="art-victory.webp" alt="" width="1600" height="900"><div class="verdict-copy"><span class="stamp">End of day</span><p class="roast">${f.rank === 1 ? 'Congratulations. You now own the tent.' : 'The day is over. The tickets are not.'}</p></div></section>
    <div class="finale-grid">${review}<section><h2 class="label">Final rankings</h2>${leaderboard(s, 20, false)}</section></div>
    <div class="row center"><button class="btn ghost" data-action="home">Back to the lobby</button></div></main>`;
}

function pageRoom() {
  const s = A.state;
  if (!s) return `${masthead()}<main class="skeleton" aria-busy="true"><h1 class="sr-only">Opening the case file</h1><div class="sk sk-scene"></div><div class="sk-row"><div class="sk sk-balloon"></div><div class="sk sk-balloon"></div></div></main>`;
  const controller = A.live && s.mode === 'live' && !s.host;
  let body;
  if (s.stage === 'lobby') body = lobbyStage(s);
  else if (s.stage === 'finished') body = finishedStage(s);
  else if (s.mode === 'self' && s.host && !s.question) body = lobbyStage({ ...s, stage: 'lobby' });
  else {
    const q = s.question;
    if (!q) body = `<main class="waitcard"><h1 class="sheet-title">Waiting for the next case…</h1></main>`;
    else if (s.stage === 'question') body = questionStage(s, q, controller);
    else if (s.stage === 'votes') body = votesStage(s, q, controller);
    else if (s.stage === 'reveal') body = revealStage(s, q, controller);
    else if (s.stage === 'leaderboard') body = boardStage(s, q, controller);
    else body = '';
  }
  return `${roomTop(s)}<div class="room ${controller ? 'is-controller' : 'is-stage'} stage-${s.stage}">${body}</div>${hostBar(s)}`;
}

/* ---------- render ---------- */
function snapshotInputs() {
  const keep = {};
  for (const id of ['joinCode', 'joinName', 'hostName', 'configUrl', 'configKey']) { const el = document.getElementById(id); if (el) keep[id] = el.value; }
  return { keep, focus: document.activeElement?.id, kb: document.activeElement?.matches?.(':focus-visible') };
}
function restoreInputs({ keep, focus }) {
  for (const [id, v] of Object.entries(keep)) { const el = document.getElementById(id); if (el && v) el.value = v; }
  if (focus) document.getElementById(focus)?.focus();
}
function render() {
  try {
    const snap = snapshotInputs();
    const s = A.state;
    const key = A.view === 'room' && s ? `${s.stage}:${s.round_idx}:${s.submitted}` : A.view;
    const fresh = key !== A.lastKey;
    // remember board positions for the reshuffle animation
    const before = {};
    appEl.querySelectorAll('.lb-row').forEach(el => { before[el.dataset.id] = el.getBoundingClientRect().top; });
    let html;
    if (A.view === 'home') html = IS_HOST_PAGE ? pageHostHome() : pagePlayerHome();
    else if (A.view === 'config') html = pageConfig();
    else html = pageRoom();
    appEl.innerHTML = html;
    appEl.classList.toggle('fresh', fresh);
    document.body.classList.toggle('with-hostbar', !!appEl.querySelector('.hostbar'));
    restoreInputs(snap);
    if (fresh) { A.lastKey = key; if (fresh && A.view === 'room') window.scrollTo({ top: 0 }); }
    // FLIP: rows slide from their old place
    appEl.querySelectorAll('.lb-row').forEach(el => {
      const old = before[el.dataset.id]; if (old === undefined) return;
      const dy = old - el.getBoundingClientRect().top;
      if (dy && el.animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
    });
    if (s && s.stage === 'leaderboard') { /* store ranks after showing them */ }
    if (s && s.stage === 'reveal') { A.lastRanks = Object.fromEntries((s.leaderboard || []).map((p, i) => [p.id, i])); }
  } catch (e) {
    console.error(e);
    appEl.innerHTML = `<main class="waitcard"><h1 class="sheet-title">Something went sideways.</h1><p class="lede">${esc(e.message)}</p><button class="btn" onclick="location.reload()">Reload</button></main>`;
  }
}

/* ---------- live data ---------- */
async function ensureClient() {
  if (A.client) return A.client;
  if (!linked()) throw Error('This game isn’t connected yet. Try the demo, or add the connection in About.');
  const { createClient } = await import('https://esm.sh/@supabase/supabase-js@2');
  A.client = createClient(A.config.url, A.config.anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  return A.client;
}
async function rpc(name, args) {
  const c = await ensureClient();
  const { data, error } = await c.rpc(name, args);
  if (error) throw Error(error.message || 'The case bank didn’t answer.');
  return data;
}
async function getState(force = false) {
  if (!A.live) { A.state = makeDemoRoom(); if (force) render(); return; }
  if (A.inFlight) return; A.inFlight = true;
  try {
    const next = await rpc('wwsd_get_state', { p_code: A.roomCode, p_token: A.playerToken, p_host_token: A.hostToken });
    const changed = JSON.stringify(next) !== JSON.stringify(A.state);
    if (A.state && A.state.round_idx !== next.round_idx) { A.draftSay = null; A.draftThink = null; }
    A.state = next;
    if (changed || force) render();
  } catch (e) { fail(e.message); } finally { A.inFlight = false; }
}
function saveSession() {
  if (!A.live) return;
  try { localStorage.setItem(STORAGE, JSON.stringify({ code: A.roomCode, room_id: A.roomId, player_id: A.room?.player_id, name: A.room?.name, host: A.host, hostToken: A.hostToken, playerToken: A.playerToken })); } catch {}
}
function clearSession() { try { localStorage.removeItem(STORAGE); } catch {} }
function endSync() {
  if (A.channel && A.client) { A.client.removeChannel(A.channel); A.channel = null; }
  if (A.poll) { clearInterval(A.poll); A.poll = null; }
}
function startSync() {
  endSync(); if (!A.live || !A.client) return;
  A.channel = A.client.channel('wwsd-events-' + A.roomId)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'wwsd_events', filter: `room_id=eq.${A.roomId}` }, () => getState())
    .subscribe();
  A.poll = setInterval(() => { if (!document.hidden) getState(); }, 4000);
}
async function enterLive(data, host, name) {
  A.live = true; A.host = host; A.room = { ...data, name }; A.roomId = data.room_id; A.roomCode = data.code;
  A.hostToken = data.host_token || null; A.playerToken = data.player_token || null;
  A.view = 'room'; A.draftSay = null; A.draftThink = null; A.lastRanks = {};
  saveSession(); await getState(true); startSync();
}
async function task(fn) {
  if (A.busy) return; A.busy = true;
  try { await fn(); } catch (e) { fail(e.message || String(e)); } finally { A.busy = false; render(); }
}

/* ---------- share card ---------- */
async function shareCard() {
  const s = A.state; const f = myFinal(s);
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  try { await document.fonts.load('900 120px "Big Shoulders"'); await document.fonts.load('500 40px "Plex"'); } catch {}
  x.fillStyle = '#0e0d0c'; x.fillRect(0, 0, W, H);
  try {
    const img = new Image(); img.src = 'art-victory.webp'; await img.decode();
    const sc = Math.max(W / img.width, 760 / img.height); const iw = img.width * sc, ih = img.height * sc;
    x.drawImage(img, (W - iw) / 2, 0, iw, ih);
  } catch {}
  const g = x.createLinearGradient(0, 380, 0, 820); g.addColorStop(0, 'rgba(14,13,12,0)'); g.addColorStop(1, '#0e0d0c');
  x.fillStyle = g; x.fillRect(0, 380, W, 440);
  x.strokeStyle = '#f1e8d4'; x.lineWidth = 6; x.strokeRect(36, 36, W - 72, H - 72);
  x.fillStyle = '#f0a73a'; x.font = '900 64px "Big Shoulders", Impact, sans-serif'; x.textAlign = 'left';
  x.fillText('WHAT WOULD SB DO?', 84, 860);
  x.fillStyle = '#f1e8d4'; x.font = '800 54px "Big Shoulders", Impact, sans-serif';
  wrap(x, f.title.toUpperCase(), 84, 940, W - 168, 60);
  x.fillStyle = '#f0a73a'; x.font = '900 190px "Big Shoulders", Impact, sans-serif';
  x.fillText(Number(f.score).toLocaleString(), 80, 1180);
  x.fillStyle = '#f1e8d4'; x.font = '500 40px "Plex", sans-serif';
  x.fillText(f.rank ? `points · #${f.rank} of ${f.total}` : 'points', 88, 1240);
  const blob = await new Promise(r => { try { c.toBlob(r, 'image/png'); } catch { r(null); } });
  if (!blob) { await copyResult(); return; }
  const file = new File([blob], 'wwsd-review.png', { type: 'image/png' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) { try { await navigator.share({ files: [file], title: 'What Would SB Do?' }); return; } catch {} }
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'wwsd-review.png'; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
function wrap(ctx, text, x, y, max, lh) {
  const words = text.split(' '); let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (ctx.measureText(t).width > max && line) { ctx.fillText(line, x, y); line = w; y += lh; } else line = t; }
  ctx.fillText(line, x, y);
}
async function copyResult() {
  const f = myFinal(A.state);
  const text = `What Would SB Do?\n${f.me?.name || 'Player'}: ${Number(f.score).toLocaleString()} points${f.rank ? ` (#${f.rank} of ${f.total})` : ''}\nTitle: ${f.title}\nNot my circus. Somehow my leaderboard.`;
  await navigator.clipboard.writeText(text); toast('Copied');
}

/* ---------- actions ---------- */
async function onAction(btn) {
  const a = btn.dataset.action;
  switch (a) {
    case 'home': {
      if (A.view === 'room' && A.live && !confirmLeave()) return;
      endSync(); if (A.view === 'room' && A.live) clearSession();
      A.view = 'home'; A.live = false; A.state = null; render(); return;
    }
    case 'about': document.getElementById('about').showModal(); return;
    case 'config': document.getElementById('about').close(); A.view = 'config'; render(); return;
    case 'tone': A.tone = A.tone === 'safe' ? 'unfiltered' : 'safe'; saveSettings({ language: A.tone }); render(); return;
    case 'mode': A.hostName = document.getElementById('hostName')?.value || A.hostName; A.createMode = btn.dataset.value; render(); return;
    case 'rounds': {
      const max = A.catalogCount ?? 10;
      A.hostName = document.getElementById('hostName')?.value || A.hostName;
      A.createRounds = Math.max(2, Math.min(max, Math.min(A.createRounds, max) + Number(btn.dataset.value))); render(); return;
    }
    case 'saveConfig': {
      const url = document.getElementById('configUrl').value.trim().replace(/\/$/, '');
      const anonKey = document.getElementById('configKey').value.trim() || A.config.anonKey;
      if (!/^https:\/\/.+\.supabase\.co$/.test(url) || !anonKey) { fail('Enter a Supabase project URL and public key.'); return; }
      A.config = { url, anonKey }; A.client = null; saveSettings(A.config); A.view = 'home'; render(); loadCatalog(); return;
    }
    case 'demo':
      endSync(); Object.assign(A, { live: false, host: true, room: null, roomCode: '482619', demoStage: 'lobby', demoRound: 0, demoVotes: {}, draftSay: null, draftThink: null, view: 'room', lastRanks: {} });
      A.state = makeDemoRoom(); render(); return;
    case 'create': {
      const name = document.getElementById('hostName')?.value.trim() || 'Host';
      const max = A.catalogCount ?? 10;
      if (A.catalogCount === null) { fail('The case bank is still opening.'); return; }
      requestAdmission({ kind: 'create', name, mode: A.createMode, rounds: Math.min(A.createRounds, max) });
      return;
    }
    case 'join': {
      const code = document.getElementById('joinCode')?.value.trim();
      const name = document.getElementById('joinName')?.value.trim();
      const okCode = checkField('joinCode', true), okName = checkField('joinName', true);
      if (!okCode || !okName) { document.getElementById(okCode ? 'joinName' : 'joinCode')?.focus(); return; }
      requestAdmission({ kind: 'join', code, name }); return;
    }
    case 'acceptAdmission': await acceptAdmission(); return;
    case 'declineAdmission': pendingAdmission = null; document.getElementById('admission').close(); return;
    case 'option': { const i = Number(btn.dataset.value); if (btn.dataset.layer === 'say') A.draftSay = i; else A.draftThink = i; render(); return; }
    case 'submit':
      await task(async () => {
        if (A.draftSay === null || A.draftThink === null) throw Error('Pick one answer in each bubble.');
        if (A.live) { await rpc('wwsd_submit', { p_code: A.roomCode, p_token: A.playerToken, p_say: A.draftSay, p_think: A.draftThink }); await getState(true); }
        else { A.demoVotes[A.demoRound] = { say: A.draftSay, think: A.draftThink }; A.state = makeDemoRoom(); }
      }); return;
    case 'advance':
      await task(async () => { if (A.live) { await rpc('wwsd_host_advance', { p_code: A.roomCode, p_host_token: A.hostToken }); await getState(true); } else demoAdvance(); }); return;
    case 'selfNext':
      await task(async () => { await rpc('wwsd_self_advance', { p_code: A.roomCode, p_token: A.playerToken }); A.draftSay = null; A.draftThink = null; await getState(true); }); return;
    case 'copyPin': await navigator.clipboard.writeText(A.state.code); toast('PIN copied'); return;
    case 'copyInvite': await navigator.clipboard.writeText(inviteLink(A.state.code)); toast('Invite link copied'); return;
    case 'copyResult': await copyResult(); return;
    case 'shareCard': await shareCard(); return;
  }
}
function confirmLeave() { return A.state?.stage === 'finished' || window.confirm('Leave this game? You can rejoin with the same PIN, but under a new name.'); }
document.getElementById('admission').addEventListener('close', () => { pendingAdmission = null; });

document.addEventListener('click', e => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  if (btn.tagName === 'A') e.preventDefault();
  onAction(btn).catch(err => fail(err.message));
});
document.addEventListener('keydown', e => {
  if (e.key === 'Enter' && e.target.matches('#joinCode,#joinName')) { e.preventDefault(); onAction({ dataset: { action: 'join' } }); }
  if (e.key === 'Enter' && e.target.matches('#hostName')) { e.preventDefault(); if (A.catalogCount !== null) onAction({ dataset: { action: 'create' } }); }
});
const FIELD_RULES = {
  joinCode: v => /^\d{6}$/.test(v) ? '' : v ? 'The PIN is six digits. Check the host’s screen.' : 'Enter the six-digit PIN from the host’s screen.',
  joinName: v => v ? '' : 'Add a name so the leaderboard knows who you are.'
};
function checkField(id, force = false) {
  const el = document.getElementById(id), err = document.getElementById(id + 'Err');
  if (!el || !err) return true;
  const v = el.value.trim();
  if (!v && !force) { err.hidden = true; el.removeAttribute('aria-invalid'); return true; }
  const msg = FIELD_RULES[id](v);
  err.textContent = msg; err.hidden = !msg;
  if (msg) el.setAttribute('aria-invalid', 'true'); else el.removeAttribute('aria-invalid');
  return !msg;
}
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.option) { if (t.dataset.option === 'say') A.draftSay = Number(t.value); else A.draftThink = Number(t.value); render(); }
  else if (t.hasAttribute('data-mode')) { A.hostName = document.getElementById('hostName')?.value || A.hostName; A.createMode = t.value; render(); }
});
document.addEventListener('focusout', e => { if (FIELD_RULES[e.target.id]) checkField(e.target.id); });
document.addEventListener('input', e => {
  if (e.target.id === 'joinCode') e.target.value = e.target.value.replace(/\D/g, '').slice(0, 6);
  if (FIELD_RULES[e.target.id] && e.target.getAttribute('aria-invalid')) checkField(e.target.id);
});

async function loadCatalog() {
  if (!IS_HOST_PAGE || !linked()) return;
  try {
    const n = Number(await rpc('wwsd_catalog_count', {}));
    if (Number.isInteger(n) && n >= 2) { A.catalogCount = n; A.catalogError = false; A.createRounds = Math.min(A.createRounds, n); }
  } catch { A.catalogCount = null; A.catalogError = true; }
  if (A.view === 'home') render();
}

async function boot() {
  render();
  let saved; try { saved = JSON.parse(localStorage.getItem(STORAGE) || 'null'); } catch {}
  // A join link only blocks the saved seat when it points at a different game, so a refresh keeps players in.
  const linkRoom = params.get('room');
  if (saved?.code && linked() && (!linkRoom || (linkRoom === String(saved.code) && !saved.host))) {
    try {
      await ensureClient();
      Object.assign(A, { live: true, host: !!saved.host, room: { player_id: saved.player_id, name: saved.name }, roomCode: saved.code, roomId: saved.room_id, hostToken: saved.hostToken, playerToken: saved.playerToken, view: 'room' });
      await getState(true);
      if (!A.state) throw Error('gone');
      startSync();
    } catch { A.view = 'home'; A.live = false; A.state = null; clearSession(); render(); }
  }
}
boot(); loadCatalog();

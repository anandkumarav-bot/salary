/* State, local cache, sample data and the private database sync.
   Real data is written to the viewer's private db area only.
   Sample data never leaves the page. */
(function () {
  'use strict';
  const C = Calc;
  const LS_REAL = 'salrec.real.v1', LS_DEMO = 'salrec.demo.v1';
  /* The owner's own record (a private copy, PERSONAL_SEED.stay) lives under its own key, as real data. It is never replaced by
     sample data and an update of the app never overwrites it. LS_UNDO keeps the data as it was before a restore, for Undo. */
  const LS_OWN = 'salrec.own.v1', LS_UNDO = 'salrec.undo.v1';

  const blank = () => ({
    v: 1, mode: 'real', lang: 'kn',
    profile: {
      name: '', desig: '', office: '', place: '',
      gender: '', dob: '', doj: '', kgid: '', kb1: '', kb2: '', kb3: '', pan: '', tan: '', ddoPan: '', ddoAddr: '', pf: 'NPS', schemeSet: false, hraCls: 'C', ccaKey: '', regime: 'new', bg: '', emName: '', emPhone: '', retOverride: ''
    },
    /* GPF passbook: opening balance (financial year it starts in), the yearly rates and Accountant General closing balances typed by the owner, advances and withdrawals */
    gpf: { open: { fy: '', bal: '' }, rates: {}, ag: {}, adv: [], scale: '' },
    rules: C.mergeRules(),
    taxCfg: {}, taxCfgFy: {}, taxLaw: {}, holidays: [], orders: [], loans: [], presets: [], plan: {}, pin: '',
    elOpen: { date: '', bal: 0 }, hplOpen: { date: '', bal: 0 },
    fyInputs: {},
    /* a new record starts with no pay history: the entries are added in the Service tab */
    service: [],
    months: {}, leaves: [], savings: [], fees: [], att: {}
  });

  const SAMPLE_V = 5;
  /* Judicial department staff get 15 casual leave a year (confirmed by the user). Rules saved before version 5
     carried 10 as the default, so that value moves to 15. */
  const migrateRules = r => {
    const x = Object.assign({}, r || {});
    if (!(x.v >= 5) && x.cl === 10) x.cl = 15;
    return C.mergeRules(Object.assign(C.upgradeRules(x), { v: C.DEFAULT_RULES.v }));
  };

  const S = blank();
  const replace = ns => { Object.keys(S).forEach(k => delete S[k]); Object.assign(S, ns); };

  const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

  /* ---------- the owner's own salary history (js/personal.js, private copy only) ---------- */
  /* Puts the history months, the KGID bonds and the basic-pay changes of the owner into a data set. Months that are in the history replace the made-up ones;
     everything else (leaves, attendance, savings, fees, face) is left as it is. */
  function applyHistory(s, PS) {
    if (!PS || !PS.hist) return;
    const H = PS.hist;
    /* the first load replaces whatever is there; a later one (a raised hv) only adds months this copy lacks and renews months still marked calc, so a month she typed or corrected is never overwritten */
    const again = !!s.histTag;
    Object.keys(H).forEach(k => { const cur = s.months[k]; if (again && cur && !cur.calc) return; s.months[k] = JSON.parse(JSON.stringify(H[k])); });
    if (PS.kgid) s.profile.kgid = PS.kgid;
    if (PS.name && /sample/i.test(s.profile.name || '')) s.profile.name = PS.name;   // the name as printed on the pay bill; a name the owner typed is kept
    s.plan = s.plan || {}; s.plan.ret = s.plan.ret || {}; s.plan.ret.kg = s.plan.ret.kg || {};
    (PS.bonds || []).forEach((b, i) => {
      if (b.no) s.profile['kb' + (i + 1)] = b.no;
      s.plan.ret.kg[i] = Object.assign({}, s.plan.ret.kg[i], { sa: b.sa, st: b.st, prem: b.prem, last: b.last, mat: b.mat || '', prop: b.prop || '' });
    });
    /* the basic-pay changes: an event is added only when that day has none yet; the joining event gets its basic */
    s.service = Array.isArray(s.service) ? s.service : [];
    (PS.service || []).forEach(e => {
      const same = s.service.find(x => x && x.date === e.date);
      if (same) { if (!(same.basic > 0)) same.basic = e.basic; return; }
      s.service.push({ id: uid(), date: e.date, type: e.type, post: 'Stenographer', office: '', basic: e.basic, note: e.type === 'join' ? 'Joined service' : 'Basic as paid from this month (salary records)' });
    });
    s.service.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    /* a made-up encashment leave that points to a made-up month line is dropped: the real encashments are in the months */
    const lids = new Set();
    Object.keys(s.months).forEach(k => ((s.months[k] || {}).ex || []).forEach(x => { if (x && x.lid) lids.add(x.lid); }));
    if (Array.isArray(s.leaves)) s.leaves = s.leaves.filter(l => !(l && l.t === 'ELENC' && !lids.has(l.id)));
    s.histTag = PS.hv || 1;
  }

  /* ---------- the made-up sample entries: one list, used to build the sample and to find it again in an own record ---------- */
  const SMP = {
    bg: 'B+', emName: 'Sample contact', emPhone: '9XXXXXXXXX',
    elOpen: { date: '2025-01-01', bal: 150 }, hplOpen: { date: '2025-01-01', bal: 40 }, savInt: 4500,
    attFrom: '2026-11-16', attTo: '2026-12-18',
    savings: [
      { fy: 2026, head: 'lic', desc: 'LIC premium', amt: 24000, date: '2026-06-10' },
      { fy: 2026, head: 'ppf', desc: 'PPF yearly deposit', amt: 50000, date: '2026-04-05' },
      { fy: 2026, head: 'elss', desc: 'Tax saver fund', amt: 36000, date: '2026-08-02' },
      { fy: 2026, head: 'nps1b', desc: 'NPS additional', amt: 20000, date: '2026-09-15' },
      { fy: 2026, head: 'd80self', desc: 'Health insurance', amt: 18000, date: '2026-07-01' },
      { fy: 2026, head: 'sav', desc: 'Recurring deposit', amt: 60000, date: '2026-12-01' }
    ],
    fees: [
      { fy: 2026, child: 'Child 1 (Sample)', cls: 'Class 7', type: 'tuition', amt: 30000, date: '2026-06-15' },
      { fy: 2026, child: 'Child 1 (Sample)', cls: 'Class 7', type: 'tuition', amt: 30000, date: '2026-11-20' },
      { fy: 2026, child: 'Child 1 (Sample)', cls: 'Class 7', type: 'other', amt: 12000, date: '2026-06-15' }
    ],
    /* the leaves before the encashment one, and the leaves after it (the encashment leave is made from the sample month) */
    leavesA: [
      { t: 'CL', from: '2025-08-11', to: '2025-08-11', days: 1, note: 'Personal work' },
      { t: 'CL', from: '2026-02-10', to: '2026-02-12', days: 3, note: 'Family function' },
      { t: 'CL', from: '2026-05-18', to: '2026-05-18', days: 0.5, note: 'Half day' },
      { t: 'RH', from: '2026-03-19', to: '2026-03-19', days: 1, note: 'Ugadi' },
      { t: 'EL', from: '2026-05-04', to: '2026-05-09', days: 6, note: 'Native place' }
    ],
    leavesB: [
      { t: 'HPL', from: '2026-06-15', to: '2026-06-16', days: 2, note: 'Private affairs' },
      { t: 'MENS', from: '2026-08-14', to: '2026-08-14', days: 1, note: '' },
      { t: 'MENS', from: '2026-09-12', to: '2026-09-12', days: 1, note: '' },
      { t: 'MENS', from: '2026-10-14', to: '2026-10-14', days: 1, note: '' },
      { t: 'MENS', from: '2026-11-10', to: '2026-11-10', days: 1, note: '' }
    ]
  };
  /* the made-up attendance of a working day (no random numbers, so the sample is the same every time) */
  const smpAtt = iso => {
    const d = new Date(iso + 'T00:00:00Z'), n = d.getUTCDate() + d.getUTCMonth() * 7;
    const hm = (h, m) => C.pad(h) + ':' + C.pad(m), a = 55 + (n * 7) % 14, b = 30 + (n * 11) % 25;
    const i = hm(9 + Math.floor(a / 60), a % 60), o = hm(17, b);
    return iso === SMP.attTo ? { i, o: '', fi: 1 } : { i, o, fi: n % 3 ? 1 : 0, fo: n % 4 ? 1 : 0 };
  };
  const withId = a => a.map(x => Object.assign({ id: uid() }, x));

  /* ---------- sample data (clearly marked as sample in the page) ---------- */
  function sample() {
    const s = blank();
    s.mode = 'demo'; s.sv = SAMPLE_V;
    if (window.PERSONAL_SEED && window.PERSONAL_SEED.dob && window.PERSONAL_SEED.doj) s.seedTag = window.PERSONAL_SEED.dob + '|' + window.PERSONAL_SEED.doj;
    s.profile.gender = window.PERSONAL_SEED && window.PERSONAL_SEED.gender ? window.PERSONAL_SEED.gender : 'F';
    if (window.PERSONAL_SEED && window.PERSONAL_SEED.gender) s.seedGender = window.PERSONAL_SEED.gender;
    s.profile.name = 'ನಮೂನೆ ನೌಕರ (Sample)';
    s.profile.office = window.PERSONAL_SEED && window.PERSONAL_SEED.office ? window.PERSONAL_SEED.office : 'Sample Court Office';
    s.profile.place = window.PERSONAL_SEED && window.PERSONAL_SEED.place ? window.PERSONAL_SEED.place : 'Sample City';
    /* a private copy carries its owner's real dates (js/personal.js); without that file the sample dates are made up */
    const PS = window.PERSONAL_SEED || null;
    s.profile.dob = PS && PS.dob ? PS.dob : '1990-06-15'; s.profile.doj = PS && PS.doj ? PS.doj : '2015-09-01';
    s.profile.kgid = 'SAMPLE-0000'; s.profile.bg = SMP.bg;
    s.profile.emName = SMP.emName; s.profile.emPhone = SMP.emPhone;
    s.elOpen = Object.assign({}, SMP.elOpen);
    s.hplOpen = Object.assign({}, SMP.hplOpen);
    /* every figure below is made up. With js/personal.js the owner's own pay history (PS.service) comes from that file; without it the sample rows are used */
    s.service = PS && PS.doj ? [
      { id: uid(), date: PS.doj, type: 'join', post: 'Stenographer', office: '', basic: '', note: 'Joined service' }
    ] : [
      { id: uid(), date: '2015-09-01', type: 'join', post: 'Stenographer', office: 'Sample Court Office', basic: 25000, note: 'Joined service' },
      { id: uid(), date: '2018-09-01', type: 'prob', post: 'Stenographer', office: 'Sample Court Office', basic: 29400, note: 'Probation declared' },
      { id: uid(), date: '2022-07-01', type: 'pay', post: 'Stenographer', office: 'Sample Court Office', basic: 46000, note: 'Pay revision' },
      { id: uid(), date: '2025-07-01', type: 'inc', post: 'Stenographer', office: 'Sample Court Office', basic: 50500, note: 'Annual increment' },
      { id: uid(), date: '2026-07-01', type: 'inc', post: 'Stenographer', office: 'Sample Court Office', basic: 52000, note: 'Annual increment' }
    ];
    const basicOf = k => k < '2025-07' ? 49000 : k < '2026-07' ? 50500 : 52000;
    const ks = C.fyMonths(2025).concat(C.fyMonths(2026)).filter(k => k <= '2026-11');
    ks.forEach(k => {
      /* DA, HRA, special pay, NPS and PT come from the rules, the way the entry screen fills them */
      const m = {
        mode: 'parts',
        e: { basic: basicOf(k), med: 500, arr: k === '2026-01' ? 12000 : 0 },
        d: { gpf: 0, gis: 120, tds: 0, oth: 0, kgid: 520, kgid2: 360, kgid3: 240, srd: 2000, sln: 3500, kgidl: 0, fa: k >= '2026-09' ? 1000 : 0 },
        ex: [], rc: [{ n: 'House building advance', a: 4000 }], bank: 0, au: {}
      };
      const sg = C.suggestMonth(m, k, s.rules, s.profile.pf, s.profile);
      Object.assign(m.e, sg.e); Object.assign(m.d, sg.d);
      if (sg.enps != null) m.enps = sg.enps;
      sg.filled.forEach(f => { m.au[f] = 1; });
      const t = C.monthTotals(m); m.bank = t.net;
      s.months[k] = m;
    });
    const mo = s.months['2026-10'], encAmt = Math.round((C.num(mo.e.basic) + C.num(mo.e.da)) / 30 * 10);
    const lid = uid();
    s.months['2026-10'].ex.push({ n: 'EL encashment', a: encAmt, lid });
    s.leaves = withId(SMP.leavesA).concat([{ id: lid, t: 'ELENC', from: '2026-10-05', to: '', days: 10, amt: encAmt, note: 'EL encashment' }], withId(SMP.leavesB));
    /* the sample leaves of the other gender are not kept (a male owner has no menstrual special leave) */
    { const ok = new Set(C.typeFor(s.profile.gender).map(t => t.c)); s.leaves = s.leaves.filter(l => ok.has(l.t)); }
    /* sample attendance: the working days from 16 Nov to 18 Dec 2026, with times that vary a little (no random numbers, so the sample is the same every time) */
    s.att = { 2026: {} };
    {
      const hs = new Set((s.holidays || []).map(h => h && h.d)), R = s.rules;
      for (let d = new Date(SMP.attFrom + 'T00:00:00Z'); d <= new Date(SMP.attTo + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + 1)) {
        const iso = d.toISOString().slice(0, 10);
        if (C.isOffDay(iso, R, hs) || C.leaveOn(s.leaves, iso, false)) continue;
        s.att[2026][iso.slice(5)] = smpAtt(iso);
      }
    }
    s.savings = withId(SMP.savings);
    s.fees = withId(SMP.fees);
    s.fyInputs = { '2026': { rentPm: 0, savInt: SMP.savInt } };
    applyHistory(s, PS);
    if (PS && PS.geo) { s.profile.geo = Object.assign({ on: true }, PS.geo); s.geoTag = PS.gv || 1; }
    return s;
  }

  /* ---------- local cache ---------- */
  function lsGet(k) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : null; } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function lsDel(k) { try { localStorage.removeItem(k); } catch (e) { } }

  /* ---------- db sync ---------- */
  const dirty = new Set();
  let db = null, uidStr = null, synced = false, flushing = false, timer = null;
  const listeners = [];
  const Store = {
    S, status: 'local', uid,
    on(fn) { listeners.push(fn); },
    setStatus(st) { Store.status = st; listeners.forEach(f => { try { f(st); } catch (e) { } }); }
  };

  const docId = key => {
    const [t, v] = key.split(':');
    if (key === 'profile') return 'profile';
    if (t === 'm') return 'm' + v.slice(0, 4) + '_' + v.slice(5, 7);
    if (t === 'y') return 'y' + v;
    if (t === 'f') return 'f' + v;
    if (t === 'a') return 'a' + v;
    return null;
  };
  function docData(key) {
    const [t, v] = key.split(':');
    if (key === 'profile') return { profile: S.profile, rules: S.rules, taxCfg: S.taxCfg, taxCfgFy: S.taxCfgFy, taxLaw: S.taxLaw, holidays: S.holidays, loans: S.loans, presets: S.presets, plan: S.plan, gpf: S.gpf, pin: S.pin || '', orders: S.orders, elOpen: S.elOpen, hplOpen: S.hplOpen, fyInputs: S.fyInputs, service: S.service, lang: S.lang, mode: 'real' };
    if (t === 'm') return S.months[v] ? JSON.parse(JSON.stringify(S.months[v])) : null;
    if (t === 'y') return { leaves: S.leaves.filter(l => (l.from || '').slice(0, 4) === v) };
    if (t === 'a') return { days: JSON.parse(JSON.stringify(S.att[v] || {})) };
    if (t === 'f') return { savings: S.savings.filter(x => String(x.fy) === v), fees: S.fees.filter(x => String(x.fy) === v) };
    return null;
  }

  /* any change to a month removes its "calculated by the pay rules" mark: from then on the figures are the owner's */
  Store.touch = key => { if (typeof key === 'string' && key.slice(0, 2) === 'm:') { const m = S.months[key.slice(2)]; if (m && m.calc) delete m.calc; } if (S.mode === 'real') dirty.add(key); };
  Store.touchAll = () => {
    dirty.add('profile');
    Object.keys(S.months).forEach(k => dirty.add('m:' + k));
    new Set(S.leaves.map(l => (l.from || '').slice(0, 4))).forEach(y => y && dirty.add('y:' + y));
    Object.keys(S.att || {}).forEach(y => dirty.add('a:' + y));
    new Set(S.savings.concat(S.fees).map(x => String(x.fy))).forEach(y => dirty.add('f:' + y));
  };

  const lsKey = () => S.own ? LS_OWN : S.mode === 'real' ? LS_REAL : LS_DEMO;
  /* Saves to this phone. Returns false (and the status says so) when the phone refused the write, so no screen says "saved" then. */
  Store.lastSaveOk = true;
  Store.save = () => {
    const ok = lsSet(lsKey(), S);
    Store.lastSaveOk = ok;
    if (!ok) { Store.setStatus('lsfail'); return false; }
    if (S.mode !== 'real') { Store.setStatus('demo'); return true; }
    if (S.own || !db || !uidStr || !synced) { Store.setStatus('local'); return true; }
    Store.setStatus('syncing');
    clearTimeout(timer); timer = setTimeout(flush, 700);
    return true;
  };

  async function flush() {
    if (flushing) { timer = setTimeout(flush, 500); return; }
    flushing = true;
    try {
      while (dirty.size) {
        const key = dirty.values().next().value;
        dirty.delete(key);
        const id = docId(key); if (!id) continue;
        const ref = db.collection('data/users/' + uidStr).doc(id);
        const data = docData(key);
        if (data === null) await ref.delete(); else await ref.set(data);
      }
      Store.setStatus('saved');
    } catch (e) {
      Store.setStatus('error'); Store.lastError = e && (e.code || e.message);
    }
    flushing = false;
  }

  function applyDocs(docs) {
    const s = blank(); s.mode = 'real';
    docs.forEach(d => {
      const id = d.id, x = JSON.parse(JSON.stringify(d.data() || {}));
      if (id === 'profile') {
        ['profile', 'rules', 'taxCfg', 'taxCfgFy', 'taxLaw', 'holidays', 'loans', 'presets', 'plan', 'gpf', 'pin', 'orders', 'elOpen', 'hplOpen', 'fyInputs', 'service', 'lang'].forEach(k => { if (x[k] != null) s[k] = x[k]; });
        s.profile = Object.assign(blank().profile, s.profile); s.rules = migrateRules(s.rules);
      } else if (/^m\d{4}_\d{2}$/.test(id)) s.months[id.slice(1, 5) + '-' + id.slice(6)] = x;
      else if (/^y\d{4}$/.test(id)) s.leaves.push(...(x.leaves || []));
      else if (/^a\d{4}$/.test(id)) s.att[id.slice(1)] = x.days || {};
      else if (/^f\d{4}$/.test(id)) { s.savings.push(...(x.savings || [])); s.fees.push(...(x.fees || [])); }
    });
    return s;
  }

  const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej({ code: 'timeout' }), ms))]);

  Store.connect = async function () {
    if (STAY()) return;
    try {
      if (!(window.claude && window.claude.use)) return;
      const [user, d] = await Promise.all([window.claude.use('user'), window.claude.use('db')]);
      if (!user || !d) return;
      const id = await user.id();
      if (!id) return;
      db = d; uidStr = id;
      const snap = await withTimeout(db.collection('data/users/' + uidStr).get(), 12000);
      if (snap.docs.length) {
        const hasProfile = snap.docs.some(x => x.id === 'profile');
        if (hasProfile) {
          const wasDemo = S.mode !== 'real';
          const ns = applyDocs(snap.docs);
          replace(ns); lsSet(LS_REAL, S); lsDel(LS_DEMO);
          synced = true; Store.setStatus('saved'); Store.onLoaded && Store.onLoaded(wasDemo);
          return;
        }
      }
      if (snap.metadata && snap.metadata.fromCache) { Store.setStatus('local'); return; }   // cannot tell yet: do not write
      synced = true;
      if (S.mode === 'real') { Store.touchAll(); Store.save(); } else Store.setStatus('demo');
    } catch (e) { Store.setStatus(S.mode === 'real' ? 'local' : 'demo'); }
  };

  /* an own record already in this phone keeps this copy the owner's even when js/personal.js no longer carries any details */
  const OWN_HERE = !!lsGet(LS_OWN);
  const STAY = () => !!(window.PERSONAL_SEED && window.PERSONAL_SEED.stay) || OWN_HERE;
  Store.stay = STAY;

  Store.startReal = function () {
    if (STAY()) return;
    const lang = S.lang;
    const ns = blank(); ns.lang = lang;
    replace(ns); lsDel(LS_DEMO);
    lsSet(LS_REAL, S);
    Store.touchAll();
    Store.save();
  };

  Store.init = function () {
    if (STAY()) {
      /* the owner's copy: the own record if this phone has one; otherwise the entries kept so far under the sample key are moved
         into it as they are (whatever their sample version, nothing is dropped; the old key is left in place as a spare copy);
         only a phone with neither starts from the details in js/personal.js */
      const own = lsGet(LS_OWN), demo = own ? null : lsGet(LS_DEMO);
      if (own && own.v === 1) replace(Object.assign(blank(), own));
      else if (demo && demo.v === 1) { replace(Object.assign(blank(), demo)); S.moved = { from: 'demo', at: new Date().toISOString() }; }
      else { replace(sample()); S.freshSeed = 1; }
      S.mode = 'real'; S.own = true;
    } else {
      const real = lsGet(LS_REAL), demo = real ? null : lsGet(LS_DEMO);
      if (real && real.v === 1 && real.mode === 'real') replace(Object.assign(blank(), real));
      /* a copy set to start empty (window.APP_START_EMPTY) opens on a phone with no data as a blank record of its own, with no sample data */
      else if (window.APP_START_EMPTY && !(demo && demo.v === 1)) { replace(blank()); S.mode = 'real'; S.freshEmpty = 1; lsSet(LS_REAL, S); }
      else { replace(demo && demo.v === 1 && demo.sv === SAMPLE_V ? Object.assign(blank(), demo) : sample()); S.mode = 'demo'; }
    }
    const keep = () => lsSet(lsKey(), S);
    S.profile = Object.assign(blank().profile, S.profile);
    S.gpf = (S.gpf && typeof S.gpf === 'object' && !Array.isArray(S.gpf)) ? Object.assign(blank().gpf, S.gpf) : blank().gpf;
    if (!Array.isArray(S.gpf.adv)) S.gpf.adv = [];
    /* a demo saved before this copy had its owner's dates gets them once; later edits to the profile are kept */
    {
      const PS = window.PERSONAL_SEED || null, tag = PS && PS.dob && PS.doj ? PS.dob + '|' + PS.doj : '';
      if ((S.mode === 'demo' || S.own) && tag && S.seedTag !== tag) {
        S.profile.dob = PS.dob; S.profile.doj = PS.doj; S.seedTag = tag;
        if (Array.isArray(S.service) && S.service.length) { const j = S.service.find(x => x && x.type === 'join'); if (j) j.date = PS.doj; }
        keep();
      }
    }
    /* a demo saved before the owner's salary history was in this file gets it once (and again when its version is raised) */
    {
      const PS = window.PERSONAL_SEED || null;
      if ((S.mode === 'demo' || S.own) && PS && PS.hist && S.histTag !== (PS.hv || 1)) { applyHistory(S, PS); keep(); }
    }
    /* a demo saved before the owner's office place was in this file gets it once (and again when its version is raised); a place set by hand later is kept until then */
    {
      const PS = window.PERSONAL_SEED || null;
      if ((S.mode === 'demo' || S.own) && PS && PS.geo && S.geoTag !== (PS.gv || 1)) {
        S.profile.geo = Object.assign({ on: true }, S.profile.geo, PS.geo); S.geoTag = PS.gv || 1; keep();
      }
    }
    /* a demo saved before the owner's gender was known gets it once; the sample leaves that the other gender cannot take are dropped */
    {
      const PS = window.PERSONAL_SEED || null;
      if ((S.mode === 'demo' || S.own) && PS && PS.gender && S.seedGender !== PS.gender) {
        S.profile.gender = PS.gender; S.seedGender = PS.gender;
        const ok = new Set(C.typeFor(PS.gender).map(t => t.c));
        if (Array.isArray(S.leaves)) S.leaves = S.leaves.filter(l => !l || ok.has(l.t));
        keep();
      }
    }
    /* the office circle that earlier copies were given (the preset as it was: 13.34643, 77.103206, 250 m) moves once to the circle measured at the office on 28-12-2026 (13.34635, 77.10267, 300 m); a place or radius changed by hand is left alone */
    {
      const g = S.profile && S.profile.geo;
      if (g && !S.geoMig && Math.abs(+g.lat - 13.34643) < 1e-6 && Math.abs(+g.lng - 77.103206) < 1e-6 && +g.r === 250) {
        S.profile.geo = Object.assign({}, g, { lat: 13.34635, lng: 77.10267, r: 300, at: new Date().toISOString().slice(0, 10) }); delete S.profile.geo.acc; S.geoMig = 1; keep();
      }
    }
    S.rules = migrateRules(S.rules);
    if (S.own) { Store.lastSaveOk = keep(); Store.setStatus(Store.lastSaveOk ? 'local' : 'lsfail'); }
    else Store.setStatus(S.mode === 'real' ? 'local' : 'demo');
    /* ask the browser to keep this site's storage when the phone runs low on space (it may say no; nothing else changes) */
    try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().then(v => { Store.persisted = v; }).catch(() => { }); } catch (e) { }
  };

  /* Replace everything with a backup file. The documents that exist now are marked first, so months or leave years
     that the backup does not hold are deleted from the database too. The PIN is never part of a backup and stays as it is. */
  Store.restore = function (obj) {
    const pin = S.pin || '', own = !!S.own, face = S.profile && S.profile.face, fp = S.profile && S.profile.fp, bk = S.bk;
    if (S.mode === 'real') Store.touchAll();
    const ns = Object.assign(blank(), obj);
    ns.v = 1; ns.mode = 'real'; ns.pin = pin;
    delete ns.own; delete ns.freshSeed; delete ns.freshEmpty; delete ns.moved; delete ns.bk;
    if (own) ns.own = true;
    if (bk) ns.bk = bk;
    ns.profile = Object.assign(blank().profile, ns.profile);
    /* the face and fingerprint registered on this phone are never in a backup, so they stay */
    if (face && !ns.profile.face) ns.profile.face = face;
    if (fp && !ns.profile.fp) ns.profile.fp = fp;
    ns.rules = migrateRules(ns.rules);
    ['taxCfg', 'taxCfgFy', 'taxLaw', 'elOpen', 'hplOpen', 'fyInputs', 'plan'].forEach(k => { if (!ns[k] || typeof ns[k] !== 'object' || Array.isArray(ns[k])) ns[k] = blank()[k]; });
    ['holidays', 'loans', 'presets', 'orders', 'service', 'leaves', 'savings', 'fees'].forEach(k => { if (!Array.isArray(ns[k])) ns[k] = []; });
    ns.gpf = (ns.gpf && typeof ns.gpf === 'object' && !Array.isArray(ns.gpf)) ? Object.assign(blank().gpf, ns.gpf) : blank().gpf;
    if (!Array.isArray(ns.gpf.adv)) ns.gpf.adv = [];
    if (!ns.att || typeof ns.att !== 'object' || Array.isArray(ns.att)) ns.att = {};
    if (!ns.months || typeof ns.months !== 'object') ns.months = {};
    Object.keys(ns.months).forEach(k => { if (!/^\d{4}-\d{2}$/.test(k) || !ns.months[k] || typeof ns.months[k] !== 'object') delete ns.months[k]; });
    replace(ns);
    if (!own) lsDel(LS_DEMO);
    if (S.mode === 'real') Store.touchAll();
    return Store.save();
  };
  /* A copy of the data as it is now, kept in this phone so a restore can be undone. Returns false when the phone has no room for it. */
  Store.snapshot = function (why) {
    return lsSet(LS_UNDO, { at: new Date().toISOString(), why, data: JSON.parse(JSON.stringify(S)) });
  };
  Store.undoInfo = function () { const u = lsGet(LS_UNDO); return u && u.data && u.data.profile ? { at: u.at, why: u.why, months: Object.keys(u.data.months || {}).length } : null; };
  Store.undo = function () {
    const u = lsGet(LS_UNDO); if (!u || !u.data) return false;
    const own = !!S.own, bk = S.bk;
    const ns = Object.assign(blank(), u.data);
    if (own) { ns.own = true; ns.mode = 'real'; }
    if (bk) ns.bk = bk;
    ns.profile = Object.assign(blank().profile, ns.profile);
    replace(ns); if (S.mode === 'real') Store.touchAll();
    const ok = Store.save();
    if (ok) lsDel(LS_UNDO);
    return ok;
  };
  /* the day of the last backup file; kept in the data of this phone only (a restore keeps this phone's date) */
  Store.markBackup = function (how) { S.bk = Object.assign({}, S.bk, { last: new Date().toISOString(), how }); return Store.save(); };
  /* What goes into a backup file: all of the data, but not the PIN */
  Store.backupData = function () {
    const o = JSON.parse(JSON.stringify(S)); delete o.pin; delete o.bk; delete o.freshSeed; delete o.freshEmpty; delete o.moved; delete o.own; if (o.profile) { delete o.profile.face; delete o.profile.fp; } o.mode = 'real'; return o;   // the registered face and fingerprint are never put in a backup file
  };

  /* ---------- the sample entries that are still inside an own record ----------
     The first start of an own record is built from the sample data (js/personal.js only replaces the months, the KGID bonds and the pay history), so a few made-up
     entries can still sit in it: savings, school fees, leaves, attendance days, the opening EL / HPL balance, the savings interest, the blood group and the emergency contact.
     They are found by being exactly like the made-up ones (every field). An entry the owner has typed or changed is never matched. */
  const sig = (o, ks) => ks.map(k => String(o && o[k] != null ? o[k] : '')).join('|');
  Store.sampleScan = function () {
    const r = { sav: [], fee: [], lv: [], att: [], savInt: false, el: false, hpl: false, bg: false, em: false, n: 0, kept: !!S.smpKeep };
    if (!S.own) return r;
    const want = (list, ks) => new Set(list.map(x => sig(x, ks)));
    const sk = ['fy', 'head', 'desc', 'amt', 'date'], fk = ['fy', 'child', 'cls', 'type', 'amt', 'date'], lk = ['t', 'from', 'to', 'days', 'note'];
    const sv = want(SMP.savings, sk), fe = want(SMP.fees, fk), lv = want(SMP.leavesA.concat(SMP.leavesB), lk);
    (S.savings || []).forEach(x => { if (x && sv.has(sig(x, sk))) r.sav.push(x.id); });
    (S.fees || []).forEach(x => { if (x && fe.has(sig(x, fk))) r.fee.push(x.id); });
    (S.leaves || []).forEach(x => { if (x && lv.has(sig(x, lk))) r.lv.push(x.id); });
    const a26 = (S.att && S.att['2026']) || {};
    Object.keys(a26).forEach(md => {
      const iso = '2026-' + md; if (iso < SMP.attFrom || iso > SMP.attTo) return;
      const e = a26[md], w = smpAtt(iso);
      if (e && sig(e, ['i', 'o', 'fi', 'fo']) === sig(w, ['i', 'o', 'fi', 'fo']) && !e.loc && !e.fp) r.att.push(md);
    });
    const fi = S.fyInputs && S.fyInputs['2026'];
    r.savInt = !!(fi && Number(fi.savInt) === SMP.savInt);
    r.el = !!(S.elOpen && S.elOpen.date === SMP.elOpen.date && Number(S.elOpen.bal) === SMP.elOpen.bal);
    r.hpl = !!(S.hplOpen && S.hplOpen.date === SMP.hplOpen.date && Number(S.hplOpen.bal) === SMP.hplOpen.bal);
    const p = S.profile || {};
    r.em = p.emName === SMP.emName && p.emPhone === SMP.emPhone;
    r.bg = r.em && p.bg === SMP.bg;   // the blood group counts as made up only while the contact next to it is still the made-up one
    r.n = r.sav.length + r.fee.length + r.lv.length + r.att.length + (r.savInt ? 1 : 0) + (r.el ? 1 : 0) + (r.hpl ? 1 : 0) + (r.em ? 1 : 0) + (r.bg ? 1 : 0);
    return r;
  };
  /* Removes exactly what sampleScan found. A copy of the data is kept first so that Undo (More > Backup) brings it back. Returns how many entries went. */
  Store.sampleClear = function () {
    const r = Store.sampleScan(); if (!r.n) return 0;
    Store.snapshot('sample-clear');
    const sv = new Set(r.sav), fe = new Set(r.fee), lv = new Set(r.lv);
    S.savings = (S.savings || []).filter(x => !(x && sv.has(x.id)));
    S.fees = (S.fees || []).filter(x => !(x && fe.has(x.id)));
    S.leaves = (S.leaves || []).filter(x => !(x && lv.has(x.id)));
    r.att.forEach(md => { delete S.att['2026'][md]; });
    if (r.savInt) delete S.fyInputs['2026'].savInt;
    if (r.el) S.elOpen = { date: '', bal: 0 };
    if (r.hpl) S.hplOpen = { date: '', bal: 0 };
    if (r.em) { S.profile.emName = ''; S.profile.emPhone = ''; }
    if (r.bg) S.profile.bg = '';
    delete S.smpKeep; S.smpDone = { at: new Date().toISOString(), n: r.n };
    Store.save();
    return r.n;
  };

  /* empties this app on this phone (only this app's own keys; the other apps on the same site are not touched). Used when the PIN is forgotten. */
  Store.wipeHere = function () {
    try { Object.keys(localStorage).filter(k => k.indexOf('salrec.') === 0).forEach(k => localStorage.removeItem(k)); } catch (e) { }
    try { indexedDB.deleteDatabase('salrec-files'); } catch (e) { }   // the order PDFs kept on this phone
  };
  Store.resetDemo = function () { replace(sample()); lsSet(LS_DEMO, S); };

  window.Store = Store;
})();

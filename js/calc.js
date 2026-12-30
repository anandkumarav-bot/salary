/* Pure calculation helpers for the salary record app.
   No DOM here, so the same file is tested in Node and loaded by the page. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Calc = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const pad = n => String(n).padStart(2, '0');
  const num = x => { const v = parseFloat(x); return isFinite(v) ? v : 0; };
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;

  /* ---------- dates ---------- */
  function parseDMY(s) {
    const m = /^(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{4})$/.exec((s || '').trim());
    if (!m) return '';
    const d = +m[1], mo = +m[2], y = +m[3];
    const dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return '';
    return y + '-' + pad(mo) + '-' + pad(d);
  }
  function fmtDMY(iso) {
    if (!iso || iso.length < 10) return '';
    return iso.slice(8, 10) + '-' + iso.slice(5, 7) + '-' + iso.slice(0, 4);
  }
  const utc = iso => Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10));
  const daysBetween = (a, b) => Math.round((utc(b) - utc(a)) / 864e5);
  const inclusiveDays = (a, b) => (a && b && b >= a) ? daysBetween(a, b) + 1 : 0;
  const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const todayISO = () => { const d = new Date(); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); };

  const fyStart = iso => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); return m >= 4 ? y : y - 1; };
  const fyLabel = y => y + '-' + pad((y + 1) % 100);
  function fyMonths(y) {
    const out = [];
    for (let m = 4; m <= 12; m++) out.push(y + '-' + pad(m));
    for (let m = 1; m <= 3; m++) out.push((y + 1) + '-' + pad(m));
    return out;
  }

  /* Karnataka default: retire on the afternoon of the last day of the month in
     which the age is reached; born on the 1st retires on the last day of the
     previous month. The age and an override are editable in the app. */
  function retirementDate(dobISO, age) {
    if (!dobISO) return '';
    const dob = +dobISO.slice(8, 10);
    let y = +dobISO.slice(0, 4) + (age || 60), m = +dobISO.slice(5, 7);
    if (dob === 1) { m -= 1; if (m === 0) { m = 12; y -= 1; } }
    return y + '-' + pad(m) + '-' + pad(lastDay(y, m));
  }
  function span(fromISO, toISO) {
    if (!fromISO || !toISO || toISO < fromISO) return { y: 0, m: 0, d: 0 };
    let y = +toISO.slice(0, 4) - +fromISO.slice(0, 4);
    let m = +toISO.slice(5, 7) - +fromISO.slice(5, 7);
    let d = +toISO.slice(8, 10) - +fromISO.slice(8, 10) + 1;
    if (d < 0) { m -= 1; d += lastDay(+toISO.slice(0, 4), +toISO.slice(5, 7) - 1 || 12); }
    if (d >= 30) { m += 1; d = 0; }
    if (m < 0) { y -= 1; m += 12; }
    return { y, m, d };
  }

  /* ---------- one month of pay ---------- */
  const EARN = ['basic', 'da', 'hra', 'cca', 'med', 'spl', 'arr'];
  /* kgid is KGID bond 1; kgid2 and kgid3 are bonds 2 and 3. fa = festival advance, kgidl = KGID loan, srd = society RD, sln = society loan, medd = medical deduction */
  /* KGID bonds: up to KG_MAX of them (bond 1 is 'kgid', bond 2 'kgid2', ...). R.kgidN says how many the person has; more are shown when a month or a standing amount holds them. */
  const KG_MAX = 10;
  const KGK = Array.from({ length: KG_MAX }, (_, i) => i ? 'kgid' + (i + 1) : 'kgid');
  const DEDS = ['nps', 'gpf', 'gis'].concat(KGK, ['pt', 'tds', 'lic', 'medd', 'fa', 'kgidl', 'srd', 'sln', 'oth']);
  const sumList = l => (l || []).reduce((a, r) => a + num(r.a), 0);
  /* the total of all KGID bonds of a month's deductions */
  const kgidSum = d => KGK.reduce((a, k) => a + num((d || {})[k]), 0);
  /* how many KGID bonds to show: the number set in the rules (3 to start with), and more when a month's amount or a standing amount sits in a later bond */
  function kgidCount(R, d) {
    let n = Math.max(1, Math.min(KG_MAX, Math.round(num(R && R.kgidN)) || 3));
    KGK.forEach((k, i) => { if (i + 1 > n && (num((d || {})[k]) > 0 || num(R && R.std && R.std[k]) > 0)) n = i + 1; });
    return n;
  }

  /* ---------- tax treatment of extra receipts ---------- */
  /* full = fully taxable, part = partly exempt (the exempt amount is typed), exempt = fully exempt, na = not part of income.
     Leave encashment while in service and DA arrears are fully taxable in the year they are received. */
  const TT = ['full', 'part', 'exempt', 'na'];
  function taxPart(amount, t, x) {
    const a = num(amount); t = TT.indexOf(t) >= 0 ? t : 'full';
    if (t === 'full') return { t, taxable: a, exempt: 0 };
    if (t === 'part') { const e = Math.min(Math.max(num(x), 0), Math.max(a, 0)); return { t, taxable: r2(a - e), exempt: e }; }
    return { t, taxable: 0, exempt: a };
  }
  /* Every extra receipt and recovery of a month as one list (rc rows are deductions: not income, so no treatment). */
  function extraRows(m) {
    const out = [];
    if (!m || m.mode !== 'parts') return out;
    const a = num((m.e || {}).arr);
    if (a) out.push(Object.assign({ src: 'arr', i: 0, a, lid: '' }, taxPart(a, m.arrT, m.arrX), { x: num(m.arrX) }));
    (m.ex || []).forEach((r, i) => { if (num(r.a)) out.push(Object.assign({ src: 'ex', i, a: num(r.a), n: r.n, lid: r.lid || '' }, taxPart(r.a, r.tt, r.xa), { x: num(r.xa) })); });
    (m.rc || []).forEach((r, i) => { if (num(r.a)) out.push({ src: 'rc', i, a: -num(r.a), n: r.n, lid: '', t: 'na', taxable: 0, exempt: 0, x: 0 }); });
    return out;
  }

  function monthTotals(m) {
    if (!m) return null;
    if (m.mode === 'gn') {
      const gross = num(m.gross), net = num(m.net);
      return {
        mode: 'gn', gross, extra: 0, earn: gross, rec: 0, ded: Math.max(0, r2(gross - net)), net,
        basic: num(m.basic), da: num(m.da), hra: num(m.hra), arr: 0, bda: num(m.bda) || (num(m.basic) + num(m.da)),
        nps: num(m.nps), gpf: num(m.gpf), pt: num(m.pt), tds: num(m.tds), enps: num(m.enps),
        dedHeads: Math.max(0, r2(gross - net)), bank: num(m.bank), exempt: 0
      };
    }
    const e = m.e || {}, d = m.d || {};
    const earn = EARN.reduce((a, k) => a + num(e[k]), 0);
    const extra = sumList(m.ex);
    const dedHeads = DEDS.reduce((a, k) => a + num(d[k]), 0);
    const rec = sumList(m.rc);
    const gross = r2(earn + extra), ded = r2(dedHeads + rec);
    return {
      mode: 'parts', gross, extra, earn, rec, ded, net: r2(gross - ded),
      basic: num(e.basic), da: num(e.da), hra: num(e.hra), arr: num(e.arr), bda: num(e.basic) + num(e.da),
      nps: num(d.nps), gpf: num(d.gpf), pt: num(d.pt), tds: num(d.tds), enps: num(m.enps),
      dedHeads, bank: num(m.bank), exempt: r2(extraRows(m).filter(x => x.src !== 'rc').reduce((t, x) => t + x.exempt, 0))
    };
  }

  const SUM_KEYS = ['gross', 'extra', 'earn', 'rec', 'ded', 'net', 'basic', 'da', 'hra', 'arr', 'bda', 'nps', 'gpf', 'pt', 'tds', 'enps', 'dedHeads', 'exempt'];
  const zero = () => SUM_KEYS.reduce((o, k) => (o[k] = 0, o), {});

  /* A financial year: sum of entered months; with `estimate`, months not yet
     entered repeat the latest entered month (without arrears and extras). */
  /* The months without an entry that may be shown as an estimate (like the last entered month). Never a month before the joining month. In a financial year that is
     already over, only a month skipped between the first and the last entered month: the months before the first entry or after the last one are not known, not estimated. */
  function estKeys(months, fy, dojMk) {
    const keys = fyMonths(fy), ent = keys.filter(k => months[k]), out = new Set();
    if (!ent.length) return out;
    const first = ent[0], last = ent[ent.length - 1], past = +fy < fyStart(todayISO());
    keys.forEach(k => {
      if (months[k]) return;
      if (/^\d{4}-\d{2}$/.test(dojMk || '') && k < dojMk) return;
      if (past && (k < first || k > last)) return;
      out.add(k);
    });
    return out;
  }
  function yearTotals(months, fy, estimate, dojMk) {
    const keys = fyMonths(fy), acc = zero(), rows = [];
    let n = 0, last = null;
    keys.forEach(k => {
      const t = monthTotals(months[k]);
      rows.push([k, t]);
      if (t) { n++; last = t; SUM_KEYS.forEach(s => acc[s] += t[s]); }
    });
    let proj = 0;
    if (estimate && last && n < 12) {
      const ek = dojMk !== undefined ? estKeys(months, fy, dojMk) : null;
      keys.forEach(k => {
        if (months[k] || (ek && !ek.has(k))) return;
        proj++;
        const p = Object.assign({}, last);
        p.gross = last.gross - last.arr - last.extra; p.extra = 0; p.arr = 0; p.exempt = 0; p.earn = p.gross;
        p.ded = last.dedHeads + last.rec; p.net = p.gross - p.ded;
        SUM_KEYS.forEach(s => acc[s] += p[s]);
      });
    }
    SUM_KEYS.forEach(s => acc[s] = r2(acc[s]));
    return { acc, entered: n, projected: proj, rows };
  }

  /* ---------- income tax ---------- */
  const DEFAULT_TAX = {
    year: '2026-27',
    newSlabs: [[400000, 0], [800000, .05], [1200000, .10], [1600000, .15], [2000000, .20], [2400000, .25], [Infinity, .30]],
    oldSlabs: [[250000, 0], [500000, .05], [1000000, .20], [Infinity, .30]],
    stdNew: 75000, stdOld: 50000,
    rebateNew: { upto: 1200000, max: 60000 }, rebateOld: { upto: 500000, max: 12500 },
    cess: 0.04,
    cap80C: 150000, cap80CCD1B: 50000, cap80TTA: 10000, capHomeLoanInt: 200000,
    cap80Dself: 25000, cap80Dpar: 25000, cap80DparSenior: 50000,
    npsEmployeePct: 0.10, npsEmployerPct: 0.14
  };

  function slabTax(inc, slabs) {
    let tax = 0, prev = 0;
    for (const [lim, rate] of slabs) {
      if (inc > prev) tax += (Math.min(inc, lim) - prev) * rate;
      prev = lim;
      if (inc <= lim) break;
    }
    return tax;
  }
  const round10 = x => Math.round(x / 10) * 10;
  const floor10 = x => Math.floor(x / 10) * 10;

  const C80C_HEADS = ['lic', 'ppf', 'nsc', 'elss', 'hlp', 'ssy', 'fd5', 'oth80c'];

  /* Assemble annual inputs for one financial year from the saved records. */
  function taxInputs(S, fy, estimate) {
    const yt = yearTotals(S.months || {}, fy, estimate, String((S.profile || {}).doj || '').slice(0, 7));
    const a = yt.acc, fyKey = String(fy);
    const inp = (S.fyInputs && S.fyInputs[fyKey]) || {};
    const items = (S.savings || []).filter(x => +x.fy === +fy);
    const bySec = {};
    items.forEach(x => { bySec[x.head] = (bySec[x.head] || 0) + num(x.amt); });
    const tuition = (S.fees || []).filter(x => +x.fy === +fy && x.type === 'tuition').reduce((s, x) => s + num(x.amt), 0);
    const children = new Set((S.fees || []).filter(x => +x.fy === +fy && x.type === 'tuition').map(x => (x.child || '').trim().toLowerCase()).filter(Boolean));
    const c80c_items = C80C_HEADS.reduce((s, h) => s + (bySec[h] || 0), 0);
    return {
      fy, entered: yt.entered, projected: yt.projected,
      gross: a.gross, exemptExtras: a.exempt, bda: a.bda, hraRecv: a.hra, pt: a.pt, tds: a.tds,
      npsEmp: a.nps, gpf: a.gpf, enps: a.enps,
      c80cItems: c80c_items, tuition, tuitionChildren: children.size,
      nps1b: bySec.nps1b || 0, d80self: bySec.d80self || 0, d80par: bySec.d80par || 0,
      d80e: bySec.d80e || 0, d80g: bySec.d80g || 0,
      hlInt: Math.max(num(inp.hlInt), bySec.hlint || 0),
      rentPa: num(inp.rentPm) * 12, metro: !!inp.metro, parSenior: !!inp.parSenior,
      otherInc: num(inp.otherInc), savInt: num(inp.savInt), relief89: num(inp.relief89)
    };
  }

  function computeTax(i, regime, cfg) {
    cfg = cfg || DEFAULT_TAX;
    const isNew = regime === 'new';
    const r = { regime, rows: {} };
    // Employer NPS is part of salary for tax, then deducted under 80CCD(2).
    r.gross = r2(i.gross + i.enps);
    r.hraExempt = 0;
    if (!isNew && i.rentPa > 0 && i.hraRecv > 0) {
      r.hraExempt = Math.max(0, Math.min(i.hraRecv, i.rentPa - 0.10 * i.bda, (i.metro ? 0.5 : 0.4) * i.bda));
    }
    r.extraExempt = Math.min(Math.max(0, num(i.exemptExtras)), r.gross);
    r.afterExempt = Math.max(0, r.gross - r.hraExempt - r.extraExempt);
    r.std = Math.min(isNew ? cfg.stdNew : cfg.stdOld, r.afterExempt);
    r.pt = isNew ? 0 : Math.min(i.pt, Math.max(0, r.afterExempt - r.std));
    r.salaryIncome = Math.max(0, r.afterExempt - r.std - r.pt);
    r.otherInc = i.otherInc + i.savInt;
    r.hpLoss = isNew ? 0 : Math.min(i.hlInt, cfg.capHomeLoanInt);
    r.gti = Math.max(0, r.salaryIncome + r.otherInc - r.hpLoss);

    // Chapter VI-A
    const d = { c80c: 0, nps1b: 0, d80d: 0, d80e: 0, d80g: 0, tta: 0, nps2: 0 };
    d.nps2 = r2(Math.min(i.enps, cfg.npsEmployerPct * i.bda));
    if (!isNew) {
      const npsEmpAllowed = r2(Math.min(i.npsEmp, cfg.npsEmployeePct * i.bda));
      d.c80cRaw = npsEmpAllowed + i.gpf + i.c80cItems + i.tuition;
      d.c80c = Math.min(cfg.cap80C, d.c80cRaw);
      d.nps1b = Math.min(cfg.cap80CCD1B, i.nps1b);
      d.d80d = Math.min(cfg.cap80Dself, i.d80self) + Math.min(i.parSenior ? cfg.cap80DparSenior : cfg.cap80Dpar, i.d80par);
      d.d80e = i.d80e; d.d80g = i.d80g;
      d.tta = Math.min(cfg.cap80TTA, i.savInt);
    }
    r.ded = d;
    r.dedTotal = Math.min(r.gti, d.c80c + d.nps1b + d.d80d + d.d80e + d.d80g + d.tta + d.nps2);
    r.taxable = floor10(Math.max(0, r.gti - r.dedTotal));

    r.slabTax = slabTax(r.taxable, isNew ? cfg.newSlabs : cfg.oldSlabs);
    const reb = isNew ? cfg.rebateNew : cfg.rebateOld;
    r.rebate = 0; r.marginal = 0;
    if (r.taxable <= reb.upto) r.rebate = Math.min(r.slabTax, reb.max);
    else if (isNew) {
      const excess = r.taxable - reb.upto;
      if (r.slabTax > excess) r.marginal = r.slabTax - excess;
    }
    r.afterRebate = r.slabTax - r.rebate - r.marginal;
    r.cess = r.afterRebate * cfg.cess;
    r.relief89 = Math.min(i.relief89, r.afterRebate + r.cess);
    r.total = Math.max(0, round10(r.afterRebate + r.cess - r.relief89));
    r.tds = i.tds;
    r.balance = r.total - i.tds;      // positive: still to pay, negative: refund
    r.nil = r.total === 0;
    return r;
  }

  /* ---------- leave ---------- */
  /* KCSR-based defaults. Every number is editable in the app (Rules screen). */
  /* Government advances: the order set of G.O. No. FD 48 AHB 94 dated 21-10-1994 (Finance Department, Karnataka).  Every number is a rule that can be
     edited in Rules, and a new order is added as a new set with its own date (the set in force on the sanction month is used).
     mult = months of pay (0.75 = 75 %), round = round the months-of-pay figure to this multiple, max = rupee ceiling, price = limited to the cost too,
     minSvc = years of service, minBasic / maxBasic = basic pay needed / must be below, prin / int = most months to recover the principal / the interest.
     slab types have a rate by the size of the sanctioned advance: up to b1 -> r1, up to b2 -> r2, above -> r3 (blank = the order states no rate);
     the others have one rate.  mode = whole (the band of the sanctioned amount gives the rate for all of it) or slab (each slice at its own rate). */
  const ADV_TYPES = ['hba', 'hrep', 'car', 'bike', 'moped', 'tri', 'cycle', 'comp', 'equip', 'fest', 'swh', 'scook', 'mrep'];
  const ADV_SET_1994 = {
    from: '1994-10-21', order: 'G.O. No. FD 48 AHB 94, 21-10-1994', cap: 40, mode: 'whole',
    t: {
      hba: { mult: 70, max: 300000, minSvc: 5, slab: 1, b1: 50000, b2: 100000, r1: '', r2: 12, r3: 15.5, prin: 180, int: 60 },
      hrep: { mult: 40, max: 120000, minSvc: 5, slab: 1, b1: 50000, b2: 100000, r1: '', r2: 12, r3: 15.5, prin: 36, int: 24 },
      car: { mult: 35, max: 120000, price: 1, minBasic: 3500, rate: 12.5, prin: 100, int: 20 },
      bike: { mult: 12, max: 20000, minBasic: 1800, rate: 11.5, prin: 60, int: 12 },
      moped: { mult: 8, max: 7500, minBasic: 1500, rate: 11.5, prin: 50, int: 10 },
      tri: { max: 30000, price: 1, rate: 12.5, prin: 100, int: 20 },
      cycle: { max: 1200, maxBasic: 1500, rate: 9, prin: 20, int: 10 },
      comp: { max: 50000, price: 1, minBasic: 3000, rate: 8.5, prin: 72, int: 28 },
      equip: { mult: 5, max: 6000, rate: 0, prin: 24, int: 0 },
      fest: { mult: 0.75, round: 10, max: 1000, rate: 0, prin: 10, int: 0 },
      swh: { mult: 8, max: 5000, price: 1, minSvc: 5, rate: 12.5, prin: 50, int: 8 },
      scook: { max: 300, price: 1, minSvc: 5, rate: 12.5, prin: 10, int: 1 },
      mrep: { max: 5000, rate: 12.5, prin: 50, int: 10 }
    }
  };
  /* Retirement benefits under the Karnataka Civil Services Rules (Accountant General (A&E) Karnataka, pension pages): pension = emoluments/2 x QS/66
     (QS = completed six-monthly periods, at most 66), DCRG = emoluments/4 x QS (at most 16.5 times, rupee ceiling of those who retire on or after 1-4-2018),
     at most a third of the pension may be commuted, the value is the commuted pension x 12 x the years' purchase for the age on the next birthday,
     and the commuted part is restored after 15 years.  Emoluments = basic pay + special pay + personal pay on the last day of service (DA is not counted). */
  const RET_CF_AG = { 40: 15.87, 41: 15.64, 42: 15.40, 43: 15.15, 44: 14.90, 45: 14.64, 46: 14.37, 47: 14.10, 48: 13.82, 49: 13.54, 50: 13.25, 51: 12.95, 52: 12.66, 53: 12.35, 54: 12.05, 55: 11.73, 56: 11.42, 57: 11.10, 58: 10.78, 59: 10.46, 60: 10.13, 61: 9.81 };
  /* The AG Karnataka page gives ages 40 to 61 only; the ages 17-39 and 62-85 follow the full rule 377 schedule as shown on kgepseva.com (not on the AG page, so keep them editable and check them against the rule) */
  const RET_CF_LOW = { 17: 19.28, 18: 19.20, 19: 19.11, 20: 19.01, 21: 18.91, 22: 18.81, 23: 18.70, 24: 18.59, 25: 18.47, 26: 18.34, 27: 18.21, 28: 18.07, 29: 17.93, 30: 17.78, 31: 17.62, 32: 17.46, 33: 17.29, 34: 17.11, 35: 16.92, 36: 16.72, 37: 16.52, 38: 16.31, 39: 16.09 };
  const RET_CF_HIGH = { 62: 9.48, 63: 9.15, 64: 8.82, 65: 8.50, 66: 8.17, 67: 7.85, 68: 7.53, 69: 7.22, 70: 6.91, 71: 6.60, 72: 6.30, 73: 6.01, 74: 5.72, 75: 5.44, 76: 5.17, 77: 4.90, 78: 4.65, 79: 4.40, 80: 4.17, 81: 3.94, 82: 3.72, 83: 3.52, 84: 3.32, 85: 3.13 };
  const RET_CF = Object.assign({}, RET_CF_LOW, RET_CF_AG, RET_CF_HIGH);
  /* family pension (KGS Family Pension Rules 2002, rule 4 / KCSR 302): normal rate % of the last pay; enhanced rate (the lower of twice the normal pension and 50 %) for a number of years from the death or to an age, if the service was long enough.
     The AG Karnataka page says seven years or the day the employee would have reached 65; kgepseva.com shows 67, so the age is a rule to check. */
  const FP_BASE = { fpPct: 30, fpEnhPct: 50, fpEnhYears: 7, fpEnhAge: 65, fpEnhSvc: 7 };
  /* death gratuity (KCSR rule 292): times of emoluments by length of qualifying service, then half of the emoluments for each completed six months from 20 years, at most 33 times; the rupee ceiling is the same as for the retirement gratuity until an order says otherwise */
  const RET_BASE = { penPct: 50, fullQs: 66, minSvc: 10, commPct: 33.3333, restore: 15, gratFactor: 0.25, gratMax: 16.5, gratQs: 66, gratCap: 2000000, dg1: 2, dg2: 6, dg3: 12, dgFactor: 0.5, dgMax: 33, dgCap: 2000000, cf: RET_CF };
  /* the order sets are dated by the day the order takes effect; the one in force on the retirement day is used */
  const RET_SET_2018 = Object.assign({ from: '2018-04-01', order: 'KCSR pension rules, as on the Accountant General (A&E) Karnataka pension pages (min. pension 8,500, max. 75,300 w.e.f. 1-4-2018)', minPen: 8500, maxPen: 75300, fpMin: 8500, fpMax: 45180 }, RET_BASE, FP_BASE);
  /* G.O. FD 2 SRS 2019 dated 11-1-2019 (clarified 4-5-2019): the maximum qualifying service for FULL pension is 30 years (60 six-monthly periods) instead of 33 years; the gratuity still counts up to 33 years (16.5 times, ceiling 20 lakh) */
  const RET_SET_2019 = Object.assign({}, RET_BASE, { from: '2019-01-01', order: 'G.O. FD 2 SRS 2019 dated 11-01-2019 (clarified 04-05-2019): full pension at 30 years (60 half-years); gratuity still up to 33 years. Check the date it takes effect in the order.', minPen: 8500, maxPen: 75300, fullQs: 60, fpMin: 8500, fpMax: 45180 }, FP_BASE);
  const RET_SET_2024 = Object.assign({}, RET_BASE, { from: '2024-08-01', order: 'G.O. FD-PEN/262/2024 dated 28-08-2024, 7th State Pay Commission (min. pension 13,500, max. 1,20,600 w.e.f. 1-8-2024); full pension at 30 years as per G.O. FD 2 SRS 2019', minPen: 13500, maxPen: 120600, fullQs: 60, fpMin: 13500, fpMax: '' }, FP_BASE);
  /* NPS staff and the retirement gratuity (DCRG): a rule dated by the day the employee was recruited.  `dcrg` is '1' (admissible) or '0'.
     G.O. FD 34 PEN 2018 dt 23-06-2018 gave NPS staff retirement gratuity, death gratuity and family pension; G.O. FD 149 PEN 2022 dt 19-10-2022 extended them to everyone
     recruited on or after 1-4-2006, w.e.f. 1-4-2006 (the order does not give the gratuity formula, so the KCSR one in the retirement sets is used). */
  const NPS_BEN_2006 = { from: '2006-04-01', dcrg: '1', order: 'G.O. FD 34 PEN 2018 dt 23-06-2018, extended to those recruited on/after 1-4-2006 w.e.f. 1-4-2006 by G.O. FD 149 PEN 2022 dt 19-10-2022' };
  /* KGID bonus: a simple (not compounding) reversionary bonus, declared after each two-yearly valuation as rupees for every Rs 1,000 of the sum assured for a year.
     One row per order: it covers the valuation period `from` .. `to`; a new order is added as a new row and the old rows are left as they are.  Policies that end
     (maturity, death, surrender) before the next order get the same rate as an interim bonus, so the days after the last valuation are paid at the last rate. */
  const KGID_BONUS = [
    { from: '2012-04-01', to: '2014-03-31', rate: 90, order: 'G.O. ಆಇ 45 ಕವಿಇ 2017 dt 23-12-2017 (valuation 2012-14)' },
    { from: '2014-04-01', to: '2016-03-31', rate: 85, order: 'G.O. ಆಇ 45 ಕವಿಇ 2019 dt 01-07-2020 (valuation 2014-16)' },
    { from: '2016-04-01', to: '2018-03-31', rate: 85, order: 'G.O. ಆಇ 49 ಕವಿಇ 2021 dt 17-09-2022 (valuation 2016-18)' },
    { from: '2018-04-01', to: '2020-03-31', rate: 80, order: 'G.O. ಆಇ 09 ಕವಿಇ 2024 dt 11-07-2024 (valuation 2018-20)' },
    { from: '2020-04-01', to: '2022-03-31', rate: 80, order: 'G.O. ಆಇ 79 ಕವಿಇ 2025 dt 17-09-2025 (valuation 2020-22)' }
  ];
  /* Pay scales for the reference list. The 6th State Pay Commission scales (2018) are from G.O. FD 06 SRP 2018 dated 1-3-2018 (the standard scales 1 to 5).
     The 2024 (7th State Pay Commission) minimum and maximum are left empty to be filled from G.O. FD 21 SRP 2024 dated 23-8-2024; no figure of it is assumed here. */
  const PAY_MASTER = '27000-650-29600-725-32500-800-35700-900-39300-1000-43300-1125-47800-1250-52800-1375-58300-1500-64300-1650-74200-1900-85600-2300-99400-2700-115600-3100-134200-3500-155200-4000-179200-4500-206200-5000-241200';
  /* the 25 pay scales: 2018 (6th commission) and the revised 2024 (7th commission) scale of each, from G.O. FD 21 SRP 2024 dated 23-08-2024, para 1.1 */
  const PAY_SCALES = [
    { grp: '', name: 'Scale 1', lo6: 17000, hi6: 28950, lo7: 27000, hi7: 46675, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 2', lo6: 18600, hi6: 32600, lo7: 29600, hi7: 52800, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 3', lo6: 19950, hi6: 37900, lo7: 31775, hi7: 61300, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 4', lo6: 21400, hi6: 42000, lo7: 34100, hi7: 67600, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 5', lo6: 23500, hi6: 47650, lo7: 37500, hi7: 76100, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 6', lo6: 25800, hi6: 51400, lo7: 41300, hi7: 81800, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 7', lo6: 27650, hi6: 52650, lo7: 44425, hi7: 83700, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 8', lo6: 30350, hi6: 58250, lo7: 49050, hi7: 92500, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 9', lo6: 33450, hi6: 62600, lo7: 54175, hi7: 99400, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 10', lo6: 36000, hi6: 67550, lo7: 58300, hi7: 107500, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 11', lo6: 37900, hi6: 70850, lo7: 61300, hi7: 112900, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 12', lo6: 40900, hi6: 78200, lo7: 65950, hi7: 124900, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 13', lo6: 43100, hi6: 83900, lo7: 69250, hi7: 134200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 14', lo6: 45300, hi6: 88300, lo7: 72550, hi7: 141200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 15', lo6: 48900, hi6: 92700, lo7: 78000, hi7: 148200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 16', lo6: 52650, hi6: 97100, lo7: 83700, hi7: 155200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 17', lo6: 56800, hi6: 99600, lo7: 90200, hi7: 159200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 18', lo6: 61150, hi6: 102100, lo7: 97100, hi7: 163200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 19', lo6: 67550, hi6: 104600, lo7: 107500, hi7: 167200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 20', lo6: 70850, hi6: 107100, lo7: 112900, hi7: 171200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 21', lo6: 74400, hi6: 109600, lo7: 118700, hi7: 175200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 22', lo6: 82000, hi6: 117700, lo7: 131100, hi7: 188200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 23', lo6: 90500, hi6: 123300, lo7: 144700, hi7: 197200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 24', lo6: 97100, hi6: 141300, lo7: 155200, hi7: 226200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' },
    { grp: '', name: 'Scale 25', lo6: 104600, hi6: 150600, lo7: 167200, hi7: 241200, order: 'G.O. FD 06 SRP 2018; G.O. FD 21 SRP 2024 dated 23-08-2024 (para 1.1)' }
  ];
  /* Fitment orders (pay revision).  One set = the rule of one order: the DA % that is merged into the basic, the fitment % (of the basic, or of basic + merged DA),
     and the master scale whose stage the result is rounded up to.  `scales` keeps, for every pay scale, the old minimum / maximum and the new minimum / maximum.
     The 2024 set is G.O. FD 21 SRP 2024 (23-08-2024) para 3.1: basic x (1 + 31% + 27.50%) = basic x 1.585, then the stage of the revised scale that is equal or above. */
  const FIT_2024 = {
    from: '2022-07-01', no: 'ಆಇ 21 ಎಸ್‌ಆರ್‌ಪಿ 2024', date: '2024-08-23', da: 31, fit: 27.5, onDa: '0', master: PAY_MASTER, step: '', file: null,
    scales: PAY_SCALES.map(x => ({ name: x.name, olo: x.lo6, ohi: x.hi6, nlo: x.lo7, nhi: x.hi7 }))
  };
  /* GPF figures.  Source of each: the Karnataka General Provident Funds Rules, 2016 (Notification FD 29 MuBhaNi 2012, 25-03-2017), rule number in the comment;
     "AG page" = stated on the Accountant General (A&E) Karnataka web pages but not legible in the notified text; 0 = switched off.  All are editable. */
  const GPF_RULES = {
    v: 2,
    minPct: 4,            /* Rule 12(1): least monthly subscription = 4% of the mean of the time scale of pay of the post (whole rupees: 12(5)) */
    stopMonths: 6,        /* Rule 11(7) and 12(9)(i): the subscription stops six months before the retirement */
    advMonths: 6,         /* Rule 16(d): six months' pay (AG page; the words before "pay" are not legible in the PDF copy of the notified text) */
    advPct: 80,           /* Rule 16(d): at most 80% of the balance at credit (read in the notified text) */
    advGap: 12,           /* Rule 16(d): not before twelve months after the final repayment of the earlier advances, except for special reasons recorded in writing (16(c)) */
    advSecondPct: 0, advOrdMax: 0,   /* AG page practice (second advance + balance within half the balance; two advances for ordinary reasons): NOT in the notified text, so 0 = not applied */
    instMin: 12, instMax: 40,        /* Rule 18(1): equal monthly instalments of whole rupees, not less than 12 unless the subscriber elects, not more than 40 */
    noRecMonths: 6,       /* Rule 18(5): no recovery in the six months immediately before retirement */
    noAdvMonths: 6,       /* Rule 12(9)(iii): no temporary advance in the last six months of service */
    finalMonths: 2,       /* Rule 12(9)(ii): final withdrawal application sent two months before the retirement */
    legalMonths: 3, legalPct: 50,    /* Rule 17(1): legal-expenses advance: three months' pay, and in no case more than half the amount at credit */
    depNext: 1,           /* Rule 15(3), 2nd proviso: pay drawn on the last working day of the month: the subscription is deemed deposited on the 1st of the NEXT month (1 = applied) */
    pfwYears: 20, pfwBefore: 10,     /* Rule 26(2): not earlier than ten years before superannuation, or after twenty years of total service, whichever is earlier */
    pfwPct: 90,           /* Rules 27(1)(b), 28(2), 29(1)(b), 30(2), 33(2), 34(2): up to 90% of the balance */
    pfwWithin: 12,        /* Rule 33(1): the 90% withdrawal for any purpose is applied for within twelve months before retirement */
    pfwGovPct: 75,        /* Rule 32: Government may sanction up to three-fourths of the balance */
    siteMonths: 12,       /* Rule 28(6): for building on a purchased site: 90% of the balance, or twelve months' pay, or the cost, the least */
    eduGap: 6, eduYr: 2,  /* Rule 29(1)(c): education withdrawal once in six months and not more than twice in a financial year */
    marBefore: 3,         /* Rule 30(5): not earlier than three months before the month of the marriage */
    carPay: 38100, mcPay: 19500, mopedPay: 600,   /* Rule 31(1): least basic pay for a car, a motor cycle or scooter, a moped */
    carMax: 300000, mcMax: 50000, carYears: 15,   /* Rule 31(2), (7): ceilings, and fifteen years of service, once only */
    refundPct: 5,         /* Rules 27(1)(b), 28(3), 29(1)(f): excess withdrawal refunded with interest at 5% a year */
    overPct: 2.5,         /* Rule 15(7): an overdrawn amount is repaid with interest 2.5% above the normal rate */
    taxLimit: 500000,     /* a year's subscription above this: the interest on the excess is taxed (Finance Dept order FD08MUB2023, 27-05-2024, as told on the AG page) */
    rates: { '2023': 7.1, '2024': 7.1, '2025': 7.1, '2026': 7.1 },   /* per cent a year by the year the financial year starts (2026 = 2026-27); Rule 15(1): Government fixes the rate (orders in GPF_ORDERS) */
    rq: {}                /* quarter rates where a year's rate changed: key '2026q2' = Jul-Sep 2026; empty = the year's rate is used for every quarter */
  };
  const DEFAULT_RULES = {
    v: 5,
    cl: 15, rh: 2, elCredit: 15, elMax: 300, elEncMaxYr: 15, retAge: 60,
    hplCredit: 10, lndMax: 360,
    mlDays: 180, mcDays: 42, adDaysF: 180, adDaysM: 15, plDays: 15, smDays: 180,
    mensMonth: 1, mensYear: 12, mensAgeMin: 18, mensAgeMax: 52,
    /* leave day count: which days can be left out of a spell of leave (Sundays, Saturdays that are off, holidays);
       lvSat is none | 24 (2nd and 4th) | all.  yr holds year-wise overrides of the numeric leave rules above. */
    lvSun: true, lvSat: '24', lvExclDef: false, yr: {},
    kgidN: 3,
    /* Orders are never edited over: a new order is added with its own date.  satRules holds the later changes of the Saturday rule
       ([{from:'YYYY-MM-DD', v:'none|24|all'}]); lvSat is the rule before the first of them.  dayOrders keeps the reference of the
       holiday / working-day order of each year ({2027:{no:'', dt:'YYYY-MM-DD'}}). */
    satRules: [], dayOrders: {},
    /* Working days that would otherwise be off: Lok Adalat Saturdays and the Saturdays the High Court calendar declares as working days for the
       district judiciary. These are the National Lok Adalat days of 2026 in Karnataka that fall on a 2nd Saturday; edit the list in the Rules. */
    workDays: [{ d: '2026-03-14', n: 'National Lok Adalat' }, { d: '2026-07-11', n: 'National Lok Adalat' }, { d: '2026-12-12', n: 'National Lok Adalat' }],
    /* Court calendar (High Court of Karnataka): restricted holidays (rhList, [{d,n}]) and court vacations (vac, [{k:'summer'|'dasara'|'winter', n, from, to}]).
       vacOff: on a vacation day with no attendance and no leave the attendance report says 'vacation' and not 'absent'. Both lists are loaded from the calendar
       of the year (HC_CAL) and can be edited; nothing is hard-coded in the calculations. */
    rhList: [], vac: [], vacOff: true,
    /* pay rules: professional tax (Karnataka), GIS default; 0 means "do not auto-fill" */
    ptMin: 25000, ptAmt: 200, ptFeb: 300, gis: 0,
    /* special pay (Rs a month; stenographers get 300) and the standing monthly amounts that fill an empty month: 0 or blank means do not fill */
    spl: 300, std: { kgid: '', kgid2: '', kgid3: '', lic: '', srd: '', medd: '' },
    /* Medical: Karnataka Arogya Sanjeevini Scheme (KASS). Opted out = the medical allowance (fma, Rs a month) is paid; opted in (from kassFrom) = no
       medical allowance and the KASS contribution of the group (kassRates) is deducted. Order of 19-12-2026: only opting in is open, and it cannot be undone. */
    kass: 'out', kassFrom: '2025-10-01', kassGrp: 'C', kassRates: { A: 1000, B: 500, C: 350, D: 250 }, fma: '',
    /* Additional increment for the ministerial posts of the subordinate courts (First National Judicial Pay Commission), G.O. No. LAW 128 LAC 2005
       dated 29-10-2010: n increments are added to the basic of a new entrant (and at stagnation); n = 0 switches it off. */
    addInc: { n: 1, from: '2003-04-01', order: 'G.O. No. LAW 128 LAC 2005, 29-10-2010' },
    /* Government advances (HBA, vehicle, computer, festival ...): order sets by date, see ADV_SET_1994 */
    adv: [ADV_SET_1994],
    ret: [RET_SET_2018, RET_SET_2019, RET_SET_2024],
    npsBen: [NPS_BEN_2006],
    kgidBonus: KGID_BONUS,
    payScales: PAY_SCALES,
    /* the master scale of the 2024 order (para 1.3): every revised scale is a part of it; used to list the stages of a scale */
    payMaster: PAY_MASTER,
    /* fixation into the revised scale (para 3.1): DA merged into the basic, and the fitment benefit on the basic of 1-7-2022 */
    fit: [FIT_2024], payFixOn: '0',
    /* GPF (Karnataka): subscription, temporary advance, part-final withdrawal and the yearly interest. Figures are from the AG Karnataka website pages on the KGPF Rules, 2016
       (read in Dec 2026); the Rules and the Finance Department orders themselves were not read, so every figure stays editable. */
    gpfr: GPF_RULES,
    payFixDa: 31, payFixFit: 27.5, payFixOrder: 'G.O. FD 21 SRP 2024 dated 23-08-2024, para 3.1 (basic + DA 31% + fitment 27.50% of basic = basic x 1.585, then the next higher stage)',
    retA: { gpfRate: 7.1, inc: 3 },
    /* attendance: the lunch break that is not counted as work (every working day, fixed) */
    lunchFrom: '14:00', lunchTo: '14:45',
    /* the day the attendance log begins and the day the leave accounts begin (blank = no limit) */
    attFrom: '', leaveFrom: '',
    /* NPS contribution rates in % of (Basic + DA) */
    npsEmp: 10, npsEr: 14,
    /* DA: each row is the INCREASE (in % of basic) that the government announced, effective from a date.
       The DA in force is daBase plus all the increases up to that date, so a new order adds to the old DA. */
    daBase: 8.5,
    da: [
      { from: '2024-07-01', inc: 2.25 }, { from: '2025-01-01', inc: 1.5 }, { from: '2025-07-01', inc: 2 },
      { from: '2026-01-01', inc: 1.5 }, { from: '2026-07-01', inc: 2.25 }
    ],
    /* HRA % of basic by class of place (A, B, C) and CCA rupees by zone and group (a1 BBMP A&B, a2 BBMP C&D,
       b1 other city corporations A&B, b2 other city corporations C&D); the latest row on or before the month applies */
    hra: [{ from: '2024-08-01', A: 20, B: 15, C: 7.5 }],
    cca: [{ from: '2024-08-01', a1: 900, a2: 750, b1: 700, b2: 600 }]
  };
  /* who: A everyone, F women, M men. pay: full | half | none | '' (not stated) */
  const LEAVE_TYPES = [
    { c: 'CL', who: 'A', pay: 'full' }, { c: 'RH', who: 'A', pay: 'full' },
    { c: 'EL', who: 'A', pay: 'full' }, { c: 'ELENC', who: 'A', pay: '' },
    { c: 'HPL', who: 'A', pay: 'half' }, { c: 'COM', who: 'A', pay: 'full' },
    { c: 'LND', who: 'A', pay: 'half' }, { c: 'EOL', who: 'A', pay: 'none' },
    { c: 'SCL', who: 'A', pay: 'full' },
    { c: 'MENS', who: 'F', pay: 'full' }, { c: 'ML', who: 'F', pay: 'full' }, { c: 'MC', who: 'F', pay: 'full' },
    { c: 'AD', who: 'A', pay: '' },
    { c: 'PL', who: 'M', pay: 'full' }, { c: 'SM', who: 'M', pay: '' },
    { c: 'VAC', who: 'A', pay: 'full' },
    { c: 'OTH', who: 'A', pay: '' }
  ];
  const typeFor = gender => LEAVE_TYPES.filter(t => t.who === 'A' || t.who === gender);
  /* Defaults are copied, never shared, so editing a table in the app cannot change the defaults. */
  const mergeRules = r => {
    const out = Object.assign(JSON.parse(JSON.stringify(DEFAULT_RULES)), r || {});
    /* the GPF figures are one block: a figure that is edited must not wipe the others */
    const g = r && r.gpfr && typeof r.gpfr === 'object' ? Object.assign({}, r.gpfr) : null;
    /* figures saved before the rule text was read (version 1): three of them had the wrong default, so the correct default replaces them */
    if (g && num(g.v) < 2) ['noRecMonths', 'advSecondPct', 'advOrdMax'].forEach(k => delete g[k]);
    out.gpfr = Object.assign(JSON.parse(JSON.stringify(GPF_RULES)), g || {});
    out.gpfr.v = GPF_RULES.v;
    out.gpfr.rates = Object.assign({}, GPF_RULES.rates, g && g.rates ? g.rates : {});
    out.gpfr.rq = Object.assign({}, GPF_RULES.rq, g && g.rq ? g.rq : {});
    return out;
  };
  const HRA_CLS = ['A', 'B', 'C'], CCA_KEYS = ['a1', 'a2', 'b1', 'b2'];
  /* Rules saved before version 4 stored DA as a total % and HRA as one %. Convert them without changing what they mean. */
  const OLD_DA = [['2024-07-01', 10.75], ['2025-01-01', 12.25], ['2025-07-01', 14.25], ['2026-01-01', 15.75], ['2026-07-01', 18]];
  function upgradeRules(r) {
    const x = Object.assign({}, r || {});
    if (Array.isArray(x.da) && x.da.some(q => q && 'pct' in q && !('inc' in q))) {
      const same = x.da.length === OLD_DA.length && x.da.every((q, i) => q.from === OLD_DA[i][0] && +q.pct === OLD_DA[i][1]);
      if (same) { delete x.da; delete x.daBase; }
      else {
        let prev = 0;
        x.da = x.da.filter(q => q && q.from).sort((a, b) => a.from < b.from ? -1 : 1).map(q => { const t = num(q.pct), inc = Math.round((t - prev) * 1e4) / 1e4; prev = t; return { from: q.from, inc }; });
        x.daBase = 0;
      }
    }
    if (Array.isArray(x.hra)) {
      if (!x.hra.length) delete x.hra;
      else x.hra = x.hra.map(q => ('pct' in q && !('A' in q)) ? { from: q.from, A: q.pct, B: q.pct, C: q.pct } : q);
    }
    if (Array.isArray(x.cca) && !x.cca.length) delete x.cca;
    /* retirement order sets saved before the 2019 order was added: add the 2019 set, and move the untouched 2024 default from 66 to 60 half years for full pension */
    if (Array.isArray(x.ret) && x.ret.length) {
      x.ret = x.ret.map(q => q && !('gratQs' in q) ? Object.assign({}, q, { gratQs: RET_BASE.gratQs }) : q);
      x.ret = x.ret.map(q => q && !('fpPct' in q) ? Object.assign({}, q, FP_BASE, String(q.from || '') >= '2024-08-01' ? { fpMin: 13500, fpMax: '' } : { fpMin: 8500, fpMax: 45180 }) : q);
      x.ret = x.ret.map(q => q && q.cf ? Object.assign({}, q, { cf: Object.assign({}, RET_CF, q.cf) }) : q);
      const OLD24 = 'G.O. FD-PEN/262/2024 dated 28-08-2024, 7th State Pay Commission (min. pension 13,500, max. 1,20,600 w.e.f. 1-8-2024)';
      x.ret = x.ret.map(q => q && q.from === '2024-08-01' && q.order === OLD24 && +q.fullQs === 66 ? Object.assign({}, q, { fullQs: RET_SET_2024.fullQs, order: RET_SET_2024.order }) : q);
      if (!x.ret.some(q => q && q.from === '2019-01-01')) x.ret = x.ret.concat([JSON.parse(JSON.stringify(RET_SET_2019))]).sort((a, b) => ((a && a.from) || '') < ((b && b.from) || '') ? -1 : 1);
    }
    /* pay scales saved before the 2024 amounts were known: fill the 7th-commission amounts of an untouched row, and add the scales that are not in the list */
    if (Array.isArray(x.payScales)) {
      const have = {};
      x.payScales = x.payScales.map(q => {
        if (!q) return q;
        const d = PAY_SCALES.find(z => z.name === String(q.name || '').trim());
        if (d) have[d.name] = true;
        return d && String(q.lo7 === undefined ? '' : q.lo7) === '' && String(q.hi7 === undefined ? '' : q.hi7) === '' && +q.lo6 === d.lo6 && +q.hi6 === d.hi6 ? Object.assign({}, q, { lo7: d.lo7, hi7: d.hi7, order: d.order }) : q;
      });
      x.payScales = x.payScales.concat(PAY_SCALES.filter(d => !have[d.name]).map(d => Object.assign({}, d)));
    }
    return x;
  }
  /* DA table with the total % in force from each row: daBase + every increase up to and including the row. */
  function daTable(rules) {
    const R = mergeRules(rules);
    let cum = num(R.daBase);
    return (R.da || []).filter(q => q && q.from).slice().sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0).map(q => {
      cum = Math.round((cum + num(q.inc)) * 1e4) / 1e4;
      return { from: q.from, inc: num(q.inc), pct: cum, reset: !!q.reset };
    });
  }
  /* The row of a dated table (HRA or CCA) that applies on `iso`: the latest one on or before it. */
  function rowOn(table, iso) {
    let best = null;
    (table || []).forEach(x => { if (x && x.from && x.from <= iso && (!best || x.from >= best.from)) best = x; });
    return best;
  }
  const hraRate = (R, cls, iso) => { const r = rowOn(R.hra, iso), v = r && r[cls]; return r && v !== '' && v != null && isFinite(+v) ? +v : null; };
  const ccaAmount = (R, key, iso) => { const r = rowOn(R.cca, iso), v = r && r[key]; return r && v !== '' && v != null && isFinite(+v) ? +v : null; };

  /* Leave status: only sanctioned leave (or leave with no status, from older saves) counts in balances. */
  const LV_ST = ['sanctioned', 'applied', 'rejected'];
  const lvCounts = l => !l || !l.st || l.st === 'sanctioned';
  /* Leave rules that can be set year by year */
  const LV_KEYS = ['cl', 'rh', 'elCredit', 'elMax', 'elEncMaxYr', 'hplCredit', 'lndMax', 'mlDays', 'mcDays', 'adDaysF', 'adDaysM', 'plDays', 'smDays', 'mensMonth', 'mensYear', 'mensAgeMin', 'mensAgeMax'];
  function ruleYear(rules, year) {
    const R = mergeRules(rules), o = R.yr && R.yr[year];
    if (!o) return R;
    const out = Object.assign({}, R);
    LV_KEYS.forEach(k => { if (o[k] !== '' && o[k] != null && isFinite(+o[k])) out[k] = +o[k]; });
    return out;
  }
  /* Is this date a day that can be left out of the day count (Sunday, a Saturday that is off, or a listed holiday)? */
  /* A date declared a working day (it wins over Sundays, off Saturdays and listed holidays). Rules that never stored the list use the starting list. */
  function workDayOf(iso, R) {
    const list = (R && R.workDays) || DEFAULT_RULES.workDays || [];
    for (const x of list) if (x && x.d === iso) return x;
    return null;
  }
  /* The Saturday rule in force on a date: the latest order (satRules) that has started, otherwise the base rule lvSat. */
  function satModeOn(iso, R) {
    let m = (R && R.lvSat) || '24', best = '';
    ((R && R.satRules) || []).forEach(x => { if (x && x.from && x.v && x.from <= iso && x.from >= best) { best = x.from; m = x.v; } });
    return m;
  }
  /* The court vacation that covers a date (summer, Dasara, winter), or null. */
  function vacOf(iso, R) {
    for (const v of (R && R.vac) || []) if (v && v.from && iso >= v.from && iso <= (v.to || v.from)) return v;
    return null;
  }
  /* What kind of day a date is for the court: sit (a sitting day), decl (a sitting day declared on a day that would be off), sun, sat (a Saturday that is off),
     hol (a holiday on a weekday or on a Saturday that is a working day), vac (a court vacation on a day that would be a sitting day).  Each date has one kind. */
  function dayKind(iso, R, hset) {
    const d = new Date(iso + 'T00:00:00Z'), w = d.getUTCDay();
    let k = 'sit';
    if (w === 0 && R.lvSun !== false) k = 'sun';
    else if (w === 6 && (satModeOn(iso, R) === 'all' || (satModeOn(iso, R) === '24' && [2, 4].includes(Math.ceil(d.getUTCDate() / 7))))) k = 'sat';
    else if (hset && hset.has(iso)) k = 'hol';
    else if (vacOf(iso, R)) k = 'vac';
    return workDayOf(iso, R) ? (k === 'sit' ? 'sit' : 'decl') : k;
  }
  /* A year of the court calendar: for every month the days that are sitting days and those that are not (and why). */
  function courtYear(y, rules, hols) {
    const R = mergeRules(rules), hset = new Set((hols || []).map(h => h && h.d).filter(Boolean));
    const months = [], tot = { days: 0, sit: 0, decl: 0, sun: 0, sat: 0, hol: 0, vac: 0 };
    for (let mo = 1; mo <= 12; mo++) {
      const n = lastDay(y, mo), m = { mo, days: n, sit: 0, decl: 0, sun: 0, sat: 0, hol: 0, vac: 0 };
      for (let d = 1; d <= n; d++) m[dayKind(y + '-' + pad(mo) + '-' + pad(d), R, hset)]++;
      m.sitting = m.sit + m.decl; m.non = n - m.sitting;
      Object.keys(tot).forEach(k => { tot[k] += m[k]; });
      months.push(m);
    }
    tot.sitting = tot.sit + tot.decl; tot.non = tot.days - tot.sitting;
    return { y, months, tot };
  }
  /* Fixed-date holidays (same day every year): Republic Day, Ambedkar Jayanthi, May Day, Independence Day, Gandhi Jayanthi, Kannada Rajyotsava, Christmas. */
  const HOL_FIXED_MD = ['01-26', '04-14', '05-01', '08-15', '10-02', '11-01', '12-25'];
  const holYear = h => h && h.d ? +h.d.slice(0, 4) : 0;
  /* Has the order of year y been entered?  Yes when a holiday of that year is listed or an order reference is written. */
  function dayOrderDone(y, hols, R) {
    if ((hols || []).some(h => holYear(h) === +y)) return true;
    const o = R && R.dayOrders && R.dayOrders[y];
    return !!(o && ((o.no || '').trim() || o.dt));
  }
  /* Years whose holiday / working-day order is still to be entered: this year, and from 1 November the next year. */
  function ordersDue(todayIso, hols, R) {
    const cy = +todayIso.slice(0, 4), out = [];
    if (!dayOrderDone(cy, hols, R)) out.push(cy);
    if (+todayIso.slice(5, 7) >= 11 && !dayOrderDone(cy + 1, hols, R)) out.push(cy + 1);
    return out;
  }
  /* The fixed-date holidays of year y-1 as a starting list for year y (only those not already listed). */
  function fixedHolidaysFor(y, hols) {
    const have = new Set((hols || []).map(h => h && h.d));
    return (hols || []).filter(h => h && h.d && holYear(h) === y - 1 && HOL_FIXED_MD.includes(h.d.slice(5)) && !have.has(y + h.d.slice(4)))
      .map(h => ({ d: y + h.d.slice(4), n: h.n }));
  }
  function isOffDay(iso, R, hset) {
    const d = new Date(iso + 'T00:00:00Z'), w = d.getUTCDay();
    if (workDayOf(iso, R)) return false;
    if (hset && hset.has(iso)) return true;
    if (w === 0) return R.lvSun !== false;
    if (w === 6) { const m = satModeOn(iso, R); if (m === 'all') return true; if (m === '24') { const n = Math.ceil(d.getUTCDate() / 7); return n === 2 || n === 4; } }
    return false;
  }
  /* Days of leave from..to; with excl the off days are not counted. */
  function leaveDays(from, to, rules, hols, excl) {
    to = to || from;
    if (!from || to < from) return 0;
    const R = mergeRules(rules), hset = new Set((hols || []).map(h => h && h.d).filter(Boolean));
    let n = 0, off = 0;
    for (let d = from, g = 0; d <= to && g < 800; g++) {
      if (excl && isOffDay(d, R, hset)) off++; else n++;
      const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); d = x.toISOString().slice(0, 10);
    }
    return n;
  }
  function offDaysIn(from, to, rules, hols) {
    return daysBetween(from, to || from) + 1 - leaveDays(from, to, rules, hols, true);
  }
  /* ---------- attendance: att[YYYY]['MM-DD'] = { i: 'HH:MM', o: 'HH:MM', fi: 1, fo: 1 } (fi/fo = a face was seen: 1, or the fingerprint was passed: 2; ni/no = the place was not checked) ---------- */
  const hmMin = t => { const m = /^(\d{1,2}):(\d{2})$/.exec(t || ''); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  /* Work minutes of a day: from check-in to check-out, less the part of that spell that falls in the lunch break. */
  function netMins(i, o, R) {
    const a = hmMin(i), b = hmMin(o);
    if (a == null || b == null || b <= a) return 0;
    const lf = hmMin(R && R.lunchFrom), lt = hmMin(R && R.lunchTo);
    const lunch = lf != null && lt != null && lt > lf ? Math.max(0, Math.min(b, lt) - Math.max(a, lf)) : 0;
    return b - a - lunch;
  }
  /* Distance in metres between two points on the earth, and whether a phone reading is inside the office circle
     (a reading that is accurate to 200 m or better; the doubt of the reading, up to 100 m, is given in the employee's favour) */
  function distM(lat1, lng1, lat2, lng2) {
    const rad = x => x * Math.PI / 180, dLat = rad(lat2 - lat1), dLng = rad(lng2 - lng1);
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLng / 2) ** 2;
    return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(a)));
  }
  const inPremises = (d, acc, r) => (+acc || 0) <= 200 && d - Math.min(+acc || 0, 100) <= (+r || 0);
  const attGet = (att, iso) => { const y = att && att[iso.slice(0, 4)]; return (y && y[iso.slice(5)]) || null; };
  const attFirst = att => { let f = ''; Object.keys(att || {}).forEach(y => Object.keys(att[y] || {}).forEach(md => { const d = y + '-' + md; if (att[y][md] && (att[y][md].i || att[y][md].o) && (!f || d < f)) f = d; })); return f; };
  /* The leave that covers a date (encashment is money, not a day off). On an off day a leave counts only if the Sundays were not left out. */
  function leaveOn(leaves, iso, off) {
    for (const l of leaves || []) {
      if (!l || l.t === 'ELENC' || !l.from) continue;
      if (iso >= l.from && iso <= (l.to || l.from) && !(off && l.xd)) return l;
    }
    return null;
  }
  /* One month of attendance. st: P present, L leave, H half-day leave, O off day, A absent (a working day without a record), '' nothing to say (before the log began, or still to come). */
  function attMonth(y, mo, att, leaves, rules, hols, today) {
    const R = mergeRules(rules), hset = new Set((hols || []).map(h => h && h.d).filter(Boolean));
    const first = R.attFrom || attFirst(att), n = lastDay(y, mo), days = [];
    const sum = { P: 0, L: 0, A: 0, O: 0, mins: 0, worked: 0, noOut: 0, ins: 0, outs: 0 };
    for (let d = 1; d <= n; d++) {
      const iso = y + '-' + pad(mo) + '-' + pad(d), dow = new Date(iso + 'T00:00:00Z').getUTCDay();
      const rec = attGet(att, iso), off = isOffDay(iso, R, hset), lv = leaveOn(leaves, iso, off);
      const half = !!lv && +lv.days === 0.5;
      const x = { iso, d, dow, i: rec && rec.i || '', o: rec && rec.o || '', fi: rec && rec.fi ? (+rec.fi === 2 ? 2 : 1) : 0, fo: rec && rec.fo ? (+rec.fo === 2 ? 2 : 1) : 0, off, half, lt: lv ? lv.t : '', hd: lv && lv.hd || '', st: '', mins: 0, miss: false, wn: (workDayOf(iso, R) || {}).n || '', wk: !!workDayOf(iso, R), vac: workDayOf(iso, R) ? '' : (v => v ? (v.n || v.k || 'vacation') : '')(vacOf(iso, R)) };
      if (x.i || x.o) {
        x.st = 'P';
        if (x.i) sum.ins++; if (x.o) sum.outs++;
        x.mins = netMins(x.i, x.o, R);
        if (x.mins > 0) { sum.mins += x.mins; sum.worked++; }
        if (x.i && !x.o && iso < today) { x.miss = true; sum.noOut++; }
        sum.P++; if (half) sum.L += 0.5;
      } else if (lv) { x.st = half ? 'H' : 'L'; sum.L += half ? 0.5 : 1; }
      else if (off) { x.st = 'O'; sum.O++; }
      else if (x.vac && R.vacOff !== false) { x.st = 'O'; sum.O++; }   // a court vacation: nobody is absent on a day the court is closed
      else if (first && iso >= first && iso < today) { x.st = 'A'; sum.A++; }
      days.push(x);
    }
    sum.mins = Math.round(sum.mins); sum.avg = sum.worked ? Math.round(sum.mins / sum.worked) : 0;
    /* weeks run Monday to Sunday; the first and last week of a month hold only that month's days */
    const weeks = []; let cur = null;
    days.forEach(x => {
      if (!cur || x.dow === 1) { cur = { from: x.iso, to: x.iso, mins: 0, worked: 0, P: 0 }; weeks.push(cur); }
      cur.to = x.iso; cur.mins += x.mins; if (x.mins > 0) cur.worked++; if (x.st === 'P') cur.P++;
    });
    return { y, mo, dow1: new Date(y + '-' + pad(mo) + '-01T00:00:00Z').getUTCDay(), days, sum, weeks };
  }
  /* a day before the day the attendance log begins, and a day before the day the leave accounts begin */
  const attBefore = (rules, iso) => { const f = mergeRules(rules).attFrom; return !!(f && iso < f); };
  const leaveBefore = (rules, iso) => { const f = mergeRules(rules).leaveFrom; return !!(f && iso < f); };
  /* The whole week (Monday to Sunday) that holds a date, even when it runs over two months: work minutes and days worked. */
  function attWeek(att, rules, iso) {
    const R = mergeRules(rules), t0 = Date.parse(iso + 'T00:00:00Z'), back = (new Date(t0).getUTCDay() + 6) % 7;
    let mins = 0, worked = 0, from = '', to = '';
    for (let k = 0; k < 7; k++) {
      const d = new Date(t0 + (k - back) * 86400000).toISOString().slice(0, 10), rec = attGet(att, d);
      if (!k) from = d; to = d;
      const m = rec ? netMins(rec.i, rec.o, R) : 0;
      if (m > 0) { mins += m; worked++; }
    }
    return { from, to, mins, worked };
  }
  function halfYearCredits(openDate, upto, amount) {
    const out = [];
    for (let y = +openDate.slice(0, 4); y <= +upto.slice(0, 4); y++) {
      ['01-01', '07-01'].forEach(md => {
        const dt = y + '-' + md;
        if (dt > openDate && dt <= upto) out.push({ date: dt, kind: 'credit', d: typeof amount === 'function' ? amount(y) : amount, order: 1 });
      });
    }
    return out;
  }

  /* Earned leave: opening balance on a date, +elCredit on every 1 Jan and 1 Jul
     after it, minus leave availed and encashed, never above elMax. */
  function elLedger(open, leaves, rules, upto) {
    const R = mergeRules(rules);
    if (!open || !open.date) return { rows: [], bal: 0, lost: 0 };
    const ev = [{ date: open.date, kind: 'open', d: num(open.bal), order: 0 }].concat(halfYearCredits(open.date, upto, y => ruleYear(R, y).elCredit));
    (leaves || []).forEach(l => {
      if (lvCounts(l) && (l.t === 'EL' || l.t === 'ELENC') && l.from >= open.date && l.from <= upto && num(l.days) > 0)
        ev.push({ date: l.from, to: l.to, kind: l.t === 'EL' ? 'avail' : 'enc', d: -num(l.days), order: l.t === 'EL' ? 2 : 3, id: l.id, note: l.note, amt: num(l.amt) });
    });
    ev.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order);
    let bal = 0, lost = 0;
    ev.forEach(e => {
      if (e.kind === 'credit') {
        const nb = Math.min(bal + e.d, ruleYear(R, +e.date.slice(0, 4)).elMax); e.lost = e.d - (nb - bal); lost += e.lost; bal = nb;
      } else bal += e.d;
      e.bal = r2(bal);
    });
    return { rows: ev, bal: r2(bal), lost };
  }

  /* Half pay leave: +hplCredit on every 1 Jan and 1 Jul; HPL debits 1 day, commuted
     leave debits 2 days, leave not due debits 1 day (balance may go below zero). */
  function hplLedger(open, leaves, rules, upto) {
    const R = mergeRules(rules);
    if (!open || !open.date) return { rows: [], bal: 0 };
    const ev = [{ date: open.date, kind: 'open', d: num(open.bal), order: 0 }].concat(halfYearCredits(open.date, upto, y => ruleYear(R, y).hplCredit));
    (leaves || []).forEach(l => {
      const days = num(l.days);
      if (!lvCounts(l) || !(days > 0) || l.from < open.date || l.from > upto) return;
      if (l.t === 'HPL') ev.push({ date: l.from, to: l.to, kind: 'hpl', d: -days, days, order: 2, id: l.id, note: l.note });
      else if (l.t === 'COM') ev.push({ date: l.from, to: l.to, kind: 'com', d: -2 * days, days, order: 2, id: l.id, note: l.note });
      else if (l.t === 'LND') ev.push({ date: l.from, to: l.to, kind: 'lnd', d: -days, days, order: 2, id: l.id, note: l.note });
    });
    ev.sort((a, b) => a.date < b.date ? -1 : a.date > b.date ? 1 : a.order - b.order);
    let bal = 0;
    ev.forEach(e => { bal += e.d; e.bal = r2(bal); });
    return { rows: ev, bal: r2(bal) };
  }

  const sumDays = (leaves, t, pred) => r2((leaves || []).filter(l => lvCounts(l) && l.t === t && (!pred || pred(l))).reduce((s, l) => s + num(l.days), 0));

  function leaveYear(leaves, rules, year) {
    const R = ruleYear(rules, year), y = String(year);
    const inY = l => (l.from || '').slice(0, 4) === y;
    const cl = sumDays(leaves, 'CL', inY), rh = sumDays(leaves, 'RH', inY), enc = sumDays(leaves, 'ELENC', inY);
    const mensUsed = sumDays(leaves, 'MENS', inY);
    const used = {}, total = {};
    LEAVE_TYPES.forEach(t => { used[t.c] = sumDays(leaves, t.c, inY); total[t.c] = sumDays(leaves, t.c); });
    return {
      cl: { total: R.cl, used: cl, bal: r2(R.cl - cl) },
      rh: { total: R.rh, used: rh, bal: r2(R.rh - rh) },
      enc: { max: R.elEncMaxYr, used: enc, bal: r2(R.elEncMaxYr - enc) },
      mens: { total: R.mensYear, used: mensUsed, bal: r2(R.mensYear - mensUsed) },
      elAvail: used.EL, used, total
    };
  }

  function ageOn(dobISO, dateISO) {
    if (!dobISO || !dateISO) return null;
    let a = +dateISO.slice(0, 4) - +dobISO.slice(0, 4);
    if (dateISO.slice(5) < dobISO.slice(5)) a--;
    return a;
  }

  /* Warnings for a leave about to be saved (it is not yet in ctx.leaves).
     ctx = { leaves, profile, rules, elOpen, hplOpen }. Returns a list of keys. */
  function checkLeave(l, ctx) {
    const R = ruleYear(ctx.rules, +String(l.from || '').slice(0, 4)), p = ctx.profile || {}, w = [];
    const leaves = (ctx.leaves || []).filter(lvCounts), days = num(l.days), from = l.from, to = l.to || l.from;
    if (!from) return w;
    const spec = LEAVE_TYPES.find(t => t.c === l.t);
    if (spec && p.gender && spec.who !== 'A' && spec.who !== p.gender) w.push('gender');
    const yr = leaveYear(leaves, R, +from.slice(0, 4));
    const elBal = () => ctx.elOpen && ctx.elOpen.date ? elLedger(ctx.elOpen, leaves, R, from).bal : null;
    const hplBal = () => ctx.hplOpen && ctx.hplOpen.date ? hplLedger(ctx.hplOpen, leaves, R, from).bal : null;
    /* the court calendar: a restricted holiday should be one of the listed days (when the year's list is entered) and not a day that is off anyway;
       leave inside a court vacation is only pointed out, nothing is refused */
    const Rl = mergeRules(ctx.rules), hset = new Set((ctx.holidays || []).map(h => h && h.d).filter(Boolean));
    const eachDay = fn => { for (let d = from, g = 0; d <= to && g < 800; g++) { if (fn(d)) return true; const x = new Date(d + 'T00:00:00Z'); x.setUTCDate(x.getUTCDate() + 1); d = x.toISOString().slice(0, 10); } return false; };
    if (l.t === 'RH') {
      const listed = (Rl.rhList || []).filter(h => h && h.d && h.d.slice(0, 4) === from.slice(0, 4));
      if (listed.length && eachDay(d => !listed.some(h => h.d === d))) w.push('rh_notlisted');
      if (eachDay(d => isOffDay(d, Rl, hset))) w.push('rh_off');
    } else if (l.t !== 'VAC' && l.t !== 'ELENC' && (Rl.vac || []).length && eachDay(d => !isOffDay(d, Rl, hset) && vacOf(d, Rl))) w.push('vac_in');
    switch (l.t) {
      case 'CL': if (days > yr.cl.bal) w.push('cl_over'); break;
      case 'RH': if (days > yr.rh.bal) w.push('rh_over'); break;
      case 'EL': { const b = elBal(); if (b !== null && days > b) w.push('el_over'); break; }
      case 'ELENC': {
        if (days > yr.enc.bal) w.push('enc_over');
        const b = elBal(); if (b !== null && days > b) w.push('el_over'); break;
      }
      case 'HPL': { const b = hplBal(); if (b !== null && days > b) w.push('hpl_over'); break; }
      case 'COM': { const b = hplBal(); if (b !== null && 2 * days > b) w.push('com_over'); break; }
      case 'LND': if (yr.total.LND + days > R.lndMax) w.push('lnd_over'); break;
      case 'ML': if (days > R.mlDays) w.push('ml_over'); break;
      case 'MC': if (days > R.mcDays) w.push('mc_over'); break;
      case 'AD': if (days > (p.gender === 'M' ? R.adDaysM : R.adDaysF)) w.push('ad_over'); break;
      case 'PL': if (days > R.plDays) w.push('pl_over'); break;
      case 'SM': if (days > R.smDays) w.push('sm_over'); break;
      case 'MENS': {
        const age = ageOn(p.dob, from);
        if (age !== null && (age < R.mensAgeMin || age > R.mensAgeMax)) w.push('mens_age');
        const ym = from.slice(0, 7);
        if (sumDays(leaves, 'MENS', x => (x.from || '').slice(0, 7) === ym) + days > R.mensMonth) w.push('mens_month');
        if (yr.mens.used + days > R.mensYear) w.push('mens_year');
        const clubbed = leaves.some(o => o.t !== 'MENS' && o.t !== 'ELENC' && o.from &&
          !(daysBetween(o.to || o.from, from) > 1 || daysBetween(to, o.from) > 1));
        if (clubbed) w.push('mens_clubbed');
        break;
      }
    }
    return w;
  }

  /* ---------- calculators: pay revision, increment, loans, NPS / GPF, gratuity, EL by year ---------- */
  const addMonthsKey = (mk, n) => { let y = +mk.slice(0, 4), m = +mk.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + String(m + 1).padStart(2, '0'); };
  /* "42,200 43,500" (Indian digit grouping) and "42200, 43500" (a list) both work */
  const parseStages = t => [].concat(...String(t == null ? '' : t).split(/[\s;]+/).filter(Boolean).map(tok => /^\d{1,3}(,\d{2,3})+(\.\d+)?$/.test(tok) ? [tok.replace(/,/g, '')] : tok.split(',')))
    .map(x => parseFloat(x)).filter(x => isFinite(x) && x > 0).sort((a, b) => a - b);
  const ceilTo = (x, step) => { const st = num(step) > 0 ? num(step) : 1; return Math.ceil(r2(x) / st - 1e-9) * st; };
  const stageAtLeast = (stages, x) => { for (const q of stages) if (q >= r2(x) - 1e-9) return q; return null; };
  const stageAbove = (stages, x) => { for (const q of stages) if (q > x + 1e-9) return q; return null; };

  /* Annual increment: next stage of the scale if stages are given, otherwise basic raised by pct and rounded up to the step. */
  function incrementCalc(o) {
    const b = num(o.basic), stages = parseStages(o.stages);
    let nb = b, how = 'none';
    if (b > 0) {
      if (stages.length) { const q = stageAbove(stages, b); if (q != null) { nb = q; how = 'stage'; } else how = 'top'; }
      else if (num(o.pct) > 0) { nb = ceilTo(b * (1 + num(o.pct) / 100), o.step || 100); how = 'pct'; }
    }
    return { old: b, nb, diff: r2(nb - b), how };
  }
  /* The stages of a scale from its first to its last amount: the step of the master scale at each amount is added until the last is reached.
     Returns [] when the chain does not end exactly on the last amount (then the stages must be typed in). */
  function scaleStages(lo, hi, master) {
    const m = String(master || '').split('-').map(Number).filter(n => n > 0);
    const a = num(lo), z = num(hi);
    if (m.length < 3 || !(a > 0) || !(z > a)) return [];
    const brk = [];   /* [from, step] pairs: from m[0] step m[1] until m[2], then m[3] ... */
    for (let i = 0; i + 1 < m.length; i += 2) brk.push([m[i], m[i + 1]]);
    const stepAt = x => { let st = 0; brk.forEach(b => { if (x >= b[0]) st = b[1]; }); return st; };
    const out = [a]; let x = a;
    for (let k = 0; k < 400 && x < z; k++) { const st = stepAt(x) || brk[0][1]; x += st; out.push(x); }
    return x === z ? out : [];
  }
  /* Pay revision: part of DA merged into basic, then a fitment percentage, then rounded up to a stage (or a step). */
  function payRevision(o) {
    const b = num(o.basic), merged = r2(b * num(o.daMerge) / 100);
    const base = b + merged, fit = r2((o.onDa === false ? b : base) * num(o.fit) / 100), raw = r2(base + fit);
    const stages = parseStages(o.stages);
    let nb = raw, how = 'raw';
    if (b > 0) {
      if (stages.length) { const q = stageAtLeast(stages, raw); if (q != null) { nb = q; how = 'stage'; } else how = 'top'; }
      else if (num(o.step) > 0) { nb = ceilTo(raw, o.step); how = 'step'; }
    }
    return { old: b, merged, fit, raw, nb, rise: r2(nb - b), risePct: b > 0 ? Math.round((nb - b) / b * 1e4) / 100 : 0, how };
  }
  /* ---- fitment orders: the old scale carried forward by an order's formula ---- */
  /* every stage of a master scale ("27000-650-29600-725-...-241200"): from its first to its last amount */
  function masterStages(m) {
    const t = String(m || '').split('-').map(Number).filter(n => n > 0);
    return t.length >= 3 ? scaleStages(t[0], t[t.length - 1], m) : [];
  }
  /* the pay revision of one old basic by a fitment set (DA merged, fitment, then the stage of its master scale; a step when it has no master) */
  function fitCalc(set, basic) {
    return payRevision({ basic, daMerge: num(set.da), fit: num(set.fit), onDa: String(set.onDa) !== '0', stages: masterStages(set.master).join(' '), step: set.step });
  }
  /* the new amount of an old amount; a result that is on no stage is rounded up to the next rupee */
  function fitNew(set, basic) {
    if (!(num(basic) > 0)) return '';
    const r = fitCalc(set, basic);
    return r.how === 'stage' || r.how === 'step' ? r.nb : Math.ceil(r.raw - 1e-9);
  }
  const hasAmt = v => v !== '' && v != null && isFinite(+v);
  /* the scale list of a set with the amounts the formula gives next to the amounts that are kept; ok = true / false when both are there */
  function fitConvert(set) {
    return ((set && set.scales) || []).map(r => {
      const clo = fitNew(set, r.olo), chi = fitNew(set, r.ohi);
      return { name: r.name, olo: r.olo, ohi: r.ohi, nlo: r.nlo, nhi: r.nhi, clo, chi,
        okLo: hasAmt(r.nlo) && clo !== '' ? +r.nlo === clo : null, okHi: hasAmt(r.nhi) && chi !== '' ? +r.nhi === chi : null };
    });
  }
  /* keep the formula's amounts as the new minimum / maximum of every row; returns how many rows were filled */
  function fitKeep(set) {
    let n = 0;
    (set.scales || []).forEach(r => { const a = fitNew(set, r.olo), b = fitNew(set, r.ohi); if (a !== '' || b !== '') n++; r.nlo = a; r.nhi = b; });
    return n;
  }
  /* the rows for a new order: its old scales are the new scales of the latest order that has any (else the 2024 scales of the pay-scale list) */
  function fitBase(rules) {
    const R = mergeRules(rules), L = (R.fit || []).filter(q => q && q.from).slice().sort((a, b) => a.from < b.from ? -1 : 1), last = L[L.length - 1];
    const src = last && (last.scales || []).some(r => num(r.nlo) > 0 && num(r.nhi) > 0)
      ? last.scales.map(r => ({ name: r.name, olo: r.nlo, ohi: r.nhi }))
      : payScaleRows(R).filter(x => num(x.lo7) > 0 && num(x.hi7) > 0).map(x => ({ name: x.name, olo: x.lo7, ohi: x.hi7 }));
    return src.filter(r => num(r.olo) > 0 && num(r.ohi) > 0).map(r => ({ name: r.name, olo: r.olo, ohi: r.ohi, nlo: '', nhi: '' }));
  }
  /* A new DA order: `total` is the DA % printed in the order.  The table keeps the increase over the DA in force, so work it out; refuse what would break the table.
     reset = the order of a new pay scale: the old DA was merged into the basic and DA starts afresh, so the new total may be lower (even 0) and the row is marked. */
  function daOrderPlan(rules, from, total, reset) {
    const R = mergeRules(rules), dt = daTable(R);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(from || '')) return { err: 'date' };
    if (reset ? !(num(total) >= 0) : !(num(total) > 0)) return { err: 'pct' };
    if ((R.da || []).some(q => q && q.from === from)) return { err: 'dup' };
    const later = dt.find(q => q.from > from); if (later) return { err: 'later', at: later.from };
    const cur = rateOn(dt, from), base = cur == null ? num(R.daBase) : cur, inc = Math.round((num(total) - base) * 1e4) / 1e4;
    if (reset) return { inc, cur: base, total: num(total), reset: true };
    return inc > 0 ? { inc, cur: base, total: num(total) } : { err: 'low', cur: base };
  }
  /* Loan schedule: emi = equal instalments on the reducing balance, prin = equal principal plus interest on the balance, free = no interest */
  /* A government advance is recovered in two runs: the principal in equal whole-rupee instalments (the last one takes the rounding), and
     afterwards the interest that was charged on the reducing balance, in equal instalments.  close = principal left + interest charged and not yet recovered. */
  function advSchedule(L, P, n, start) {
    const rr = num(L.rate) / 1200, n2 = Math.max(0, Math.floor(num(L.n2))), rows = [], unit = Math.round(P / n);
    let bal = P, acc = 0;
    for (let i = 0; i < n; i++) {
      const open = bal + acc;
      acc += bal * rr;
      const pr = i === n - 1 ? bal : Math.min(bal, unit);
      bal -= pr;
      rows.push({ i: i + 1, mk: addMonthsKey(start, i), open: r2(open), interest: 0, prin: r2(pr), pay: r2(pr), close: r2(bal + acc), ph: 'P' });
    }
    acc = Math.round(acc);
    if (acc > 0) {
      const k = Math.max(1, n2), iu = Math.round(acc / k);
      let left = acc;
      for (let j = 0; j < k; j++) {
        const x = j === k - 1 ? left : Math.min(left, iu), open = left;
        left -= x;
        rows.push({ i: n + j + 1, mk: addMonthsKey(start, n + j), open: r2(open), interest: r2(x), prin: 0, pay: r2(x), close: r2(Math.max(0, left)), ph: 'I' });
      }
    }
    return { rows, interest: acc, total: r2(P + acc), first: rows[0].pay };
  }
  function loanSchedule(L) {
    const P = num(L.amt), n = Math.max(0, Math.floor(num(L.n))), r = L.method === 'free' ? 0 : num(L.rate) / 1200, rows = [];
    const start = /^\d{4}-\d{2}$/.test(L.start || '') ? L.start : '2000-01';
    if (!(P > 0) || !(n > 0)) return { rows, interest: 0, total: 0, first: 0 };
    if (L.method === 'adv') return advSchedule(L, P, n, start);
    const emi = L.method === 'emi' ? (r > 0 ? P * r * Math.pow(1 + r, n) / (Math.pow(1 + r, n) - 1) : P / n) : 0;
    let bal = P, interest = 0, total = 0;
    for (let i = 0; i < n; i++) {
      const it = bal * r;
      let pr = L.method === 'emi' ? emi - it : P / n;
      if (i === n - 1) pr = bal;
      const open = bal; bal -= pr;
      const row = { i: i + 1, mk: addMonthsKey(start, i), open: r2(open), interest: r2(it), prin: r2(pr), pay: r2(pr + it), close: r2(Math.max(0, bal)) };
      interest += it; total += pr + it; rows.push(row);
    }
    return { rows, interest: r2(interest), total: r2(total), first: rows[0].pay };
  }
  /* Where a loan stands after the instalment of month mk has been deducted */
  function loanState(L, mk) {
    const sc = loanSchedule(L), paid = sc.rows.filter(x => x.mk <= mk);
    const last = paid[paid.length - 1];
    return { n: sc.rows.length, paid: paid.length, left: sc.rows.length - paid.length, outstanding: last ? last.close : (sc.rows.length ? r2(num(L.amt)) : 0), payNow: sc.rows.find(x => x.mk === mk) ? sc.rows.find(x => x.mk === mk).pay : 0, endMk: sc.rows.length ? sc.rows[sc.rows.length - 1].mk : '' };
  }
  /* ---------- government advances: what may be sanctioned, the rate, the recovery ---------- */
  const advSetOn = (R, iso) => {
    const L = ((R && R.adv) || []).filter(x => x && x.t);
    return rowOn(L, iso) || L.filter(x => x.from).sort((a, b) => a.from < b.from ? -1 : 1)[0] || L[0] || null;
  };
  const hasRate = x => x !== '' && x != null && isFinite(+x);
  function advRate(t, amt, mode) {
    if (!t) return { rate: 0, known: false, band: 0 };
    if (!t.slab) return { rate: num(t.rate), known: true, band: 0 };
    const A = num(amt), b1 = num(t.b1), b2 = num(t.b2), band = A <= b1 ? 1 : A <= b2 ? 2 : 3, rs = [t.r1, t.r2, t.r3];
    if (mode === 'slab' && A > 0) {
      const parts = [[Math.min(A, b1), t.r1], [Math.max(0, Math.min(A, b2) - b1), t.r2], [Math.max(0, A - b2), t.r3]];
      return { rate: Math.round(parts.reduce((a, [x, r]) => a + x * num(r), 0) / A * 1e4) / 1e4, known: parts.every(([x, r]) => x <= 0 || hasRate(r)), band };
    }
    return { rate: num(rs[band - 1]), known: hasRate(rs[band - 1]), band };
  }
  /* o: type, mk (sanction month), pay (basic pay), price, less (profit on the sale of the earlier vehicle), req (amount wanted),
     prin / int (months wanted), svc (completed years of service or null), gross, others (other advance recoveries a month) */
  function advCalc(R, o) {
    const mk = /^\d{4}-\d{2}$/.test(o.mk || '') ? o.mk : '', set = advSetOn(R, mk + '-01'), t = set && set.t && set.t[o.type];
    if (!set || !t) return null;
    const pay = num(o.pay), parts = [];
    let lim = Infinity, needPrice = false;
    if (num(t.mult) > 0) {
      let v = num(t.mult) * pay; if (num(t.round) > 0) v = Math.round(v / num(t.round)) * num(t.round);
      parts.push({ k: 'mult', v: r2(v) }); lim = Math.min(lim, v);
    }
    if (num(t.max) > 0) { const v = Math.max(0, num(t.max) - num(o.less)); parts.push({ k: 'max', v: r2(v) }); lim = Math.min(lim, v); }
    if (t.price) { if (num(o.price) > 0) { parts.push({ k: 'price', v: num(o.price) }); lim = Math.min(lim, num(o.price)); } else needPrice = true; }
    lim = isFinite(lim) ? r2(lim) : 0;
    const el = [];
    if (num(t.minSvc) > 0) { const have = o.svc == null || o.svc === '' ? null : num(o.svc); el.push({ k: 'svc', need: num(t.minSvc), have, ok: have == null ? null : have >= num(t.minSvc) }); }
    if (num(t.minBasic) > 0) el.push({ k: 'minb', need: num(t.minBasic), have: pay, ok: pay >= num(t.minBasic) });
    if (num(t.maxBasic) > 0) el.push({ k: 'maxb', need: num(t.maxBasic), have: pay, ok: pay < num(t.maxBasic) });
    const ok = el.every(x => x.ok !== false), req = num(o.req), amt = req > 0 ? Math.min(req, lim) : lim;
    const rt = advRate(t, amt, set.mode), maxP = Math.max(0, Math.floor(num(t.prin))), maxI = rt.rate > 0 ? Math.max(0, Math.floor(num(t.int))) : 0;
    const prin = num(o.prin) > 0 ? Math.min(Math.floor(num(o.prin)), maxP) : maxP, int = num(o.int) > 0 ? Math.min(Math.floor(num(o.int)), maxI) : maxI;
    const start = o.start || (mk ? addMonthsKey(mk, 1) : '');
    const sc = loanSchedule({ amt, rate: rt.rate, n: prin, n2: int, start, method: 'adv' });
    const peak = sc.rows.reduce((a, x) => Math.max(a, x.pay), 0), g = num(o.gross), capPct = num(set.cap);
    const capAmt = g > 0 && capPct > 0 ? r2(g * capPct / 100) : 0, used = r2(num(o.others) + peak);
    return {
      set, t, parts, lim, needPrice, el, ok, req, amt, over: req > lim, rate: rt.rate, rateKnown: rt.known, band: rt.band, mode: set.mode,
      prin, int, maxP, maxI, start, sc, peak, cap: { pct: capPct, gross: g, limit: capAmt, used, room: capAmt ? r2(capAmt - num(o.others)) : 0, ok: capAmt ? used <= capAmt : null }
    };
  }
  /* NPS corpus at retirement from a corpus now, a monthly contribution (employee + employer) that grows once a year, and a yearly return */
  function npsProject(o) {
    let c = num(o.corpus), m = num(o.monthly), put = 0;
    const n = Math.max(0, Math.floor(num(o.months))), r = Math.pow(1 + num(o.ret) / 100, 1 / 12) - 1;
    for (let i = 0; i < n; i++) { c = c * (1 + r) + m; put += m; if ((i + 1) % 12 === 0) m *= 1 + num(o.growth) / 100; }
    const ann = Math.min(100, Math.max(0, num(o.annPct)));
    const annuityPart = c * ann / 100, lump = c - annuityPart;
    return { corpus: r2(c), put: r2(put), gain: r2(c - num(o.corpus) - put), lump: r2(lump), annuityPart: r2(annuityPart), pension: r2(annuityPart * num(o.annRate) / 100 / 12) };
  }
  /* GPF: balance year by year from an opening balance, subscriptions and an interest rate (an estimate) */
  function gpfProject(open, subsByFy, rate) {
    let bal = num(open), rows = [];
    Object.keys(subsByFy).sort().forEach(fy => {
      const sub = num(subsByFy[fy]), op = bal, it = r2((op + sub / 2) * num(rate) / 100);
      bal = r2(op + sub + it); rows.push({ fy: +fy, open: r2(op), sub: r2(sub), interest: it, close: bal });
    });
    return { rows, bal };
  }
  /* ---------- retirement benefits ---------- */
  const ageNextBirthday = (dob, onISO) => {
    if (!dob || !onISO) return 0;
    let y = +onISO.slice(0, 4) - +dob.slice(0, 4);
    if (onISO.slice(5, 10) < dob.slice(5, 10)) y--;
    return y + 1;
  };
  /* years' purchase for the age on the next birthday; ages outside the table take the nearest end */
  function commFactor(R, age) {
    const cf = (R && R.cf) || RET_CF, ks = Object.keys(cf).map(Number).filter(k => num(cf[k]) > 0).sort((a, b) => a - b);
    if (!ks.length) return 0;
    const a = Math.min(ks[ks.length - 1], Math.max(ks[0], Math.round(num(age))));
    return num(cf[a]);
  }
  /* the basic after the yearly increments (every 1 July) that fall after fromISO and on or before toISO */
  function projectBasic(basic, fromISO, toISO, o) {
    let b = num(basic), n = 0;
    if (!(b > 0) || !fromISO || !toISO) return { basic: b, n };
    for (let y = +fromISO.slice(0, 4); y <= +toISO.slice(0, 4); y++) {
      const d = y + '-07-01';
      if (d > fromISO && d <= toISO) { const r = incrementCalc({ basic: b, pct: o && o.pct, step: (o && o.step) || 100, stages: o && o.stages }); if (r.nb > b) { b = r.nb; n++; } }
    }
    return { basic: b, n };
  }
  /* the retirement order set in force on a day: the latest one that starts on or before it, else the earliest */
  function retSetOn(R, iso) {
    const a = ((R && R.ret) || []).filter(x => x && x.from);
    if (!a.length) return null;
    a.sort((x, y) => (x.from < y.from ? -1 : x.from > y.from ? 1 : 0));
    let best = a[0];
    a.forEach(x => { if (x.from <= iso) best = x; });
    return best;
  }
  /* the NPS benefit rule that covers an employee recruited on `doj`: the latest one that starts on or before it (null when none does) */
  function npsBenOn(R, doj) {
    const a = ((R && R.npsBen) || []).filter(x => x && x.from);
    if (!a.length || !doj) return null;
    a.sort((x, y) => (x.from < y.from ? -1 : x.from > y.from ? 1 : 0));
    let best = null;
    a.forEach(x => { if (x.from <= doj) best = x; });
    return best;
  }
  /* KGID bonus.  The orders (R.kgidBonus rows) with a period and a rate, oldest first. */
  function kgidRows(R) {
    return ((R && R.kgidBonus) || []).filter(x => x && x.from && x.to && x.to >= x.from && num(x.rate) > 0)
      .map(x => ({ from: x.from, to: x.to, rate: num(x.rate), order: x.order || '' })).sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
  }
  const nextDayISO = iso => new Date(Date.UTC(+iso.slice(0, 4), +iso.slice(5, 7) - 1, +iso.slice(8, 10) + 1)).toISOString().slice(0, 10);
  /* whole months from day a up to (not including) day b; a part month is not counted */
  function wholeMonths(a, b) {
    if (!a || !b || b <= a) return 0;
    const m = (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7)) - (+b.slice(8, 10) < +a.slice(8, 10) ? 1 : 0);
    return Math.max(0, m);
  }
  /* Bonus of one bond that runs from `start` to the maturity day `end` (the day itself is counted).  Every order row gives its rate for the whole months the bond was in force
     in its period; the time after the last order gets `rate` (blank or 0: the rate of the last order).  per1000 = bonus for every Rs 1,000 of the sum assured.
     Returns rows in the order of the rules, then one more row for the time after the last order, so that the rows of different bonds line up. */
  function kgidBonus(o) {
    const rows = kgidRows(o.R), out = [], start = o.start, endX = o.end ? nextDayISO(o.end) : '';
    const lastRate = rows.length ? rows[rows.length - 1].rate : 0, rate = num(o.rate) > 0 ? num(o.rate) : lastRate;
    let per1000 = 0, months = 0, noOrder = 0, cur = start;
    if (!start || !endX || endX <= start) { rows.forEach(r => out.push(Object.assign({ months: 0, est: false }, r))); return { rows: out.concat([{ from: rows.length ? nextDayISO(rows[rows.length - 1].to) : '', to: o.end || '', rate, months: 0, est: true, order: '' }]), months: 0, per1000: 0, noOrder: 0, lastRate, rate }; }
    if (rows.length && start < rows[0].from) noOrder = wholeMonths(start, rows[0].from < endX ? rows[0].from : endX);
    rows.forEach(r => {
      const a = cur > r.from ? cur : r.from, e = nextDayISO(r.to), b = endX < e ? endX : e, m = b > a ? wholeMonths(a, b) : 0;
      if (b > a) cur = b;
      out.push(Object.assign({ months: m, est: false }, r)); per1000 += r.rate * m / 12; months += m;
    });
    const a = rows.length ? (cur > nextDayISO(rows[rows.length - 1].to) ? cur : nextDayISO(rows[rows.length - 1].to)) : start;
    const m = rows.length && endX > a ? wholeMonths(a, endX) : 0;
    out.push({ from: a, to: o.end, rate, months: m, est: true, order: '' }); per1000 += rate * m / 12; months += m;
    return { rows: out, months, per1000: r2(per1000), noOrder, lastRate, rate };
  }
  /* pension, commutation and DCRG for one retirement.  o: dob, doj, ret (YYYY-MM-DD), emol (emoluments on the last day), adj (months added or taken off the service), R (rules) */
  function retBenefits(o) {
    const R = mergeRules(o.R), set = retSetOn(R, o.ret), K = Object.assign({}, set || {}, o.over || {}), em = num(o.emol);
    const hasM = o.months != null && o.months !== '';
    const svc = hasM ? { y: Math.floor(num(o.months) / 12), m: Math.floor(num(o.months)) % 12 } : o.doj && o.ret ? span(o.doj, o.ret) : { y: 0, m: 0 }, months = Math.max(0, hasM ? Math.floor(num(o.months)) : svc.y * 12 + svc.m + Math.round(num(o.adj)));
    const full = Math.max(1, Math.round(num(K.fullQs)) || 66), half = Math.floor(months / 6), qs = Math.min(half, full);
    /* the gratuity counts service up to its own limit (33 years = 66 six-monthly periods), which is not the same as the service for full pension */
    const gq = Math.round(num(K.gratQs)) > 0 ? Math.round(num(K.gratQs)) : RET_BASE.gratQs, qsG = Math.min(half, gq);
    const pensionOk = months >= num(K.minSvc) * 12 && em > 0;
    const pRaw = pensionOk ? Math.round(em * num(K.penPct) / 100 * qs / full) : 0;
    const minP = num(K.minPen), maxP = num(K.maxPen);
    const pension = pRaw > 0 && maxP > 0 && pRaw > maxP ? maxP : pRaw > 0 && minP > 0 && pRaw < minP ? minP : pRaw;
    const commPension = Math.round(pension * num(K.commPct) / 100), age = o.age != null && o.age !== '' ? Math.round(num(o.age)) : ageNextBirthday(o.dob, o.ret), factor = commFactor(K, age);
    const commValue = Math.round(commPension * 12 * factor);
    const emG = o.emolG != null && o.emolG !== '' ? num(o.emolG) : em;
    const grat = gratuityCalc({ emol: emG, halfYears: qsG, factor: num(K.gratFactor), maxMonths: num(K.gratMax), cap: num(K.gratCap) });
    /* dearness relief goes on the full pension before commutation, at the same percentage as the DA of the employees; a fraction of 50 paise or more is taken as the next rupee */
    const drPct = Math.max(0, num(o.dr)), dr = Math.round(pension * drPct / 100), reduced = pension - commPension;
    return { set, K, svc, months, half, qs, qsG, full, capped: half > full, em, emG, pensionOk, pRaw, minP, maxP, pension, commPension, commValue, age, factor, reduced, drPct, dr, netNow: reduced + dr, restored: pension + dr, restoreDate: o.ret && commPension > 0 ? addMonthsKey(o.ret.slice(0, 7), Math.round(num(K.restore) * 12) + 1) + '-01' : '', grat };
  }
  /* GPF balance at retirement: the subscription goes in at each month end, interest is worked out each month on the balance before it and added at the end of every March and on the last month */
  function gpfFuture(o) {
    let bal = num(o.bal), sub = num(o.monthly), put = 0, pend = 0, gain = 0;
    const n = Math.max(0, Math.floor(num(o.months))), r = num(o.rate) / 1200, g = num(o.growth) / 100;
    for (let i = 0; i < n; i++) {
      const mk = addMonthsKey(o.startMk, i);
      pend += bal * r;
      bal += sub; put += sub;
      if (mk.slice(5) === '03' || i === n - 1) { gain += pend; bal += pend; pend = 0; }
      if (mk.slice(5) === '03' && g > 0) sub *= 1 + g;
    }
    return { bal: r2(bal), put: r2(put), gain: r2(gain) };
  }
  /* Retirement gratuity: factor of emoluments for every completed six-monthly period, with a limit in months of emoluments and a rupee ceiling */
  function gratuityCalc(o) {
    const h = Math.floor(num(o.halfYears)), em = num(o.emol);
    if (h < 1 || !(em > 0)) return { amt: 0, byService: 0, byMax: 0, cap: num(o.cap), limited: false };
    const byService = r2(em * num(o.factor) * h), byMax = r2(em * num(o.maxMonths)), cap = num(o.cap) > 0 ? num(o.cap) : Infinity;
    const amt = Math.min(byService, byMax, cap);
    return { amt: r2(amt), byService, byMax, cap: num(o.cap), limited: amt < byService };
  }
  /* Death gratuity (KCSR rule 292): by the completed years of qualifying service, so many times the emoluments; from 20 years half of the emoluments
     for each completed six months, at most 33 times; then the rupee ceiling. The slab values and limits come from the order set (K); a set saved before they were added falls back to these. */
  function deathGratuity(o) {
    const K = o.K || {}, v = (x, d) => (x === undefined || x === null || x === '' ? d : num(x));
    const em = num(o.emol), months = Math.max(0, Math.floor(num(o.months))), yrs = Math.floor(months / 12), half = Math.floor(months / 6);
    const t1 = v(K.dg1, 2), t2 = v(K.dg2, 6), t3 = v(K.dg3, 12), fac = v(K.dgFactor, 0.5), mx = v(K.dgMax, 33), cap = v(K.dgCap, num(K.gratCap));
    let slab, times;
    if (yrs < 1) { slab = 1; times = t1; } else if (yrs < 5) { slab = 2; times = t2; } else if (yrs < 20) { slab = 3; times = t3; } else { slab = 4; times = Math.min(fac * half, mx); }
    const byService = r2(em * times), amt = em > 0 ? r2(Math.min(byService, cap > 0 ? cap : Infinity)) : 0;
    return { amt, slab, times, yrs, half, byService, cap, fac, mx, limited: em > 0 && amt < byService, em };
  }
  /* The ready reckoner: the retirement gratuity for a list of last pays and a few lengths of service (in six-monthly periods), from the order set in force on the day.
     With DA counted, the emoluments are the pay plus DA at the given percentage. The last pay from which the rupee ceiling bites is worked out for each length. */
  function dcrgReckoner(o) {
    const R = mergeRules(o.R), K = retSetOn(R, o.on) || {}, halves = (o.halves || []).map(h => Math.floor(num(h))).filter(h => h > 0), da = o.withDa ? Math.max(0, num(o.daPct)) : 0;
    const cap = num(K.gratCap), fac = num(K.gratFactor), mx = num(K.gratMax);
    const rows = (o.bases || []).map(num).filter(b => b > 0).map(base => {
      const em = base + Math.round(base * da / 100);
      return { base, em, cells: halves.map(h => { const g = gratuityCalc({ emol: em, halfYears: h, factor: fac, maxMonths: mx, cap }), raw = Math.min(g.byService, g.byMax); return { half: h, amt: g.amt, capped: cap > 0 && raw > cap }; }) };
    });
    const capFrom = halves.map(h => { const t = Math.min(fac * h, mx); return cap > 0 && t > 0 ? { half: h, em: Math.floor(cap / t) } : { half: h, em: 0 }; });
    return { rows, halves, capFrom, cap, set: K, da };
  }
  /* The list of last pays for a ready reckoner: the pays typed, or her own pay first, then the pay that gives the minimum pension, round steps, and the pay that gives the maximum pension (all from the order set) */
  function payList(K, bases, own) {
    const pct = num(K.penPct) / 100, minB = pct > 0 && num(K.minPen) > 0 ? Math.round(num(K.minPen) / pct) : 0, maxB = pct > 0 && num(K.maxPen) > 0 ? Math.round(num(K.maxPen) / pct) : 0;
    let list = (bases || []).map(num).filter(b => b > 0);
    if (!list.length) {
      const steps = [30000, 40000, 50000, 60000, 70000, 80000, 90000, 100000, 120000, 140000, 160000, 180000, 200000, 220000];
      list = [num(own), minB].concat(steps.filter(x => x > minB && (!maxB || x < maxB)), [maxB]).filter(b => b > 0);
    }
    return list.filter((b, i, a) => a.indexOf(b) === i);
  }
  /* The pension ready reckoner: for each last pay, the full pension (with the minimum and maximum of the order), the part commuted, the lump sum, the pension after commutation,
     DR on the full pension, what is paid now and what is paid once the commuted part is restored.  o: R, on (retirement day), bases (last pays), months (qualifying service),
     age (completed years at retirement; the factor is for the age on the next birthday), dr (%), own (the employee's own last pay, listed first when no pays are given).
     The pays of the standard list come from the order set itself: the pay that gives the minimum pension, round steps, and the pay that gives the maximum pension. */
  function pensionReckoner(o) {
    const R = mergeRules(o.R), K = retSetOn(R, o.on) || {}, age = Math.round(num(o.age)), months = Math.max(0, Math.floor(num(o.months)));
    const pct = num(K.penPct) / 100, minB = pct > 0 && num(K.minPen) > 0 ? Math.round(num(K.minPen) / pct) : 0, maxB = pct > 0 && num(K.maxPen) > 0 ? Math.round(num(K.maxPen) / pct) : 0;
    const typed = (o.bases || []).map(num).filter(b => b > 0).length > 0, list = payList(K, o.bases, o.own);
    const own = num(o.own), rows = list.map(base => {
      const b = retBenefits({ R, ret: o.on, months, age: age + 1, emol: base, dr: o.dr });
      return { base, mine: !typed && own > 0 && base === own, raw: b.pRaw, pension: b.pension, atMin: b.pRaw > 0 && b.pension > b.pRaw, atMax: b.pRaw > 0 && b.pension < b.pRaw,
        comm: b.commPension, lump: b.commValue, reduced: b.reduced, dr: b.dr, net: b.netNow, restored: b.restored, ok: b.pensionOk, qs: b.qs, full: b.full };
    });
    const f = retBenefits({ R, ret: o.on, months, age: age + 1, emol: 1, dr: o.dr });
    return { rows, set: K, typed, minB, maxB, age, ageNext: age + 1, factor: f.factor, full: f.full, qs: f.qs, months, drPct: Math.max(0, num(o.dr)), commPct: num(K.commPct), restore: num(K.restore), minPen: num(K.minPen), maxPen: num(K.maxPen), penPct: num(K.penPct) };
  }
  /* Family pension: the normal rate (a % of the last pay, with the minimum and maximum of the order set), and the enhanced rate -- the lower of twice the normal pension and a higher %, paid for some years from the death
     or to an age, only after enough service and only when the employee dies in service.  DR goes on both.  o: R, on, basic, months, dr, inService (default true) */
  function familyPension(o) {
    const R = mergeRules(o.R), K = retSetOn(R, o.on) || {}, v = (x, d) => (x === undefined || x === null || x === '' ? d : num(x));
    const b = Math.max(0, num(o.basic)), months = Math.max(0, Math.floor(num(o.months))), dr = Math.max(0, num(o.dr));
    const nP = v(K.fpPct, FP_BASE.fpPct), eP = v(K.fpEnhPct, FP_BASE.fpEnhPct), eY = v(K.fpEnhYears, FP_BASE.fpEnhYears), eA = v(K.fpEnhAge, FP_BASE.fpEnhAge), eS = v(K.fpEnhSvc, FP_BASE.fpEnhSvc), mn = v(K.fpMin, 0), mx = v(K.fpMax, 0);
    const normRaw = Math.round(b * nP / 100), normal = b > 0 ? Math.min(mx > 0 ? mx : Infinity, Math.max(mn, normRaw)) : 0;
    const enhRaw = Math.round(b * eP / 100), enhanced = b > 0 ? Math.max(normal, Math.min(enhRaw, 2 * normal)) : 0;
    const inSvc = o.inService !== false, serviceOk = months >= eS * 12, eligible = inSvc && serviceOk && b > 0;
    const normDr = Math.round(normal * dr / 100), enhDr = Math.round(enhanced * dr / 100);
    return { basic: b, normal, normRaw, normAtMin: normRaw > 0 && normal > normRaw, normAtMax: normRaw > 0 && normal < normRaw, normDr, normTot: normal + normDr,
      enhanced, enhRaw, enhDr, enhTot: enhanced + enhDr, eligible, inSvc, serviceOk, nP, eP, eY, eA, eS, mn, mx, drPct: dr, set: K };
  }
  /* The family-pension ready reckoner: the normal and enhanced pension, with DR, for a list of last pays */
  function familyReckoner(o) {
    const R = mergeRules(o.R), K = retSetOn(R, o.on) || {}, own = num(o.own), typed = (o.bases || []).map(num).filter(b => b > 0).length > 0;
    const rows = payList(K, o.bases, own).map(base => Object.assign({ base, mine: !typed && own > 0 && base === own }, familyPension({ R, on: o.on, basic: base, months: o.months != null ? o.months : 360, dr: o.dr, inService: true })));
    return { rows, typed, set: K, drPct: Math.max(0, num(o.dr)) };
  }
  /* The retirement package reckoner: commutation + DCRG + EL encashment (at the pay and DA per day, a month taken as 30 days) for a list of last pays.
     o: R, on, bases, own, months, age (completed years), dr, elDays, gratDa (count the DA in the gratuity pay) */
  function packageReckoner(o) {
    const R = mergeRules(o.R), K = retSetOn(R, o.on) || {}, age = Math.round(num(o.age)), months = Math.max(0, Math.floor(num(o.months))), dr = Math.max(0, num(o.dr)), days = Math.max(0, num(o.elDays)), own = num(o.own);
    const typed = (o.bases || []).map(num).filter(b => b > 0).length > 0;
    const rows = payList(K, o.bases, own).map(base => {
      const da = Math.round(base * dr / 100), b = retBenefits({ R, ret: o.on, months, age: age + 1, emol: base, emolG: o.gratDa ? base + da : base, dr });
      const perDay = r2((base + da) / 30), enc = Math.round(perDay * days);
      return { base, mine: !typed && own > 0 && base === own, pension: b.pension, comm: b.commValue, dcrg: b.grat.amt, dcrgCapped: b.grat.limited && num(K.gratCap) > 0 && b.grat.amt >= num(K.gratCap), enc, total: b.commValue + b.grat.amt + enc, net: b.netNow, restored: b.restored };
    });
    return { rows, typed, set: K, drPct: dr, days, age, ageNext: age + 1, months, gratDa: !!o.gratDa };
  }
  /* The pay-scale reference list: the rows with a name, in the order they are kept */
  function payScaleRows(R) { return (mergeRules(R).payScales || []).filter(x => x && String(x.name || '').trim()); }
  /* Earned leave year by year: opening, credited, lapsed (over the maximum), availed, encashed, closing */
  function elYears(open, leaves, rules, y0, y1) {
    if (!open || !open.date) return [];
    const out = [], L = elLedger(open, leaves, rules, y1 + '-12-31'), rows = L.rows;
    for (let y = Math.max(y0, +open.date.slice(0, 4)); y <= y1; y++) {
      const ys = String(y), inY = rows.filter(r => r.date.slice(0, 4) === ys), before = rows.filter(r => r.date.slice(0, 4) < ys);
      const hasOpen = inY.some(r => r.kind === 'open');
      const opening = hasOpen ? num(open.bal) : (before.length ? before[before.length - 1].bal : 0);
      const sum = f => r2(inY.filter(f).reduce((t, r) => t + (r.kind === 'credit' ? r.d : -r.d), 0));
      out.push({ year: y, opening: r2(opening), credit: sum(r => r.kind === 'credit'), lapsed: r2(inY.reduce((t, r) => t + (r.lost || 0), 0)), availed: sum(r => r.kind === 'avail'), enc: sum(r => r.kind === 'enc'), closing: inY.length ? inY[inY.length - 1].bal : r2(opening) });
    }
    return out;
  }

  /* Karnataka State Government general holidays 2026 as reported for the DPAR notification of 17-11-2025.
     2nd and 4th Saturdays and Sundays are holidays as well. Courts may follow a different calendar, so this is only a starting list. */
  const HOL_KA_2026 = [
    ['2026-01-15', 'Uttarayana Punyakala / Makara Sankranti'], ['2026-01-26', 'Republic Day'], ['2026-03-19', 'Ugadi'], ['2026-03-21', 'Khutub-E-Ramzan'],
    ['2026-03-31', 'Mahaveera Jayanthi'], ['2026-04-03', 'Good Friday'], ['2026-04-14', 'Dr. B.R. Ambedkar Jayanthi'], ['2026-04-20', 'Basava Jayanthi / Akshaya Tritiya'],
    ['2026-05-01', 'May Day'], ['2026-05-28', 'Bakrid'], ['2026-06-26', 'Last day of Moharam'], ['2026-08-15', 'Independence Day'], ['2026-08-26', 'Eid-Milad'],
    ['2026-09-14', 'Varasiddhi Vinayaka Vrata'], ['2026-10-02', 'Gandhi Jayanthi'], ['2026-10-20', 'Mahanavami / Ayudhapooja'], ['2026-10-21', 'Vijayadasami'],
    ['2026-11-10', 'Balipadyami / Deepavali'], ['2026-11-27', 'Kanakadasa Jayanthi'], ['2026-12-25', 'Christmas']
  ].map(x => ({ d: x[0], n: x[1] }));
  /* Karnataka State Government general holidays 2027 (DPAR 12 HHL 2026 dated 21-11-2026) as reported in news; the 18 general holidays.
     Sundays and 2nd / 4th Saturdays are off as well.  The High Court calendar can differ, so this is only a starting list. */
  const HOL_KA_2027 = [
    ['2027-01-15', 'Makara Sankranti / Uttarayana Punya Kala'], ['2027-01-26', 'Republic Day'], ['2027-03-06', 'Maha Shivaratri'], ['2027-03-10', 'Khutub-E-Ramzan'],
    ['2027-03-26', 'Good Friday'], ['2027-04-07', 'Ugadi'], ['2027-04-14', 'Dr. B.R. Ambedkar Jayanthi'], ['2027-05-01', 'May Day'], ['2027-05-17', 'Bakrid'],
    ['2027-06-16', 'Last day of Moharam'], ['2027-09-04', 'Varasiddhi Vinayaka Vrata'], ['2027-09-29', 'Mahalaya Amavasye'], ['2027-10-02', 'Gandhi Jayanthi'],
    ['2027-10-15', 'Valmiki Jayanthi'], ['2027-10-28', 'Naraka Chaturdashi'], ['2027-10-30', 'Deepavali'], ['2027-11-01', 'Kannada Rajyotsava'], ['2027-11-16', 'Kanakadasa Jayanthi']
  ].map(x => ({ d: x[0], n: x[1] }));
  const HOL_KA = { 2026: HOL_KA_2026, 2027: HOL_KA_2027 };

  /* High Court of Karnataka Calendar 2027 (signed by the Registrar General; the district and trial courts follow it).
     hol: the 19 general holidays of the list, and the days declared as holidays in its notes 2 and 3 (1 Jan, 13 Aug, 3 Sep, 29 Oct, 15 Nov).
     The list leaves out the holidays that fall on a Sunday or the 2nd Saturday; those are off anyway.
     rh: the 20 restricted holidays (the Kodagu-only local holidays of its note 2 are not for other districts and are not here).
     vac: summer, Dasara and winter vacation (both days included); the same period is fixed for the civil courts of the State.
     sit: the 4th Saturdays declared as sitting days for the District and Trial Courts (note 5); 19-06-2027 is a sitting day of the High Court only (note 4) and is not a day of the district courts. */
  const HC_CAL_2027 = {
    y: 2027, order: 'High Court of Karnataka Calendar 2027',
    hol: [
      ['2027-01-01', "New Year's Day (declared holiday)"], ['2027-01-15', 'Uttarayana Punyakala / Sankranthi'], ['2027-01-26', 'Republic Day'], ['2027-03-06', 'Mahashivarathri'],
      ['2027-03-10', 'Khutub-E-Ramzan'], ['2027-03-26', 'Good Friday'], ['2027-04-07', 'Chandramana Ugadi'], ['2027-04-14', 'Dr. B.R. Ambedkar Jayanthi'],
      ['2027-05-01', 'May Day (Labour Day)'], ['2027-05-17', 'Bakrid'], ['2027-06-16', 'Last Day of Moharam'], ['2027-08-13', 'Sri Varamahalakshmi Vratha (declared holiday)'],
      ['2027-09-03', 'Swarna Gowri Vratha (declared holiday)'], ['2027-09-04', 'Varasiddhi Vinayaka Vratha'], ['2027-09-29', 'Mahalaya Amavasye'], ['2027-10-02', 'Mahathma Gandhi Jayanthi'],
      ['2027-10-15', 'Maharshi Valmiki Jayanthi'], ['2027-10-28', 'Naraka Chaturdashi'], ['2027-10-29', 'Declared holiday (HC calendar note 3)'], ['2027-10-30', 'Balipadyami / Deepavali'],
      ['2027-11-01', 'Karnataka Rajyothsava'], ['2027-11-15', 'Declared holiday (HC calendar note 3)'], ['2027-11-16', 'Kanakadasa Jayanthi'], ['2027-12-25', 'Christmas Day']
    ],
    rh: [
      ['2027-01-01', "New Year's Day"], ['2027-02-15', 'Sri Madhvanavami'], ['2027-03-05', 'Jamat-Ul-Vida'], ['2027-03-27', 'Holy Saturday'], ['2027-04-15', 'Sri Ramanavami'],
      ['2027-05-10', 'Sri Ramanujacharya Jayanthi'], ['2027-05-11', 'Sri Shankaracharya Jayanthi'], ['2027-05-20', 'Buddha Poornima'], ['2027-08-13', 'Sri Varamahalakshmi Vratha'],
      ['2027-08-16', 'Rig Upakarma'], ['2027-08-17', 'Yajur Upakarma'], ['2027-08-24', 'Sri Krishnajanmashtami'], ['2027-09-03', 'Swarna Gowri Vratha'],
      ['2027-09-08', 'Kanya Mariyamma Jayanthi'], ['2027-09-14', 'Ananta Padmanabha Vratha'], ['2027-09-15', 'Brahma Shri Narayana Guru Jayanthi'], ['2027-09-17', 'Vishwakarma Jayanthi'],
      ['2027-10-18', 'Tula Sankramana'], ['2027-12-13', 'Huttari Festival'], ['2027-12-24', 'Christmas Eve']
    ],
    vac: [
      { k: 'summer', n: 'Summer vacation', from: '2027-04-26', to: '2027-05-22' },
      { k: 'dasara', n: 'Dasara vacation', from: '2027-10-04', to: '2027-10-08' },
      { k: 'winter', n: 'Winter vacation', from: '2027-12-20', to: '2027-12-31' }
    ],
    sit: ['2027-01-23', '2027-02-27', '2027-04-24', '2027-06-26', '2027-07-24'].map(d => [d, 'Sitting day: 4th Saturday (District & Trial Courts)'])
  };
  const HC_CAL = { 2027: HC_CAL_2027 };
  /* Government orders and rules that were uploaded as PDFs, oldest first.  Every number and date below was read from the first / order page of the PDF itself.
     iso = date of the order (''= the paper has no date); refs = orders the paper itself refers to (not uploaded, listed only so they can be found). */
  /* GPF rules and orders (Update 42).  read: 'full' = the text itself was read; 'title' = only the title/period on the Finance Department's list or a news copy was seen, the text was NOT read. */
  const GPF_GOV = [
    { iso: '2016-04-12', no: 'FD 7 MuBhaV 2016', subj: ['GPF ಶಿಲ್ಕಿನ ಬೇಗ ಪಾವತಿ (ಹಣಕಾಸು ಇಲಾಖೆ ಪಟ್ಟಿಯ ಶೀರ್ಷಿಕೆ ಮಾತ್ರ)', 'Early payment of the GPF balance (title on the Finance Dept. list only)'],
      use: ['GPF ಅಂತಿಮ ಪಾವತಿ', 'GPF final payment'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2017-03-25', no: 'FD 29 MuBhaNi 2012', subj: ['ಕರ್ನಾಟಕ ಸಾಮಾನ್ಯ ಭವಿಷ್ಯ ನಿಧಿ ನಿಯಮಗಳು, 2016 — ಅಧಿಸೂಚನೆ (ಚಂದಾ, ಬಡ್ಡಿ, ಮುಂಗಡ, ಕಂತು, ಭಾಗಶಃ ಹಿಂಪಡೆತ, ಅಂತಿಮ ಪಾವತಿ)', 'The Karnataka General Provident Funds Rules, 2016 — notification (subscription, interest, advance, recovery, part-final withdrawal, final payment)'],
      use: ['GPF ಪಾಸ್‌ಬುಕ್, ಮುಂಗಡ, ಹಿಂಪಡೆತ, ಚಂದಾ, ನಿಯಮ ಪರದೆ', 'GPF passbook, advance, withdrawal, subscription, rules screen'], file: 'The Karnataka General Provident Funds Rules, 2016 (80 pages) — rules 2, 4, 11 to 19, 24 to 36 read in the notified text', read: 'full',
      refs: ['Karnataka Act 14 of 1990, s.3 and s.8; Provident Funds Act 1925, s.8', 'ಕರಡು: FD 29 MuBhaNi 2012 (21-02-2017)'] },
    { iso: '2020-10-20', no: 'FD 15 MuBhaNi 2018', subj: ['KGPF ನಿಯಮಗಳ ನಿಯಮ 19 (ಅಂತಿಮ ಹಿಂಪಡೆತ) ಕ್ಕೆ ತಿದ್ದುಪಡಿ (ಹಣಕಾಸು ಇಲಾಖೆ ಪಟ್ಟಿಯ ಶೀರ್ಷಿಕೆ ಮಾತ್ರ — ಏನು ಬದಲಾಯಿತು ಎಂದು ಓದಿಲ್ಲ)', 'Amendment of Rule 19 (final withdrawal) of the KGPF Rules (title on the Finance Dept. list only — what changed was not read)'],
      use: ['GPF ಅಂತಿಮ ಪಾವತಿ', 'GPF final payment'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2020-11-12', no: 'FD 7 MuBhaNi 2020', subj: ['GPF ಬಡ್ಡಿ ದರ 7.1%: 01-10-2020 ರಿಂದ ತ್ರೈಮಾಸಿಕ ಅಂತ್ಯದವರೆಗೆ (ಪಟ್ಟಿಯಲ್ಲಿ "30-12-2020" ಎಂದಿದೆ; ಶೀರ್ಷಿಕೆ ಮಾತ್ರ)', 'GPF interest 7.1% for the quarter from 01-10-2020 (the list says "30-12-2020"; title only)'],
      use: ['GPF ಬಡ್ಡಿ ದರ', 'GPF interest rate'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2020-12-30', no: 'FD 15 MuBhaNi 2018', subj: ['KGPF ನಿಯಮಗಳು 2016 ಕ್ಕೆ ತಿದ್ದುಪಡಿ ಅಧಿಸೂಚನೆ (ಶೀರ್ಷಿಕೆ ಮಾತ್ರ — ಪಠ್ಯ ಓದಿಲ್ಲ; 20-10-2020 ರ ನಿಯಮ 19 ತಿದ್ದುಪಡಿಯ ಅಂತಿಮ ರೂಪ ಇರಬಹುದು, ಖಚಿತವಿಲ್ಲ)', 'Notification amending the KGPF Rules, 2016 (title only — text not read; it may be the final form of the Rule 19 amendment of 20-10-2020, not certain)'],
      use: ['GPF ನಿಯಮಗಳು', 'GPF rules'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2021-02-06', no: 'FD 07 MuBhaNi 2020', subj: ['GPF ಬಡ್ಡಿ ದರ 7.1%: 01-01-2021 ರಿಂದ 31-03-2021 (ಶೀರ್ಷಿಕೆ ಮಾತ್ರ)', 'GPF interest 7.1% for 01-01-2021 to 31-03-2021 (title only)'],
      use: ['GPF ಬಡ್ಡಿ ದರ', 'GPF interest rate'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2024-05-27', no: 'FD 08 MUB 2023', subj: ['ವರ್ಷಕ್ಕೆ ₹5 ಲಕ್ಷ ಮೀರಿದ GPF ಚಂದಾದ ಬಡ್ಡಿಗೆ ತೆರಿಗೆ (AG Karnataka ತಾಣದ ಉಲ್ಲೇಖದಂತೆ; ಆದೇಶ ಪಠ್ಯ ಓದಿಲ್ಲ). ಹಣಕಾಸು ಇಲಾಖೆ ಪಟ್ಟಿಯಲ್ಲಿ ಈ ಆದೇಶ 23-07-2024 ಎಂದಿದೆ; AG ತಾಣ 27-05-2024 ಎನ್ನುತ್ತದೆ', 'Interest on GPF subscription above ₹5 lakh a year is taxable (as quoted on the AG Karnataka site; order text not read). The Finance Dept. list shows this order as FD 08 MuBhaNi 2023 dated 23-07-2024 — the AG site says 27-05-2024'],
      use: ['GPF ತೆರಿಗೆ ಟಿಪ್ಪಣಿ', 'GPF tax note'], file: 'AG Karnataka web page (quoted)', read: 'title' },
    { iso: '2024-11-11', no: 'FD 03 MuBhaNi 2023', subj: ['ಕರ್ನಾಟಕ ಸಾಮಾನ್ಯ ಭವಿಷ್ಯ ನಿಧಿ (ತಿದ್ದುಪಡಿ) ನಿಯಮಗಳು, 2024: ಮಂಜೂರು ಅಧಿಕಾರಿಗಳ ಪಟ್ಟಿ (Schedule) ಬದಲಿ. ತಾತ್ಕಾಲಿಕ ಮುಂಗಡ (ನಿಯಮ 16, 17): ಜಂಟಿ ನಿರ್ದೇಶಕರು/ನಿಯಂತ್ರಣಾಧಿಕಾರಿಗಳು ಮತ್ತು ಜಿಲ್ಲಾ ಮಟ್ಟದ ಇತರ ಅಧಿಕಾರಿಗಳು — ಮಂಜೂರು ದಿನದ ಶಿಲ್ಕಿನ ಗರಿಷ್ಠ 80%. ಭಾಗಶಃ ಹಿಂಪಡೆತ (ನಿಯಮ 27, ನಿಯಮ 26 ರೊಂದಿಗೆ): ಇಬ್ಬರಿಗೂ ಶಿಲ್ಕಿನ ಗರಿಷ್ಠ 90%. ಗೆಜೆಟ್ ಪ್ರಕಟಣೆಯಿಂದ ಜಾರಿ. (ಪ್ರಕಟಿತ PDF ಯ ಈ ಭಾಗ ಓದಿದೆ; ಇಲಾಖಾ ಮುಖ್ಯಸ್ಥರ ಸಾಲು ಮತ್ತು ಉಳಿದ ಪುಟಗಳು ಕಂಡಿಲ್ಲ)', 'Karnataka General Provident Fund (Amendment) Rules, 2024: the Schedule of sanctioning authorities is substituted. Temporary advances (Rules 16, 17): Joint Directors / Controlling Officers and other district-level officers — at most 80% of the balance on the date of sanction. Part-final withdrawals (Rule 27 read with Rule 26): both — at most 90% of the balance. In force from the date of publication in the Gazette. (This part of the published PDF was read; the row for Heads of Department and any other pages were not seen)'],
      use: ['ಮಂಜೂರು ಅಧಿಕಾರಿ ಮಿತಿ, ಮುಂಗಡ ಮತ್ತು ಹಿಂಪಡೆತ ಪರದೆ', 'Sanctioning-authority limit, advance and withdrawal screens'], file: 'upload.indiacode.nic.in — the Gazette PDF (text seen in search extracts); Finance Dept. list', read: 'part',
      refs: ['ಕರಡು: FD 3 MuBhaNi 2023 (31-07-2024), ಗೆಜೆಟ್ ಭಾಗ IV-A 07-08-2024', 'Draft: FD 3 MuBhaNi 2023 (31-07-2024), Gazette Part IV-A of 07-08-2024'] },
    { iso: '2025-02-12', no: 'FD 03 MuBhaNi 2025', subj: ['GPF ಭಾಗಶಃ ಮತ್ತು ಅಂತಿಮ ಹಿಂಪಡೆತ authorization ಪ್ರತಿಗಳನ್ನು ವೀಕ್ಷಿಸಲು/ಡೌನ್‌ಲೋಡ್ ಮಾಡಲು ಸುತ್ತೋಲೆ (ಶೀರ್ಷಿಕೆ ಮಾತ್ರ)', 'Circular on viewing and downloading the GPF authorisation copies of part-final and final withdrawals (title only)'],
      use: ['GPF ಹಿಂಪಡೆತ (ಮಾಹಿತಿ)', 'GPF withdrawal (information)'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2026-03-16', no: 'FD 8 MuBhaNi 2025', subj: ['ಕರ್ನಾಟಕ ಸಾಮಾನ್ಯ ಭವಿಷ್ಯ ನಿಧಿ (ತಿದ್ದುಪಡಿ) ನಿಯಮಗಳು — ಹಣಕಾಸು ಇಲಾಖೆ ಪಟ್ಟಿಯಲ್ಲಿ "ತಿದ್ದುಪಡಿ ನಿಯಮಗಳು-2025". ಇದರ ಕರಡು (08-12-2025, ಗೆಜೆಟ್ 08-01-2026) ಕುರಿತ ಸುದ್ದಿ ವರದಿ ಓದಿದೆ: ನಮೂನೆ-1 (ಭವಿಷ್ಯ ನಿಧಿಗೆ ಸೇರುವ ಅರ್ಜಿ) ಕೋಷ್ಟಕಕ್ಕೆ ಹೊಸ ಅಂಕಣಗಳು — 1A ಆಧಾರ್ ಸಂಖ್ಯೆ, 1B KGID ಸಂಖ್ಯೆ; ಗೆಜೆಟ್ ಪ್ರಕಟಣೆಯಿಂದ ಜಾರಿ. ಲೆಕ್ಕಾಚಾರದ ಯಾವ ನಿಯಮವೂ ಬದಲಾಗಿಲ್ಲ ಎಂದು ವರದಿ ಹೇಳುತ್ತದೆ; ಆದೇಶದ ಮೂಲ ಪಠ್ಯ ಓದಿಲ್ಲ', 'Karnataka General Provident Funds (Amendment) Rules — on the Finance Dept. list as "Amendment Rules-2025". A news report on its draft (08-12-2025, Gazette 08-01-2026) was read: new columns in the Form-1 table (the application for admission to the Fund) — 1A Aadhaar number, 1B KGID number; in force from Gazette publication. The report mentions no change to any calculation rule; the order\'s own text was not read'],
      use: ['ಮಾಹಿತಿ (ನಮೂನೆ-1 ಮಾತ್ರ)', 'Information (Form-1 only)'], file: 'finance.karnataka.gov.in list; news reports (mastermitra, needsofpublic); Kannada scan on mahitiguru / ksge', read: 'part' },
    { iso: '2026-03-23', no: 'FD 2 MuBhaNi 2025', subj: ['ಕರ್ನಾಟಕ ಸಾಮಾನ್ಯ ಭವಿಷ್ಯ ನಿಧಿ (ತಿದ್ದುಪಡಿ) ನಿಯಮಗಳು — ಹಣಕಾಸು ಇಲಾಖೆ ಪಟ್ಟಿಯಲ್ಲಿ "ತಿದ್ದುಪಡಿ ನಿಯಮಗಳು-2026" (ಶೀರ್ಷಿಕೆ ಮಾತ್ರ — ಪಠ್ಯ ಓದಿಲ್ಲ; ಇದು ಮೇಲಿನ ಆದೇಶದ್ದೇ ಅಂತಿಮ ರೂಪವೋ ಬೇರೆಯೋ ಖಚಿತವಿಲ್ಲ)', 'Karnataka General Provident Funds (Amendment) Rules — on the Finance Dept. list as "Amendment Rules-2026" (title only — text not read; whether it is the final form of the order above or a separate one is not certain)'],
      use: ['GPF ನಿಯಮಗಳು (ಬದಲಾವಣೆ ತಿಳಿಯಲು ಪಠ್ಯ ಬೇಕು)', 'GPF rules (the text is needed to see what changed)'], file: 'finance.karnataka.gov.in list', read: 'title' },
    { iso: '2025-07-30', no: 'FD 07 MuBhaNi 2025', subj: ['GPF ಬಡ್ಡಿ ದರ 7.1%: 01-07-2025 ರಿಂದ 30-09-2025 (ಹಣಕಾಸು ಇಲಾಖೆ ಪಟ್ಟಿಯ ಶೀರ್ಷಿಕೆ)', 'GPF interest 7.1% for 01-07-2025 to 30-09-2025 (title on the Finance Dept. list)'],
      use: ['GPF ಬಡ್ಡಿ ದರ', 'GPF interest rate'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2025-11-10', no: 'FD 07 MuBhaNi 2025', subj: ['GPF ಬಡ್ಡಿ ದರ 7.1%: 01-10-2025 ರಿಂದ 31-12-2025 (ಹಣಕಾಸು ಇಲಾಖೆ ಪಟ್ಟಿಯ ಶೀರ್ಷಿಕೆ)', 'GPF interest 7.1% for 01-10-2025 to 31-12-2025 (title on the Finance Dept. list)'],
      use: ['GPF ಬಡ್ಡಿ ದರ', 'GPF interest rate'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2026-02-11', no: '(ಸಂಖ್ಯೆ ನೋಡಿಲ್ಲ / number not seen)', subj: ['GPF ಬಡ್ಡಿ ದರ 7.1%: 01-01-2026 ರಿಂದ 31-03-2026 (ksge.in ವರದಿ 11-02-2026; ಆದೇಶ ಸಂಖ್ಯೆ ಮತ್ತು ದಿನಾಂಕ ನೋಡಿಲ್ಲ — ದಿನಾಂಕ ವರದಿಯದು)', 'GPF interest 7.1% for 01-01-2026 to 31-03-2026 (ksge.in report of 11-02-2026; the order number and date were not seen — the date is the report\'s)'],
      use: ['GPF ಬಡ್ಡಿ ದರ', 'GPF interest rate'], file: 'ksge.in news post', read: 'title' },
    { iso: '2026-04-29', no: 'FD 05 MuBhaNi 2026', subj: ['GPF ಬಡ್ಡಿ ದರ 7.1%: 01-04-2026 ರಿಂದ 30-06-2026 (ಹಣಕಾಸು ಇಲಾಖೆ ಪಟ್ಟಿಯ ಶೀರ್ಷಿಕೆ)', 'GPF interest 7.1% for 01-04-2026 to 30-06-2026 (title on the Finance Dept. list)'],
      use: ['GPF ಬಡ್ಡಿ ದರ', 'GPF interest rate'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2026-06-10', no: 'FD 06 MuBhaNi 2026', subj: ['GPF ಖಾತೆಯಿಂದ ಹೆಚ್ಚು ಪಾವತಿ ಆಗಿ ಶಿಲ್ಕು ಋಣಾತ್ಮಕ ಆದಾಗ (ಶೀರ್ಷಿಕೆ ಮಾತ್ರ). ನಿಯಮ 15(7): ಹೆಚ್ಚು ಡ್ರಾ ಮೊತ್ತಕ್ಕೆ ಸಾಮಾನ್ಯ ದರಕ್ಕಿಂತ 2.5% ಹೆಚ್ಚು ಬಡ್ಡಿ', 'Over-payment from a GPF account leading to a minus balance (title only). Rule 15(7): interest 2.5% above the normal rate on an overdrawn amount'],
      use: ['GPF ಶಿಲ್ಕು ಋಣಾತ್ಮಕ (ಮಾಹಿತಿ)', 'GPF minus balance (information)'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2026-08-06', no: 'FD 05 MUB 2026', subj: ['GPF ಬಡ್ಡಿ ದರ 7.1%: 01-07-2026 ರಿಂದ 30-09-2026 (ಹಣಕಾಸು ಇಲಾಖೆ ಪಟ್ಟಿಯ ಶೀರ್ಷಿಕೆ)', 'GPF interest 7.1% for 01-07-2026 to 30-09-2026 (title on the Finance Dept. list)'],
      use: ['GPF ಬಡ್ಡಿ ದರ', 'GPF interest rate'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2026-11-02', no: 'FD 5 MuBaNi 2026', subj: ['GPF ಬಡ್ಡಿ ದರ 7.1%: 01-10-2026 ರಿಂದ 31-12-2026 (ಹಣಕಾಸು ಇಲಾಖೆ ಪಟ್ಟಿಯ ಶೀರ್ಷಿಕೆ)', 'GPF interest 7.1% for 01-10-2026 to 31-12-2026 (title on the Finance Dept. list)'],
      use: ['GPF ಬಡ್ಡಿ ದರ', 'GPF interest rate'], file: 'finance.karnataka.gov.in — GPF/GIS/HBA/KGID list', read: 'title' },
    { iso: '2026-07-03', no: 'F.No. 5(3)-B(PD)/2023', subj: ['ಕೇಂದ್ರ ಹಣಕಾಸು ಸಚಿವಾಲಯದ ನಿರ್ಣಯ: GPF ಮತ್ತು ಸಮಾನ ನಿಧಿಗಳಿಗೆ 7.1%: 01-07-2026 ರಿಂದ 30-09-2026 (e-Gazette ನಲ್ಲಿ ಓದಿದೆ). ಇದೇ ರೀತಿ 01-10-2026 ರಿಂದ 31-12-2026 ಕ್ಕೂ 7.1%. ಕರ್ನಾಟಕದ ಸ್ವಂತ ಆದೇಶಗಳು: FD 05 MUB 2026 (06-08-2026) ಮತ್ತು FD 5 MuBaNi 2026 (02-11-2026) — ಮೇಲೆ ಇವೆ', 'Central Finance Ministry resolution: 7.1% on GPF and similar funds from 01-07-2026 to 30-09-2026 (read in the e-Gazette); likewise 7.1% for 01-10-2026 to 31-12-2026. Karnataka\'s own orders for these quarters: FD 05 MUB 2026 (06-08-2026) and FD 5 MuBaNi 2026 (02-11-2026) — listed above'],
      use: ['GPF ಬಡ್ಡಿ ದರ', 'GPF interest rate'], file: 'egazette.gov.in (Q2 2026-27) and staffnews.in copy (Q3)', read: 'full' }
  ];
  /* The Rules, 2016, rule by rule: what the app follows (summary in the app's words; the rule numbers are those of the notified text) */
  const GPF_RULE_TXT = [
    { r: '4', t: ['01-04-2006 ರಂದು ಅಥವಾ ನಂತರ ಸೇವೆಗೆ ಸೇರಿದವರು GPF ಗೆ ಅರ್ಹರಲ್ಲ.', 'Those who joined service on or after 01-04-2006 are not eligible for the Fund.'] },
    { r: '11(7), 12(9)(i)', t: ['ನಿವೃತ್ತಿಗೆ 6 ತಿಂಗಳ ಮೊದಲು ಚಂದಾ ವಸೂಲಿ ನಿಲ್ಲುತ್ತದೆ.', 'Recovery of the subscription stops six months before retirement.'] },
    { r: '12(1), (5)', t: ['ಕನಿಷ್ಠ ಮಾಸಿಕ ಚಂದಾ = ಹುದ್ದೆಯ ವೇತನ ಶ್ರೇಣಿಯ ಸರಾಸರಿಯ 4%; ಪೂರ್ಣ ರೂಪಾಯಿಗಳಲ್ಲಿ.', 'Least monthly subscription = 4% of the mean of the time scale of pay of the post; in whole rupees.'] },
    { r: '12(2), (3), (6)', t: ['ಹೆಚ್ಚಿನ ಚಂದಾ ಐಚ್ಛಿಕ — ಹುದ್ದೆಯ basic pay ಮೀರಬಾರದು. ಬಡ್ತಿ ಆದರೆ ಹೊಸ ಶ್ರೇಣಿಯ ಕನಿಷ್ಠಕ್ಕೆ ಹೆಚ್ಚಿಸಬೇಕು. ಸರಾಸರಿ ವೇತನ ಹಿಂದಿನ ಮಾರ್ಚ್ 31 ರಂದು ಇದ್ದದ್ದು.', 'A higher subscription is optional — not above the basic pay of the post. On promotion it is raised to the new scale\'s least. The average pay is that on the 31st March before.'] },
    { r: '12(8)', t: ['ವರ್ಷದಲ್ಲಿ ಒಮ್ಮೆ ಮಾತ್ರ ಚಂದಾ ದರ ಹೆಚ್ಚಿಸಬಹುದು ಅಥವಾ ಕಡಿಮೆ ಮಾಡಬಹುದು; ಆ ವರ್ಷ ಅದು ಬದಲಾಗದು.', 'The rate may be raised or lowered once in a year and stays unchanged for that year.'] },
    { r: '15(1)', t: ['ಬಡ್ಡಿ ದರವನ್ನು ಸರ್ಕಾರ ಕಾಲಕಾಲಕ್ಕೆ ನಿಗದಿ ಮಾಡುತ್ತದೆ (ತ್ರೈಮಾಸಿಕ ಆದೇಶ — ಕೆಳಗಿನ ಆದೇಶ ಪಟ್ಟಿ ನೋಡಿ).', 'Government fixes the rate of interest from time to time (quarterly orders — see the order list).'] },
    { r: '15(2)', t: ['ಬಡ್ಡಿ ಪ್ರತಿ ವರ್ಷದ ಕೊನೆಯ ದಿನ ಖಾತೆಗೆ ಸೇರುತ್ತದೆ: (i) ಹಿಂದಿನ ವರ್ಷದ ಕೊನೆಯ ಶಿಲ್ಕಿಗೆ (ಈ ವರ್ಷ ಹಿಂಪಡೆದದ್ದನ್ನು ಕಳೆದು) 12 ತಿಂಗಳು; (ii) ಹಿಂಪಡೆದ ಮೊತ್ತಕ್ಕೆ ವರ್ಷದ ಆರಂಭದಿಂದ ಹಿಂಪಡೆದ ತಿಂಗಳ ಹಿಂದಿನ ತಿಂಗಳ ಕೊನೆಯವರೆಗೆ; (iii) ನಂತರ ಜಮೆ ಆದ ಮೊತ್ತಕ್ಕೆ ಜಮೆ ದಿನದಿಂದ ವರ್ಷದ ಕೊನೆಯವರೆಗೆ; (iv) ಒಟ್ಟು ಬಡ್ಡಿ ಹತ್ತಿರದ ರೂಪಾಯಿಗೆ (50 ಪೈಸೆ ಮೇಲಕ್ಕೆ).', 'Interest is credited on the last day of each year: (i) twelve months on the balance of the last day of the preceding year, less what is withdrawn in the year; (ii) on a sum withdrawn, from the start of the year to the end of the month before the withdrawal; (iii) on later credits, from the date of deposit to the end of the year; (iv) the total is rounded to the nearest rupee (50 paise upward).'] },
    { r: '15(3)', t: ['ಜಮೆ ದಿನಾಂಕ: ಸಂಬಳದಿಂದ ವಸೂಲಿ ಆದ ತಿಂಗಳ 1ನೇ ತಾರೀಖು; ಸಂಬಳ ತಡವಾದರೆ ಅದು ಬರಬೇಕಾಗಿದ್ದ ತಿಂಗಳಿನಿಂದ; ಸಂಬಳ ತಿಂಗಳ ಕೊನೆಯ ಕೆಲಸದ ದಿನ ಡ್ರಾ ಆದರೆ ಚಂದಾ ಮುಂದಿನ ತಿಂಗಳ 1ನೇ ತಾರೀಖಿಗೆ ಜಮೆ ಎಂದು ಪರಿಗಣನೆ (ಎರಡನೇ ಷರತ್ತು).', 'Date of deposit: the 1st of the month in which it is recovered from the emoluments; if the pay is late, from the month it was due; if the pay of a month is drawn on the last working day of that month, the subscription is deemed deposited on the 1st of the next month (second proviso).'] },
    { r: '15(4)', t: ['ಅಂತಿಮ ಪಾವತಿಗೆ ಬಡ್ಡಿ: ಪಾವತಿ ತಿಂಗಳ ಹಿಂದಿನ ತಿಂಗಳ ಕೊನೆಯವರೆಗೆ ಅಥವಾ ಪಾವತಿಗೆ ಕಾರಣವಾದ ದಿನದಿಂದ 6 ತಿಂಗಳವರೆಗೆ.', 'Interest on a final payment: to the end of the month before the payment, or up to 6 months from the date that made it payable.'] },
    { r: '15(7)', t: ['ಹೆಚ್ಚು ಡ್ರಾ ಆದ ಮೊತ್ತ ಒಮ್ಮೆಗೇ ವಾಪಸ್; ಬಡ್ಡಿ ಸಾಮಾನ್ಯ ದರಕ್ಕಿಂತ 2.5% ಹೆಚ್ಚು.', 'An overdrawn amount is repaid in one sum; interest 2.5% above the normal rate.'] },
    { r: '16(a)', t: ['ಮುಂಗಡದ ಕಾರಣಗಳು: ದೀರ್ಘ ಅನಾರೋಗ್ಯ; ಆರೋಗ್ಯ/ಶಿಕ್ಷಣಕ್ಕೆ ವಿದೇಶ ಪ್ರಯಾಣ; ಮದುವೆ, ಅಂತ್ಯಕ್ರಿಯೆ, ಮೊದಲ ವಾರ್ಷಿಕ ಶ್ರಾದ್ಧ ಮುಂತಾದ ಕಡ್ಡಾಯ ಖರ್ಚು (ತನ್ನ ಮದುವೆಗೂ ಸಾಧ್ಯ); ವಿದೇಶದಲ್ಲಿ ಶಿಕ್ಷಣ; ಭಾರತದಲ್ಲಿ 3 ವರ್ಷಕ್ಕೆ ಕಡಿಮೆಯಿಲ್ಲದ ವೈದ್ಯಕೀಯ/ಇಂಜಿನಿಯರಿಂಗ್/ತಾಂತ್ರಿಕ ಕೋರ್ಸ್ (ಈ ಎರಡಕ್ಕೆ 6 ತಿಂಗಳಿಗೊಮ್ಮೆ). ವಿಶೇಷ ಸಂದರ್ಭದಲ್ಲಿ ಸರ್ಕಾರ ಬೇರೆ ಕಾರಣಕ್ಕೂ ಮಂಜೂರು ಮಾಡಬಹುದು.', 'Reasons for an advance: prolonged illness; overseas passage for health or education; obligatory expenses for marriage, funeral, first annual shraddha etc. (the subscriber\'s own marriage too); education outside India; medical, engineering or technical courses of at least 3 years in India (these two once in six months). Government may sanction for other reasons in special circumstances.'] },
    { r: '16(b), (c), (e)', t: ['ಅಂತಿಮ ಹಿಂಪಡೆತ ಅರ್ಜಿ AG ಗೆ ಹೋದ ನಂತರ ಮುಂಗಡ ಇಲ್ಲ; ಮಂಜೂರು ಮಾಡುವವರು ಕಾರಣವನ್ನು ಬರೆದಿಡಬೇಕು; ಶಿಲ್ಕನ್ನು ಗಮನಿಸಬೇಕು.', 'No advance after the final-withdrawal application has gone to the AG; the sanctioning authority records the reason in writing and has regard to the balance.'] },
    { r: '16(d)', t: ['ಅಧಿಸೂಚಿತ ಪಠ್ಯವನ್ನು (PDF ಪುಟ 20, ಚಿತ್ರವಾಗಿ ಓದಿದೆ) ಇರುವಂತೆ ಹೇಳಿದರೆ: "ವಿಶೇಷ ಕಾರಣ ಹೊರತು, ಶಿಲ್ಕಿನ ಗರಿಷ್ಠ ಎಂಬತ್ತು ಶೇಕಡಾ ... ಅಥವಾ ಹಿಂದಿನ ಎಲ್ಲಾ ಮುಂಗಡಗಳ ಕೊನೆಯ ವಾಪಸ್‌ನ ನಂತರ ಕನಿಷ್ಠ ಹನ್ನೆರಡು ತಿಂಗಳ ನಂತರ ಮಾತ್ರ" ಎಂದಿದೆ. ಈ ಪಠ್ಯದಲ್ಲಿ "6 ತಿಂಗಳ ವೇತನ" ಎಂಬ ಪದಗಳೇ ಇಲ್ಲ (ಅದು ಸ್ಕ್ಯಾನ್ ದೋಷವಲ್ಲ — ಪ್ರಕಟಿತ ವಾಕ್ಯದಲ್ಲೇ ಇಲ್ಲ). "6 ತಿಂಗಳ ವೇತನ ಅಥವಾ 80%, ಕಡಿಮೆಯದು" ಎಂಬುದು AG Karnataka ತಾಣದ ಪಠ್ಯದಿಂದ (ಹಳೆಯ 1957 ನಿಯಮದ ಆಧಾರ). ಆದ್ದರಿಂದ ಈ app ನಲ್ಲಿ 6 ತಿಂಗಳು ಎಂಬುದು ತಿದ್ದಬಹುದಾದ ಮಿತಿ; 80% ಮತ್ತು 12 ತಿಂಗಳ ಅಂತರ ಅಧಿಸೂಚಿತ ನಿಯಮದಿಂದಲೇ.', 'The notified text (page 20 of the PDF, read from the page image) says in substance: "except for special reasons, [the advance is] subject to a maximum of eighty percent of the balance ... or be granted until at least twelve months after the final repayment of all previous advances". The words "six months\' pay" are not in this text — this is not a scan fault; they are missing from the published sentence itself. "Six months\' pay or 80%, whichever is less" comes from the AG Karnataka site (based on the older 1957 rule). So in this app six months is an editable limit; the 80% and the 12-month gap are from the notified rule itself.'] },
    { r: '16 Note 1', t: ['ಹಿಂದಿನ ಮುಂಗಡದ ಕೊನೆಯ ಕಂತು ವಸೂಲಿ ಆಗುವ ಮೊದಲು ಹೊಸ ಮುಂಗಡ ಮಂಜೂರಾದರೆ, ಹಿಂದಿನ ಬಾಕಿ ಹೊಸದಕ್ಕೆ ಸೇರಿ ಕಂತುಗಳು ಒಟ್ಟು ಮೊತ್ತದ ಮೇಲೆ ಮರುನಿಗದಿ ಆಗುತ್ತವೆ.', 'If a new advance is sanctioned before the last instalment of an earlier one is repaid, the unrecovered balance is added to it and the instalments are refixed on the total.'] },
    { r: '17', t: ['ಕಾನೂನು ವೆಚ್ಚದ ಮುಂಗಡ: 3 ತಿಂಗಳ ವೇತನ, ಯಾವ ಸಂದರ್ಭದಲ್ಲೂ ಶಿಲ್ಕಿನ ಅರ್ಧ ಮೀರಬಾರದು. ವೈಯಕ್ತಿಕ ವಿಷಯಕ್ಕೆ ಅಥವಾ ಸೇವಾ ಕುಂದುಕೊರತೆ/ದಂಡನೆ ವಿರುದ್ಧ ಸರ್ಕಾರದ ಮೇಲೆ ದಾವೆಗೆ ಇಲ್ಲ.', 'Legal-expenses advance: up to three months\' pay, never above half of the balance. Not for a private matter, nor for suing Government on a service grievance or a penalty.'] },
    { r: '18(1)', t: ['ಸಮಾನ ಮಾಸಿಕ ಕಂತುಗಳು, ಪ್ರತಿ ಕಂತು ಪೂರ್ಣ ರೂಪಾಯಿ (ಇದಕ್ಕಾಗಿ ಮುಂಗಡ ಮೊತ್ತ ಸ್ವಲ್ಪ ಹೆಚ್ಚು ಅಥವಾ ಕಡಿಮೆ ಆಗುತ್ತದೆ); 12 ಕ್ಕಿಂತ ಕಡಿಮೆ ಇಲ್ಲ (ನೌಕರನೇ ಬಯಸಿದರೆ ಹೊರತು), 40 ಕ್ಕಿಂತ ಹೆಚ್ಚಿಲ್ಲ; ತಿಂಗಳಿಗೆ ಒಂದಕ್ಕಿಂತ ಹೆಚ್ಚು ಕಂತನ್ನೂ ಕಟ್ಟಬಹುದು.', 'Equal monthly instalments, each in whole rupees (the advance is raised or reduced a little for this); not fewer than 12 unless the subscriber elects, not more than 40; more than one instalment may be paid in a month.'] },
    { r: '18(2)', t: ['ವಸೂಲಿ ಪೂರ್ಣ ತಿಂಗಳ ವೇತನ ಸಿಗುವ ಮೊದಲ ತಿಂಗಳಿಂದ. ಜೀವನಾಧಾರ ಭತ್ಯೆ ಅಥವಾ 10 ದಿನ ಮತ್ತು ಹೆಚ್ಚು ಅರ್ಧ ವೇತನ ಅಥವಾ ಕಡಿಮೆಯ ರಜೆಯಲ್ಲಿ ಇದ್ದರೆ ಒಪ್ಪಿಗೆ ಇಲ್ಲದೆ ವಸೂಲಿ ಇಲ್ಲ.', 'Recovery starts from the first month in which a full month\'s pay is drawn. No recovery without consent during subsistence grant or leave of 10 days or more on half pay or less.'] },
    { r: '12(9)(iii),(iv), 18(5)', t: ['ಸೇವೆಯ ಕೊನೆಯ 6 ತಿಂಗಳಲ್ಲಿ ಮುಂಗಡ ಇಲ್ಲ; ನಿವೃತ್ತಿಗೆ ಮೊದಲಿನ 6 ತಿಂಗಳು ವಸೂಲಿ ಇಲ್ಲ; ಕಂತುಗಳನ್ನು ನಿವೃತ್ತಿಗೆ 6 ತಿಂಗಳ ಮೊದಲೇ ಮುಂಗಡ ಪೂರ್ಣ ವಸೂಲಿ ಆಗುವಂತೆ ನಿಗದಿ ಮಾಡಬೇಕು.', 'No advance in the last six months of service; no recovery in the six months before retirement; the instalments are fixed so that the advance is recovered fully six months before retirement.'] },
    { r: '12(9)(ii), 19', t: ['ಅಂತಿಮ ಹಿಂಪಡೆತ ಅರ್ಜಿಗಳನ್ನು ನಿವೃತ್ತಿಗೆ 2 ತಿಂಗಳ ಮೊದಲು AG ಗೆ ಕಳುಹಿಸಬೇಕು.', 'Final-withdrawal applications go to the AG two months before retirement.'] },
    { r: '26(2)', t: ['ಭಾಗಶಃ ಹಿಂಪಡೆತ: ನಿವೃತ್ತಿಗೆ 10 ವರ್ಷ ಮೊದಲಿಂದ, ಅಥವಾ 20 ವರ್ಷ ಸೇವೆ ಮುಗಿದಾಗ — ಯಾವುದು ಮೊದಲೋ ಆಗ.', 'Part-final withdrawal: from ten years before superannuation or after twenty years of service, whichever is earlier.'] },
    { r: '27, 28', t: ['ಮನೆ ಕಟ್ಟಲು/ಖರೀದಿ/ಮನೆ ಸಾಲ ತೀರಿಸಲು: ಶಿಲ್ಕಿನ 90% ಅಥವಾ ನಿಜವಾದ ವೆಚ್ಚ — ಕಡಿಮೆ ಇರುವುದು (ಸಾಲ 12 ತಿಂಗಳ ಒಳಗೆ ತೆಗೆದದ್ದು). ನಿವೇಶನ: ಅದೇ ಮಿತಿ, ಹೆಚ್ಚೆಂದರೆ 3 ಕಂತು; ಅದರಲ್ಲಿ ಮನೆ ಕಟ್ಟಲು: 90% ಅಥವಾ 12 ತಿಂಗಳ ವೇತನ ಅಥವಾ ವೆಚ್ಚ — ಕಡಿಮೆ. ಹೆಚ್ಚು ಡ್ರಾ ಆದರೆ 5% ಬಡ್ಡಿ ಸಹಿತ ಒಮ್ಮೆಗೇ ವಾಪಸ್.', 'House — building, buying, repaying a loan taken within 12 months: 90% of the balance or the actual cost, whichever is less. Site: the same limit, in at most 3 instalments; building on it: 90%, or twelve months\' pay, or the cost — the least. Any excess is refunded at once with 5% interest.'] },
    { r: '29', t: ['ಉನ್ನತ ಶಿಕ್ಷಣ: ಶಿಲ್ಕಿನ 90%; 6 ತಿಂಗಳಿಗೊಮ್ಮೆ, ವರ್ಷಕ್ಕೆ ಎರಡಕ್ಕಿಂತ ಹೆಚ್ಚು ಬಾರಿ ಇಲ್ಲ; ಇದು ಮುಂಗಡ 16(a)(iv),(v) ಬದಲಿಗೆ.', 'Higher education: 90% of the balance; once in six months and at most twice in a financial year; in place of the advances under 16(a)(iv), (v).'] },
    { r: '30', t: ['ಮದುವೆ: ಶಿಲ್ಕಿನ 90%; ಮದುವೆ ತಿಂಗಳಿಗೆ 3 ತಿಂಗಳು ಮೊದಲಿನಿಂದ; ಒಂದು ತಿಂಗಳ ಒಳಗೆ ಬಳಕೆ ಪ್ರಮಾಣಪತ್ರ; ಒಂದೇ ಮದುವೆಗೆ ಹಿಂಪಡೆತ ಅಥವಾ ಮುಂಗಡ — ಎರಡೂ ಅಲ್ಲ.', 'Marriage: 90% of the balance; from three months before the month of marriage; a utilisation certificate within a month; for one marriage a withdrawal or an advance — not both.'] },
    { r: '31', t: ['ವಾಹನ ನೋಂದಣಿ ಠೇವಣಿ: basic ಕಾರ್ ₹38,100, ಮೋಟಾರ್ ಸೈಕಲ್/ಸ್ಕೂಟರ್ ₹19,500, ಮೊಪೆಡ್ ₹600 ಅಥವಾ ಹೆಚ್ಚು; ಗರಿಷ್ಠ ಕಾರ್ ₹3,00,000, ಬೈಕ್ ₹50,000 ಅಥವಾ ಶಿಲ್ಕಿನ 90% ಅಥವಾ ನೋಂದಣಿ ಮೊತ್ತ — ಕಡಿಮೆ ಇರುವುದು; 15 ವರ್ಷ ಸೇವೆ; ಒಮ್ಮೆ ಮಾತ್ರ.', 'Deposit for booking a vehicle: basic pay ₹38,100 or more (car), ₹19,500 (motor cycle/scooter), ₹600 (moped); at most ₹3,00,000 (car) or ₹50,000, or 90% of the balance, or the registration amount — the least; 15 years of service; once only.'] },
    { r: '32', t: ['ಮೇಲಿನ ಕಾರಣಗಳಿಗೆ ಸರ್ಕಾರ ಶಿಲ್ಕಿನ ಮುಕ್ಕಾಲು ಭಾಗದ (¾) ವರೆಗೆ ಮಂಜೂರು ಮಾಡಬಹುದು.', 'For the purposes above Government may sanction up to three-fourths of the balance.'] },
    { r: '33', t: ['ನಿವೃತ್ತಿಗೆ 12 ತಿಂಗಳ ಒಳಗೆ, ಕಾರಣ ಹೇಳದೆ, ಶಿಲ್ಕಿನ 90% ವರೆಗೆ ಹಿಂಪಡೆಯಬಹುದು (Form-18).', 'Within twelve months before retirement, for no stated purpose, up to 90% of the balance (Form-18).'] },
    { r: '34', t: ['ದೀರ್ಘ ಕಾಯಿಲೆ (ಜ್ಯೋತಿ ಸಂಜೀವಿನಿ ಯೋಜನೆಯ ಚಿಕಿತ್ಸೆಗಳು; ನೌಕರ ಮತ್ತು ಕುಟುಂಬ): ಶಿಲ್ಕಿನ 90% (Form-19).', 'Chronic illness (the treatments under the Jyothi Sanjeevini scheme; the subscriber and family): 90% of the balance (Form-19).'] },
    { r: '36', t: ['ವರ್ಷ ಮುಗಿದ ನಂತರ AG ಹೇಳಿಕೆ ಕೊಡುತ್ತಾರೆ: 1 ಏಪ್ರಿಲ್ ಆರಂಭ ಶಿಲ್ಕು, ವರ್ಷದ ಜಮೆ/ಹಿಂಪಡೆತ, 31 ಮಾರ್ಚ್ ಬಡ್ಡಿ, ಕೊನೆ ಶಿಲ್ಕು — ಇದೇ ಅಂತಿಮ.', 'After the year the AG issues the statement: opening balance on 1 April, credits and debits, interest on 31 March, closing balance — it is final.'] },
    { r: '27 to 34 (ಮಂಜೂರು)', t: ['ಮಂಜೂರು: Head of Department; ಹಣ AG authorization ಬಂದ ನಂತರವೇ ಸಿಗುತ್ತದೆ. 2016 ರ ಮೂಲ ಪಠ್ಯದಲ್ಲಿ ಹೀಗಿದೆ; 2024 ತಿದ್ದುಪಡಿಯು ಜಂಟಿ ನಿರ್ದೇಶಕರು/ನಿಯಂತ್ರಣಾಧಿಕಾರಿಗಳು ಮತ್ತು ಜಿಲ್ಲಾ ಮಟ್ಟದ ಅಧಿಕಾರಿಗಳಿಗೂ ಮಂಜೂರು ಅಧಿಕಾರ ಹಂಚಿದೆ (ಮುಂದಿನ ಸಾಲುಗಳನ್ನು ನೋಡಿ).', 'Sanction: the Head of Department; the money is drawn only on the AG\'s authorisation. This is the 2016 original text; the 2024 amendment also gives the power to sanction to Joint Directors / Controlling Officers and district-level officers (see the rows below).'] },
    { r: '16, 17, 26, 27 — ತಿದ್ದುಪಡಿ 2024 (FD 03 MuBhaNi 2023, 11-11-2024)', t: ['ತಿದ್ದುಪಡಿ ನಿಯಮಗಳು 2024: ಮಂಜೂರು ಅಧಿಕಾರಿಗಳ ಪಟ್ಟಿ. ತಾತ್ಕಾಲಿಕ ಮುಂಗಡ (ನಿಯಮ 16, 17) — ಜಂಟಿ ನಿರ್ದೇಶಕರು/ನಿಯಂತ್ರಣಾಧಿಕಾರಿಗಳು ಮತ್ತು ಜಿಲ್ಲಾ ಮಟ್ಟದ ಇತರ ಅಧಿಕಾರಿಗಳು: ಮಂಜೂರು ದಿನದ ಶಿಲ್ಕಿನ ಗರಿಷ್ಠ 80%. ಭಾಗಶಃ ಹಿಂಪಡೆತ (ನಿಯಮ 27, 26 ರೊಂದಿಗೆ): ಗರಿಷ್ಠ 90%. ಇದು ಯಾರು ಮಂಜೂರು ಮಾಡಬಹುದು ಎಂಬ ಹಂಚಿಕೆ; ಚಂದಾದಾರರ ಸ್ವಂತ ಮಿತಿ (ನಿಯಮ 16(d), 28 ಇತ್ಯಾದಿ) ಬದಲಾಗಿಲ್ಲ. (ಇಲಾಖಾ ಮುಖ್ಯಸ್ಥರ ಸಾಲು ಓದಿಲ್ಲ.)', 'Amendment Rules 2024: the table of sanctioning authorities. Temporary advances (Rules 16, 17) — Joint Directors / Controlling Officers and other district-level officers: at most 80% of the balance on the date of sanction. Part-final withdrawals (Rule 27 read with 26): at most 90%. This only says who may sanction; the subscriber\'s own limits (Rule 16(d), 28 etc.) are unchanged. (The row for Heads of Department was not read.)'] },
    { r: 'ನಮೂನೆ-1 — ತಿದ್ದುಪಡಿ (FD 8 MuBhaNi 2025, 16-03-2026)', t: ['ತಿದ್ದುಪಡಿ ನಿಯಮಗಳು (ಕರಡು 08-12-2025): ನಮೂನೆ-1 ಕ್ಕೆ ಹೊಸ ಅಂಕಣಗಳು 1A ಆಧಾರ್ ಸಂಖ್ಯೆ ಮತ್ತು 1B KGID ಸಂಖ್ಯೆ. ಇದು ಅರ್ಜಿ ನಮೂನೆಯ ಬದಲಾವಣೆ ಮಾತ್ರ; ಬಡ್ಡಿ, ಚಂದಾ, ಮುಂಗಡ ಲೆಕ್ಕಾಚಾರದ ಮೇಲೆ ಪರಿಣಾಮವಿಲ್ಲ. (ಸುದ್ದಿ ವರದಿಯಿಂದ ಓದಿದೆ; ಆದೇಶದ ಮೂಲ ಪಠ್ಯ ಓದಿಲ್ಲ.)', 'Amendment Rules (draft 08-12-2025): two new columns in Form-1 — 1A Aadhaar number and 1B KGID number. A change to the application form only; no effect on interest, subscription or advance calculations. (Read from a news report; the order\'s own text was not read.)'] }
  ];
  const GOV_ORDERS = [
    { iso: '1994-10-21', no: 'FD 48 AHB 94', subj: ['ಗೃಹ ನಿರ್ಮಾಣ, ಗೃಹ ಖರೀದಿ, ಗೃಹ ದುರಸ್ತಿ ಮತ್ತು ವಾಹನ ಮುಂಗಡಗಳ ಮಿತಿ ಪರಿಷ್ಕರಣೆ (ಹಣಕಾಸು ಇಲಾಖೆ)', 'Revised ceilings for house building / purchase / repair and vehicle advances (Finance Dept.)'],
      use: ['ಮುಂಗಡ ಲೆಕ್ಕ (HBA ಇತ್ಯಾದಿ)', 'Advances calculator (HBA etc.)'], file: 'FD_advances_orders_HBA (Computer, Car etc).pdf', refs: ['FD 4 AMC 79 (12-03-1979)', 'FD 57 AMC 81 (02-02-1982)', 'FD 101 AMC 82 (09-03-1983)', 'FD 82 AHB 83 (27-06-1983)', 'FD 70 AHB 85 (04-07-1985)', 'FD 35 AHB 87 (18-03-1987)', 'FD 68 Makamu 91 (04-12-1991)', 'FD 27 Makamu 90 (21-10-1992)', 'FD 8 AMC 90 (29-05-1993)'] },
    { iso: '2010-10-29', no: 'LAW 128 LAC 2005', subj: ['ಅಧೀನ ನ್ಯಾಯಾಂಗ ನೌಕರರಿಗೆ ಮೊದಲ ರಾಷ್ಟ್ರೀಯ ನ್ಯಾಯಾಂಗ ವೇತನ ಆಯೋಗದ (FNJPC) ಶಿಫಾರಸು: ಸೌಲಭ್ಯ 01-04-2003 ರಿಂದ; ಒಂದು ಹೆಚ್ಚುವರಿ ಇನ್‌ಕ್ರಿಮೆಂಟ್ (ಶೀಘ್ರಲಿಪಿಗಾರ ಸೇರಿ)', 'FNJPC for subordinate judiciary staff: benefits from 01-04-2003; one additional increment (Stenographer included)'],
      use: ['ಹೆಚ್ಚುವರಿ ಇನ್‌ಕ್ರಿಮೆಂಟ್, FNJPC ಬಾಕಿ', 'Additional increment, FNJPC arrears'], file: 'LAW_128_LAC_2005 (29-10-2010).pdf', refs: ['LAW 128 LAC 2005 (14-07-2008) – ಭಾಗಶಃ ಮಾರ್ಪಾಡು / partly modified', 'Supreme Court order 07-10-2009 (W.P. 1022/1989)'] },
    { iso: '2017-12-23', no: 'ಆಇ 45 ಕವಿಇ 2017', subj: ['KGID ಬೋನಸ್ 2012–14 (01-04-2012 ರಿಂದ 31-03-2014): ಪ್ರತಿ ₹1000 ಕ್ಕೆ ವರ್ಷಕ್ಕೆ ₹90', 'KGID bonus 2012–14 (01-04-2012 to 31-03-2014): ₹90 per ₹1000 a year'],
      use: ['KGID ಬಾಂಡ್ ಬೋನಸ್', 'KGID bond bonus'], file: '2012_to_2014_KGID_Bonus.pdf' },
    { iso: '2020-07-01', no: 'ಆಇ 45 ಕವಿಇ 2019', subj: ['KGID ಬೋನಸ್ 2014–16: ಪ್ರತಿ ₹1000 ಕ್ಕೆ ವರ್ಷಕ್ಕೆ ₹85', 'KGID bonus 2014–16: ₹85 per ₹1000 a year'],
      use: ['KGID ಬಾಂಡ್ ಬೋನಸ್', 'KGID bond bonus'], file: '2014_to_2016_KGID_bonus_.pdf' },
    { iso: '2022-05-30', no: 'ಆಇ-ಪಿಇಎನ್/264/2021', subj: ['01-04-2018 ರಂದು ಮತ್ತು ನಂತರ ಸೇವೆಯಲ್ಲಿರುವಾಗಲೇ ಮೃತರಾದ NPS ನೌಕರರ ವಂತಿಗೆ ಮತ್ತು ಅದರ ಮೇಲಿನ ಆದಾಯವನ್ನು ನಾಮನಿರ್ದೇಶಿತರಿಗೆ ಇತ್ಯರ್ಥಪಡಿಸುವ ಬಗ್ಗೆ', 'Settling the NPS employee\'s contribution and returns to the nominee when family pension is sanctioned (death in service on/after 01-04-2018)'],
      use: ['NPS ನೌಕರರ DCRG / ಕುಟುಂಬ ಪಿಂಚಣಿ', 'DCRG / family pension for NPS staff'], file: '3_FD_264_PEN-2021-Dtd-30-05-2022_NDCPS_GOK_copy.pdf', refs: ['ಆಇ 34 ಪಿಇಎನ್ 2018 (23-06-2018)', 'ಆಇ 34 ಪಿಇಎನ್ 2018 (ಭಾ) (19-08-2021)'] },
    { iso: '2022-09-17', no: 'ಆಇ-ಪಿಇಎನ್/161/2022', subj: ['ಹಿಂದಿನ ಡಿಫೈನ್ಡ್ ಪಿಂಚಣಿ ವ್ಯಾಪ್ತಿಯ NPS ಅಧಿಕಾರಿ/ನೌಕರರು: ಪ್ರಾನ್ ಮೊತ್ತ ಇತ್ಯರ್ಥಪಡಿಸಿ ಪಿಂಚಣಿ / ಕುಟುಂಬ ಪಿಂಚಣಿ ಮತ್ತು DCRG ಮಂಜೂರು', 'NPS staff covered by the old Defined Pension: settle the PRAN amount and sanction pension / family pension and DCRG'],
      use: ['NPS ನೌಕರರ DCRG / ಪಿಂಚಣಿ', 'DCRG / pension for NPS staff'], file: '4_FD-PEN-161-2022-Dtd-17-09-2022_NDCPS_GOK_copy.pdf', refs: ['ಆಇ 39 ಪಿಇಎನ್ 2020 (ಭಾ) (17-02-2021)', 'ಆಇ 39 ಪಿಇಎನ್ 2020 (ಭಾ) ಸುತ್ತೋಲೆ (06-08-2021)'] },
    { iso: '2022-09-17', no: 'ಆಇ 49 ಕವಿಇ 2021', subj: ['KGID ಬೋನಸ್ 2016–18: ಪ್ರತಿ ₹1000 ಕ್ಕೆ ವರ್ಷಕ್ಕೆ ₹85', 'KGID bonus 2016–18: ₹85 per ₹1000 a year'],
      use: ['KGID ಬಾಂಡ್ ಬೋನಸ್', 'KGID bond bonus'], file: '2016_to_2018_KGID_bonus_.pdf' },
    { iso: '2022-10-19', no: 'ಆಇ-ಪಿಇಎನ್/149/2022', subj: ['01-04-2006 ರಂದು ಮತ್ತು ನಂತರ ನೇಮಕವಾದ NPS ನೌಕರರಿಗೆ ನಿವೃತ್ತಿ ಉಪದಾನ, ಮರಣ ಉಪದಾನ ಮತ್ತು ಕುಟುಂಬ ಪಿಂಚಣಿ ಸೌಲಭ್ಯ 01-04-2006 ರಿಂದಲೇ ವಿಸ್ತರಣೆ', 'Retirement gratuity, death gratuity and family pension for NPS staff appointed on/after 01-04-2006, extended from 01-04-2006'],
      use: ['NPS ನೌಕರರ DCRG / ಕುಟುಂಬ ಪಿಂಚಣಿ', 'DCRG / family pension for NPS staff'], file: '5_FD_149_PEN-2022-Dtd-19-10-2022_NDCPS_GOK_copy.pdf', refs: ['ಆಇ (ವಿಶೇಷ) 04 ಪಿಇಟಿ 2005 (31-03-2006)', 'ಆಇ 03 ಸೇನಿಸೇ 2010 (12-10-2010, 15-04-2011)', 'ಆಇ 34 ಪಿಇಎನ್ 2018 (23-06-2018)', 'ಆಇ 34 ಪಿಇಎನ್ 2018 (ಭಾ) (19-08-2021)', 'ಆಇ-ಪಿಇಎನ್/264/2021 (30-05-2022)'] },
    { iso: '2022-11-30', no: 'ಆಇ 34 ಪಿಇಎನ್ 2018 (ಭಾ)', subj: ['ತಿದ್ದುಪಡಿ ಆದೇಶ: 19-08-2021 ರ ಆದೇಶದ ಕಂಡಿಕೆ (4) ರಲ್ಲಿ NPS ಮೊತ್ತದ ಜಮಾ ಲೆಕ್ಕಶೀರ್ಷಿಕೆ ತಿದ್ದುಪಡಿ', 'Corrigendum: accounting head for crediting the NPS amount corrected in para (4) of the order of 19-08-2021'],
      use: ['NPS ನೌಕರರ DCRG / ಕುಟುಂಬ ಪಿಂಚಣಿ', 'DCRG / family pension for NPS staff'], file: '6_FD_34_PEN2018_P-Dtd-30-11-2022_NDCPS_GOK_copy.pdf (+ 1 duplicate copy)', refs: ['ಆಇ 34 ಪಿಇಎನ್ 2018 (ಭಾ) (19-08-2021)'] },
    { iso: '2024-07-11', no: 'ಆಇ 09 ಕವಿಇ 2024', subj: ['KGID ಬೋನಸ್ 2018–20: ಪ್ರತಿ ₹1000 ಕ್ಕೆ ವರ್ಷಕ್ಕೆ ₹80', 'KGID bonus 2018–20: ₹80 per ₹1000 a year'],
      use: ['KGID ಬಾಂಡ್ ಬೋನಸ್', 'KGID bond bonus'], file: '2018_to_2020_KGID_bonus.pdf' },
    { iso: '2024-08-23', no: 'ಆಇ 21 ಎಸ್‌ಆರ್‌ಪಿ 2024', subj: ['ವೇತನ ಶ್ರೇಣಿಗಳ ಪರಿಷ್ಕರಣೆ ಮತ್ತು ಇತರ ಸಂಬಂಧಿತ ಆದೇಶಗಳು (7ನೇ ರಾಜ್ಯ ವೇತನ ಆಯೋಗ): ಪರಿಷ್ಕೃತ ವೇತನ ಶ್ರೇಣಿ, ಭತ್ಯೆ, ಪಿಂಚಣಿ', 'Revision of pay scales and related orders (7th State Pay Commission): revised pay scales, allowances, pension'],
      use: ['ವೇತನ ಪರಿಷ್ಕರಣೆ, ವೇತನ ಶ್ರೇಣಿ ಪಟ್ಟಿ', 'Pay revision, pay-scale list'], file: 'pay_matrix.pdf (48 pages)', refs: ['ಆಇ 21 ಎಸ್‌ಆರ್‌ಪಿ 2024 (22-07-2024)', 'ಅಧಿಸೂಚನೆ ಆಇ 21 ಎಸ್‌ಆರ್‌ಪಿ 2024 (17-08-2024)'] },
    { iso: '2025-09-17', no: 'ಆಇ 79 ಕವಿಇ 2025', subj: ['KGID ಬೋನಸ್ 2020–22: ಪ್ರತಿ ₹1000 ಕ್ಕೆ ವರ್ಷಕ್ಕೆ ₹80', 'KGID bonus 2020–22: ₹80 per ₹1000 a year'],
      use: ['KGID ಬಾಂಡ್ ಬೋನಸ್', 'KGID bond bonus'], file: '2020_to_2022_KGID_bonus_.pdf' },
    { iso: '2026-12-19', no: 'ಸಿಆಸುಇ 1 ಎಸ್‌ಎಂಆರ್ 2026', subj: ['ಕರ್ನಾಟಕ ಆರೋಗ್ಯ ಸಂಜೀವಿನಿ (KASS) ಯೋಜನೆಗೆ ಒಳಪಡಲು (Opt-in) ಮಾತ್ರ ಸದಾ ಅವಕಾಶ; ಉಳಿದ ಅರ್ಹ ಸದಸ್ಯರ ವಿವರ HRMS ನಲ್ಲಿ 15 ದಿನದೊಳಗೆ', 'KASS: always-open Opt-in only; remaining eligible members\' details to be entered in HRMS within 15 days'],
      use: ['KASS ವೈದ್ಯಕೀಯ ಕಡಿತ (Opt-in / Opt-out)', 'KASS medical deduction (opt-in / opt-out)'], file: 'KASS order (4 pages)', refs: ['ಸಿಆಸುಇ 16 ಎಸ್‌ಎಂಆರ್ 2020 (23-09-2025)', 'ಸಿಆಸುಇ 16 ಎಸ್‌ಎಂಆರ್ 2020 (03-11-2025)', 'ಸಿಆಸುಇ 1 ಎಸ್‌ಎಂಆರ್ 2026 (30-01-2026)'] },
    { iso: '', yr: 2027, no: '', subj: ['ಹೈಕೋರ್ಟ್ ಆಫ್ ಕರ್ನಾಟಕ ಕ್ಯಾಲೆಂಡರ್ 2027: ರಜಾದಿನ, ನಿರ್ಬಂಧಿತ ರಜೆ, ಬೇಸಿಗೆ ರಜೆ, ಕೂರುವ ಶನಿವಾರ', 'High Court of Karnataka Calendar 2027: holidays, restricted holidays, vacations, sitting Saturdays'],
      use: ['ರಜೆ ನಿರ್ವಹಣೆ, ಹಾಜರಾತಿ', 'Leave management, attendance'], file: 'High_Court_of_Karnataka_Calendar_2027_Single_Sheet_1.pdf' }
  ].concat(GPF_GOV).sort((x, y) => String(x.iso || (x.yr ? x.yr + '-12-31' : '9999')) < String(y.iso || (y.yr ? y.yr + '-12-31' : '9999')) ? -1 : 1);
  /* Put a year of the High Court calendar into the person's own lists (holidays, working = sitting days, restricted holidays, vacations).  A date that is already there is
     left as it is (its name too); the reference of the year's order is written only if it is empty.  Returns how many rows were added, or null when the year has no calendar. */
  function hcApply(y, holidays, rules) {
    const c = HC_CAL[y]; if (!c) return null;
    const add = { hol: 0, sit: 0, rh: 0, vac: 0 }, byD = (a, b) => (a.d || '9999') < (b.d || '9999') ? -1 : 1;
    c.hol.forEach(([d, n]) => { if (!holidays.some(h => h && h.d === d)) { holidays.push({ d, n }); add.hol++; } });
    holidays.sort(byD);
    if (!Array.isArray(rules.workDays)) rules.workDays = JSON.parse(JSON.stringify(DEFAULT_RULES.workDays));
    c.sit.forEach(([d, n]) => { if (!rules.workDays.some(h => h && h.d === d)) { rules.workDays.push({ d, n }); add.sit++; } });
    rules.workDays.sort(byD);
    if (!Array.isArray(rules.rhList)) rules.rhList = [];
    c.rh.forEach(([d, n]) => { if (!rules.rhList.some(h => h && h.d === d)) { rules.rhList.push({ d, n }); add.rh++; } });
    rules.rhList.sort(byD);
    if (!Array.isArray(rules.vac)) rules.vac = [];
    c.vac.forEach(v => { if (!rules.vac.some(q => q && q.from === v.from)) { rules.vac.push({ k: v.k, n: v.n, from: v.from, to: v.to }); add.vac++; } });
    rules.vac.sort((a, b) => (a.from || '9999') < (b.from || '9999') ? -1 : 1);
    rules.dayOrders = rules.dayOrders || {};
    const o = rules.dayOrders[y] = rules.dayOrders[y] || {};
    if (!String(o.no || '').trim()) o.no = c.order;
    return add;
  }

  const fmtINR = (n, dec) => {
    const v = r2(num(n));
    return v.toLocaleString('en-IN', { minimumFractionDigits: dec ? 2 : 0, maximumFractionDigits: dec ? 2 : 0 });
  };


  /* ---------- pay rules: DA / HRA / NPS / professional tax ---------- */
  /* The rate of the latest row whose date is on or before `iso`; null if none. */
  function rateOn(table, iso) {
    let best = null;
    (table || []).forEach(x => {
      if (!x || !x.from || x.pct === '' || x.pct == null || !isFinite(+x.pct)) return;
      if (x.from <= iso && (!best || x.from >= best.from)) best = x;
    });
    return best ? +best.pct : null;
  }
  /* Values the rules would fill for a month. Only blank boxes are filled, so a
     pay-slip figure that was typed in is never overwritten. */
  /* Fill the pay-slip parts that follow from the basic.  A part is filled when it is empty or when an earlier call filled it
     (m.au[key] is set); a part the person typed is kept.  The caller records the keys in out.filled into m.au. */
  /* With force, the parts that follow from the Basic (DA, HRA, CCA, NPS, employer NPS, PT) are recalculated even when they were typed;
     amounts that do not depend on the Basic (special pay, GIS, standing deductions) are still only filled when empty or auto-filled. */
  const BASIC_DRIVEN = ['da', 'hra', 'cca', 'nps', 'enps', 'pt'];
  /* KASS: is the month one in which the person is opted in (no medical allowance, contribution deducted)? */
  const kassOn = (mk, R) => !!R && R.kass === 'in' && (!R.kassFrom || String(mk).slice(0, 7) >= String(R.kassFrom).slice(0, 7));
  const kassAmount = R => num(((R && R.kassRates) || {})[(R && R.kassGrp) || 'C']);
  /* the ministerial posts of the subordinate judiciary named in the order (matched on the post as typed, in English or Kannada) */
  const ADDINC_POSTS = ['sheristedar', 'judgment writer', 'judgement writer', 'first division assistant', 'fda', 'stenographer', 'steno', 'senior typist', 'typist', 'second division assistant', 'sda',
    'ಶಿರಸ್ತೇದಾರ', 'ತೀರ್ಪು ಬರಹಗಾರ', 'ಪ್ರಥಮ ದರ್ಜೆ ಸಹಾಯಕ', 'ಶೀಘ್ರಲಿಪಿಗಾರ', 'ಬೆರಳಚ್ಚುಗಾರ', 'ದ್ವಿತೀಯ ದರ್ಜೆ ಸಹಾಯಕ'];
  const addIncPost = desig => { const d = String(desig || '').toLowerCase(); return !!d && ADDINC_POSTS.some(x => d.indexOf(x) >= 0); };
  /* the basic after n additional increments: each one is the next stage of the pay scale, or the percentage step when no stages are given */
  function addIncCalc(basic, n, o) {
    let b = num(basic), how = 'none'; const cnt = Math.max(0, Math.min(5, Math.round(num(n) || 1)));
    for (let i = 0; i < cnt; i++) { const r = incrementCalc(Object.assign({}, o, { basic: b })); if (r.nb > b) { b = r.nb; how = r.how; } else break; }
    return { old: num(basic), nb: b, diff: r2(b - num(basic)), how, n: cnt };
  }
  function suggestMonth(m, mk, rules, pf, prof, force, prevD) {
    const R = mergeRules(rules), e = (m && m.e) || {}, d = (m && m.d) || {}, P = prof || {}, au = (m && m.au) || {};
    const out = { e: {}, d: {}, filled: [] };
    if (m && m.mode === 'gn') return out;
    const basic = num(e.basic);
    if (basic <= 0) return out;
    const first = mk + '-01', open = (v, k) => v === '' || v == null || !!au[k] || (!!force && BASIC_DRIVEN.includes(k));   // a typed 0 counts as typed
    let da = num(e.da);
    if (open(e.da, 'da')) {
      const p = rateOn(daTable(R), first);
      if (p != null) { da = Math.round(basic * p / 100); out.e.da = da; out.filled.push('da'); }
    }
    if (open(e.hra, 'hra') && P.hraCls) {
      const p = hraRate(R, P.hraCls, first);
      if (p != null && p > 0) { out.e.hra = Math.round(basic * p / 100); out.filled.push('hra'); }
    }
    if (open(e.cca, 'cca') && P.ccaKey) {
      const c = ccaAmount(R, P.ccaKey, first);
      if (c != null && c > 0) { out.e.cca = Math.round(c); out.filled.push('cca'); }
    }
    if (open(e.spl, 'spl') && num(R.spl) > 0) { out.e.spl = Math.round(num(R.spl)); out.filled.push('spl'); }
    const bda = basic + da;
    if (pf !== 'GPF') {
      if (open(d.nps, 'nps') && R.npsEmp > 0) { out.d.nps = Math.round(bda * R.npsEmp / 100); out.filled.push('nps'); }
      if (open(m && m.enps, 'enps') && R.npsEr > 0) { out.enps = Math.round(bda * R.npsEr / 100); out.filled.push('enps'); }
    }
    /* medical: opted out = the medical allowance of the rules; opted in = none (an amount filled earlier is taken back) and the KASS contribution is deducted */
    const kass = kassOn(mk, R);
    if (kass) { if (au.med && num(e.med) !== 0) { out.e.med = ''; out.filled.push('med'); } }
    else if (open(e.med, 'med') && num(R.fma) > 0) { out.e.med = Math.round(num(R.fma)); out.filled.push('med'); }
    /* a standing amount from the rules; with force and none set, the amount of the month before (these heads repeat every month) */
    const carry = k => force ? num(prevD && prevD[k]) : 0;
    { const v = num(R.gis) > 0 ? num(R.gis) : carry('gis'); if (v > 0 && open(d.gis, 'gis')) { out.d.gis = v; out.filled.push('gis'); } }
    KGK.concat(['lic', 'srd', 'medd']).forEach(k => {
      const v = k === 'medd' && kass ? kassAmount(R) : num(R.std && R.std[k]) || (k === 'medd' && R.kass === 'in' ? 0 : carry(k));
      if (v > 0 && open(d[k], k)) { out.d[k] = v; out.filled.push(k); }
    });
    if (open(d.pt, 'pt') && R.ptAmt > 0) {
      const gross = EARN.reduce((a, k) => a + (k in out.e ? out.e[k] : num(e[k])), 0) + sumList(m && m.ex);
      if (gross >= R.ptMin) { out.d.pt = mk.slice(5) === '02' ? (R.ptFeb || R.ptAmt) : R.ptAmt; out.filled.push('pt'); }
    }
    return out;
  }
  /* The basic in force for a month, from the service record: the latest entry on or before the month that carries a basic */
  function basicOn(service, mk) {
    const end = mk + '-31'; let best = null;
    (service || []).forEach(x => { if (x && x.date && x.date <= end && num(x.basic) > 0 && (!best || x.date >= best.date)) best = x; });
    return best ? num(best.basic) : 0;
  }

  /* ---------- DA arrears ---------- */
  function monthsBetween(a, b) {
    const out = [];
    if (!/^\d{4}-\d{2}$/.test(a || '') || !/^\d{4}-\d{2}$/.test(b || '') || a > b) return out;
    let y = +a.slice(0, 4), m = +a.slice(5);
    while ((y + '-' + String(m).padStart(2, '0')) <= b && out.length < 60) {
      out.push(y + '-' + String(m).padStart(2, '0'));
      if (++m > 12) { m = 1; y++; }
    }
    return out;
  }
  /* Arrears of one DA increase for the months from `from` to `to` ("YYYY-MM"). Each month: basic x (DA that
     was due that month - DA that was being paid before this order) %. The basic comes from that month's entry,
     else from `o.basic`. The employee's NPS share is taken off the arrears; the government share is only shown. */
  function daArrears(months, rules, o) {
    const R = mergeRules(rules), T = daTable(R), idx = T.findIndex(x => x.from === o.rowFrom);
    const res = { ok: idx >= 0, rows: [], gross: 0, nps: 0, enps: 0, net: 0, oldPct: 0, newPct: 0, missing: 0 };
    if (idx < 0 || T[idx].reset) { res.ok = false; return res; }   // a restart of DA (new pay scale) has no arrears of its own
    const oldPct = idx ? T[idx - 1].pct : num(R.daBase);
    res.oldPct = oldPct; res.newPct = T[idx].pct;
    monthsBetween(o.from, o.to).forEach(mk => {
      const m = months && months[mk];
      let basic = m ? (m.mode === 'gn' ? num(m.basic) : num(m.e && m.e.basic)) : 0, src = 'entry';
      if (!(basic > 0)) { basic = num(o.basic); src = 'fallback'; if (!(basic > 0)) res.missing++; }
      const due = rateOn(T, mk + '-01'), newP = due == null ? oldPct : due, diff = Math.round((newP - oldPct) * 1e4) / 1e4;
      const arrear = Math.round(basic * diff / 100);
      res.rows.push({ mk, basic, src, oldPct, newPct: newP, diff, arrear });
      res.gross += arrear;
    });
    if (o.pf !== 'GPF') {
      res.nps = Math.round(res.gross * num(R.npsEmp) / 100);
      res.enps = Math.round(res.gross * num(R.npsEr) / 100);
    }
    /* NPS month by month for the statement: the rounding is carried forward, so the months add up to the total above */
    let cum = 0, pn = 0, pe = 0;
    res.rows.forEach(x => {
      cum += x.arrear;
      const n = o.pf !== 'GPF' ? Math.round(cum * num(R.npsEmp) / 100) : 0, e = o.pf !== 'GPF' ? Math.round(cum * num(R.npsEr) / 100) : 0;
      x.nps = n - pn; x.enps = e - pe; x.net = x.arrear - x.nps; pn = n; pe = e;
    });
    res.net = res.gross - res.nps;
    return res;
  }

  /* ---------- which income-tax law applies, and how its sections are numbered ---------- */
  /* The Income-tax Act, 2025 applies to Tax Year 2026-27 onwards (in force from 1-4-2026); earlier years stay under the 1961 Act.
     Section numbers are data, not code: every label can be edited in the app (Rules > Income Tax). */
  const LAW_1961 = {
    rebate: '87A', std: '16(ia)', sal: '16', pt: '16(iii)', ex10: '10', hra: '10(13A)', le: '10(10AA)', c6a: 'VI-A',
    c80c: '80C', c80ccd1: '80CCD(1)', c80ccc: '80CCC', nps1b: '80CCD(1B)', nps2: '80CCD(2)', d80d: '80D', d80e: '80E', d80g: '80G', tta: '80TTA',
    relief: '89', f10e: 'Form 10E', newreg: '115BAC', tds: '192', form16: 'Form 16'
  };
  const LAW_2025 = {
    rebate: '156', std: '19', sal: '19', pt: '19', ex10: '11', hra: 'Schedule III', le: '19', c6a: 'VIII',
    c80c: '123', c80ccd1: '123', c80ccc: '123', nps1b: '124', nps2: '124', d80d: '126', d80e: '129', d80g: '133', tta: '153',
    relief: '157', f10e: 'Form 39', newreg: '202', tds: '392', form16: 'Form 130'
  };
  const LAW_FROM = 2026;
  const lawKeyFor = (law, fy) => (+fy >= (num(law && law.from) || LAW_FROM)) ? '2025' : '1961';
  function lawLabel(law, key, k) {
    const old = LAW_1961[k]; if (old === undefined) return k;
    if (key === '1961') return (law && law.s1961 && law.s1961[k]) || old;
    const nw = (law && law.s2025 && law.s2025[k]) || LAW_2025[k];
    return (nw === old || /^Form/.test(old)) ? nw : nw + ' [' + old + ']';
  }
  /* Replace {s_key} tokens in a text with the section numbers of the law for that year. */
  const lawText = (law, fy, text) => String(text).replace(/\{s_(\w+)\}/g, (m, k) => lawLabel(law, lawKeyFor(law, fy), k));

  /* ---------- income tax rules the person can edit ---------- */
  /* `over` holds only the values she changed. Slab limits are stored as numbers with
     null for "no upper limit" (JSON cannot hold Infinity). Each slab is {l: upper limit, r: rate}. */
  /* Yearly rule sets. Every Union Budget gives the rates of one financial year (key = the year it starts, 2026 = FY 2026-27).
     A year without its own set carries on with the latest earlier one, so the app never lacks rates; when a set for a new year is added
     here (after the Budget and the Finance Act / order of that year), that year uses it by itself. cfg holds only what differs from DEFAULT_TAX. */
  const TAX_PACKS = {
    2025: { budget: '2025-02-01', cfg: {}, note: ['ಹೊಸ ಪದ್ಧತಿ: ₹4/8/12/16/20/24 ಲಕ್ಷ ಸ್ಲ್ಯಾಬ್, ₹12 ಲಕ್ಷದವರೆಗೆ ರಿಬೇಟ್', 'New regime: slabs at ₹4/8/12/16/20/24 lakh, rebate up to ₹12 lakh'] },
    2026: { budget: '2026-02-01', cfg: {}, note: ['ಸ್ಲ್ಯಾಬ್ ಬದಲಾವಣೆ ಇಲ್ಲ; ಆದಾಯ ತೆರಿಗೆ ಕಾಯ್ದೆ 2025 ಏಪ್ರಿಲ್ 1, 2026 ರಿಂದ', 'No change in slabs; the Income-tax Act 2025 from 1 April 2026'] }
  };
  const TAX_BUDGETS = { 2024: '2024-07-23' };      // years whose Budget was not on 1 February (the full Budget after the 2024 election)
  const budgetDate = fy => (TAX_PACKS[fy] && TAX_PACKS[fy].budget) || TAX_BUDGETS[fy] || (+fy + '-02-01');
  const packYear = fy => { const ks = Object.keys(TAX_PACKS).map(Number).filter(k => k <= +fy).sort((a, b) => a - b); return ks.length ? ks[ks.length - 1] : null; };
  /* where a year stands: own (her edited values) | pack (its own set is built in) | same (she confirmed no change) | due (Budget date passed, no set yet) | carried (Budget still to come) | early (before the first set) */
  function taxRuleState(fy, own, rev, today) {
    const py = packYear(fy), b = budgetDate(fy);
    const st = (own && Object.keys(own).length) ? 'own' : py === +fy ? 'pack' : py == null ? 'early' : (rev && rev.same) ? 'same' : String(today) >= b ? 'due' : 'carried';
    return { st, budget: b, packYear: py, due: st === 'due', note: py === +fy ? TAX_PACKS[py].note : null, at: rev && rev.at || '' };
  }
  function taxCfg(over, fy) {
    const c = Object.assign({}, DEFAULT_TAX);
    c.newSlabs = DEFAULT_TAX.newSlabs.map(x => x.slice());
    c.oldSlabs = DEFAULT_TAX.oldSlabs.map(x => x.slice());
    c.rebateNew = Object.assign({}, DEFAULT_TAX.rebateNew);
    c.rebateOld = Object.assign({}, DEFAULT_TAX.rebateOld);
    const merge = o => Object.keys(o).forEach(k => {
      const v = o[k];
      if (k === 'newSlabs' || k === 'oldSlabs') {
        if (Array.isArray(v) && v.length === c[k].length) {
          c[k] = v.map((x, i) => [i === v.length - 1 || !x || x.l == null ? Infinity : num(x.l), num(x && x.r)]);
        }
      } else if (k === 'rebateNew' || k === 'rebateOld') {
        c[k] = Object.assign({}, c[k], v);
      } else if (typeof v === 'number' && isFinite(v) && k in c) c[k] = v;
    });
    const py = fy == null ? null : packYear(fy);
    if (py != null && TAX_PACKS[py].cfg) merge(TAX_PACKS[py].cfg);
    if (over) merge(over);
    return c;
  }
  /* Stored as a list of objects, because the database does not allow arrays inside arrays. */
  const slabsToJSON = sl => sl.map(x => ({ l: isFinite(x[0]) ? x[0] : null, r: x[1] }));

  /* ---------- Form 16 style statement (Part A summary and Part B computation) ---------- */
  const QUARTERS = [['Q1', [4, 5, 6]], ['Q2', [7, 8, 9]], ['Q3', [10, 11, 12]], ['Q4', [1, 2, 3]]];
  function form16(S, fy, regime, est, cfg) {
    cfg = cfg || DEFAULT_TAX;
    const ti = taxInputs(S, fy, est), r = computeTax(ti, regime, cfg);
    const inp = (S.fyInputs && S.fyInputs[String(fy)]) || {};
    const keys = fyMonths(fy);
    const quarters = QUARTERS.map(([q, ms], i) => {
      let tds = 0, gross = 0, n = 0;
      keys.filter(k => ms.includes(+k.slice(5, 7))).forEach(k => {
        const t = monthTotals(S.months[k]);
        if (t) { tds += t.tds; gross += t.gross; n++; }
      });
      return { q, ms, tds: r2(tds), gross: r2(gross), months: n, receipt: String(inp['rcpt' + (i + 1)] || '').trim() };
    });
    const isNew = regime === 'new', d = r.ded;
    const ch = {
      c80c: { gross: isNew ? 0 : r2(d.c80cRaw || 0), ded: d.c80c },
      nps1b: { gross: isNew ? 0 : ti.nps1b, ded: d.nps1b },
      nps2: { gross: ti.enps, ded: d.nps2 },
      d80d: { gross: isNew ? 0 : ti.d80self + ti.d80par, ded: d.d80d },
      d80e: { gross: isNew ? 0 : ti.d80e, ded: d.d80e },
      d80g: { gross: isNew ? 0 : ti.d80g, ded: d.d80g },
      tta: { gross: isNew ? 0 : ti.savInt, ded: d.tta }
    };
    const tax17 = r2(r.afterRebate + r.cess);
    return {
      fy, ay: (fy + 1) + '-' + pad((fy + 2) % 100), regime, ti, r, ch, quarters, cfgYear: cfg.year,
      partATds: r2(quarters.reduce((a, x) => a + x.tds, 0)),
      surcharge: 0, tax17, net: r.total,
      lines: {
        l1a: r.gross, l1b: 0, l1c: 0, l1d: r.gross, l2: r2(r.hraExempt + r.extraExempt), l3: r.afterExempt,
        l4a: r.std, l4b: 0, l4c: r.pt, l5: r2(r.std + r.pt), l6: r.salaryIncome,
        l7a: -r.hpLoss, l7b: r.otherInc, l7: r2(r.otherInc - r.hpLoss), l8: r.gti,
        l10: r.dedTotal, l11: r.taxable, l12: r.slabTax, l13: r2(r.rebate + r.marginal), l14: r.afterRebate,
        l15: 0, l16: r.cess, l17: tax17, l18: r.relief89, l19: r.total
      }
    };
  }

  /* ---------- GPF (Karnataka): subscription limits, temporary advance, part-final withdrawal, passbook ----------
     Rule numbers are those of the Karnataka General Provident Funds Rules, 2016 (FD 29 MuBhaNi 2012, 25-03-2017). */
  const gpfPick = v => (v === undefined || v === null || String(v).trim() === '') ? null : num(v);
  /* The rate for a year (q = 1..4 for April-June .. January-March).  Order: a rate typed in the passbook for the whole year; a quarter rate from the rules; the year's rate. */
  const gpfRate = (R, gpf, fy, q) => {
    let t = gpfPick(gpf && gpf.rates ? gpf.rates[fy] : undefined); if (t !== null) return t;
    if (q) { t = gpfPick(R && R.gpfr && R.gpfr.rq ? R.gpfr.rq[fy + 'q' + q] : undefined); if (t !== null) return t; }
    return gpfPick(R && R.gpfr && R.gpfr.rates ? R.gpfr.rates[fy] : undefined);
  };
  const shiftMonthsISO = (iso, n) => {
    const mk = addMonthsKey(iso.slice(0, 7), n), y = +mk.slice(0, 4), m = +mk.slice(5, 7), ld = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return mk + '-' + String(Math.min(+iso.slice(8, 10), ld)).padStart(2, '0');
  };
  /* least and most subscription (Rule 12), the day the subscription stops (Rule 11(7), 12(9)(i)) and the day the final withdrawal papers are due (Rule 12(9)(ii)) */
  function gpfSubLimits(o) {
    const G = (o.R && o.R.gpfr) || GPF_RULES, mean = num(o.mean), now = num(o.now);
    const min = mean > 0 ? Math.ceil(mean * num(G.minPct) / 100) : 0, max = num(o.basicMarch);
    const stop = o.ret ? shiftMonthsISO(o.ret, -num(G.stopMonths)) : '', finalBy = o.ret ? shiftMonthsISO(o.ret, -num(G.finalMonths)) : '';
    let st = '';
    if (now > 0) st = min > 0 && now < min ? 'low' : max > 0 && now > max ? 'high' : 'ok';
    return { mean, min, max, now, stop, finalBy, status: st };
  }
  /* equal whole-rupee instalments (Rule 18(1)); a figure that does not divide equally keeps the old way: the last instalment takes the rounding */
  function gpfInstalments(amt, n) {
    amt = Math.round(num(amt)); n = Math.max(1, Math.round(num(n)));
    const base = Math.floor(amt / n), list = new Array(n).fill(base);
    list[n - 1] = amt - base * (n - 1);
    return list;
  }
  /* Rule 18(1): each instalment is a number of whole rupees, "the amount of the advance being raised or reduced, if necessary, to admit of the fixation of such instalments" */
  function gpfAdjust(amt, n) {
    amt = Math.round(num(amt)); n = Math.max(1, Math.round(num(n)));
    const inst = Math.max(1, Math.round(amt / n)), tot = inst * n;
    return { n, inst, amt: tot, diff: tot - amt };
  }
  /* Rule 16 Note 1: an advance sanctioned before the last instalment of the earlier one is repaid has the unrecovered balance ADDED to it and the instalments fixed on the total.
     cash = the new money paid; out = the balance of the earlier advances; the total is made equal whole-rupee instalments (so the cash is raised or reduced a little). */
  function gpfConsolidate(o) {
    const out = Math.max(0, Math.round(num(o.out))), a = gpfAdjust(num(o.cash) + out, o.n);
    return { n: a.n, inst: a.inst, total: a.amt, out, cash: a.amt - out, diff: a.diff };
  }
  /* the recovery of one advance: month by month from the first recovery month; an advance that was merged into a later one stops at its 'closed' month */
  function gpfAdvSchedule(a) {
    const list = gpfInstalments(a.amt, a.n); let left = Math.round(num(a.amt));
    const rows = list.map((v, i) => { left -= v; return { i: i + 1, mk: addMonthsKey(a.start, i), amt: v, left }; });
    return a.closed ? rows.filter(x => x.mk <= a.closed) : rows;
  }
  const gpfAdvStart = a => a.start || (a.date ? addMonthsKey(a.date.slice(0, 7), 1) : '');
  const gpfAdvList = gpf => ((gpf && gpf.adv) || []).filter(a => a && a.kind === 'adv' && num(a.amt) > 0 && a.date);
  const gpfCash = a => (a.cash !== undefined && a.cash !== null && String(a.cash).trim() !== '') ? Math.round(num(a.cash)) : Math.round(num(a.amt));
  /* what is still to be recovered of the earlier advances at the end of a month */
  function gpfOutstanding(gpf, mk) {
    return gpfAdvList(gpf).reduce((t, a) => {
      if (a.date.slice(0, 7) > mk || (a.closed && mk > a.closed)) return t;
      const sc = gpfAdvSchedule({ amt: a.amt, n: a.n || 12, start: gpfAdvStart(a) }), done = sc.filter(x => x.mk <= mk).pop();
      return t + (done ? done.left : Math.round(num(a.amt)));
    }, 0);
  }
  /* the most that may be sanctioned now, with the reason it stops there (Rules 16(d), 17, 12(9)) */
  function gpfAdvLimit(o) {
    const G = (o.R && o.R.gpfr) || GPF_RULES, pay = num(o.pay), bal = num(o.bal), prev = Math.max(0, num(o.outstanding)), mk = o.mk || todayISO().slice(0, 7);
    const byPay = Math.floor(pay * num(G.advMonths)), byPct = Math.floor(bal * num(G.advPct) / 100);
    const max = byPay > 0 && byPct > 0 ? Math.min(byPay, byPct) : Math.max(byPay, byPct);
    const second = num(G.advSecondPct) > 0 && prev > 0 ? Math.max(0, Math.floor(bal * num(G.advSecondPct) / 100) - prev) : null;
    const last = gpfAdvList(o.gpf).map(a => { const sc = gpfAdvSchedule({ amt: a.amt, n: a.n || 12, start: gpfAdvStart(a), closed: a.closed }); return sc.length ? sc[sc.length - 1].mk : ''; }).filter(Boolean).sort().pop() || '';
    const earliest = last ? addMonthsKey(last, num(G.advGap)) : '';
    const legal = Math.min(Math.floor(pay * num(G.legalMonths)), Math.floor(bal * num(G.legalPct) / 100));
    const ret = o.ret || '', noAdvFrom = ret ? shiftMonthsISO(ret, -num(G.noAdvMonths)) : '', lastRecMk = ret ? addMonthsKey(ret.slice(0, 7), -num(G.noRecMonths)) : '';
    return {
      byPay, byPct, max, by: byPay > 0 && byPct > 0 ? (byPay <= byPct ? 'pay' : 'pct') : '', second, earliest, nAdv: gpfAdvList(o.gpf).length,
      special: prev > 0 || (!!earliest && mk < earliest),   /* Rule 16(d), 16(c): then the sanctioning authority records special reasons in writing */
      consolidated: prev, legal: Math.max(0, legal), noAdvFrom, lastRecMk, blocked: !!noAdvFrom && (o.today || todayISO()) > noAdvFrom
    };
  }
  /* how many instalments fit before the recovery must stop (Rule 12(9)(iv), 18(5)): from the first recovery month up to the month the last recovery may fall in */
  function gpfMaxInstalments(startMk, lastRecMk) {
    if (!startMk || !lastRecMk) return null;
    return Math.max(0, (+lastRecMk.slice(0, 4) - +startMk.slice(0, 4)) * 12 + (+lastRecMk.slice(5, 7) - +startMk.slice(5, 7)) + 1);
  }
  /* Part-final withdrawal (Rules 26 to 34): the most that may be sanctioned for a purpose.
     purpose: house | site | build | edu | marr | ill | ret | car | mc | moped | govt;  cost = the actual cost (0 = not known); pay = a month's pay; basic = the basic pay now. */
  const PFW_KINDS = ['house', 'site', 'build', 'edu', 'marr', 'ill', 'ret', 'car', 'mc', 'moped', 'govt'];
  const PFW_RULE = { house: '27(1)(b)', site: '28(2)', build: '28(6)', edu: '29(1)(b)', marr: '30(2)', ill: '34(2)', ret: '33(2)', car: '31(2)', mc: '31(2)', moped: '31(2)', govt: '32' };
  function gpfPfwLimit(o) {
    const G = (o.R && o.R.gpfr) || GPF_RULES, p = PFW_KINDS.includes(o.purpose) ? o.purpose : 'house', bal = Math.max(0, num(o.bal)), cost = Math.max(0, num(o.cost)), pay = num(o.pay), basic = num(o.basic);
    const pct = Math.floor(bal * num(G.pfwPct) / 100), parts = [['pct', pct]];
    let ok = true, why = '';
    if (cost > 0 && ['house', 'site', 'build', 'car', 'mc', 'moped'].includes(p)) parts.push(['cost', Math.round(cost)]);
    if (p === 'build') parts.push(['pay', Math.floor(pay * num(G.siteMonths))]);
    if (p === 'car') { parts.push(['cap', num(G.carMax)]); if (basic > 0 && basic < num(G.carPay)) { ok = false; why = 'basic'; } }
    if (p === 'mc') { parts.push(['cap', num(G.mcMax)]); if (basic > 0 && basic < num(G.mcPay)) { ok = false; why = 'basic'; } }
    if (p === 'moped') { parts.push(['cap', num(G.mcMax)]); if (basic > 0 && basic < num(G.mopedPay)) { ok = false; why = 'basic'; } }
    if (p === 'govt') { parts.length = 0; parts.push(['gov', Math.floor(bal * num(G.pfwGovPct) / 100)]); }
    const lim = parts.filter(x => x[1] > 0).sort((a, b) => a[1] - b[1])[0] || ['pct', 0];
    /* education: once in six months, not more than twice in a financial year (Rule 29(1)(c)) */
    let warn = '';
    if (p === 'edu' && o.on) {
      const prior = (o.prior || []).filter(d => d && d < o.on).sort(), onMk = o.on.slice(0, 7);
      const mDiff = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7)), near = prior.some(d => mDiff(d.slice(0, 7), onMk) < num(G.eduGap)), same = (o.prior || []).filter(d => d && fyStart(d) === fyStart(o.on)).length >= num(G.eduYr);
      if (near) warn = 'gap'; else if (same) warn = 'twice';
    }
    return { purpose: p, rule: PFW_RULE[p], max: ok ? lim[1] : 0, by: lim[0], ok, why, warn };
  }
  /* The passbook, financial year by financial year (April to March), worked out as Rule 15(2) says: the balance at the credit on the last day of the preceding year earns for twelve months;
     a sum credited later earns from its date of deposit to the end of the year; a sum withdrawn stops earning from the first day of the month of withdrawal; the total interest is rounded to the
     nearest rupee (50 paise upward) and credited on 31 March.  Date of deposit (Rule 15(3)): the first day of the month in which a sum is recovered from the emoluments; but when the emoluments
     of a month are drawn on the last working day of that month, a subscription is deemed deposited on the first day of the NEXT month (second proviso; switch: gpfr.depNext).
     A figure typed from the Accountant General's statement replaces the worked-out closing balance and is the next year's opening balance. */
  function gpfLedger(o) {
    const R = o.R || {}, G = R.gpfr || GPF_RULES, g = o.gpf || {}, months = o.months || {}, today = o.today || todayISO(), curFy = fyStart(today), tmk = today.slice(0, 7);
    const dep = num(G.depNext) !== 0;
    const y0 = parseInt((g.open || {}).fy, 10), out = { rows: [], bal: 0, start: y0, ok: false, depNext: dep };
    if (!(y0 > 1950)) return out;
    let bal = num((g.open || {}).bal);
    const adv = gpfAdvList(g), others = ((g.adv) || []).filter(a => a && a.kind === 'pfw' && num(a.amt) > 0 && a.date);
    const toFy = Math.max(y0, o.toFy || curFy);
    for (let fy = y0; fy <= toFy; fy++) {
      const idx = mk => (+mk.slice(5, 7) + 8) % 12, inFy = mk => fyStart(mk + '-01') === fy;
      const sub = new Array(12).fill(0), ref = new Array(12).fill(0), wd = new Array(12).fill(0), have = new Array(12).fill(false);
      for (let k = 0; k < 12; k++) {
        const mk = addMonthsKey(fy + '-04', k), m = months[mk];
        if (m) { have[k] = true; sub[k] = num((monthTotals(m) || {}).gpf); }
      }
      adv.forEach(a => {
        if (inFy(a.date.slice(0, 7))) wd[idx(a.date.slice(0, 7))] += gpfCash(a);
        gpfAdvSchedule({ amt: a.amt, n: a.n || 12, start: gpfAdvStart(a), closed: a.closed }).forEach(x => { if (inFy(x.mk) && x.mk <= tmk) ref[idx(x.mk)] += x.amt; });
      });
      others.forEach(a => { if (inFy(a.date.slice(0, 7))) wd[idx(a.date.slice(0, 7))] += Math.round(num(a.amt)); });
      const rate = gpfRate(R, g, fy), last = fy === curFy ? idx(tmk) : 11, openBal = bal;
      let run = bal, interest = 0, sumSub = 0, sumRef = 0, sumWd = 0, miss = 0, noRate = false, qUsed = false;
      for (let k = 0; k < 12; k++) {
        if (k > last && fy === curFy) break;
        run += sub[k] + ref[k] - wd[k]; sumSub += sub[k]; sumRef += ref[k]; sumWd += wd[k];
        if (!have[k] && !(fy === curFy && k > last)) miss++;
        const rm = gpfRate(R, g, fy, Math.floor(k / 3) + 1);
        if (rm === null) { noRate = true; continue; }
        if (rate === null || rm !== rate) qUsed = true;
        interest += (run - (dep ? sub[k] : 0)) * rm / 1200;
      }
      interest = Math.round(interest);
      const calc = r2(openBal + sumSub + sumRef - sumWd + interest), agRow = (g.ag || {})[fy], agClose = agRow && String(agRow.close).trim() !== '' ? num(agRow.close) : null;
      const partial = fy === curFy;
      out.rows.push({ fy, open: r2(openBal), sub: r2(sumSub), ref: r2(sumRef), wd: r2(sumWd), interest, rate, close: calc, ag: agClose, diff: agClose === null ? null : r2(agClose - calc), partial, miss, noRate, qUsed, carried: agClose !== null });
      bal = agClose !== null ? agClose : calc;
    }
    out.bal = bal; out.ok = true;
    return out;
  }

  return {
    num, r2, pad, parseDMY, fmtDMY, daysBetween, inclusiveDays, lastDay, todayISO,
    fyStart, fyLabel, fyMonths, retirementDate, span,
    TT, taxPart, extraRows, TAX_PACKS, budgetDate, packYear, taxRuleState, LAW_1961, LAW_2025, LAW_FROM, lawKeyFor, lawLabel, lawText,
    EARN, DEDS, monthTotals, yearTotals, estKeys, DEFAULT_TAX, slabTax, taxInputs, computeTax, C80C_HEADS,
    GPF_RULES, gpfRate, gpfSubLimits, gpfInstalments, gpfAdjust, gpfConsolidate, gpfAdvSchedule, gpfAdvStart, gpfAdvList, gpfCash, gpfOutstanding, gpfAdvLimit, gpfMaxInstalments, gpfPfwLimit, PFW_KINDS, PFW_RULE, gpfLedger, shiftMonthsISO,
    DEFAULT_RULES, mergeRules, upgradeRules, daTable, scaleStages, rowOn, hraRate, ccaAmount, HRA_CLS, CCA_KEYS, monthsBetween, daArrears, rateOn, suggestMonth, basicOn, taxCfg, slabsToJSON, form16, LEAVE_TYPES, typeFor, elLedger, hplLedger, leaveYear, ageOn, checkLeave, fmtINR, LV_ST, lvCounts, LV_KEYS, ruleYear, isOffDay, workDayOf, satModeOn, vacOf, dayKind, courtYear, HC_CAL, hcApply, GOV_ORDERS, GPF_GOV, GPF_RULE_TXT, FIT_2024, masterStages, fitCalc, fitNew, fitConvert, fitKeep, fitBase, daOrderPlan, BASIC_DRIVEN, KGK, KG_MAX, kgidSum, kgidCount, kassOn, kassAmount, ADDINC_POSTS, addIncPost, addIncCalc, dayOrderDone, ordersDue, fixedHolidaysFor, HOL_FIXED_MD, leaveDays, offDaysIn, attMonth, attWeek, attGet, attFirst, attBefore, leaveBefore, hmMin, leaveOn, netMins, distM, inPremises, HOL_KA_2026, HOL_KA_2027, HOL_KA, addMonthsKey, parseStages, ceilTo, incrementCalc, payRevision, ageNextBirthday, commFactor, retSetOn, npsBenOn, kgidRows, kgidBonus, projectBasic, retBenefits, gpfFuture, RET_CF, loanSchedule, loanState, ADV_TYPES, advSetOn, advRate, advCalc, npsProject, gpfProject, gratuityCalc, deathGratuity, dcrgReckoner, pensionReckoner, familyPension, familyReckoner, packageReckoner, payList, FP_BASE, RET_CF_LOW, RET_CF_HIGH, payScaleRows, elYears
  };
});

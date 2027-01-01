/* Screens, events and Excel export. Strings live in i18n.js (T). */
(function () {
  'use strict';
  const C = Calc, S = Store.S;
  const today = C.todayISO();

  const UI = { tab: 'home', sub: '', fy: C.fyStart(today), mk: today.slice(0, 7), ly: +today.slice(0, 4), reg: '', est: true, mode: 'parts', fyAll: false, rs: '', tsub: '', ssub: 'sum', ar: null };

  /* ---------- helpers ---------- */
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* Tax rules can differ by financial year: `taxCfg` is the common base, `taxCfgFy[year]` holds that year's own changes. */
  const taxOver = fy => Object.assign({}, S.taxCfg, (S.taxCfgFy || {})[fy == null ? UI.fy : fy]);
  const TC = fy => { const f = fy == null ? UI.fy : fy; return C.taxCfg(taxOver(f), f); };
  const taxState = fy => C.taxRuleState(fy, (S.taxCfgFy || {})[fy], (S.taxLaw && S.taxLaw.rev || {})[fy], today);
  const fyCfg = () => (S.taxCfgFy || (S.taxCfgFy = {}))[UI.fy] || (S.taxCfgFy[UI.fy] = {});
  /* The income-tax law (and so the section numbers shown) follows the financial year on screen. */
  let LAWFY = UI.fy;
  const sec = t => C.lawText(S.taxLaw, LAWFY, t);
  const act25 = fy => C.lawKeyFor(S.taxLaw, fy) === '2025';
  const T = k => { const v = K[k]; return v ? sec(S.lang === 'en' ? v[1] : v[0]) : k; };
  const n0 = n => C.fmtINR(n);
  const inr = n => '₹' + C.fmtINR(n);
  const MN = {
    kn: ['', 'ಜನವರಿ', 'ಫೆಬ್ರವರಿ', 'ಮಾರ್ಚ್', 'ಏಪ್ರಿಲ್', 'ಮೇ', 'ಜೂನ್', 'ಜುಲೈ', 'ಆಗಸ್ಟ್', 'ಸೆಪ್ಟೆಂಬರ್', 'ಅಕ್ಟೋಬರ್', 'ನವೆಂಬರ್', 'ಡಿಸೆಂಬರ್'],
    kns: ['', 'ಜನ', 'ಫೆಬ್ರ', 'ಮಾರ್ಚ್', 'ಏಪ್ರಿ', 'ಮೇ', 'ಜೂನ್', 'ಜುಲೈ', 'ಆಗ', 'ಸೆಪ್ಟೆ', 'ಅಕ್ಟೋ', 'ನವೆಂ', 'ಡಿಸೆಂ'],
    en: ['', 'January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    ens: ['', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  };
  const mName = (k, short) => { const i = +k.slice(5, 7); return (S.lang === 'en' ? MN[short ? 'ens' : 'en'] : MN[short ? 'kns' : 'kn'])[i]; };
  const mFull = k => mName(k) + ' ' + k.slice(0, 4);
  const nameOf = (list, v) => { const f = list.find(x => x[0] === v); return f ? f[1] : v; };

  function retDate() {
    const p = S.profile;
    return p.retOverride || C.retirementDate(p.dob, S.rules.retAge || 60);
  }
  function fyList() {
    const cur = C.fyStart(today);
    let a = S.profile.doj ? C.fyStart(S.profile.doj) : cur - 1;
    let b = cur + 1;
    const rd = retDate(); if (rd) b = Math.min(b, Math.max(cur, C.fyStart(rd)));
    const out = []; for (let y = a; y <= b; y++) out.push(y);
    if (!out.includes(UI.fy)) out.push(UI.fy), out.sort((x, y) => x - y);
    return out;
  }
  const fyOpts = () => fyList().map(y => `<option value="${y}"${y === UI.fy ? ' selected' : ''}>${C.fyLabel(y)}</option>`).join('');
  const selOpts = (list, cur) => list.map(([v, l]) => `<option value="${esc(v)}"${String(v) === String(cur) ? ' selected' : ''}>${esc(l)}</option>`).join('');

  function getMonth(create) {
    if (!S.months[UI.mk] && create) S.months[UI.mk] = { mode: UI.mode, e: {}, d: {}, ex: [], rc: [] };
    return S.months[UI.mk];
  }
  function fyInp(create) {
    const k = String(UI.fy);
    if (!S.fyInputs[k] && create) S.fyInputs[k] = {};
    return S.fyInputs[k] || {};
  }
  function resolveRoot(root, create) {
    switch (root) {
      case 'P': return S.profile;
      case 'G': return gpfS();
      case 'R': return S.rules;
      case 'EO': return S.elOpen;
      case 'HO': return S.hplOpen;
      case 'TX': return create ? fyCfg() : TC();
      case 'LW': return create ? (S.taxLaw || (S.taxLaw = {})) : (S.taxLaw || {});
      case 'M': return getMonth(create);
      case 'FI': return fyInp(create);
      case 'RY': { const y = UI.rYear || +today.slice(0, 4), yr = S.rules.yr || (S.rules.yr = {}); return create ? (yr[y] || (yr[y] = {})) : (yr[y] || {}); }
      case 'DO': { const y = UI.hy || +today.slice(0, 4), o = S.rules.dayOrders || (S.rules.dayOrders = {}); return create ? (o[y] || (o[y] = {})) : (o[y] || {}); }
      case 'H': return create ? (S.holidays || (S.holidays = [])) : (S.holidays || []);
      case 'PL': return S.plan || (S.plan = {});
      case 'LO': return S.loans || (S.loans = []);
    }
  }
  function getv(path) {
    const p = path.split('.'); let o = resolveRoot(p.shift(), false);
    for (const k of p) { if (o == null) return ''; o = o[k]; }
    return o == null ? '' : o;
  }

  let saveT = null;
  const saveSoon = () => { clearTimeout(saveT); saveT = setTimeout(() => Store.save(), 300); };

  /* ---------- small widgets ---------- */
  const numField = (path, label, opt) => {
    opt = opt || {};
    return `<label class="f${opt.wide ? ' wide' : ''}"><span>${label}</span><input type="text" inputmode="decimal" autocomplete="off" data-p="${path}" data-t="n" value="${esc(getv(path))}" placeholder="${esc(opt.ph || "0")}">${opt.hint ? `<small>${opt.hint}</small>` : ''}</label>`;
  };
  const pctField = (path, label, opt) => {
    opt = opt || {}; const v = getv(path);
    return `<label class="f${opt.wide ? ' wide' : ''}"><span>${label}</span><input type="text" inputmode="decimal" autocomplete="off" data-p="${path}" data-t="p" value="${v === '' ? '' : +(v * 100).toFixed(4)}" placeholder="0"></label>`;
  };
  const textField = (path, label, opt) => {
    opt = opt || {};
    return `<label class="f${opt.wide ? ' wide' : ''}"><span>${label}</span><input type="text" autocomplete="off" data-p="${path}" data-t="t" value="${esc(getv(path))}"${opt.ph ? ` placeholder="${esc(opt.ph)}"` : ''}${opt.max ? ` maxlength="${opt.max}"` : ''}${opt.inputmode ? ` inputmode="${opt.inputmode}"` : ''}${opt.up ? ' data-up="1" style="text-transform:uppercase"' : ''}></label>`;
  };
  const dateField = (path, label, opt) => {
    opt = opt || {};
    return `<label class="f${opt.wide ? ' wide' : ''}"><span>${label}</span><input type="text" class="dmy" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="dd-mm-yyyy" data-p="${path}" data-t="d" value="${esc(C.fmtDMY(getv(path)))}"></label>`;
  };
  const selField = (path, label, list, wide) =>
    `<label class="f${wide ? ' wide' : ''}"><span>${label}</span><select data-p="${path}" data-t="s">${selOpts(list, getv(path))}</select></label>`;
  const dateRaw = (id, label, val, wide) =>
    `<label class="f${wide ? ' wide' : ''}"><span>${label}</span><span class="dwrap"><input type="text" id="${id}" class="dmy" inputmode="numeric" autocomplete="off" maxlength="10" placeholder="dd-mm-yyyy" value="${esc(val || '')}"><input type="date" class="dpick" data-for="${id}" tabindex="-1" aria-label="${T('pick_date')}"></span></label>`;
  const seg = (path, list, cur) =>
    `<div class="seg">${list.map(([v, l]) => `<button type="button" class="${String(cur) === String(v) ? 'on' : ''}" data-act="set" data-p="${path}" data-v="${esc(v)}">${l}</button>`).join('')}</div>`;
  /* generic extension slots: a file that is loaded after js/personal.js may add a block to Home and to the Backup screen and answer its own buttons (window.SalExt). Nothing here knows what the block is. */
  const ext = slot => { try { return window.SalExt && window.SalExt[slot] ? String(window.SalExt[slot]() || '') : ''; } catch (e) { return ''; } };
  const card = (title, body, cls) => `<section class="card ${cls || ''}">${title ? `<h2>${title}</h2>` : ''}${body}</section>`;
  const kv = (k, v, cls) => `<div class="kv ${cls || ''}"><span>${k}</span><b>${v}</b></div>`;
  const pill = (t, cls) => `<span class="pill ${cls || ''}">${t}</span>`;

  /* ---------- sub-tabs, bilingual headings, total bar ---------- */
  const BI = (k, sep) => { const v = K[k]; if (!v) return esc(k); return sec(S.lang === 'kn' ? (sep ? `${esc(v[1])} ${sep} ${esc(v[0])}` : `${esc(v[1])} (${esc(v[0])})`) : esc(v[1])); };
  const subTabs = (list, cur, act) => `<div class="subtabs" role="tablist">${list.map(([v, l]) => `<button type="button" role="tab" aria-selected="${cur === v}" class="${cur === v ? 'on' : ''}" data-act="${act}" data-v="${v}">${l}</button>`).join('')}</div>`;
  /* the Statement parts as a grid of big buttons (no sideways scrolling): two to a row, the open one filled */
  const stTabs = cur => `<div class="stgrid" role="tablist">${[['sum', T('st_sum')], ['head', T('st_head')], ['svc', T('st_svc')], ['extra', T('st_extra')], ['exrc', T('er_title')], ['ded', T('st_ded')], ['daar', T('st_daar')], ['slip', T('st_slip')], ['attr', T('st_attr')]].map(([v, l]) =>
    `<button type="button" role="tab" aria-selected="${cur === v}" class="${cur === v ? 'on' : ''}" data-act="stab" data-v="${v}">${l}</button>`).join('')}</div>`;
  const txTabs = cur => subTabs([['inputs', T('tx_inputs')], ['result', T('tx_result')], ['form', T('tx_form')]], cur, 'ttab');
  const dayTxt = d => `${d} ${+d === 1 ? T('day_one') : T('day_many')}`;

  /* ================= HOME ================= */
  function elNow() {
    return C.elLedger(S.elOpen, S.leaves, S.rules, today);
  }
  /* the two check boxes: they open the Home screen, the phone's time is saved when one is ticked */
  const attBox = (kind, t, f) => `<button type="button" class="atbox${t ? ' on' : ''}" role="checkbox" aria-checked="${t ? 'true' : 'false'}" data-act="attchk" data-v="${kind}"><i class="cbx"></i><span>${T(kind === 'in' ? 'att_in' : 'att_out')}</span><b>${t ? t + faceTag(f) : '–'}</b></button>`;
  /* face / fingerprint / location-checked marking, folded under the two boxes on Home */
  function attMoreHtml(rec) {
    const nextIn = !rec.i;
    const fpOk = !!(window.Auth && Auth.available());
    let more = '';
    if (geoOn() && !geoOf()) more += `<p class="note gold" id="atNoOffice">${T('att_geo_first')} <button class="link" data-act="geoset">${T('geo_set_here')}</button></p>`;
    if (UI.atErr) more += `<p class="note gold" id="atErr">${errTxt(UI.atErr)}</p>`;
    if (UI.atErr && NOLOC.includes(UI.atErr.r) && UI.atErr.kind) more += `<p class="note">${T('att_noloc_hint')}</p><button class="btn pri block" id="atNoLoc" data-act="attnoloc" data-v="${UI.atErr.kind}" data-m="${UI.atErr.how}">${T('att_noloc_btn')}</button>`;
    if (fpOk) more += `<button class="btn block" data-act="attfp" data-v="${nextIn ? 'in' : 'out'}">${T(nextIn ? 'att_fp_in' : rec.o ? 'att_fp_upd' : 'att_fp_out')}</button>`;
    more += `<button class="btn block" data-act="attface" data-v="${nextIn ? 'in' : 'out'}">${T(nextIn ? 'att_face_in' : rec.o ? 'att_face_upd' : 'att_face_out')}</button>
      <button class="btn block" data-act="attman" data-v="${nextIn ? 'in' : 'out'}">${T('att_man')}</button>
      <p class="note">${T('att_priv')}</p>`;
    return `<details class="atmore"${UI.atMore || UI.atErr || (geoOn() && !geoOf()) ? ' open' : ''}><summary data-act="atmore">${T('att_more')}</summary>${more}</details>`;
  }
  function attHomeCard() {
    if (C.attBefore(S.rules, today)) return card(`${T('att_title')} · ${C.fmtDMY(today)}`, `<p class="note gold">${T('att_not_yet').replace('{d}', C.fmtDMY(C.mergeRules(S.rules).attFrom))}</p><button type="button" class="btn block" data-act="stab" data-v="att">${T('att_open')}</button>`, 'athome');
    const rec = C.attGet(S.att, today) || {}, R0 = C.mergeRules(S.rules), wk = C.attWeek(S.att, S.rules, today), hv = m => m > 0 ? hmTxt(m) : '–';
    const tm = C.attMonth(+today.slice(0, 4), +today.slice(5, 7), S.att, S.leaves, S.rules, S.holidays, today), td = tm.days[+today.slice(8) - 1];
    const tdm = rec.i && rec.o ? C.netMins(rec.i, rec.o, R0) : 0;
    let body = `<div class="attnow">${attBox('in', rec.i, rec.fi)}${attBox('out', rec.o, rec.fo)}</div><p class="note small">${T('att_chk_hint')}</p>
      <div class="atsums"><div><span>${T('att_today')}</span><b>${hv(tdm)}</b></div><div><span>${T('att_week_hrs')}</span><b>${hv(wk.mins)}</b></div><div><span>${T('att_month_hrs')}</span><b>${hv(tm.sum.mins)}</b></div></div>`;
    if (td && (td.st === 'L' || td.st === 'H')) body += `<p class="note gold">${T('att_on_leave')} ${esc(lname(td.lt))}${td.half ? ' · ' + T('hd_s_' + (td.hd || 'am')) : ''}</p>`;
    body += `<button type="button" class="btn block" data-act="stab" data-v="att">${T('att_open')}</button>` + attMoreHtml(rec);
    return card(`${T('att_title')} · ${C.fmtDMY(today)}`, body, 'athome');
  }
  /* after a Budget date, a year that has no new rates yet is flagged on Home until its rates are added, edited or confirmed unchanged */
  function taxDueBanner() {
    const fy0 = C.fyStart(today);
    return [fy0, fy0 + 1].map(fy => ({ fy, t: taxState(fy) })).filter(x => x.t.due).map(x =>
      `<section class="banner gold"><p>${T('tx_due_home').replace('{b}', C.fmtDMY(x.t.budget)).replace('{y}', C.fyLabel(x.fy))}</p>
      <div class="actions"><button class="btn small" data-act="taxrules" data-v="${x.fy}">${T('tx_due_go')}</button><button class="btn small" data-act="taxsame" data-v="${x.fy}">${T('tx_same_btn')}</button></div></section>`).join('');
  }
  /* the made-up entries that a first start left inside the owner's own record: shown until they are cleared or kept (see Store.sampleScan) */
  function smpList(r) {
    return [[r.sav.length, 'sm_sav'], [r.fee.length, 'sm_fee'], [r.lv.length, 'sm_lv'], [r.att.length, 'sm_att'], [r.savInt ? 1 : 0, 'sm_int'], [r.el ? 1 : 0, 'sm_el'], [r.hpl ? 1 : 0, 'sm_hpl'], [r.em ? 1 : 0, 'sm_em'], [r.bg ? 1 : 0, 'sm_bg']]
      .filter(x => x[0]).map(x => `${T(x[1])}${x[0] > 1 ? ' ' + x[0] : ''}`).join(' · ');
  }
  function smpCard() {
    if (UI.smpUndo) return `<section class="banner ok"><p>${T('sm_after').replace('{n}', UI.smpUndo)}</p><div class="actions"><button class="btn small" data-act="bkundo">${T('sm_undo_btn')}</button></div></section>`;
    if (!S.own) return '';
    const r = Store.sampleScan(); if (!r.n || r.kept) return '';
    return `<section class="banner gold smpcard"><p><b>${T('sm_h')}</b> ${T('sm_text')}</p><p class="note">${smpList(r)}</p><div class="actions"><button class="btn small pri" data-act="smpclear">${T('sm_clear')}</button><button class="btn small" data-act="smpkeep">${T('sm_keep')}</button></div></section>`;
  }
  function smpClear() {
    const r = Store.sampleScan(); if (!r.n) return;
    ask(T('sm_q').replace('{list}', esc(smpList(r))), () => {
      const n = Store.sampleClear(); UI.smpUndo = Store.undoInfo() ? n : 0; render(true);
      toast(Store.lastSaveOk === false ? T('sv_fail') : T('sm_done').replace('{n}', n));
    });
  }
  /* Home: the three figures asked for most, right under the attendance card */
  function homeStrip() {
    const fy = C.fyStart(today), reg = S.profile.regime, tx = C.computeTax(C.taxInputs(S, fy, true), reg, TC());
    const lastK = C.fyMonths(fy).slice().reverse().find(k => S.months[k]), lastT = lastK ? C.monthTotals(S.months[lastK]) : null, now = !!S.months[today.slice(0, 7)];
    return `<div class="hstrip"><button type="button" class="hs" data-act="go" data-v="stmt"><span>${T('net_latest')}${lastK ? ' · ' + mName(lastK, true) : ''}</span><b class="cr">${lastT ? inr(lastT.net) : '–'}</b></button>
      <button type="button" class="hs" data-act="go" data-v="tax"><span>${T('est_tax')}</span><b>${inr(tx.total)}</b></button>
      <button type="button" class="hs" data-act="goentry"><span>${T('this_month')}</span><b class="${now ? 'cr' : 'gd'}">${now ? T('saved') : T('not_entered')}</b></button></div>`;
  }
  function viewHome() {
    const p = S.profile, rd = retDate();
    let h = ext('home') + bkHomeCards() + smpCard() + schemeAsk() + attHomeCard() + homeStrip() + taxDueBanner();
    if (S.mode === 'demo') {
      h += `<section class="banner"><p>${T(MINE() ? 'demo_note_mine' : 'demo_note')}</p>${Store.stay() ? '' : `<button class="btn pri" data-act="startreal">${T('start_real')}</button>`}</section>`;
    }
    const sv = p.doj ? C.span(p.doj, today) : null;
    const rem = rd && rd > today ? C.span(today, rd) : null;
    h += card('', `
      <div class="id">
        <div class="avatar">${esc((p.name || '?').trim().charAt(0))}</div>
        <div><b class="nm">${esc(p.name) || T('no_name')}</b>
        <div class="mut">${esc(p.desig)}${p.office ? ' · ' + esc(p.office) : ''}</div></div>
      </div>
      <div class="two">
        ${kv(T('doj'), p.doj ? C.fmtDMY(p.doj) : '–')}
        ${kv(T('served'), sv ? `${sv.y} ${T('yr')} ${sv.m} ${T('mo')}` : '–')}
        ${kv(T('retire_on'), rd ? C.fmtDMY(rd) : '–')}
        ${kv(T('remaining'), rem ? `${rem.y} ${T('yr')} ${rem.m} ${T('mo')}` : '–')}
      </div>`, 'ident');

    // this financial year
    const fy = C.fyStart(today);
    const ti = C.taxInputs(S, fy, true);
    const reg = S.profile.regime;
    const tx = C.computeTax(ti, reg, TC());
    const yt = C.yearTotals(S.months, fy, false);
    const lastK = C.fyMonths(fy).slice().reverse().find(k => S.months[k]), lastT = lastK ? C.monthTotals(S.months[lastK]) : null;
    h += card(`${T('fy')} ${C.fyLabel(fy)}`, `
      <div class="bigstats">
        <div class="hero"><span>${T('net_latest')}${lastK ? ' · ' + mName(lastK, true) + ' ' + lastK.slice(0, 4) : ''}</span><b class="cr">${lastT ? inr(lastT.net) : '–'}</b></div>
        <div><span>${T('gross_sofar')}</span><b>${inr(yt.acc.gross)}</b></div>
        <div><span>${T('net_sofar')}</span><b class="cr">${inr(yt.acc.net)}</b></div>
      </div>
      <div class="two">
        ${kv(T('months_in'), `${yt.entered} / 12`)}
        ${kv(T('tds_sofar'), inr(yt.acc.tds))}
      </div>
      <div class="taxline ${tx.nil ? 'ok' : 'warn'}">
        <b>${T('est_tax')} (${reg === 'new' ? T('new_reg') : T('old_reg')}): ${inr(tx.total)}</b>
        <span>${tx.nil ? T('nil_msg') : `${T('balance')}: ${tx.balance >= 0 ? inr(tx.balance) : inr(-tx.balance) + ' ' + T('refund')}`}</span>
      </div>
      <button class="btn" data-act="go" data-v="tax">${T('see_tax')}</button>`);

    // leave
    h += card(`${T('leave')} ${today.slice(0, 4)}`, `
      ${leaveTiles(+today.slice(0, 4), today)}
      <button class="btn" data-act="go" data-v="leave">${T('open_leave')}</button>`);

    h += card(T('quick'), `
      <div class="quick">
        <button class="btn" data-act="goentry">${T('this_month')}</button>
        <button class="btn" data-act="go" data-v="stmt">${T('nav_stmt')}</button>
        <button class="btn" data-act="more" data-v="service">${T('service_rec')}</button>
        <button class="btn" data-act="more" data-v="profile">${T('profile')}</button>
      </div>`);
    return h;
  }

  /* ================= ENTRY ================= */
  function monthChips() {
    return `<div class="chips">${C.fyMonths(UI.fy).map(k => {
      const m = S.months[k];
      return `<button class="chip${k === UI.mk ? ' on' : ''}${m ? ' done' : ''}" data-act="month" data-v="${k}">${mName(k, true)}${m ? '<i></i>' : ''}</button>`;
    }).join('')}</div>`;
  }
  /* Tax treatment of an extra receipt: Fully taxable / Partially exempt / Fully exempt / Not applicable */
  const TTK = ['full', 'part', 'exempt', 'na'];
  const ttSel = (attrs, t) => `<select class="tt" aria-label="${T('tt_lbl')}" ${attrs}>${TTK.map(k => `<option value="${k}"${(t || 'full') === k ? ' selected' : ''}>${BI('tt_' + k)}</option>`).join('')}</select>`;
  const ttX = (attrs, x) => `<input type="text" inputmode="decimal" class="ttx" ${attrs} value="${esc(x || '')}" placeholder="${T('tt_x')}" aria-label="${T('tt_x')}" autocomplete="off">`;
  const ttChip = row => row.src === 'rc' ? `<span class="ttchip out">${T('tt_rc')}</span>`
    : row.t === 'full' ? `<span class="ttchip in">✓ ${T('tt_in')}</span>`
    : row.t === 'part' ? `<span class="ttchip part">${T('tt_inpart')}: ${inr(row.taxable)}</span>`
    : `<span class="ttchip out">${T('tt_out')}</span>`;
  function rowList(list, label, addLabel) {
    const m = getMonth(false), rows = (m && m[list]) || [];
    return `<div class="rows"><h3>${label}</h3>${rows.map((r, i) => `
      <div class="rowin">
        <input type="text" data-p="M.${list}.${i}.n" data-t="t" value="${esc(r.n)}" placeholder="${T('name')}" autocomplete="off">
        <input type="text" inputmode="decimal" data-p="M.${list}.${i}.a" data-t="n" value="${esc(r.a)}" placeholder="0" autocomplete="off">
        <button class="x" data-act="delrow" data-v="${list}.${i}" aria-label="${T('delete')}">✕</button>
      </div>${list === 'ex' ? `<div class="ttline">${ttSel(`data-p="M.ex.${i}.tt" data-t="s"`, r.tt)}${r.tt === 'part' ? ttX(`data-p="M.ex.${i}.xa" data-t="n"`, r.xa) : ''}</div>` : ''}`).join('')}
      <button class="btn small" data-act="addrow" data-v="${list}">+ ${addLabel}</button></div>`;
  }
  function viewEntry() {
    const m = getMonth(false), mode = (m && m.mode) || UI.mode, gpf = S.profile.pf === 'GPF';
    let h = card('', `
      <div class="selrow"><label class="f"><span>${T('fy')}</span><select data-act="fysel">${fyOpts()}</select></label>
      <div class="mtitle"><b>${mFull(UI.mk)}</b>${m ? pill(T('saved'), 'ok') : pill(T('not_entered'), 'gold')}</div></div>
      ${monthChips()}
      ${m ? `<div class="lockrow"><button type="button" class="btn small${m.lock ? ' pri' : ''}" data-act="lockmonth">${m.lock ? '🔓 ' + T('unlock') : '🔒 ' + T('lock')}</button><small>${m.lock ? T('lock_on_note') : T('lock_off_note')}</small></div>` : ''}
      ${m && m.calc ? `<div class="calcnote"><p class="note">${T('calc_note')}</p><button type="button" class="btn small" data-act="calcok">${T('calc_ok')}</button></div>` : ''}
      <div class="seg"><button type="button" class="${mode === 'parts' ? 'on' : ''}" data-act="mode" data-v="parts">${T('mode_parts')}</button><button type="button" class="${mode === 'gn' ? 'on' : ''}" data-act="mode" data-v="gn">${T('mode_gn')}</button></div>
      ${mode === 'parts' ? `<button type="button" class="btn applyr" data-act="applyrules">⚙ ${T('apply_rules')}</button><p class="note">${T('apply_rules_note')}</p>` : ''}`);
    if (mode === 'parts') {
      h += card(T('earn'), `<p class="note autoinfo">⚡ <b>${T('auto_on')}:</b> ${autoInfo()}. ${T('auto_note')}</p><div class="grid2">
        ${numField('M.e.basic', T('basic'), { hint: svcHint() })}${numField('M.e.da', T('da'))}
        ${numField('M.e.hra', T('hra'))}${numField('M.e.cca', T('cca'))}
        ${numField('M.e.med', T('med'))}${numField('M.e.spl', T('spl'))}
        ${numField('M.e.arr', T('arr'))}
      </div><p class="note kassnote" id="kassNote">${kassLine(UI.mk)}</p><div class="ttline"><span class="ttlab">${T('arr')}:</span>${ttSel('data-p="M.arrT" data-t="s"', (m || {}).arrT)}${(m || {}).arrT === 'part' ? ttX('data-p="M.arrX" data-t="n"', m.arrX) : ''}</div>${rowList('ex', T('extras'), T('add_extra'))}
      <p class="note">${T('tt_hint_le')}</p>`);
      const kn = C.kgidCount(S.rules, (m || {}).d);
      h += card(T('ded'), `<h3 class="kgh">${T('kgid_s')}<span class="kgtot">${T('kgid_tot')}: <b id="kgTot">0</b></span></h3><div class="grid2">
        ${C.KGK.slice(0, kn).map((k, i) => numField('M.d.' + k, T(k), { hint: bondHint(i + 1) })).join('')}
      </div><div class="quick"><button type="button" class="btn small" data-act="kgadd"${kn >= C.KG_MAX ? ' disabled' : ''}>+ ${T('kg_add')}</button>${kn > 1 ? `<button type="button" class="btn small" data-act="kgdel">− ${T('kg_del')}</button>` : ''}</div>
      <p class="note">${T('kgid_ent_note')}</p><p class="note gold" id="kgHint" hidden>${T('kg_empty')} <button class="link" data-act="rgo" data-v="pay">${T('rules')}</button></p>
      <h3>${T('ded_other')}</h3><div class="grid2">
        ${gpf ? numField('M.d.gpf', T('gpf')) : numField('M.d.nps', T('nps'), { hint: `<button type="button" class="link" data-act="npsauto">${T('auto10')}</button>` })}
        ${numField('M.d.gis', T('gis'))}${numField('M.d.pt', T('pt'))}
        ${numField('M.d.fa', T('fa'))}${numField('M.d.kgidl', T('kgidl'))}
        ${numField('M.d.srd', T('srd'))}${numField('M.d.sln', T('sln'))}
        ${numField('M.d.lic', T('lic'))}${numField('M.d.medd', T('medd'))}
        ${numField('M.d.tds', T('tds'))}${numField('M.d.oth', T('oth_ded'))}
      </div>${rowList('rc', T('recov'), T('add_rec'))}`);
      if (!gpf) h += card(T('employer'), `<div class="grid2">${numField('M.enps', T('enps'), { hint: `<button type="button" class="link" data-act="enpsauto">${T('auto14')}</button>` })}</div><p class="note">${T('enps_note')}</p>`);
    } else {
      h += card(T('mode_gn'), `<div class="grid2">
        ${numField('M.gross', T('gross'))}${numField('M.net', T('net'))}
        ${numField('M.tds', T('tds'))}${numField('M.pt', T('pt'))}
        ${gpf ? numField('M.gpf', T('gpf')) : numField('M.nps', T('nps'))}${numField('M.bda', T('bda'))}
        ${gpf ? '' : numField('M.enps', T('enps'))}
      </div><p class="note">${T('gn_note')}</p>`);
    }
    h += card(T('bank_chk'), `<div class="grid2">${numField('M.bank', T('bank'))}<div class="f"><span>${T('diff')}</span><b id="tDiff" class="bigv">–</b></div></div>`);
    if (mode === 'parts') h += `<button type="button" class="btn pri block updbtn" data-act="updparts">⟳ ${T('upd_btn')} <span id="updBadge"></span></button><p class="note">${T('upd_note')}</p>`;
    h += `<div class="actions">
      <button class="btn" data-act="copyprev">${T('copy_prev')}</button>${UI.cpUndo && UI.cpUndo.mk === UI.mk && JSON.stringify(S.months[UI.mk]) === UI.cpUndo.now ? `<button class="btn" data-act="copyundo">${T('copy_undo')}</button>` : ''}
      <button class="btn danger" data-act="clearmonth">${T('clear_month')}</button></div>
      <div class="totbar" id="totbar"><div><span>${T('gross')}</span><b id="tGross">0</b></div><div><span>${T('ded')}</span><b id="tDed" class="dr">0</b></div><div><span>${T('net')}</span><b id="tNet" class="cr">0</b></div></div>`;
    return h;
  }
  /* A locked month cannot be edited until it is unlocked: its fields and buttons are switched off. */
  function applyLock() {
    const m = S.months[UI.mk];
    if (!m || !m.lock) return;
    document.querySelectorAll('#main [data-p^="M."], #main [data-act="mode"], #main [data-act="applyrules"], #main [data-act="updparts"], #main [data-act="kgadd"], #main [data-act="kgdel"], #main [data-act="svcbasic"], #main [data-act="npsauto"], #main [data-act="addrow"], #main [data-act="delrow"], #main [data-act="copyprev"], #main [data-act="clearmonth"]').forEach(e => { e.disabled = true; });
  }
  /* Medical on the Entry screen: what the KASS rule means for this month */
  function kassLine(mk) {
    const R = S.rules, m = S.months[mk], med = C.num(m && m.e && m.e.med);
    if (C.kassOn(mk, R)) return `🩺 ${esc(T('kass_entry_in')).replace('{a}', n0(C.kassAmount(R)))}${med > 0 ? ` <b class="warn">⚠ ${esc(T('kass_med_warn'))}</b>` : ''}`;
    if (R.kass === 'in') return `🩺 ${esc(T('kass_entry_before'))}`;
    return C.num(R.fma) > 0 ? `🩺 ${esc(T('kass_entry_out')).replace('{a}', n0(R.fma))}` : `🩺 ${esc(T('kass_entry_none'))} <button class="link" data-act="rgo" data-v="pay">${T('rules')}</button>`;
  }
  function refreshEntry() {
    const t = C.monthTotals(S.months[UI.mk]) || { gross: 0, ded: 0, net: 0, bank: 0 };
    const set = (id, v) => { const e = $('#' + id); if (e) e.textContent = v; };
    set('tGross', inr(t.gross)); set('tDed', inr(t.ded)); set('tNet', inr(t.net));
    const diff = $('#tDiff');
    if (diff) {
      if (t.bank > 0) { const d = C.r2(t.bank - t.net); diff.textContent = d === 0 ? '✓ ' + T('matches') : (d > 0 ? '+' : '−') + inr(Math.abs(d)); diff.className = 'bigv ' + (d === 0 ? 'cr' : 'dr'); }
      else { diff.textContent = '–'; diff.className = 'bigv'; }
    }
    { const mm = S.months[UI.mk], kt = $('#kgTot'); if (kt) kt.textContent = inr(C.kgidSum(mm && mm.d));
      const kh = $('#kgHint'); if (kh) kh.hidden = !(mm && mm.mode !== 'gn' && C.num(mm.e && mm.e.basic) > 0 && C.kgidSum(mm.d) === 0); }
    { const kn = $('#kassNote'); if (kn) kn.innerHTML = kassLine(UI.mk); }
    const ub = $('#updBadge');
    if (ub) { const mm = S.months[UI.mk], n = mm && mm.mode !== 'gn' && C.num(mm.e && mm.e.basic) > 0 ? updPlan(mm, UI.mk).ch.length : 0; ub.textContent = n ? '· ' + n + ' ' + T('upd_n') : ''; }
    const chip = $(`.chip[data-v="${UI.mk}"]`);
    if (chip) { chip.classList.toggle('done', !!S.months[UI.mk]); if (S.months[UI.mk] && !chip.querySelector('i')) chip.insertAdjacentHTML('beforeend', '<i></i>'); }
  }

  /* ---------- automatic filling from the Basic, and small hints on the entry screen ---------- */
  const AU_E = ['da', 'hra', 'cca', 'med', 'spl'];
  const AU_ALL = ['da', 'hra', 'cca', 'med', 'spl', 'nps', 'enps', 'gis', 'pt'].concat(C.KGK, ['lic', 'srd', 'medd']);
  const auPath = k => k === 'enps' ? 'M.enps' : AU_E.includes(k) ? 'M.e.' + k : 'M.d.' + k;
  /* Fill the parts that follow from the Basic.  Boxes the person typed are kept; boxes filled earlier are recalculated.
     skip names a box that is being typed in right now, so it is not refilled while it is empty. */
  /* The deductions of the latest earlier month that has any of the heads that repeat every month (KGID bonds, GIS, LIC, society RD, medical). */
  function prevDeds(mk) {
    const keys = C.KGK.concat(['gis', 'lic', 'srd', 'medd']);
    const ks = Object.keys(S.months).filter(k => k < mk && S.months[k] && S.months[k].mode !== 'gn' && keys.some(x => C.num((S.months[k].d || {})[x]) > 0)).sort();
    return ks.length ? S.months[ks[ks.length - 1]].d : null;
  }
  function autoFill(m, skip, mk, force) {
    if (!m || m.mode === 'gn' || m.lock) return [];
    const e = m.e || (m.e = {}), d = m.d || (m.d = {});
    if (!(C.num(e.basic) > 0)) {   // Basic cleared: take back what was filled automatically
      Object.keys(m.au || {}).forEach(k => { if (k === 'enps') m.enps = ''; else if (AU_E.includes(k)) e[k] = ''; else d[k] = ''; });
      if (m.au && Object.keys(m.au).length) m.au = {};
      return [];
    }
    const sg = C.suggestMonth(m, mk || UI.mk, S.rules, S.profile.pf, S.profile, force, force ? prevDeds(mk || UI.mk) : null);
    if (skip) { delete sg.e[skip]; delete sg.d[skip]; if (skip === 'enps') delete sg.enps; sg.filled = sg.filled.filter(k => k !== skip); }
    Object.assign(e, sg.e); Object.assign(d, sg.d);
    if (sg.enps != null) m.enps = sg.enps;
    const au = m.au || (m.au = {});
    sg.filled.forEach(k => { au[k] = 1; });
    return sg.filled;
  }
  /* What the Update button would change in this month: every part that follows from the Basic and now differs from the rules.
     typed = the ones the person typed herself (they are only replaced after she agrees). */
  function updPlan(m, mk) {
    const args = [m, mk, S.rules, S.profile.pf, S.profile], base = C.suggestMonth(...args), all = C.suggestMonth(...args, true, prevDeds(mk));
    const cur = k => k === 'enps' ? m.enps : AU_E.includes(k) ? (m.e || {})[k] : (m.d || {})[k];
    const nv = k => k === 'enps' ? all.enps : AU_E.includes(k) ? all.e[k] : all.d[k];
    const nb = new Set(base.filled);
    const ch = all.filled.map(k => ({ k, from: C.num(cur(k)), to: C.num(nv(k)) })).filter(x => x.from !== x.to);
    return { ch, typed: ch.filter(x => !nb.has(x.k) && C.BASIC_DRIVEN.includes(x.k)) };   // only typed Basic-driven parts are overwritten; the standing deductions fill empty boxes only
  }
  function syncAutoInputs() {
    AU_ALL.forEach(k => {
      const path = auPath(k), el = document.querySelector(`#main [data-p="${path}"]`);
      if (el && document.activeElement !== el) el.value = getv(path);
    });
  }
  function autoInfo() {
    const R = S.rules, P = S.profile, first = UI.mk + '-01';
    const da = C.rateOn(C.daTable(R), first), hra = C.hraRate(R, P.hraCls, first), cca = C.ccaAmount(R, P.ccaKey, first);
    const parts = [`DA ${da == null ? '–' : +da.toFixed(2) + '%'}`, `HRA ${P.hraCls || ''} ${hra == null ? '–' : hra + '%'}`];
    if (cca) parts.push('CCA ₹' + n0(cca));
    if (C.num(R.spl) > 0) parts.push(T('spl') + ' ₹' + n0(R.spl));
    return parts.join(' · ');
  }
  function svcHint() {
    const m = S.months[UI.mk];
    if (m && C.num(m.e && m.e.basic) > 0) return '';
    const b = C.basicOn(S.service, UI.mk);
    return b > 0 ? `${T('from_svc')}: ₹${n0(b)} <button type="button" class="link" data-act="svcbasic">${T('use_it')}</button>` : '';
  }
  const bondHint = i => { const v = S.profile['kb' + i]; return v ? esc(v) : ''; };

  /* ================= STATEMENT ================= */
  /* One month as 23 numbers: earnings (basic, DA, HRA, CCA, medical, special pay, arrears and extras), gross,
     the deduction heads (KGID is the three bonds together), total deductions and net */
  const CV = { basic: 0, da: 1, hra: 2, cca: 3, med: 4, spl: 5, oe: 6, gross: 7, kgid: 8, gpf: 9, nps: 10, gis: 11, pt: 12, fa: 13, kgidl: 14, srd: 15, sln: 16, lic: 17, medd: 18, tds: 19, orc: 20, ded: 21, net: 22 };
  const CV_N = 23;
  const CV_H = ['basic_s', 'da_s', 'hra_s', 'cca_s', 'med_s', 'spl_s', 'oe_s', 'sb_gross', 'kgid_s', 'gpf_s', 'nps_s', 'gis_s', 'pt_s', 'fa_s', 'kgidl_s', 'srd_s', 'sln_s', 'lic_s', 'medd_s', 'tds_s', 'orc_s', 'sb_ded', 'sb_net'];
  function cells(m) {
    const t = C.monthTotals(m); if (!t) return null;
    const n = C.num, e = m.e || {}, d = m.d || {};
    if (t.mode !== 'parts') {   // only the gross and the net were entered: what is known goes to its column, the rest of the deductions to 'other recovery'
      return [t.basic, t.da, t.hra, 0, 0, 0, Math.max(0, C.r2(t.gross - t.basic - t.da - t.hra)), t.gross,
        0, t.gpf, t.nps, 0, t.pt, 0, 0, 0, 0, 0, 0, t.tds, Math.max(0, C.r2(t.ded - t.gpf - t.nps - t.pt - t.tds)), t.ded, t.net];
    }
    return [t.basic, t.da, t.hra, n(e.cca), n(e.med), n(e.spl), n(e.arr) + t.extra, t.gross,
      C.kgidSum(d), n(d.gpf), n(d.nps), n(d.gis), n(d.pt), n(d.fa), n(d.kgidl), n(d.srd), n(d.sln), n(d.lic), n(d.medd), n(d.tds), n(d.oth) + t.rec, t.ded, t.net];
  }
  function fyData() {
    const keys = C.fyMonths(UI.fy), tot = new Array(CV_N).fill(0), rows = [];
    let n = 0;
    keys.forEach(k => {
      const m = S.months[k], c = m ? cells(m) : null;
      rows.push({ k, c, t: c ? C.monthTotals(m) : null });
      if (c) { n++; c.forEach((v, i) => { tot[i] += v; }); }
    });
    return { keys, tot, rows, n, est: C.estKeys(S.months, UI.fy, String(S.profile.doj || '').slice(0, 7)) };
  }
  const fyLine = () => `<label class="fyline"><span>${T('fy')}</span><select data-act="fysel">${fyOpts()}</select></label>`;
  const dash0 = v => v ? n0(v) : '–';
  const moLbl = k => `${mName(k, true)} ${k.slice(2, 4)}`;
  const isCalc = k => !!(S.months[k] && S.months[k].calc);
  const mdot = k => `<i class="ad ${isCalc(k) ? 'calc' : 'act'}"></i>`;

  /* Monthly Statement: every earning and every deduction head of each month, then gross, total deductions and net */
  const cvShow = (v, i) => (i === CV.gross || i === CV.ded || i === CV.net) ? n0(v) : dash0(v);
  const cvCls = i => i === CV.gross ? 'gr' : i === CV.ded ? 'dr' : i === CV.net ? 'nt' : '';
  const cvRow = v => v.map((x, i) => `<td class="${cvCls(i)}">${cvShow(x, i)}</td>`).join('');
  function monthlyCard(D) {
    const last = D.rows.slice().reverse().find(r => r.c), L = last && last.c;
    /* months with no entry are shown as estimates (like the last entered month, without its one-off extras) when the estimate box is ticked */
    const est = UI.est && L ? (() => { const v = L.slice(); v[CV.gross] = L[CV.gross] - L[CV.oe]; v[CV.oe] = 0; v[CV.net] = v[CV.gross] - v[CV.ded]; return v; })() : null;
    let nEst = 0; const es = new Array(CV_N).fill(0);
    const body = D.rows.map(({ k, c }) => {
      if (c) return `<tr${UI.hl === k ? ' class="hl"' : ''}><td class="mo">${mdot(k)}${moLbl(k)}${c[CV.oe] ? `<small class="xb">+${n0(c[CV.oe])}</small>` : ''}</td>${cvRow(c)}</tr>`;
      if (est && D.est.has(k)) { nEst++; est.forEach((x, i) => { es[i] += x; }); return `<tr class="est"><td class="mo"><i class="ad est"></i>${moLbl(k)}</td>${cvRow(est)}</tr>`; }
      return `<tr class="empty" data-act="gomonth" data-v="${k}"><td class="mo">${moLbl(k)}</td><td colspan="${CV_N}">${T('not_entered')}</td></tr>`;
    }).join('');
    const x = D.tot, th = i => `<th class="${i === CV.gross ? 'gr' : i === CV.ded ? 'dr' : ''}">${T(CV_H[i])}</th>`;
    const head = `<tr class="grp"><th class="mo" rowspan="2">${T('month')}</th><th class="ge" colspan="${CV.gross + 1}"><span>${T('earn')}</span></th><th class="gd" colspan="${CV.ded - CV.gross}"><span>${T('ded')}</span></th><th rowspan="2">${T('sb_net')}</th></tr>
      <tr>${CV_H.slice(0, CV.net).map((h, i) => th(i)).join('')}</tr>`;
    return card(BI('ms_title'), `<div class="mtabwrap"><table class="mtab full"><thead>${head}</thead>
      <tbody>${body}</tbody>
      <tfoot><tr><td class="mo">${T('total')}</td>${cvRow(x)}</tr>
      ${nEst ? `<tr class="esttot"><td class="mo">${T('ms_tot_est')}</td>${x.map((v, i) => `<td class="${cvCls(i)}">${cvShow(v + es[i], i)}</td>`).join('')}</tr>` : ''}</tfoot></table></div>
      <p class="note padx">${T('scroll_note')}</p>
      <div class="mleg padx"><span><i class="ad act"></i>${T('ms_actual')}</span>${D.rows.some(r => r.c && isCalc(r.k)) ? `<span><i class="ad calc"></i>${T('ms_calc')}</span>` : ''}<span><i class="ad est"></i>${T('ms_est')}</span>
      <label class="chk"><input type="checkbox" data-act="est"${UI.est ? ' checked' : ''}> ${T('estimate')}</label></div>${xNotes()}`, 'flush');
  }
  /* What the "+amount" under a month name is: one line for every extra or arrear of the year, with how the tax computation treats it */
  function xNotes() {
    const xs = extrasList().filter(x => x.src !== 'rc'); if (!xs.length) return '';
    return `<div class="xnotes padx" id="xnotes"><b>${T('ms_xnote')}</b>
      <ul>${xs.map(x => `<li><span><b>${moLbl(x.k)}</b> · <b class="cr">+${n0(x.a)}</b> — ${x.n}</span>${ttChip(x)}</li>`).join('')}</ul>
      <p class="note">${T('ms_xnote_h')}</p></div>`;
  }

  /* Extras & Recoveries: arrears, encashment, rewards, recoveries */
  function extrasList() {
    const out = [];
    C.fyMonths(UI.fy).forEach(k => {
      const m = S.months[k]; if (!m || m.mode !== 'parts') return;
      C.extraRows(m).forEach(r => {
        const l = r.lid ? S.leaves.find(x => x.id === r.lid) : null;
        out.push(Object.assign({}, r, { k, n: r.src === 'arr' ? T('ex_arr') : l ? `${T('ex_enc')} (${dayTxt(l.days)})` : (esc(r.n) || T('name')) }));
      });
    });
    return out;
  }
  const signed = a => (a < 0 ? '−' : '+') + inr(Math.abs(a));
  /* Extras & Arrears: only what came as an extra - DA arrears, EL encashment, medical reimbursement, rewards ... - month by month.
     The kinds are the columns (a column appears only when some month of the year has it), the months that had an extra are the rows, the totals close the table. */
  function extrasOnlyCard() {
    const L = extrasList().filter(x => x.src !== 'rc');
    if (!L.length) return card(BI('xo_title'), `<p class="mut padx">${T('xo_none')}</p><p class="note padx">${T('xo_note')}</p>`, 'flush');
    const kind = x => {
      if (x.src === 'arr') return { key: 'arr', h: T('ex_arr'), sub: '' };
      const m = /^(.*?)\s*\((.*)\)\s*$/.exec(x.n || ''), base = (m ? m[1] : x.n || '').trim() || T('name'), sub = m ? m[2] : '';
      return x.lid ? { key: 'enc', h: T('ex_enc'), sub } : { key: 'n:' + base.toLowerCase(), h: base, sub };
    };
    const cols = [], rows = [];
    L.forEach(x => {
      const kd = kind(x);
      let c = cols.find(y => y.key === kd.key); if (!c) cols.push(c = { key: kd.key, h: kd.h, t: 0 });
      let r = rows.find(y => y.k === x.k); if (!r) rows.push(r = { k: x.k, v: {}, t: 0 });
      const cell = r.v[kd.key] || (r.v[kd.key] = { a: 0, subs: [] });
      cell.a += x.a; if (kd.sub) cell.subs.push(kd.sub);
      c.t += x.a; r.t += x.a;
    });
    const grand = rows.reduce((t, r) => t + r.t, 0);
    const head = `<tr><th class="mo">${T('month')}</th>${cols.map(c => `<th>${c.h}</th>`).join('')}<th class="gr">${T('total')}</th></tr>`;
    const body = rows.map(r => `<tr${UI.hl === r.k ? ' class="hl"' : ''}><td class="mo">${mdot(r.k)}${moLbl(r.k)}</td>${cols.map(c => { const v = r.v[c.key]; return `<td>${v ? n0(v.a) + (v.subs.length ? `<small class="xsub">${v.subs.join(', ')}</small>` : '') : '–'}</td>`; }).join('')}<td class="nt">${n0(r.t)}</td></tr>`).join('');
    const foot = `<tr><td class="mo">${T('total')}</td>${cols.map(c => `<td>${n0(c.t)}</td>`).join('')}<td class="nt">${n0(grand)}</td></tr>`;
    return card(BI('xo_title'), `<div class="mtabwrap"><table class="mtab full extab"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>
      <p class="note padx">${T('xo_note')}</p>`, 'flush');
  }

  /* Extras & Recoveries as a "T": arrears and extras on the left, recoveries on the right, the totals below both and the net below that;
     under it the tax treatment of each arrear / extra */
  function extrasCard() {
    const L = extrasList(), tot = L.reduce((t, x) => t + x.a, 0);
    const inc = L.filter(x => x.src !== 'rc'), rcs = L.filter(x => x.src === 'rc');
    const taxable = inc.reduce((t, x) => t + x.taxable, 0), exempt = inc.reduce((t, x) => t + x.exempt, 0);
    const totA = inc.reduce((t, x) => t + x.a, 0), totR = rcs.reduce((t, x) => t - x.a, 0);
    const lbl = x => `<b>${moLbl(x.k)}</b> · ${x.n}`, lblT = x => `<b class="xm">${moLbl(x.k)}</b>${x.n}`, v = a => '₹' + n0(a);
    const rows = [];
    for (let i = 0; i < Math.max(inc.length, rcs.length, 1); i++) {
      const a = inc[i], b = rcs[i];
      rows.push(`<tr><td class="pl">${a ? lblT(a) : (i === 0 && !L.length ? '–' : '')}</td><td class="r al">${a ? v(a.a) : ''}</td><td class="pr">${b ? lblT(b) : ''}</td><td class="r ar">${b ? v(-b.a) : ''}</td></tr>`);
    }
    rows.push(`<tr class="tt"><td>${T('total')}</td><td class="r al">${v(totA)}</td><td>${T('total')}</td><td class="r ar">${v(totR)}</td></tr>`);
    rows.push(`<tr class="net"><td colspan="2">${T('er_total')}</td><td colspan="2" class="r">${signed(tot)}</td></tr>`);
    const t = `<table class="ttab extt"><colgroup><col style="width:34%"><col style="width:18%"><col style="width:30%"><col style="width:18%"></colgroup><thead><tr><th colspan="2" class="cr">${T('ex_col_arr')}</th><th colspan="2" class="dr">${T('ex_col_recs')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
    /* one arrear / extra: its name and amount, with how the tax computation treats it */
    const item = x => {
      const at = `data-k="${x.k}" data-s="${x.src}" data-i="${x.i}"`;
      return `<div class="exrow2"><div class="exrow"><span>${lbl(x)}</span><b class="xp pos">${signed(x.a)}</b></div>
        <div class="ttline">${ttSel(`data-act="ttsel" ${at}`, x.t) + (x.t === 'part' ? ttX(`data-act="ttx" ${at}`, x.x) : '')}${ttChip(x)}</div></div>`;
    };
    return card(BI('er_title'), `<div class="tpad">${t}</div>` + (inc.length
      ? `<div class="xtax"><h3 class="sub">${T('xr_tax_h')}</h3>${inc.map(item).join('')}</div>
        <div class="ttsum"><div><span>${T('ttsum_tax')}</span><b>${inr(taxable)}</b></div><div><span>${T('ttsum_ex')}</span><b>${inr(exempt)}</b></div></div>
        <p class="note">${T('tt_hint_le')}</p><p class="note">${T('tt_hint_arr')}</p><p class="note">${T('er_how')}</p>`
      : `<p class="mut">${T('none')}</p><p class="note">${T('er_how')}</p>`), 'tint');
  }

  /* Head-wise: year totals by head, then the full month-by-head table */
  function wideTable(D) {
    /* the extras (and recoveries) of a month are named under the month, so it shows in which month each one came */
    const xm = {}; extrasList().forEach(x => { (xm[x.k] = xm[x.k] || []).push(x); });
    const xl = k => xm[k] ? `<span class="xl">${xm[k].map(x => `<small class="${x.a < 0 ? 'dr' : 'cr'}">${x.a < 0 ? '−' : '+'}${n0(Math.abs(x.a))} ${String(x.n).replace(/\s*\(.*\)\s*$/, '')}</small>`).join('')}</span>` : '';
    const body = D.rows.map(({ k, c }) => c
      ? `<tr><th>${isCalc(k) ? mdot(k) : ''}${moLbl(k)}${xl(k)}</th>${c.map((v, i) => `<td class="${i === CV.net ? 'cr' : i === CV.ded ? 'dr' : ''}">${cvShow(v, i)}</td>`).join('')}</tr>`
      : `<tr class="empty" data-act="gomonth" data-v="${k}"><th>${moLbl(k)}</th><td colspan="${CV_N}">${T('not_entered')}</td></tr>`).join('');
    const foot = `<tr class="tot"><th>${T('total')}</th>${D.tot.map((v, i) => `<td class="${i === CV.net ? 'cr' : i === CV.ded ? 'dr' : ''}">${n0(v)}</td>`).join('')}</tr>`;
    return `<div class="tablewrap"><table class="stmt wide3"><thead><tr class="grp"><th></th><th colspan="${CV.gross + 1}">${T('earn')}</th><th colspan="${CV.net - CV.gross}">${T('ded')}</th><th></th></tr><tr><th>${T('month')}</th>${CV_H.map(h => `<th>${T(h)}</th>`).join('')}</tr></thead><tbody>${body}${foot}</tbody></table></div>
      <p class="note">${T('scroll_note')}</p>`;
  }
  function headCards(D) {
    const gpf = S.profile.pf === 'GPF', x = D.tot, H = CV_H.map(h => T(h)), v = a => '₹' + n0(a);
    const E = [CV.basic, CV.da, CV.hra, CV.cca, CV.med, CV.spl, CV.oe].filter(i => i < 3 || x[i] || i === CV.spl).map(i => [H[i], x[i]]);
    const keep = [CV.kgid, gpf ? CV.gpf : CV.nps, CV.gis, CV.pt];
    const Dd = [CV.kgid, CV.gpf, CV.nps, CV.gis, CV.pt, CV.fa, CV.kgidl, CV.srd, CV.sln, CV.lic, CV.medd, CV.tds, CV.orc].filter(i => x[i] || keep.includes(i)).map(i => [H[i], x[i]]);
    /* a balance-sheet "T": earnings on the left, deductions beside them, the totals in one line and the net below both */
    const rows = [];
    for (let i = 0; i < Math.max(E.length, Dd.length); i++) {
      const a = E[i], b = Dd[i];
      rows.push(`<tr>${a ? `<td>${a[0]}</td><td class="r">${v(a[1])}</td>` : '<td></td><td class="r"></td>'}${b ? `<td>${b[0]}</td><td class="r">${v(b[1])}</td>` : '<td></td><td class="r"></td>'}</tr>`);
    }
    rows.push(`<tr class="tt"><td>${H[CV.gross]}</td><td class="r">${v(x[CV.gross])}</td><td>${H[CV.ded]}</td><td class="r">${v(x[CV.ded])}</td></tr>`);
    rows.push(`<tr class="net"><td colspan="2">${H[CV.net]}</td><td colspan="2" class="r">${v(x[CV.net])}</td></tr>`);
    const t = `<table class="ttab"><colgroup><col style="width:26%"><col style="width:24%"><col style="width:26%"><col style="width:24%"></colgroup><thead><tr><th colspan="2">${T('earn')}</th><th colspan="2">${T('ded')}</th></tr></thead><tbody>${rows.join('')}</tbody></table>`;
    return card(T('hw_t'), t, 'flush') + card(T('hw_table'), wideTable(D));
  }

  /* ---- Service totals: every month entered since joining, added up by financial year and by head ---- */
  function svcData() {
    const by = {}, tot = new Array(CV_N).fill(0); let n = 0, calc = 0, first = '', last = '';
    Object.keys(S.months).sort().forEach(k => {
      const m = S.months[k], c = m ? cells(m) : null;
      if (!c || !(c[CV.gross] > 0 || c[CV.ded] > 0)) return;
      const fy = C.fyStart(k + '-01'), o = by[fy] || (by[fy] = { fy, n: 0, c: 0, v: new Array(CV_N).fill(0) });
      o.n++; n++; if (m.calc) { o.c++; calc++; }
      c.forEach((x, i) => { o.v[i] += x; tot[i] += x; });
      if (!first) first = k; last = k;
    });
    const doj = String(S.profile.doj || '').slice(0, 7), now = today.slice(0, 7);
    const span = /^\d{4}-\d{2}$/.test(doj) && doj <= now ? (+now.slice(0, 4) - +doj.slice(0, 4)) * 12 + (+now.slice(5) - +doj.slice(5)) + 1 : 0;
    return { rows: Object.keys(by).map(Number).sort((a, b) => a - b).map(k => by[k]), tot, n, calc, span, doj, first, last };
  }
  /* Yearly Statement: the Monthly Statement's columns, one row for each financial year since joining, and the total of all years */
  function yearlyCard(D) {
    const x = D.tot, H = CV_H.map(h => T(h));
    if (!D.n) return '';
    const th = i => `<th class="${i === CV.gross ? 'gr' : i === CV.ded ? 'dr' : ''}">${H[i]}</th>`;
    const head = `<tr class="grp"><th class="mo" rowspan="2">${T('fy')}</th><th class="ge" colspan="${CV.gross + 1}"><span>${T('earn')}</span></th><th class="gd" colspan="${CV.ded - CV.gross}"><span>${T('ded')}</span></th><th rowspan="2">${H[CV.net]}</th></tr><tr>${CV_H.slice(0, CV.net).map((q, i) => th(i)).join('')}</tr>`;
    const body = D.rows.map(o => `<tr><td class="mo">${C.fyLabel(o.fy)}<small class="xb">${o.n} ${T(o.n === 1 ? 'sv_mo1' : 'sv_mo')}</small></td>${cvRow(o.v)}</tr>`).join('');
    return card(BI('ys_title'), `<div class="mtabwrap"><table class="mtab full"><thead>${head}</thead><tbody>${body}</tbody><tfoot><tr><td class="mo">${T('total')}<small class="xb">${D.n} ${T(D.n === 1 ? 'sv_mo1' : 'sv_mo')}</small></td>${cvRow(x)}</tr></tfoot></table></div><p class="note padx">${T('ys_note').replace('{n}', D.n)}</p>`, 'flush');
  }
  function svcView() {
    const D = svcData(), x = D.tot, gpf = S.profile.pf === 'GPF', H = CV_H.map(h => T(h)), v = a => '₹' + n0(a);
    if (!D.n) return card(T('sv_title'), `<p class="mut">${T('sv_none')}</p>`);
    const pct = (a, b) => b > 0 ? (Math.round(a / b * 1000) / 10) + '%' : '–';
    let h = card(T('sv_title'), `<div class="tiles"><div class="tile sm"><span>${T('sb_gross')}</span><b>${inr(x[CV.gross])}</b></div><div class="tile sm"><span>${T('sb_ded')}</span><b class="dr">${inr(x[CV.ded])}</b></div><div class="tile sm"><span>${T('sb_net')}</span><b class="cr">${inr(x[CV.net])}</b></div></div>
      <p class="note">${T('sv_cov').replace('{n}', D.n).replace('{a}', moLbl(D.first)).replace('{b}', moLbl(D.last))}${D.span > D.n ? ' ' + T('sv_gap').replace('{t}', D.span).replace('{d}', C.fmtDMY(S.profile.doj)).replace('{m}', D.span - D.n) : ''}</p>
      ${D.calc ? `<p class="note">${T('sv_calc').replace('{c}', D.calc)}</p>` : ''}`);
    h += yearlyCard(D);
    /* all the years together: how much each head gave (earnings) or took (deductions) */
    const E = [CV.basic, CV.da, CV.hra, CV.cca, CV.med, CV.spl, CV.oe].filter(i => x[i] || i < 3).map(i => [H[i], x[i]]);
    const Dd = [CV.kgid, CV.gpf, CV.nps, CV.gis, CV.pt, CV.fa, CV.kgidl, CV.srd, CV.sln, CV.lic, CV.medd, CV.tds, CV.orc].filter(i => x[i] || (i === CV.kgid || i === (gpf ? CV.gpf : CV.nps) || i === CV.gis || i === CV.pt)).map(i => [H[i], x[i]]);
    const rows = [];
    for (let i = 0; i < Math.max(E.length, Dd.length); i++) {
      const a = E[i], b = Dd[i];
      rows.push(`<tr>${a ? `<td>${a[0]}</td><td class="r">${v(a[1])}<small class="xb">${pct(a[1], x[CV.gross])}</small></td>` : '<td></td><td></td>'}${b ? `<td>${b[0]}</td><td class="r">${v(b[1])}<small class="xb">${pct(b[1], x[CV.ded])}</small></td>` : '<td></td><td></td>'}</tr>`);
    }
    rows.push(`<tr class="tt"><td>${H[CV.gross]}</td><td class="r">${v(x[CV.gross])}</td><td>${H[CV.ded]}</td><td class="r">${v(x[CV.ded])}</td></tr>`);
    rows.push(`<tr class="net"><td colspan="2">${H[CV.net]}</td><td colspan="2" class="r">${v(x[CV.net])}</td></tr>`);
    h += card(T('sv_heads'), `<table class="ttab"><colgroup><col style="width:26%"><col style="width:24%"><col style="width:26%"><col style="width:24%"></colgroup><thead><tr><th colspan="2">${T('earn')} <small>(% ${T('sv_pg')})</small></th><th colspan="2">${T('ded')} <small>(% ${T('sv_pd')})</small></th></tr></thead><tbody>${rows.join('')}</tbody></table>`, 'flush');
    return h;
  }

  /* Deduction details: heads are the columns (the Excel order: KGID, GPF, NPS, GIS, PT, FA, KGID loan, Society RD, Society loan, then the rest), months are the rows */
  const DK = [CV.kgid, CV.gpf, CV.nps, CV.gis, CV.pt, CV.fa, CV.kgidl, CV.srd, CV.sln, CV.lic, CV.medd, CV.tds, CV.orc, CV.ded];
  /* Deduction details by month: one column for every KGID bond (headed with its bond number), then the KGID total,
     the provident scheme, GIS and PT; every other recovery (loans, RD, LIC ...) gets a column only when some month of the year has an amount */
  function dedView(D) {
    const p = S.profile, gpf = p.pf === 'GPF', n = C.num, T0 = D.tot;
    const live = D.rows.filter(r => r.c).map(r => ({ r, m: S.months[r.k] }));
    const partsM = m => m && m.mode === 'parts';
    const nb = Math.max(C.kgidCount(S.rules, null), ...live.map(({ m }) => partsM(m) ? C.kgidCount(S.rules, m.d) : 0));
    const cols = [];   // { h, v(row): amount, k: 'dr' for the total column }
    for (let i = 0; i < nb; i++) {
      const key = C.KGK[i], no = (p['kb' + (i + 1)] || '').trim();
      cols.push({ h: `KGID<small>${no ? esc(no) : T('dd_bond') + ' ' + (i + 1)}</small>`, v: x => partsM(x.m) ? n((x.m.d || {})[key]) : 0, bond: true });
    }
    const cv = i => ({ h: T(CV_H[i]), v: x => x.r.c[i], i });
    if (nb > 1) cols.push(Object.assign(cv(CV.kgid), { h: T('dd_kgid_tot') }));
    [gpf ? CV.gpf : CV.nps, gpf ? CV.nps : CV.gpf].forEach((i, a) => { if (!a || T0[i]) cols.push(cv(i)); });
    cols.push(cv(CV.gis), cv(CV.pt));
    [CV.fa, CV.kgidl, CV.srd, CV.sln, CV.lic, CV.medd, CV.tds, CV.orc].forEach(i => { if (T0[i]) cols.push(cv(i)); });
    cols.push(Object.assign(cv(CV.ded), { k: 'dr' }));
    const cell = (c, val) => `<td class="${c.k || ''}">${c.k ? n0(val) : dash0(val)}</td>`;
    const head = `<tr><th class="mo">${T('month')}</th>${cols.map(c => `<th class="${c.k || ''}">${c.h}</th>`).join('')}</tr>`;
    const body = D.rows.map(r => r.c
      ? `<tr><td class="mo">${mdot(r.k)}${moLbl(r.k)}</td>${cols.map(c => cell(c, c.v({ r, m: S.months[r.k] }))).join('')}</tr>`
      : `<tr class="empty" data-act="gomonth" data-v="${r.k}"><td class="mo">${moLbl(r.k)}</td><td colspan="${cols.length}">${T('not_entered')}</td></tr>`).join('');
    const foot = `<tr><td class="mo">${T('total')}</td>${cols.map(c => cell(c, live.reduce((t, x) => t + c.v(x), 0))).join('')}</tr>`;
    return card(T('dd_table'), `<div class="mtabwrap"><table class="mtab full dedtab"><thead>${head}</thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>
      <p class="note padx">${T('dd_note')}</p>`, 'flush');
  }

  /* Pay slip of one month, for the screen and for the PDF: earnings on the left, deductions beside them, net below both */
  function slipHtml(k) {
    const m = S.months[k]; if (!m) return '';
    const t = C.monthTotals(m), p = S.profile, d = m.d || {}, e = m.e || {}, gpf = p.pf === 'GPF', parts = t.mode === 'parts', n = C.num;
    const v = a => '₹' + n0(a), nm = r => esc(r.n) || T('name');
    const E = [], Dd = [];   // [label, amount, class]
    if (parts) {
      E.push([T('basic'), n(e.basic)], [T('da'), n(e.da)], [T('hra'), n(e.hra)]);
      [['cca', 'cca'], ['med', 'med'], ['spl', 'spl'], ['arr', 'ex_arr']].forEach(([key, lab]) => { if (n(e[key])) E.push([T(lab), n(e[key])]); });
      (m.ex || []).forEach(r => { if (n(r.a)) E.push([nm(r), n(r.a)]); });
      Dd.push([T('kgid_s'), C.kgidSum(d), 'hd']);
      C.KGK.slice(0, C.kgidCount(S.rules, d)).forEach((key, i) => { const no = p['kb' + (i + 1)]; Dd.push([T(key) + (no ? ` (${esc(no)})` : ''), n(d[key]), 'sub']); });
      Dd.push([T(gpf ? 'gpf_s' : 'nps_s'), n(d[gpf ? 'gpf' : 'nps'])]);
      if (n(d[gpf ? 'nps' : 'gpf'])) Dd.push([T(gpf ? 'nps_s' : 'gpf_s'), n(d[gpf ? 'nps' : 'gpf'])]);
      Dd.push([T('gis_s'), n(d.gis)], [T('pt'), n(d.pt)]);
      ['fa', 'kgidl', 'srd', 'sln', 'lic', 'medd', 'tds', 'oth'].forEach(key => { if (n(d[key])) Dd.push([T(key === 'oth' ? 'oth_ded' : key), n(d[key])]); });
      (m.rc || []).forEach(r => { if (n(r.a)) Dd.push([`${T('slip_rec')}: ${nm(r)}`, n(r.a)]); });
    }
    const rows = [];
    for (let i = 0; i < Math.max(E.length, Dd.length); i++) {
      const a = E[i], b = Dd[i];
      rows.push(`<tr>${a ? `<td>${a[0]}</td><td class="r">${v(a[1])}</td>` : '<td></td><td></td>'}${b ? `<td class="${b[2] || ''}">${b[0]}</td><td class="r ${b[2] || ''}">${v(b[1])}</td>` : '<td></td><td></td>'}</tr>`);
    }
    rows.push(`<tr class="tt"><td>${T('gross')}</td><td class="r">${v(t.gross)}</td><td>${T('ded')}</td><td class="r">${v(t.ded)}</td></tr>`);
    rows.push(`<tr class="net"><td colspan="4"><div class="sl"><span>${T('net')}</span><b>${v(t.net)}</b></div></td></tr>`);
    if (t.bank > 0) rows.push(`<tr class="mn"><td colspan="4"><div class="sl"><span>${T('slip_bank')}</span><b>${v(t.bank)}</b></div></td></tr>`);
    if (parts && t.enps) rows.push(`<tr class="mn"><td colspan="4"><div class="sl"><span>${T('slip_enps')}</span><b>${v(t.enps)}</b></div></td></tr>`);
    const info = `<table class="info"><tbody>
      <tr><th>${FL('ts_name')}</th><td>${esc(p.name) || '—'}</td><th>${FL('ts_desig')}</th><td>${esc(p.desig) || '—'}</td></tr>
      <tr><th>${FL('ts_office')}</th><td>${esc(p.office) || '—'}</td><th>${FL('cs_h_kgid')}</th><td>${esc(p.kgid) || '—'}</td></tr></tbody></table>`;
    return `<div class="cts slip"><h3>${FL('slip_t')}</h3><div class="csub">${mFull(k)}</div>
      ${info}
      <div class="slipscroll"><table class="slipgrid"><thead><tr><th colspan="2">${T('slip_earn')}</th><th colspan="2">${T('slip_ded')}</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>
      ${parts ? '' : `<p class="fnote">${T('slip_gn')}</p>`}
      <p class="fnote">${T('slip_note')}</p>
      <div class="cpg">${esc(T('app'))} · ${BI('ts_pageno')} 1 / 1</div></div>`;
  }
  function slipView() {
    const m = S.months[UI.mk];
    if (!m) return card(T('slip_t'), `<p class="mut">${T('slip_none')}</p><button class="btn" data-act="gomonth" data-v="${UI.mk}">${T('slip_go')}</button>`);
    return `<div class="formbar"><button class="btn pri" id="slippdf" data-act="slippdf">${PRINT_ICO} ${T('slip_pdf')}</button></div><section class="card ctscard">${slipHtml(UI.mk)}</section>`;
  }
  const makeSlipPdf = () => savePdf('slippdf', () => ({ pages: [slipHtml(UI.mk)], name: `Pay-Slip-${UI.mk}.pdf` }));

  function viewStatement() {
    const D = fyData(), sub = UI.ssub || 'sum', x = D.tot;
    const exp = `<div class="actrow"><button class="btn small" data-act="export">${T('export_xlsx')}</button></div>`;
    if (sub === 'daar') return stTabs(sub) + rulesArrears();
    if (sub === 'svc') return stTabs(sub) + svcView() + exp;
    let h = stTabs(sub) + fyLine();
    if (sub === 'extra') return h + extrasOnlyCard();
    if (sub === 'exrc') return h + extrasCard();
    if (sub === 'head') return h + headCards(D) + exp;
    if (sub === 'ded') return h + dedView(D) + exp;
    if (sub === 'slip') return h + monthChips() + slipView();
    if (sub === 'attr') return h + monthChips() + attRepView();
    h += card(T('sum_fy'), `<div class="tiles"><div class="tile sm"><span>${T('sb_gross')}</span><b>${inr(x[CV.gross])}</b></div><div class="tile sm"><span>${T('sb_ded')}</span><b class="dr">${inr(x[CV.ded])}</b></div><div class="tile sm"><span>${T('sb_net')}</span><b class="cr">${inr(x[CV.net])}</b></div></div>
      <p class="note">${D.n} / 12 ${T('months_entered')}</p>`);
    return h + monthlyCard(D) + yearlyCard(svcData()) + exp;
  }

  /* ================= LEAVE ================= */
  const gender = () => S.profile.gender;
  const typesNow = () => gender() ? C.typeFor(gender()) : C.LEAVE_TYPES;   // until the gender is chosen in the profile, every type is offered
  const LTYPES = () => typesNow().map(t => [t.c, T('lt_' + t.c)]);
  const lname = c => T('lt_' + c);
  const LONG = ['ML', 'MC', 'AD', 'PL', 'SM'];
  const ctxL = () => ({ leaves: S.leaves, profile: S.profile, rules: S.rules, elOpen: S.elOpen, hplOpen: S.hplOpen, holidays: S.holidays });
  const payLabel = p => p === 'full' ? T('pay_full') : p === 'half' ? T('pay_half') : p === 'none' ? T('pay_none') : '';
  const addDaysISO = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };

  function leaveTiles(y, upto) {
    const R = S.rules, ly = C.leaveYear(S.leaves, R, y), end = upto || (y + '-12-31');
    const el = C.elLedger(S.elOpen, S.leaves, R, end), hp = C.hplLedger(S.hplOpen, S.leaves, R, end);
    const hpUsed = C.r2(ly.used.HPL + ly.used.COM + ly.used.LND);
    let t = `<div class="tile"><span>${T('cl')}</span><b>${ly.cl.bal}</b><small>${T('used')} ${ly.cl.used} / ${ly.cl.total}</small></div>
      <div class="tile"><span>${T('rh')}</span><b>${ly.rh.bal}</b><small>${T('used')} ${ly.rh.used} / ${ly.rh.total}</small></div>
      <div class="tile"><span>${T('el_bal_end')}</span><b>${el.bal}</b><small>${T('enc_used')} ${ly.enc.used} / ${ly.enc.max}</small></div>
      <div class="tile"><span>${T('hpl_tile')}</span><b>${S.hplOpen.date ? hp.bal : '–'}</b><small>${T('used')} ${hpUsed}</small></div>`;
    if (gender() === 'F') t += `<div class="tile"><span>${T('lt_MENS')}</span><b>${ly.mens.bal}</b><small>${T('used')} ${ly.mens.used} / ${ly.mens.total}</small></div>`;
    if (gender() === 'M') { const pl = C.num(C.mergeRules(R).plDays); t += `<div class="tile"><span>${T('lt_PL')}</span><b>${Math.max(0, C.r2(pl - ly.used.PL))}</b><small>${T('used')} ${ly.used.PL} / ${pl}</small></div>`; }
    return `<div class="tiles ${gender() ? 'n5' : 'n4'}">${t}</div>`;
  }
  function ledgerRows(L, y, label) {
    const inYear = L.rows.filter(r => r.date.slice(0, 4) === String(y));
    const before = L.rows.filter(r => r.date.slice(0, 4) < String(y));
    const prev = before.length ? before[before.length - 1].bal : null;
    return `<div class="tablewrap"><table class="stmt small"><thead><tr><th>${T('date')}</th><th>${T('particulars')}</th><th>${T('credit')}</th><th>${T('debit')}</th><th>${T('balance')}</th></tr></thead><tbody>
      ${prev != null ? `<tr class="open"><th>${C.fmtDMY(y + '-01-01')}</th><td>${T('brought')}</td><td>–</td><td>–</td><td><b>${prev}</b></td></tr>` : ''}
      ${inYear.map(r => `<tr><th>${C.fmtDMY(r.date)}</th><td>${label(r)}</td><td>${r.d > 0 ? r.d - (r.lost || 0) : '–'}</td><td>${r.d < 0 ? -r.d : '–'}</td><td><b>${r.bal}</b></td></tr>`).join('') || `<tr><td colspan="5" class="mut">${T('none')}</td></tr>`}
      </tbody></table></div>`;
  }
  const elLabel = r => r.kind === 'open' ? T('opening') : r.kind === 'credit' ? T('credited') + (r.lost ? ` (${T('lapsed')} ${r.lost})` : '') : r.kind === 'avail' ? T('el_avail') : T('el_enc');
  const hplLabel = r => r.kind === 'open' ? T('opening') : r.kind === 'credit' ? T('credited') : r.kind === 'hpl' ? lname('HPL') : r.kind === 'com' ? `${lname('COM')} (2 × ${r.days})` : lname('LND');

  function limitText(c) {
    const R = S.rules, d = T('days_s'), g = gender();
    switch (c) {
      case 'CL': return `${R.cl} ${d} / ${T('per_year')}`;
      case 'RH': return `${R.rh} ${d} / ${T('per_year')}`;
      case 'EL': return `${R.elCredit} ${d} × 2 / ${T('per_year')}, ${T('max')} ${R.elMax}`;
      case 'ELENC': return `${R.elEncMaxYr} ${d} / ${T('per_year')}`;
      case 'HPL': return `${R.hplCredit} ${d} × 2 / ${T('per_year')}`;
      case 'COM': return T('com_limit');
      case 'LND': return `${T('max')} ${R.lndMax} ${d} (${T('service')})`;
      case 'MENS': return `${R.mensMonth} ${d} / ${T('per_month')}, ${R.mensYear} / ${T('per_year')}, ${R.mensAgeMin}–${R.mensAgeMax}`;
      case 'ML': return `${R.mlDays} ${d} / ${T('per_event')}`;
      case 'MC': return `${R.mcDays} ${d} / ${T('per_event')}`;
      case 'AD': return `${g === 'M' ? R.adDaysM : R.adDaysF} ${d} / ${T('per_event')}`;
      case 'PL': return `${R.plDays} ${d} / ${T('per_event')}`;
      case 'SM': return `${R.smDays} ${d} / ${T('per_event')}`;
    }
    return '–';
  }

  function leaveChips(y) {
    const R = S.rules, ly = C.leaveYear(S.leaves, R, y), end = y + '-12-31';
    const el = C.elLedger(S.elOpen, S.leaves, R, end), hp = C.hplLedger(S.hplOpen, S.leaves, R, end);
    const encAmt = S.leaves.filter(l => C.lvCounts(l) && l.t === 'ELENC' && (l.from || '').slice(0, 4) === String(y)).reduce((t, l) => t + C.num(l.amt), 0);
    const c = [
      `CL: ${ly.cl.bal} / ${ly.cl.total} ${T('lb_rem')}`,
      `EL: ${el.bal} / ${R.elMax} ${T('lb_days')}`,
      `RH: ${ly.rh.bal} / ${ly.rh.total} ${T('lb_rem')}`,
      `${T('lb_sick')}: ${S.hplOpen.date ? hp.bal : '–'} ${T('lb_days')}`
    ];
    if (gender() === 'F') c.push(`${T('lt_MENS')}: ${ly.mens.bal} / ${ly.mens.total} ${T('lb_rem')}`);
    if (gender() === 'M') c.push(`${T('lt_PL')}: ${ly.used.PL} / ${C.num(C.mergeRules(R).plDays)} ${T('lb_taken')}`);
    c.push(`${T('ex_enc')}: ${ly.enc.used} / ${ly.enc.max} ${T('lb_days')} ${T('lb_taken')}${encAmt ? ` (${inr(encAmt)})` : ''}`);
    return `<div class="bchips">${c.map(t => `<span class="bchip">${t}</span>`).join('')}</div>`;
  }
  /* Leave balances as a ledger: the leave types are the columns (CL, RH, EL, then only the others that were taken this year),
     the days on which leave was applied are the rows, and the days taken and the balance close each column */
  function leaveGrid(y) {
    const R = S.rules, ly = C.leaveYear(S.leaves, R, y), end = y + '-12-31', RY = C.ruleYear(R, y);
    const el = C.elLedger(S.elOpen, S.leaves, R, end), hp = C.hplLedger(S.hplOpen, S.leaves, R, end);
    const rows = S.leaves.filter(l => l && (l.from || '').slice(0, 4) === String(y)).slice().sort((a, b) => a.from < b.from ? -1 : a.from > b.from ? 1 : 0);
    const used = new Set(rows.map(l => l.t));
    /* CL, RH, EL and the summer vacation are always there; every other leave gets a column only in a year in which it was applied */
    const BASE = ['CL', 'RH', 'EL', 'VAC'], cols = BASE.concat(C.LEAVE_TYPES.map(t => t.c).filter(c => !BASE.includes(c) && used.has(c)));
    rows.forEach(l => { if (!cols.includes(l.t)) cols.push(l.t); });
    const code = c => { if (c === 'VAC') return T('lg_vac'); const m = lname(c).match(/\(([^)]+)\)\s*$/); return m ? m[1] : lname(c); };
    const num = v => String(C.r2(v));
    const taken = c => C.r2(rows.filter(l => l.t === c && C.lvCounts(l)).reduce((t, l) => t + C.num(l.days), 0));
    const mx = C.num(C.mergeRules(R).plDays);
    const bal = c => {
      switch (c) {
        case 'CL': return [ly.cl.bal, ly.cl.total];
        case 'RH': return [ly.rh.bal, ly.rh.total];
        case 'EL': return [el.bal, R.elMax];
        case 'HPL': return [S.hplOpen.date ? hp.bal : '–', ''];
        case 'ELENC': return [ly.enc.bal, ly.enc.max];
        case 'MENS': return [ly.mens.bal, ly.mens.total];
        case 'PL': return [Math.max(0, C.r2(mx - ly.used.PL)), mx];
        default: return ['–', ''];
      }
    };
    const cell = (l, c) => {
      if (l.t !== c) return '<td></td>';
      const enc = c === 'ELENC', extra = enc && C.num(l.amt) ? inr(C.num(l.amt)) : '';
      return `<td class="v">${num(l.days)}${extra ? `<small>${extra}</small>` : ''}</td>`;
    };
    const body = rows.length ? rows.map(l => {
      const st = l.st && l.st !== 'sanctioned', to = l.to && l.to !== l.from ? `<small>→ ${C.fmtDMY(l.to)}</small>` : '';
      return `<tr class="${st ? 'dim' : ''}"><td class="dt">${C.fmtDMY(l.from)}${to}${st ? `<small>${T('lv_st_' + l.st)}</small>` : ''}</td>${cols.map(c => cell(l, c)).join('')}</tr>`;
    }).join('') : `<tr><td class="none" colspan="${cols.length + 1}">${T('lg_none').replace('{y}', y)}</td></tr>`;
    const foot = `<tr><td class="dt">${T('lg_taken')}</td>${cols.map(c => `<td>${num(taken(c))}</td>`).join('')}</tr>
      <tr class="bl"><td class="dt">${T('lg_bal')}</td>${cols.map(c => { const [b, t] = bal(c); return `<td>${b}${t !== '' ? `<small>/ ${t}</small>` : ''}</td>`; }).join('')}</tr>`;
    return `<div class="mtabwrap"><table class="lgrid"><thead><tr><th>${T('lg_date')}</th>${cols.map(c => `<th>${esc(code(c))}</th>`).join('')}</tr></thead><tbody>${body}</tbody><tfoot>${foot}</tfoot></table></div>${cols.length > 4 ? `<p class="note">${T('scroll_note')}</p>` : ''}`;
  }
  const shortDM = iso => C.fmtDMY(iso);
  const stSel = l => { const st = l.st || 'sanctioned'; return `<select class="stsel st-${st}" data-act="lvst" data-id="${l.id}" aria-label="${T('lv_st_lbl')}">${C.LV_ST.map(k => `<option value="${k}"${k === st ? ' selected' : ''}>${T('lv_st_' + k)}</option>`).join('')}</select>`; };
  function historyCard(y) {
    const all = !!UI.lhAll, inScope = d => all || (d || '').slice(0, 4) === String(y);
    const rows = [];
    S.leaves.filter(l => inScope(l.from)).forEach(l => rows.push({ d: l.from, l }));
    Object.keys(S.months).filter(k => inScope(k)).sort().forEach(k => {
      const m = S.months[k]; if (!m || m.mode !== 'parts') return;
      const a = C.num((m.e || {}).arr); if (a) rows.push({ d: k + '-31', k, n: T('ex_arr'), a });
      (m.ex || []).forEach(r => { if (!r.lid && C.num(r.a)) rows.push({ d: k + '-31', k, n: esc(r.n) || T('name'), a: C.num(r.a) }); });
      (m.rc || []).forEach(r => { if (C.num(r.a)) rows.push({ d: k + '-31', k, n: esc(r.n) || T('name'), a: -C.num(r.a) }); });
    });
    rows.sort((p, q) => p.d < q.d ? 1 : p.d > q.d ? -1 : 0);
    const yDays = yy => C.r2(S.leaves.filter(l => C.lvCounts(l) && l.t !== 'ELENC' && (l.from || '').slice(0, 4) === yy).reduce((t, l) => t + C.num(l.days), 0));
    const to = ' → ';
    let lastY = '';
    const html = rows.map(x => {
      let head = '';
      const yy = x.d.slice(0, 4);
      if (all && yy !== lastY) { lastY = yy; head = `<div class="hyr"><b>${yy}</b><span>${yDays(yy)} ${T('lh_ysum')}</span></div>`; }
      if (x.l) {
        const l = x.l, enc = l.t === 'ELENC', mk = l.from.slice(0, 7), dim = l.st && l.st !== 'sanctioned' ? ' dim' : '';
        const del = `<button class="x" data-act="delleave" data-v="${l.id}" aria-label="${T('delete')}">✕</button>`;
        const mo = `<span class="hm">${mName(mk, true)} ${mk.slice(0, 4)}</span>`;
        const so = l.so ? `<small>${esc(l.so)}</small>` : '';
        if (enc) return head + `<div class="hrow${dim}">${mo}<span class="ht">${lname(l.t)} (${dayTxt(l.days)})${so}${stSel(l)}</span><span class="hd wide">${T('lh_surr')}: ${inr(l.amt)}</span>${del}</div>`;
        return head + `<div class="hrow${dim}">${mo}<span class="ht">${lname(l.t)}${l.hd ? ` · ${T('hd_s_' + l.hd)}` : ''}${l.note ? `<small>${esc(l.note)}</small>` : ''}${so}${stSel(l)}</span><span class="hd">${shortDM(l.from)}${l.to && l.to !== l.from ? to + shortDM(l.to) : ''}</span><span class="hn">${dayTxt(l.days)}</span>${del}</div>`;
      }
      return head + `<div class="hrow"><span class="hm">${mName(x.k, true)} ${x.k.slice(0, 4)}</span><span class="ht">${x.n}</span><span class="hd wide amt${x.a < 0 ? ' neg' : ''}">${x.a < 0 ? '−' : ''}${inr(Math.abs(x.a))}</span><span></span></div>`;
    }).join('');
    const bar = `<div class="hbar padx"><button class="btn small${all ? '' : ' pri'}" data-act="lhall" data-v="0">${T('lh_one')} ${y}</button><button class="btn small${all ? ' pri' : ''}" data-act="lhall" data-v="1">${T('lh_all')}</button></div>`;
    return card(BI('lh_title'), bar + (rows.length ? `<div class="hist">${html}</div>` : `<p class="mut padx">${T('none')}</p>`) + `<p class="note padx">${T('lv_st_note')}</p>`, 'flush');
  }
  function logCard() {
    return card(BI('la_title'), `
      <label class="f"><span>${T('la_type')}</span><select id="lv-t">${selOpts(LTYPES(), 'CL')}</select><small id="lv-th"></small></label>
      <label class="f" id="lv-part-w"><span>${T('lv_part')}</span><select id="lv-part"><option value="full">${T('hd_full')}</option><option value="am">${T('hd_am')}</option><option value="pm">${T('hd_pm')}</option></select></label>
      <label class="f" id="lv-pick-w" hidden><span>${T('cc_pick')}</span><select id="lv-pick"></select></label>
      <div class="row3">
        ${dateRaw('lv-from', T('la_from'), '')}${dateRaw('lv-to', T('la_to'), '')}
        <label class="f"><span>${T('la_total')}</span><input type="text" id="lv-days" class="ro" inputmode="decimal" placeholder="0" autocomplete="off"></label>
      </div>
      <label class="f" id="lv-amt-w" hidden><span>${T('enc_amt')}</span><input type="text" id="lv-amt" inputmode="decimal" placeholder="0" autocomplete="off"><small id="lv-hint"></small></label>
      <label class="chk" id="lv-pay-w" hidden><input type="checkbox" id="lv-pay" checked> ${T('add_to_pay')}</label>
      <label class="chk" id="lv-excl-w"><input type="checkbox" id="lv-excl"${C.mergeRules(S.rules).lvExclDef ? ' checked' : ''}> ${T('lv_excl')}</label><small id="lv-exh" class="note"></small>
      <div class="grid2"><label class="f"><span>${T('lv_st_lbl')}</span><select id="lv-st">${C.LV_ST.map(k => `<option value="${k}">${T('lv_st_' + k)}</option>`).join('')}</select></label>
      <label class="f"><span>${T('lv_so')}</span><input type="text" id="lv-so" autocomplete="off" placeholder="${T('lv_so')}"></label></div>
      <input type="text" id="lv-note" autocomplete="off" placeholder="${T('note')}" aria-label="${T('note')}">
      <p id="lv-warn" class="note gold warnlist" hidden></p>
      <div class="lvact"><label class="chk"><input type="checkbox" id="lv-vac"> ${BI('la_vac')}</label><button class="btn pri" data-act="addleave">+ ${BI('la_log')}</button></div>`);
  }
  function viewLeave() {
    { const lf = C.mergeRules(S.rules).leaveFrom; if (lf && UI.ly < +lf.slice(0, 4)) UI.ly = +lf.slice(0, 4); }   // the accounts begin on the start day: no earlier year is shown
    const y = UI.ly, R = S.rules, upto = y + '-12-31';
    const L = C.elLedger(S.elOpen, S.leaves, R, upto), H = C.hplLedger(S.hplOpen, S.leaves, R, upto);
    const ly = C.leaveYear(S.leaves, R, y);
    const missing = [!S.elOpen.date ? T('el_open_missing') : '', !S.hplOpen.date ? T('hpl_open_missing') : ''].filter(Boolean);
    const lf = C.mergeRules(R).leaveFrom;
    let h = smpCard() + `<h2 class="pgt">${BI('lm_title', '·')}</h2>`;
    if (lf) h += card(T('lv_start_h').replace('{d}', C.fmtDMY(lf)), `<p>${(S.elOpen.date && S.hplOpen.date ? T('lv_start_set').replace('{d}', C.fmtDMY(lf)).replace('{eb}', (Number(S.elOpen.bal) || 0)).replace('{ed}', C.fmtDMY(S.elOpen.date)).replace('{hb}', (Number(S.hplOpen.bal) || 0)).replace('{hd}', C.fmtDMY(S.hplOpen.date)) : T('lv_start_text').replace('{d}', C.fmtDMY(lf)))}</p>${!S.elOpen.date || !S.hplOpen.date ? `<div class="grid2">${dateField('EO.date', T('el_open_on'))}${numField('EO.bal', T('el_open_bal'))}${dateField('HO.date', T('hpl_open_on'))}${numField('HO.bal', T('hpl_open_bal'))}</div><p class="note">${T('el_open_note')}</p>` : ''}`, 'lvstart');
    h += card(T('lb_title'), `${leaveGrid(y)}
      <div class="yearnav slim"><button class="btn small" data-act="ly" data-v="-1">‹</button><b>${T('cal_year')} ${y}</b><button class="btn small" data-act="ly" data-v="1">›</button></div>
      ${missing.length ? `<p class="note gold">${missing.join(' ')} <button class="link" data-act="rgo" data-v="leave">${T('rules')}</button></p>` : ''}
      ${ordersNote()}
      ${!gender() ? `<p class="note gold">${T('gender_unset_note')} <button class="link" data-act="more" data-v="profile">${T('profile')}</button></p>` : ''}`);
    h += courtBrief(y) + logCard() + historyCard(y);
    const spec = typesNow().map(t => t.c).filter(c => !['CL', 'RH', 'EL', 'ELENC', 'HPL', 'VAC'].includes(c));
    h += `<details class="card add"><summary>${T('more_led')}</summary>
      <div class="mini"><b>${T('el_ledger')} ${y}</b>${ledgerRows(L, y, elLabel)}</div>
      ${S.hplOpen.date ? `<div class="mini"><b>${T('hpl_ledger')} ${y}</b>${ledgerRows(H, y, hplLabel)}<p class="note">${T('hpl_neg_note')}</p></div>` : ''}
      <div class="mini"><b>${T('special_use')}</b><div class="tablewrap"><table class="stmt small"><thead><tr><th>${T('leave_type')}</th><th>${y}</th><th>${T('whole_service')}</th></tr></thead><tbody>
      ${spec.map(c => `<tr><th>${lname(c)}${limitText(c) !== '–' ? `<small class="lim">${limitText(c)}</small>` : ''}</th><td>${ly.used[c]}</td><td>${ly.total[c]}</td></tr>`).join('')}
      </tbody></table></div></div></details>`;
    return h;
  }


  /* ================= ATTENDANCE ================= */
  const WD = { kn: ['ಭಾ', 'ಸೋ', 'ಮಂ', 'ಬು', 'ಗು', 'ಶು', 'ಶ'], en: ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] };
  const nowHM = () => { const d = new Date(); return C.pad(d.getHours()) + ':' + C.pad(d.getMinutes()); };
  const hmTxt = mins => Math.floor(mins / 60) + ':' + C.pad(mins % 60);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  function attSet(iso, patch) {
    if (C.attBefore(S.rules, iso) && patch && (patch.i || patch.o)) return;   // the log begins on the day set in the attendance settings
    const y = iso.slice(0, 4), md = iso.slice(5);
    S.att = S.att || {}; S.att[y] = S.att[y] || {};
    const r = Object.assign({}, S.att[y][md], patch);
    ['i', 'o'].forEach(k => { if (!r[k]) { delete r[k]; delete r['f' + k]; delete r['d' + k]; delete r['n' + k]; } });
    ['fi', 'fo', 'di', 'do', 'ni', 'no'].forEach(k => { if (!r[k]) delete r[k]; });
    if (!r.i && !r.o) delete S.att[y][md]; else S.att[y][md] = r;
    Store.touch('a:' + y); Store.save();
  }
  const faceTag = f => `<small class="${f ? 'ok' : ''}">${f === 2 ? T('att_fp_mark') : f ? T('att_face_mark') : T('att_man_mark')}</small>`;
  /* the office circle: where the phone must be to mark attendance (the switch is on unless it was turned off in the settings) */
  const geoOf = () => { const g = S.profile.geo; return g && isFinite(g.lat) && isFinite(g.lng) && g.lat !== '' && g.lng !== '' ? g : null; };
  const geoOn = () => !(S.profile.geo && S.profile.geo.on === false);
  const errTxt = e => e.r === 'faraway' ? T('ae_faraway').replace('{d}', n0(e.d)).replace('{r}', n0(e.rad)) : T((['nocamera', 'denied', 'model', 'timeout'].includes(e.r) ? 'cam_' : 'ae_') + e.r) + (e.n ? ' (' + esc(e.n) + ')' : '');
  const NOLOC = ['geodenied', 'nogeo', 'geotimeout', 'geofail'];   // the window cannot give the place: marking is still possible, with a note that the place was not checked   // nolive: no blink or head turn seen
  /* ================= OPS / GPF: scheme, passbook, advances, comparison ================= */
  const isGpf = () => S.profile.pf === 'GPF';
  function gpfS() {
    const g = S.gpf || (S.gpf = {});
    if (!g.open) g.open = { fy: '', bal: '' }; if (!g.rates) g.rates = {}; if (!g.ag) g.ag = {}; if (!Array.isArray(g.adv)) g.adv = [];
    return g;
  }
  const gpfLed = () => C.gpfLedger({ R: C.mergeRules(S.rules), gpf: gpfS(), months: S.months, today });
  const spanTxt = (y, m) => `${y} ${T('yr')} ${m} ${T('mo')}`;
  /* ---- the scheme: asked at the first start, changed in Settings ---- */
  function schemeBody() {
    const doj = S.profile.doj, cur = S.profile.pf === 'GPF' ? 'GPF' : 'NPS';
    const hint = doj ? T(doj < '2006-04-01' ? 'sch_hint_ops' : 'sch_hint_nps').replace('{d}', C.fmtDMY(doj)) : T('sch_hint_none');
    const b = (v, l) => `<button type="button" class="schb${cur === v && (S.profile.schemeSet || UI.tab === 'more') ? ' on' : ''}" data-act="scheme" data-v="${v}"><b>${l}</b>${cur === v && (S.profile.schemeSet || UI.tab === 'more') ? `<small>${T('sch_now')}</small>` : ''}</button>`;
    return `<p class="note">${T('sch_q')}</p><div class="schrow">${b('GPF', T('sch_ops'))}${b('NPS', T('sch_nps'))}</div><p class="note gold">${hint}</p>`;
  }
  const schemeAsk = () => (S.mode === 'real' && !S.profile.schemeSet && !Object.keys(S.months || {}).length) ? card(T('sch_h'), schemeBody()) : '';
  const setScheme = () => card(T('sch_h'), schemeBody()) + card(T('sch_eff_h'), `<p class="note">${T(isGpf() ? 'sch_eff_ops' : 'sch_eff_nps').replace(/\n/g, '<br>')}</p>`);

  /* ---- GPF screen ---- */
  function viewGpf() {
    gpfS();
    const gs = UI.gs || 'pass', tabs = [['pass', T('gp_c_pass')], ['adv', T('gp_c_adv')], ['sub', T('gp_c_sub')], ['rules', T('gp_c_rules')]];
    return `<h2 class="pgt">${T('gp_t')}</h2><div class="seg ssseg">${tabs.map(([v, l]) => `<button type="button" class="${gs === v ? 'on' : ''}" data-act="gset" data-v="${v}">${l}</button>`).join('')}</div>`
      + (gs === 'adv' ? gpAdv() : gs === 'sub' ? gpSub() : gs === 'rules' ? gpRules() : gpPass());
  }
  function gpPass() {
    const L = gpfLed();
    let h = card(T('gp_open_h'), `<p class="note">${T('gp_open_note')}</p><div class="grid2">${numField('G.open.fy', T('gp_open_fy'), { ph: '2024' })}${numField('G.open.bal', T('gp_open_bal'))}</div>${L.ok ? '' : `<p class="mut">${T('gp_none')}</p>`}`);
    if (!L.ok) return h;
    h += card(T('gp_now'), `${kv(T('gp_now'), inr(L.bal), 'big')}<p class="note">${T('gp_feeds')}</p><p class="note">${T('gp_method')}</p><p class="note">${T(L.depNext ? 'gp_dep_on' : 'gp_dep_off')}</p><p class="note gold">${T('gp_rate_note')}</p>`);
    h += L.rows.slice().reverse().map(r => {
      const warn = [r.partial ? T('gp_part') : '', r.miss > 0 ? T('gp_miss').replace('{n}', r.miss) : '', r.noRate ? T('gp_norate') : '', r.qUsed ? T('gp_qused') : ''].filter(Boolean).map(x => `<p class="note gold">${x}</p>`).join('');
      const ag = r.ag === null ? '' : `<p class="note">${T('gp_diff').replace('{d}', (r.diff >= 0 ? '+' : '−') + '₹' + n0(Math.abs(r.diff)))} · ${T('gp_carry')}</p>`;
      return card(C.fyLabel(r.fy) + (r.partial ? ' ⏳' : ''), `<div class="arsum">${kv(T('gp_t_open'), inr(r.open))}${kv(T('gp_t_sub'), inr(r.sub))}${r.ref ? kv(T('gp_t_ref'), inr(r.ref)) : ''}${r.wd ? kv(T('gp_t_wd'), '− ' + inr(r.wd)) : ''}${kv(T('gp_t_int'), r.noRate ? '–' : inr(r.interest))}${kv(T('gp_t_close'), inr(r.close), 'big')}</div>${warn}
        <div class="grid2">${numField('G.rates.' + r.fy, T('gp_t_rate'), { ph: r.rate == null ? '' : String(r.rate) })}${numField('G.ag.' + r.fy + '.close', T('gp_t_ag'), { ph: '–' })}</div>${ag}`);
    }).join('');
    return h;
  }
  /* ---- advances and withdrawals ---- */
  function gpLim() {
    const R = C.mergeRules(S.rules), L = gpfLed();
    const pay = UI.glp !== undefined && UI.glp !== '' ? amtIn(UI.glp) : C.num(lastBasic()) + C.num(R.spl), bal = UI.glb !== undefined && UI.glb !== '' ? amtIn(UI.glb) : (L.ok ? Math.round(L.bal) : 0);
    return { R, G: R.gpfr, pay, bal, L };
  }
  function gpLimRes() {
    const x = gpLim(), G = x.G, g = gpfS(), mk = today.slice(0, 7);
    if (!(x.pay > 0) || !(x.bal > 0)) return `<p class="mut">${T('gp_lim_need')}</p>`;
    const rd = retDate(), out = C.gpfOutstanding(g, mk), lim = C.gpfAdvLimit({ R: x.R, pay: x.pay, bal: x.bal, outstanding: out, gpf: g, ret: rd, mk, today });
    const f = (t, o) => Object.keys(o).reduce((a, k) => a.replace(new RegExp('\\{' + k + '\\}', 'g'), o[k]), t);
    let h = `<div class="arsum">${kv(f(T('gp_lim_bypay'), { m: G.advMonths }), inr(lim.byPay))}${kv(f(T('gp_lim_bypct'), { p: G.advPct }), inr(lim.byPct))}${kv(T('gp_lim_max'), inr(lim.max), 'big')}</div>`;
    if (lim.blocked) h += `<p class="note gold"><b>${f(T('gp_lim_noadv'), { n: G.noAdvMonths, d: C.fmtDMY(lim.noAdvFrom) })}</b></p>`;
    if (lim.consolidated > 0) h += `<p class="note gold">${f(T('gp_lim_cons'), { o: n0(out) })}</p>`;
    if (lim.second !== null) h += `<p class="note gold">${f(T('gp_lim_2nd'), { o: n0(out), v: n0(lim.second) })}</p>`;
    if (lim.special) h += `<p class="note gold">${T('gp_lim_special')}</p>`;
    if (lim.earliest) h += `<p class="note">${f(T('gp_lim_gap'), { g: G.advGap, d: mName(lim.earliest) + ' ' + lim.earliest.slice(0, 4) })}</p>`;
    if (lim.lastRecMk) h += `<p class="note">${f(T('gp_lim_lastrec'), { k: G.noRecMonths, m: mName(lim.lastRecMk) + ' ' + lim.lastRecMk.slice(0, 4), n: C.gpfMaxInstalments(C.addMonthsKey(mk, 1), lim.lastRecMk) })}</p>`;
    h += `<div class="arsum">${kv(f(T('gp_lim_legal'), { m: G.legalMonths, p: G.legalPct }), inr(lim.legal))}</div>`;
    h += `<p class="note">${f(T('gp_lim_inst'), { a: G.instMin, b: G.instMax })}</p>`;
    if (C.num(G.advOrdMax) > 0) h += `<p class="note">${f(T('gp_lim_n'), { n: lim.nAdv, m: G.advOrdMax })}</p>`;
    return h + `<p class="note">${T('gp_lim_reasons')}</p>`;
  }
  /* part-final withdrawal: eligibility date (Rule 26(2)), then the limit for the purpose chosen (Rules 27 to 34) */
  function gpPfw() {
    const G = C.mergeRules(S.rules).gpfr, doj = S.profile.doj, rd = retDate();
    const rule = `<p class="note">${T('gp_pfw_rule').replace('{y}', G.pfwYears).replace('{b}', G.pfwBefore).replace(/\{p\}/g, G.pfwPct).replace('{w}', G.pfwWithin)}</p>`;
    if (!doj || !rd) return rule + `<p class="mut">${T('gp_pfw_unk')}</p>`;
    const from = [C.shiftMonthsISO(doj, 12 * C.num(G.pfwYears)), C.shiftMonthsISO(rd, -12 * C.num(G.pfwBefore))].sort()[0], sv = C.span(doj, today);
    return rule + `<p class="note">${T('gp_pfw_from').replace('{d}', C.fmtDMY(from)).replace('{s}', spanTxt(sv.y, sv.m))}</p><p class="note ${today >= from ? 'ok' : 'gold'}"><b>${T(today >= from ? 'gp_pfw_yes' : 'gp_pfw_no')}</b></p>`;
  }
  function gpPwRes() {
    const x = gpLim(), G = x.G, kind = UI.gwp || 'house', cost = amtIn(UI.gwc || ''), doj = S.profile.doj, rd = retDate();
    if (!(x.bal > 0)) return `<p class="mut">${T('gp_lim_need')}</p>`;
    const prior = gpfS().adv.filter(a => a.kind === 'pfw' && a.purpose === 'edu').map(a => a.date);
    const r = C.gpfPfwLimit({ R: x.R, purpose: kind, bal: x.bal, cost, pay: x.pay, basic: C.num(lastBasic()), on: today, prior });
    const f = (t, o) => Object.keys(o).reduce((a, k) => a.replace(new RegExp('\\{' + k + '\\}', 'g'), o[k]), t);
    const by = { pct: f(T('gp_pw_by_pct'), { p: G.pfwPct }), cost: T('gp_pw_by_cost'), cap: T('gp_pw_by_cap'), pay: f(T('gp_pw_by_pay'), { m: G.siteMonths }), gov: f(T('gp_pw_by_gov'), { p: G.pfwGovPct }) }[r.by];
    let h = `<div class="arsum">${kv(T('gp_pw_max'), inr(r.max), 'big')}</div><p class="note">${T('gp_pw_rule')} ${r.rule}: ${by}</p>`;
    if (!r.ok) h += `<p class="note gold"><b>${T('gp_pw_basic')}</b></p>`;
    if (r.warn === 'gap') h += `<p class="note gold">${f(T('gp_pw_gap'), { g: G.eduGap })}</p>`;
    if (r.warn === 'twice') h += `<p class="note gold">${f(T('gp_pw_twice'), { n: G.eduYr })}</p>`;
    if (['car', 'mc', 'moped'].includes(kind) && doj && C.span(doj, today).y < C.num(G.carYears)) h += `<p class="note gold">${f(T('gp_pw_svc'), { y: G.carYears })}</p>`;
    if (kind === 'ret' && rd) { const d = C.shiftMonthsISO(rd, -C.num(G.pfwWithin)); h += `<p class="note ${today >= d ? 'ok' : 'gold'}">${f(T('gp_pw_ret'), { w: G.pfwWithin, d: C.fmtDMY(d) })}</p>`; }
    if (kind === 'marr') h += `<p class="note">${f(T('gp_pw_marr'), { m: G.marBefore })}</p>`;
    if (kind === 'govt') h += `<p class="note">${T('gp_pw_govt')}</p>`;
    return h;
  }
  const PW_LABEL = k => T('gp_pw_k_' + k);
  function gpPwCard() {
    const kind = UI.gwp || 'house';
    return card(T('gp_pw_h'), `<div class="grid2"><label class="f wide"><span>${T('gp_pw_p')}</span><select id="gw-p">${C.PFW_KINDS.map(k => `<option value="${k}"${k === kind ? ' selected' : ''}>${PW_LABEL(k)}</option>`).join('')}</select></label>
      <label class="f wide"><span>${T('gp_pw_c')}</span><input type="text" id="gw-c" inputmode="numeric" autocomplete="off" value="${esc(UI.gwc || '')}"></label></div><div id="gwRes">${gpPwRes()}</div>`);
  }
  function gpAdv() {
    const g = gpfS(), R = C.mergeRules(S.rules), G = R.gpfr, mk = today.slice(0, 7), x = gpLim(), rd = retDate();
    const form = card(T('gp_adv_h'), `<div class="grid2">
        <label class="f wide"><span>${T('gp_adv_kind')}</span><select id="ga-kind"><option value="adv">${T('gp_k_adv')}</option><option value="pfw">${T('gp_k_pfw')}</option></select></label>
        <label class="f wide"><span>${T('gp_pw_p')} (${T('gp_k_pfw')})</span><select id="ga-pur">${C.PFW_KINDS.map(k => `<option value="${k}">${PW_LABEL(k)}</option>`).join('')}</select></label>
        ${dateRaw('ga-date', T('gp_a_date'), '')}
        <label class="f"><span>${T('gp_a_amt')}</span><input type="text" id="ga-amt" inputmode="numeric" autocomplete="off" placeholder="0"></label>
        <label class="f"><span>${T('gp_a_n')}</span><input type="text" id="ga-n" inputmode="numeric" autocomplete="off" value="${G.instMin}"></label>
        <label class="f"><span>${T('gp_a_start')}</span><input type="month" id="ga-start" value="${C.addMonthsKey(mk, 1)}"></label>
        <label class="f wide"><span>${T('gp_a_note')}</span><input type="text" id="ga-note" autocomplete="off"></label></div>
      <p class="note">${T('gp_a_rule')}</p>
      <button class="btn pri" data-act="gadd">${T('gp_a_add')}</button>`);
    const lim = card(T('gp_lim_h'), `<div class="grid2"><label class="f"><span>${T('gp_lim_pay')}</span><input type="text" id="gl-pay" inputmode="numeric" autocomplete="off" value="${esc(x.pay || '')}"></label>
        <label class="f"><span>${T('gp_lim_bal')}</span><input type="text" id="gl-bal" inputmode="numeric" autocomplete="off" value="${esc(x.bal || '')}"></label></div><div id="glRes">${gpLimRes()}</div>`);
    const f = (t, o) => Object.keys(o).reduce((s2, k) => s2.replace(new RegExp('\\{' + k + '\\}', 'g'), o[k]), t);
    const items = g.adv.slice().sort((a, b) => (a.date || '') < (b.date || '') ? -1 : 1).map(a => {
      if (a.kind === 'pfw') return `<div class="entry"><div><b>${C.fmtDMY(a.date)}</b><div class="mut">${f(T('gp_l_pfw'), { a: n0(a.amt) })}${a.purpose ? ' · ' + PW_LABEL(a.purpose) : ''}${a.note ? ' · ' + esc(a.note) : ''}</div></div><button class="btn small danger" data-act="gdel" data-v="${esc(a.id)}">✕</button></div>`;
      const sc = C.gpfAdvSchedule({ amt: a.amt, n: a.n || 12, start: C.gpfAdvStart(a), closed: a.closed });
      if (!sc.length) return `<div class="entry"><div><b>${C.fmtDMY(a.date)}</b><div class="mut">${f(T('gp_l_closed'), { m: a.closed || '' })}</div></div><button class="btn small danger" data-act="gdel" data-v="${esc(a.id)}">✕</button></div>`;
      const left = C.gpfOutstanding({ adv: [a] }, mk), thr = rd ? C.addMonthsKey(rd.slice(0, 7), -C.num(G.noRecMonths)) : '', late = thr && sc.some(y => y.mk > thr);
      const cons = a.cons > 0 ? `<div class="mut">${f(T('gp_l_cons'), { c: n0(C.gpfCash(a)), o: n0(a.cons), a: n0(a.amt) })}</div>` : '';
      return `<div class="entry gpe"><div><b>${C.fmtDMY(a.date)}</b><div class="mut">${f(T('gp_l_adv'), { a: n0(a.amt), n: a.closed ? C.gpfAdvSchedule({ amt: a.amt, n: a.n || 12, start: C.gpfAdvStart(a) }).length : sc.length, s: mName(sc[0].mk, true) + ' ' + sc[0].mk.slice(0, 4), o: n0(left) })}${a.note ? ' · ' + esc(a.note) : ''}</div>
        ${cons}${a.closed ? `<div class="mut">${f(T('gp_l_closed'), { m: a.closed })}</div>` : `<div class="mut">${f(T('gp_l_inst'), { v: n0(sc[0].amt), k: sc.length - 1, l: n0(sc[sc.length - 1].amt), m: mName(sc[sc.length - 1].mk, true) + ' ' + sc[sc.length - 1].mk.slice(0, 4) })}</div>`}
        ${late && !a.closed ? `<p class="note gold">${f(T('gp_l_last3'), { n: G.noRecMonths })}</p>` : ''}
        <div class="btnrow"><button class="btn small" data-act="gapply" data-v="${esc(a.id)}">${T('gp_l_apply')}</button></div></div><button class="btn small danger" data-act="gdel" data-v="${esc(a.id)}">✕</button></div>`;
    }).join('');
    return form + lim + gpPwCard() + card(T('gp_pfw_h'), gpPfw()) + card(T('gp_list_h'), items || `<p class="mut">${T('gp_list_none')}</p>`) + `<p class="note">${T('gp_adv_src')}</p>`;
  }
  function gpAdd() {
    const g = gpfS(), G = C.mergeRules(S.rules).gpfr, kind = $('#ga-kind').value === 'pfw' ? 'pfw' : 'adv', date = C.parseDMY($('#ga-date').value), amt0 = Math.round(amtIn($('#ga-amt').value));
    if (!date || !(amt0 > 0)) return toast(T('gp_a_err'));
    const note = $('#ga-note').value.trim(), rd = retDate(), f = (t, o) => Object.keys(o).reduce((s2, k) => s2.replace(new RegExp('\\{' + k + '\\}', 'g'), o[k]), t);
    if (kind === 'pfw') {
      g.adv.push({ id: Store.uid(), kind, date, amt: amt0, n: 0, start: '', purpose: $('#ga-pur').value, note });
      g.adv.sort((a, b) => (a.date || '') < (b.date || '') ? -1 : 1);
      Store.touch('profile'); Store.save(); toast(T('gp_a_added')); return render(true);
    }
    const n = Math.round(amtIn($('#ga-n').value)) || C.num(G.instMin), start = $('#ga-start').value || C.addMonthsKey(date.slice(0, 7), 1), dmk = date.slice(0, 7);
    if (n < 1 || n > C.num(G.instMax)) return toast(T('gp_a_err_n').replace('{a}', 1).replace('{b}', G.instMax));
    if (rd && date > C.shiftMonthsISO(rd, -C.num(G.noAdvMonths))) return toast(f(T('gp_a_err_noadv'), { n: G.noAdvMonths }));
    const lastRec = rd ? C.addMonthsKey(rd.slice(0, 7), -C.num(G.noRecMonths)) : '', maxN = lastRec ? C.gpfMaxInstalments(start, lastRec) : null;
    if (maxN !== null && n > maxN) return toast(f(T('gp_a_err_late'), { m: maxN }));
    /* Rule 16 Note 1: the balance of an earlier advance is added to the new one; Rule 18(1): equal whole-rupee instalments */
    const open = g.adv.filter(a => a.kind === 'adv' && !a.closed && a.date.slice(0, 7) <= dmk && C.gpfOutstanding({ adv: [a] }, dmk) > 0), out = open.reduce((t, a) => t + C.gpfOutstanding({ adv: [a] }, dmk), 0);
    const cn = C.gpfConsolidate({ cash: amt0, out, n });
    if (!(cn.cash > 0)) return toast(T('gp_a_err'));
    open.forEach(a => {
      a.closed = dmk;
      Object.keys(S.months).filter(k => k > dmk).forEach(k => { const m = S.months[k]; if (m && Array.isArray(m.rc) && m.rc.some(r => r.lid === 'gpf:' + a.id)) { m.rc = m.rc.filter(r => r.lid !== 'gpf:' + a.id); Store.touch('m:' + k); } });
    });
    const na = { id: Store.uid(), kind, date, amt: cn.total, cash: cn.cash, n, start, note }; if (open.length) { na.cons = out; na.merged = open.map(a => a.id); }
    g.adv.push(na);
    g.adv.sort((a, b) => (a.date || '') < (b.date || '') ? -1 : 1);
    Store.touch('profile'); Store.save();
    toast(out > 0 ? f(T('gp_a_merged'), { o: n0(out), i: n0(cn.inst), n, t: n0(cn.total) }) : cn.diff !== 0 ? f(T('gp_a_adj'), { a: n0(cn.total), i: n0(cn.inst), n }) : T('gp_a_added'));
    render(true);
  }
  /* put the instalments of one advance into the Statement months as recoveries (a month with its own figures is left alone if locked) */
  function gpApply(id) {
    const a = gpfS().adv.find(x => x.id === id); if (!a) return;
    const sc = C.gpfAdvSchedule({ amt: a.amt, n: a.n || 12, start: C.gpfAdvStart(a), closed: a.closed }), lid = 'gpf:' + a.id; let ok = 0, miss = 0;
    sc.forEach(x => {
      const m = S.months[x.mk]; if (!m || m.mode !== 'parts' || m.lock) { miss++; return; }
      m.rc = m.rc || []; const nm = T('gp_rc_name').replace('{k}', x.i).replace('{n}', sc.length), row = m.rc.find(r => r.lid === lid);
      if (row) { row.a = x.amt; row.n = nm; } else m.rc.push({ n: nm, a: x.amt, lid });
      Store.touch('m:' + x.mk); ok++;
    });
    Store.save(); toast(T('gp_l_applied').replace('{n}', ok).replace('{s}', miss)); render(true);
  }
  /* ---- subscription limits ---- */
  function gpSub() {
    const R = C.mergeRules(S.rules), G = R.gpfr, g = gpfS(), rows = C.payScaleRows(R).filter(r => C.num(r.lo7) > 0 && C.num(r.hi7) > 0), sel = rows.find(r => r.name === g.scale);
    const mean = sel ? (C.num(sel.lo7) + C.num(sel.hi7)) / 2 : 0, fy = C.fyStart(today), t = lastTotals();
    const lim = C.gpfSubLimits({ R, mean, basicMarch: C.num(C.basicOn(S.service, fy + '-03')), now: t ? C.num(t.gpf) : 0, ret: retDate() });
    const L = gpfLed(), cur = L.ok ? L.rows.find(r => r.fy === fy) : null, yr = cur ? cur.sub : 0;
    let body = `<p class="note">${T('gp_sub_src')}</p>${selField('G.scale', T('gp_scale'), [['', T('gp_scale_none')]].concat(rows.map(r => [r.name, r.name])), true)}`;
    if (sel) body += `<div class="arsum">${kv(T('gp_mean'), inr(mean))}${kv(T('gp_min').replace('{p}', G.minPct), inr(lim.min))}</div>`;
    body += `<div class="arsum">${lim.max ? kv(T('gp_max'), inr(lim.max)) : ''}${kv(T('gp_cur'), lim.now ? inr(lim.now) : '–')}</div>`;
    if (lim.status) body += `<p class="note ${lim.status === 'ok' ? 'ok' : 'gold'}"><b>${T('gp_s_' + lim.status)}</b></p>`;
    if (lim.stop) body += `<p class="note">${T('gp_stop').replace('{m}', G.stopMonths)}: <b>${C.fmtDMY(lim.stop)}</b></p>`;
    if (lim.finalBy) body += `<p class="note">${T('gp_final').replace('{m}', G.finalMonths)}: <b>${C.fmtDMY(lim.finalBy)}</b></p>`;
    body += `<p class="note">${T('gp_once')}</p>` + (yr > 0 ? `<p class="note">${T('gp_5l').replace('{a}', n0(yr)).replace('{l}', n0(G.taxLimit))}</p>` : '');
    return card(T('gp_sub_h'), body);
  }
  /* ---- the rule figures, editable: each with the rule it comes from ---- */
  const readKey = r => r === 'full' ? 'gov_rfull' : r === 'part' ? 'gov_rpart' : 'gov_rtitle';
  const GPF_SRC = { minPct: 'R12(1)', stopMonths: 'R11(7)', noRecMonths: 'R18(5)', noAdvMonths: 'R12(9)(iii)', finalMonths: 'R12(9)(ii)',
    advMonths: 'AG site · not in R16(d) text', advPct: 'R16(d)', advGap: 'R16(d)', advSecondPct: 'AG page · 0 = off', advOrdMax: 'AG page · 0 = off', instMin: 'R18(1)', instMax: 'R18(1)', legalMonths: 'R17', legalPct: 'R17',
    depNext: 'R15(3) · 1 = on', refundPct: 'R27 to 29', overPct: 'R15(7)', taxLimit: 'FD08MUB2023',
    pfwYears: 'R26(2)', pfwBefore: 'R26(2)', pfwPct: 'R27 to 34', pfwWithin: 'R33(1)', pfwGovPct: 'R32', siteMonths: 'R28(6)', eduGap: 'R29(1)(c)', eduYr: 'R29(1)(c)', marBefore: 'R30(5)',
    carPay: 'R31(1)', mcPay: 'R31(1)', mopedPay: 'R31(1)', carMax: 'R31(2)', mcMax: 'R31(2)', carYears: 'R31(7)' };
  function gpRules() {
    const R = C.mergeRules(S.rules), G = R.gpfr, en = S.lang === 'en', ys = Object.keys(G.rates || {}).sort();
    const grp = (h, keys) => card(T(h), `<div class="grid2">${keys.map(k => numField('R.gpfr.' + k, T('gp_r_' + k) + ' · ' + GPF_SRC[k], { wide: k === 'taxLimit' })).join('')}</div>`);
    const rq = ys.slice(-3).map((y, i, a) => `<details class="rhd"${i === a.length - 1 ? ' open' : ''}><summary>${C.fyLabel(+y)}</summary><div class="grid2">${[1, 2, 3, 4].map(q => numField('R.gpfr.rq.' + y + 'q' + q, T('gp_rq_q') + ' ' + q + ' · ' + ['Apr–Jun', 'Jul–Sep', 'Oct–Dec', 'Jan–Mar'][q - 1], { ph: String(G.rates[y]) })).join('')}</div></details>`).join('');
    const ord = C.GPF_GOV.map(o => `<div class="entry"><div><b>${esc(o.no)} · ${C.fmtDMY(o.iso)}</b><div class="mut">${esc(en ? o.subj[1] : o.subj[0])}</div><div class="mut">${pill(T(readKey(o.read)), o.read === 'full' ? 'ok' : 'gold')}</div></div></div>`).join('');
    const txt = C.GPF_RULE_TXT.map(x => `<div class="entry"><div><b>${T('gp_rule')} ${esc(x.r)}</b><div class="mut">${esc(en ? x.t[1] : x.t[0])}</div></div></div>`).join('');
    return card(T('gp_src_h'), `<p class="note">${T('gp_src_note')}</p><p class="note"><button class="btn small" data-act="more" data-v="gov">${T('gov')} ›</button></p>`)
      + grp('gp_r_g1', ['minPct', 'stopMonths', 'noRecMonths', 'noAdvMonths', 'finalMonths'])
      + grp('gp_r_g2', ['advMonths', 'advPct', 'advGap', 'advSecondPct', 'advOrdMax', 'instMin', 'instMax', 'legalMonths', 'legalPct'])
      + grp('gp_r_g3', ['depNext', 'refundPct', 'overPct', 'taxLimit'])
      + grp('gp_r_g4', ['pfwYears', 'pfwBefore', 'pfwPct', 'pfwWithin', 'pfwGovPct', 'siteMonths', 'eduGap', 'eduYr', 'marBefore', 'carPay', 'mcPay', 'mopedPay', 'carMax', 'mcMax', 'carYears'])
      + card(T('gp_r_rates'), `<div class="grid2">${ys.map(y => numField('R.gpfr.rates.' + y, C.fyLabel(+y))).join('')}</div><button class="btn small" data-act="grate">${T('gp_r_rates_add')}</button><p class="note">${T('gp_rate_note')}</p>`)
      + card(T('gp_rq_h'), `<p class="note">${T('gp_rq_note')}</p>${rq}`)
      + card(T('gp_ro_h'), ord)
      + card(T('gp_rt_h'), txt)
      + card(T('gp_unread_h'), `<p class="note gold">${T('gp_unread')}</p>`);
  }
  /* ---- GPF and tax ---- */
  function gpfTaxCard(ti, ro) {
    if (!isGpf() || !ti || !(C.num(ti.gpf) > 0)) return '';
    const TCfg = TC(), wo = C.computeTax(Object.assign({}, ti, { gpf: 0 }), 'old', TCfg), saved = Math.max(0, wo.total - ro.total), G = C.mergeRules(S.rules).gpfr;
    return card(T('gp_tax_h'), `<p class="note">${T('gp_tax_a').replace('{a}', inr(ti.gpf))}</p><p class="note">${T('gp_tax_old').replace('{w}', inr(wo.total)).replace('{n}', inr(ro.total)).replace('{s}', inr(saved))}</p>
      <p class="note">${T('gp_tax_new')}</p><p class="note">${T('gp_tax_int').replace('{l}', n0(G.taxLimit))}</p>`);
  }
  /* ---- retirement: at a glance (old pension) and OPS / NPS side by side ---- */
  function retGlance() {
    const X = retCalc(); if (!X || !X.isGpf) return '';
    const b = X.b, D = X.D, fam = C.familyPension({ R: S.rules, on: D.rd, basic: X.basic, months: b.months, dr: X.da }), L = gpfLed();
    return card(T('gl_h'), `<div class="arsum">${kv(T('gl_date'), C.fmtDMY(D.rd))}${kv(T('gl_svc'), spanTxt(Math.floor(b.months / 12), b.months % 12))}${kv(T('gl_left'), spanTxt(D.left.y, D.left.m))}
      ${kv(T('gl_lump'), inr(X.lump), 'big')}${kv(T('gl_mon'), inr(b.netNow), 'big')}${kv(T('gl_fam'), fam.eligible ? inr(fam.enhTot) + ' / ' + inr(fam.normTot) : inr(fam.normTot))}${L.ok ? kv(T('gl_gpf'), inr(L.bal)) : ''}</div>
      <button class="btn small" data-act="rtab" data-v="sum">${T('gl_open')} ›</button>`);
  }
  /* what NPS would hold today if the contributions (employee + government share) had gone in from the day of joining, from the Service record */
  function hypNps() {
    const p = S.profile, R = C.mergeRules(S.rules); if (!p.doj) return { corpus: 0, n: 0, monthly: 0 };
    const dt = C.daTable(R), r = Math.pow(1 + plN('ret.ret', 8) / 100, 1 / 12) - 1, pct = (C.num(R.npsEmp) + C.num(R.npsEr)) / 100, end = today.slice(0, 7);
    let c = 0, k = 0, mk = p.doj.slice(0, 7);
    while (mk <= end && k < 700) {
      const b = C.basicOn(S.service, mk);
      c *= 1 + r;
      if (b > 0) { const da = C.rateOn(dt, mk + '-01'); c += (b + Math.round(b * (da == null ? 0 : da) / 100)) * pct; k++; }
      mk = C.addMonthsKey(mk, 1);
    }
    const bn = C.num(lastBasic()), daN = C.rateOn(dt, today.slice(0, 7) + '-01');
    return { corpus: Math.round(c), n: k, monthly: Math.round((bn + Math.round(bn * (daN == null ? 0 : daN) / 100)) * pct) };
  }
  function retCompare() {
    const X = retCalc(); if (!X) return card(T('rh_cmp'), `<p class="mut">${T('cmp_none')}</p>`);
    const { D, b } = X, hyp = X.isGpf ? hypNps() : null;
    const corpus = X.isGpf ? plN('cmp.corpus', hyp.corpus) : plN('ret.corpus', 0), monthly = X.isGpf ? plN('cmp.monthly', hyp.monthly) : X.monthly;
    const np = C.npsProject({ corpus, monthly, months: D.leftMonths, ret: plN('ret.ret', 8), growth: plN('ret.growth', 5), annPct: plN('ret.ann', 40), annRate: plN('ret.annr', 6) });
    const fam = C.familyPension({ R: S.rules, on: D.rd, basic: X.basic, months: b.months, dr: X.da });
    const opsGpf = X.isGpf ? X.gf.bal : 0, opsLump = C.r2(b.grat.amt + b.commValue + opsGpf), npsDcrg = X.nbOn ? b.grat.amt : 0, npsLump = C.r2(np.lump + npsDcrg);
    const row = (k, a, c, cls) => `<tr class="${cls || ''}"><td>${T(k)}</td><td class="r">${a}</td><td class="r">${c}</td></tr>`, dash = '–';
    const tab = `<div class="scroll"><table class="cmp ar"><thead><tr><th></th><th class="r">${T('cmp_ops')}</th><th class="r">${T('cmp_nps')}</th></tr></thead><tbody>
      ${row('cmp_r_dcrg', inr(b.grat.amt), X.nbOn ? inr(npsDcrg) : dash)}${row('cmp_r_comm', inr(b.commValue), dash)}${row('cmp_r_nps', dash, inr(np.lump))}${X.isGpf ? row('cmp_r_gpf', inr(opsGpf), dash) : ''}
      ${row('cmp_r_tot', inr(opsLump), inr(npsLump), 'sub')}
      ${row('cmp_r_mon', inr(b.netNow), inr(np.pension), 'sub')}${row('cmp_r_mon15', inr(b.restored), inr(np.pension))}${row('cmp_r_fam', inr(fam.normTot), T('cmp_r_fam_nps'))}</tbody></table></div>`;
    const inp = card(T('cmp_assume'), `<div class="grid2">${X.isGpf ? numField('PL.cmp.corpus', T('cmp_corpus'), { wide: true, ph: String(hyp.corpus) }) + numField('PL.cmp.monthly', T('cmp_monthly'), { wide: true, ph: String(hyp.monthly) }) : ''}
        ${numField('PL.ret.growth', T('cs_r_growth'), { ph: '5' })}${numField('PL.ret.ret', T('cs_r_ret'), { ph: '8' })}${numField('PL.ret.ann', T('cs_r_ann'), { ph: '40' })}${numField('PL.ret.annr', T('cs_r_annr'), { ph: '6' })}</div>
      ${X.isGpf ? `<p class="note">${T('cmp_corpus_h')} ${T('cmp_hyp').replace('{n}', hyp.n)}</p>` : ''}<p class="note">${T('cs_r_assume')}</p>`);
    return card(T('cmp_h'), `<p class="note">${T('cmp_note')}</p><p class="mut">${T('cs_r_date')}: ${C.fmtDMY(D.rd)} · ${T('rt_scheme')}: ${T(X.isGpf ? 'rt_sch_gpf' : 'rt_sch_nps')}</p>${tab}<p class="note">${T('cmp_caveat')}</p>`) + inp;
  }
  /* ================= SETTINGS: attendance | DA orders | pay fitment ================= */
  const PEND = {};   // a file picked in a form and not attached yet: da, fit
  const pctIn = v => C.num(String(v == null ? '' : v).trim().replace(',', '.'));
  const incTxt = v => (C.num(v) < 0 ? '−' : '+') + Math.abs(C.num(v));
  const amtIn = v => C.num(String(v == null ? '' : v).replace(/,/g, ''));
  function viewSettings() {
    const ss = UI.ss || 'att';
    const tabs = [['att', T('ss_att')], ['da', T('ss_da')], ['fit', T('ss_fit')], ['sch', T('ss_sch')]];
    return `<h2 class="pgt">${T('settings')}</h2><div class="seg ssseg">${tabs.map(([v, l]) => `<button type="button" class="${ss === v ? 'on' : ''}" data-act="sset" data-v="${v}">${l}</button>`).join('')}</div>`
      + (ss === 'da' ? orderCard('da') + setDa() : ss === 'fit' ? orderCard('fit') + setFit() : ss === 'sch' ? setScheme() : attSettings());
  }
  const fileBtn = (id, label) => `<label class="btn filebtn">${label}<input type="file" id="${id}" accept=".pdf,application/pdf,image/*"></label>`;
  const orderLink = f => f && f.local ? `<a class="pdfl" href="#" data-act="openfile" data-v="${esc(f.id)}">📎 ${T('ord_open')}${f.name ? ' · ' + esc(f.name) : ''}</a>` : f && /^(\/_blob\/|https:\/\/)/.test(f.url || '') ? `<a class="pdfl" href="${esc(f.url)}" target="_blank" rel="noopener">📎 ${T('ord_open')}${f.name ? ' · ' + esc(f.name) : ''}</a>` : '';
  /* Order PDFs on a phone that has no asset store: kept inside the app on this phone (IndexedDB), by an id that the order remembers. */
  const FILES = (() => {
    const DBN = 'salrec-files', ST = 'f';
    const open = () => new Promise((res, rej) => { if (!window.indexedDB) return rej(new Error('no idb')); const q = indexedDB.open(DBN, 1); q.onupgradeneeded = () => q.result.createObjectStore(ST); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
    const run = (mode, fn) => open().then(db => new Promise((res, rej) => { const t = db.transaction(ST, mode), r = fn(t.objectStore(ST)); t.oncomplete = () => { db.close(); res(r.result); }; t.onerror = t.onabort = () => { db.close(); rej(t.error); }; }));
    return { put: (id, f) => run('readwrite', s => s.put(f, id)), get: id => run('readonly', s => s.get(id)), del: id => run('readwrite', s => s.delete(id)) };
  })();
  const pickHint = () => T(window.claude && window.claude.use ? 'ord_pick_h' : 'ord_pick_h2');
  async function openFile(id) {
    let f = null; try { f = await FILES.get(id); } catch (e) { }
    if (!f) return toast(T('ord_gone'));
    const u = URL.createObjectURL(f);
    if (!(/^image\//.test(f.type || '') && window.open(u, '_blank'))) { const a = document.createElement('a'); a.href = u; a.download = f.name || 'order.pdf'; document.body.appendChild(a); a.click(); a.remove(); }
    setTimeout(() => URL.revokeObjectURL(u), 120000);
  }
  /* the PDF goes to the artifact's asset store; null = the viewer cannot keep files, so the order is saved without it */
  async function attachFile(file) {
    if (!file) return null;
    if (file.size > 25 * 1024 * 1024) throw new Error(T('ord_big'));
    const A = window.claude && window.claude.use ? await Promise.race([window.claude.use('assets'), new Promise(r => setTimeout(() => r(null), 8000))]) : null;
    if (!A || !A.upload) {   // no asset store (the phone app): keep the file inside the app on this phone
      try { const id = 'f' + Store.uid(); await FILES.put(id, file); return { id, url: '', name: file.name, size: file.size, type: file.type, local: true }; } catch (e) { return { none: true }; }
    }
    const r = await A.upload(file);
    return { id: r.id, url: r.url, name: file.name, size: r.sizeBytes || file.size, type: r.contentType || file.type };
  }
  const daErr = p => ({ date: T('da_err_date'), pct: T('da_err_pct'), dup: T('da_err_dup'), later: T('da_err_later').replace('{d}', C.fmtDMY(p.at || '')), low: T('da_err_low').replace('{c}', p.cur) })[p.err];

  function setDa() {
    const o = UI.or, pre = o && o.kind === 'da' && o.pre || null;
    PEND.da = pre ? o.file : null;
    const R = C.mergeRules(S.rules), dt = C.daTable(R);
    const orderOf = x => { const q = (S.rules.da || []).find(r => r && r.from === x.from) || {}, od = q.oid ? (S.orders || []).find(z => z.id === q.oid) : null; return { no: q.order || (od && od.no) || '', file: od && od.file }; };
    const rows = dt.map(x => { const od = orderOf(x); return `<div class="entry"><div><b>${C.fmtDMY(x.from)}</b> ${pill(x.pct + '%', 'ok')}<div class="mut">${incTxt(x.inc)}${x.reset ? ' · ' + T('da_reset_tag') : ''}${od.no ? ' · ' + esc(od.no) : ''}</div>${orderLink(od.file)}</div></div>`; }).join('');
    const open = o && (o.open && o.kind === 'da' || o.err || o.kind === 'none') ? ' open' : '';
    const hint0 = pre && pre.from && pre.pct != null ? daHintText(pre.from, String(pre.pct), !!pre.reset) : T('da_up_hint0');
    const man = `<details class="card add" id="or-man"${open}><summary>${T('or_man_h')}</summary><p class="note">${T('da_up_note')}</p><div class="grid2">
        ${dateRaw('nd-from', T('eff_from'), pre ? C.fmtDMY(pre.from || '') : '')}
        <label class="f"><span>${T('da_up_pct')}</span><input type="text" id="nd-pct" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(pre && pre.pct != null ? pre.pct : '')}"></label>
        <label class="f"><span>${T('gov_no')}</span><input type="text" id="nd-no" autocomplete="off" value="${esc(pre ? pre.no || '' : '')}"></label>
        ${dateRaw('nd-dt', T('ord_date'), pre ? C.fmtDMY(pre.date || '') : '')}</div>
      <label class="chk"><input type="checkbox" id="nd-reset"${pre && pre.reset ? ' checked' : ''}> ${T('da_reset')}</label><p class="note">${T('da_reset_h')}</p>
      <p class="note" id="nd-hint">${hint0}</p>
      <div class="filerow">${fileBtn('nd-file', '📎 ' + T('ord_pick'))}<span class="mut" id="nd-fn">${PEND.da ? esc(PEND.da.name) : T('ord_none')}</span></div><p class="note">${pickHint()}</p>
      <button class="btn pri" data-act="daord">${T('save')}</button></details>`;
    return man + card(T('da_list_h'), `<div class="entry"><div><b>${T('da_list_base')}</b></div><span class="amt">${R.daBase}%</span></div>${rows}
        <p class="note">${T('da_arr_note')}</p><div class="btnrow"><button class="btn small" data-act="rgo" data-v="arrears">${T('r_arrears')} ›</button><button class="btn small ghost" data-act="rgo" data-v="dahra">${T('da_list_edit')} ›</button></div>`);
  }
  /* the plan of a DA order from the boxes; a typed 0 without the "new pay scale" tick is a total that is too low, not a missing one */
  function daPlanOf(from, raw, rs) {
    const pl = C.daOrderPlan(S.rules, from, pctIn(raw), rs);
    if (pl.err === 'pct' && !rs && raw !== '') { const R = C.mergeRules(S.rules), c = C.rateOn(C.daTable(R), from); return { err: 'low', cur: c == null ? C.num(R.daBase) : c }; }
    return pl;
  }
  function daHintText(from, raw, rs) {
    if (!from || raw === '') return T('da_up_hint0');
    const pl = daPlanOf(from, raw, rs), tot = pctIn(raw);
    return pl.err ? daErr(pl) : rs ? T('da_up_hint_r').replace('{c}', pl.cur).replace('{t}', tot) : T('da_up_hint').replace('{c}', pl.cur).replace('{i}', pl.inc);
  }
  function daHint() {
    const el = $('#nd-hint'); if (!el) return;
    el.textContent = daHintText(C.parseDMY($('#nd-from').value), String($('#nd-pct').value || '').trim(), !!($('#nd-reset') && $('#nd-reset').checked));
  }
  /* one DA order into the app: its row in the DA table and its entry in the list of orders (the PDF already attached, or null) */
  function daAddRow(o) {
    const oid = Store.uid(), tot = C.num(o.total), no = o.no || '';
    (S.orders || (S.orders = [])).push({ id: oid, title: 'ಡಿಎ ಆದೇಶ · DA order', no, date: o.date || o.from, area: 'da', note: (o.reset ? 'DA restarts at ' : 'DA ') + tot + '% w.e.f. ' + C.fmtDMY(o.from), file: o.file || null });
    const rows = S.rules.da || (S.rules.da = []);
    rows.push(o.reset ? { from: o.from, inc: o.plan.inc, order: no, oid, reset: true } : { from: o.from, inc: o.plan.inc, order: no, oid });
    rows.sort((a, b) => (a.from || '') < (b.from || '') ? -1 : 1);
    Store.touch('profile'); Store.save();
    return { oid };
  }
  async function daOrderSave() {
    const rs = !!($('#nd-reset') && $('#nd-reset').checked), raw = String($('#nd-pct').value || '').trim();
    const from = C.parseDMY($('#nd-from').value), tot = pctIn(raw), pl = daPlanOf(from, raw, rs);
    if (pl.err) return toast(daErr(pl));
    if (rs && raw === '') return toast(T('da_err_pct'));
    let file = null, nofile = false;
    try { file = await attachFile(PEND.da); } catch (e) { return toast(e && e.message && /25 MB/.test(e.message) ? e.message : T('ord_fail')); }
    if (file && file.none) { file = null; nofile = true; }
    const no = $('#nd-no').value.trim(), dt = C.parseDMY($('#nd-dt').value) || '';
    daAddRow({ from, plan: pl, total: tot, reset: rs, no, date: dt, file });
    PEND.da = null; UI.or = null;
    toast(nofile ? T('ord_nofile') : T('da_saved').replace('{p}', tot).replace('{d}', C.fmtDMY(from)));
    render(true);
  }

  /* ================= ORDER READING: the order is uploaded, the app reads it, adds it when it is clear and shows the next step ================= */
  const OR = { busy: false };
  const orPct = v => v == null || v === '' ? '?' : String(v);
  const orSrc = t => t ? `<p class="note orsrc">${T('or_src')} “${esc(String(t).slice(0, 240))}”</p>` : '';
  const orHead = o => o.head && (o.head.no || o.head.date) ? `<p class="mut">${T('or_ord')}: ${esc(o.head.no || '–')}${o.head.date ? ' · ' + C.fmtDMY(o.head.date) : ''}</p>` : '';
  const orSort = (a, b) => (a || '9') < (b || '9') ? -1 : (a || '9') > (b || '9') ? 1 : 0;
  function orderCard() {
    return card(T('or_h'), `<p class="note">${T('or_note')}</p><div class="filerow">${fileBtn('or-file', T('or_pick'))}</div>
      <p class="note" id="or-prog" aria-live="polite"></p><div id="or-res">${orderResult(UI.ss || 'att')}</div><p class="note">${T('or_foot')}</p>`);
  }
  function orderResult(tab) {
    const o = UI.or; if (!o) return '';
    if (o.err) return `<div class="banner warn"><div>${T(o.err === 'nolib' ? 'or_nolib' : 'or_unread')}</div></div>`;
    if (o.kind === 'none') return `<div class="banner warn"><div>${T('or_none')}</div></div>`;
    if (o.kind === 'other') return `<div class="banner gold"><div>${T('or_other')}</div></div>` + (o.skipped || []).slice(0, 2).map(x => orSrc(x.text)).join('');
    if (o.kind !== tab) return '';
    return orHead(o) + (o.nofile ? `<p class="note">${T('ord_nofile')}</p>` : '') + (o.kind === 'da' ? orDaResult(o) : orFitResult(o));
  }
  /* DA: how sure is the app about one line of the order? apply = clear; confirm = show what was read and ask */
  function orJudge(it) {
    if (!it.from) return { st: 'confirm', why: 'date' };
    if (it.total == null || !(C.num(it.total) >= 0)) return { st: 'confirm', why: 'weak' };
    const pl = C.daOrderPlan(S.rules, it.from, it.total, false);
    if (pl.err === 'dup') return { st: 'dup' };
    if (pl.err === 'low' || pl.err === 'pct') { const r = C.daOrderPlan(S.rules, it.from, it.total, true); if (!r.err) return { st: 'confirm', why: 'restart', plan: r, reset: true, cur: r.cur }; }
    if (pl.err) return { st: pl.err === 'later' ? 'later' : 'bad', plan: pl };
    if (it.old == null) return { st: 'confirm', why: 'noold', plan: pl, cur: pl.cur };
    if (Math.abs(C.num(it.old) - pl.cur) > 0.001) return { st: 'confirm', why: 'mismatch', plan: pl, cur: pl.cur };
    if (it.low) return { st: 'confirm', why: 'weak', plan: pl, cur: pl.cur };
    return { st: 'apply', plan: pl, cur: pl.cur };
  }
  async function orderFile(o) {
    if (o.fileRec !== undefined) return o.fileRec;
    let f = null;
    try { f = await attachFile(o.file); } catch (e) { f = null; o.nofile = true; }
    if (f && f.none) { f = null; o.nofile = true; }
    o.fileRec = f; return f;
  }
  async function orderRun() {
    const o = UI.or; if (!o || o.kind !== 'da') return;
    let blocked = false;
    for (const it of o.items) {
      if (it.st === 'done' || it.st === 'dup' || it.st === 'undone') continue;
      if (blocked) { it.st = 'wait'; continue; }
      const j = orJudge(it);
      Object.assign(it, { why: j.why, plan: j.plan, cur: j.cur, restart: !!j.reset });
      if (j.st === 'dup') { it.st = 'dup'; continue; }
      if (j.st === 'apply' || (it.force && j.plan && j.st === 'confirm')) {
        const r = daAddRow({ from: it.from, plan: j.plan, total: it.total, reset: !!j.reset, no: o.head.no, date: o.head.date, file: await orderFile(o) });
        it.st = 'done'; it.oid = r.oid; it.reset = !!j.reset; refreshNow(); autoArrears(it); continue;
      }
      it.st = j.st; if (j.st === 'confirm') blocked = true;
    }
  }
  const orWhy = it => it.why === 'date' ? T('or_why_date') : it.why === 'noold' ? T('or_why_noold').replace('{c}', it.cur)
    : it.why === 'mismatch' ? T('or_why_mismatch').replace('{o}', it.old).replace('{c}', it.cur) : it.why === 'restart' ? T('or_why_restart').replace('{t}', it.total).replace('{c}', it.cur) : T('or_why_weak');
  function orNextDa(it, i) {
    if (it.reset) return `<p class="note">${T('or_rs_note')}</p>`;
    const f = it.from.slice(0, 7), to = prevMonth(today.slice(0, 7)), hd = `<h3 class="rgrp">${T('or_next_h')}</h3>`;
    if (f > to) return hd + `<p class="note">${T('or_ar_none')}</p>`;
    const real = Object.keys(S.months || {}).filter(k => k >= f && k <= to && C.num(S.months[k] && (S.months[k].mode === 'gn' ? S.months[k].basic : S.months[k].e && S.months[k].e.basic)) > 0).length;
    if (!real) return hd + `<p class="note">${T('or_ar_noent')}</p>`;
    const r = C.daArrears(S.months, S.rules, { rowFrom: it.from, from: f, to, basic: lastBasic(), pf: S.profile.pf });
    if (!r.ok || !r.rows.length) return '';
    return hd + `<p>${T('or_ar_est').replace('{n}', n0(r.net)).replace('{m}', r.rows.length).replace('{a}', moLbl(f)).replace('{b}', moLbl(to))}</p>${r.rows.some(x => x.src === 'fallback') ? `<p class="note">${T('ar_est')}</p>` : ''}<p class="note">${T('or_ar_keep')}</p>
      <div class="btnrow"><button class="btn small pri" data-act="orar" data-v="${i}">${T('or_ar_btn')}</button></div>`;
  }
  function orDaResult(o) {
    let h = '';
    o.items.forEach((it, i) => {
      const d = C.fmtDMY(it.from || '') || '?', btn = (act, k, cls) => `<button class="btn small ${cls || 'ghost'}" data-act="${act}" data-v="${i}">${T(k)}</button>`;
      if (it.st === 'done') {
        const msg = it.reset ? T('or_done_rs').replace('{t}', it.total).replace('{d}', d) : T('or_done_da').replace('{o}', it.cur).replace('{t}', it.total).replace('{d}', d);
        h += `<div class="banner ok"><div><b>${msg}</b></div>${it.arr ? `<p>✓ DA arrears ತಾನಾಗಿ ${mName(it.arr.mk)} ${it.arr.mk.slice(0, 4)} ತಿಂಗಳಿಗೆ ಸೇರಿದೆ: net ₹${n0(it.arr.net)}. ಹಿಂದಿನ ತಿಂಗಳುಗಳ entries ಪರಿಶೀಲಿಸಿ.</p>` : orNextDa(it, i)}<div class="btnrow">${btn('orundo', 'or_undo')}${btn('orcorr', 'or_corr')}</div></div>`;
      } else if (it.st === 'undone') h += `<p class="note">${d}: ${T('or_undone')}</p>`;
      else if (it.st === 'dup') h += `<p class="note ok">✓ ${T('or_dup').replace('{d}', d)}</p>`;
      else if (it.st === 'wait') h += `<p class="note">${d}: ${T('or_wait')}</p>`;
      else {
        const why = it.st === 'confirm' ? orWhy(it) : daErr(it.plan || { err: 'date' });
        h += `<div class="banner warn"><div><b>${T('or_conf_h')}</b></div><p>${T('or_read_as').replace('{d}', d).replace('{o}', orPct(it.old)).replace('{t}', orPct(it.total))}</p><p class="note">${why}</p>${orSrc(it.text)}
          <div class="btnrow">${it.st === 'confirm' && it.plan ? btn('orapply', it.restart ? 'or_apply_rs' : 'or_apply', 'pri') : ''}${btn('orcorr', 'or_corr')}</div></div>`;
      }
    });
    if (o.skipped && o.skipped.length) h += `<p class="note">${T('or_skip').replace('{n}', o.skipped.length)}</p>`;
    return h;
  }
  /* pay fitment */
  function orFitJudge(f) {
    if (!(f.fit > 0) || f.da == null || !f.from) return { st: 'confirm', why: 'fitmiss' };
    if ((S.rules.fit || []).some(x => x && x.from === f.from && C.num(x.fit) === C.num(f.fit) && C.num(x.da) === C.num(f.da))) return { st: 'dup' };
    if (!C.fitBase(S.rules).length) return { st: 'confirm', why: 'nobase' };
    return { st: 'apply' };
  }
  async function orderRunFit() {
    const o = UI.or, f = o.fit, j = orFitJudge(f);
    o.why = j.why;
    if (j.st !== 'apply') { o.st = j.st; return; }
    const L = S.rules.fit || (S.rules.fit = []), last = L.filter(x => x && x.from).sort((a, b) => orSort(a.from, b.from)).pop();
    let on = f.onDa, guess = false;
    if (on == null) { on = last ? String(last.onDa || '0') : String(C.mergeRules(S.rules).payFixOn || '0'); guess = true; }
    const master = f.master && C.masterStages(f.master).length ? f.master : '', file = await orderFile(o), oid = Store.uid(), R = S.rules;
    const set = { from: f.from, no: o.head.no || '', date: o.head.date || '', da: f.da, fit: f.fit, onDa: on === '1' ? '1' : '0', master, step: '', file, oid, scales: C.fitBase(S.rules) };
    C.fitKeep(set);
    o.snap = { payFixDa: R.payFixDa, payFixFit: R.payFixFit, payFixOn: R.payFixOn, payMaster: R.payMaster, payFixOrder: R.payFixOrder };
    (S.orders || (S.orders = [])).push({ id: oid, title: 'ವೇತನ Fitment ಆದೇಶ · Pay fitment order', no: set.no, date: set.date || set.from, area: 'pay', note: 'DA ' + set.da + '% + fitment ' + set.fit + '%', file });
    L.push(set); L.sort((a, b) => orSort(a.from, b.from));
    UI.fs = L.indexOf(set); UI.fxb = '';
    fitUse(set);
    Object.assign(o, { st: 'done', set, oid, guess });
  }
  function orFitResult(o) {
    const f = o.fit, d = C.fmtDMY(f.from || '') || '?', btn = (act, k, cls) => `<button class="btn small ${cls || 'ghost'}" data-act="${act}" data-v="0">${T(k)}</button>`;
    if (o.st === 'undone') return `<p class="note">${T('or_undone')}</p>`;
    if (o.st === 'dup') return `<p class="note ok">✓ ${T('or_fit_dup').replace('{d}', d)}</p>`;
    if (o.st === 'done') {
      const set = o.set, st = fxStart(set);
      return `<div class="banner ok"><div><b>${T('or_fit_done').replace('{da}', set.da).replace('{f}', set.fit).replace('{d}', d)}</b></div>
        ${o.guess ? `<p class="note">${T('or_fit_guess').replace('{m}', T(set.onDa === '1' ? 'cs_pr_on1' : 'cs_pr_on0'))}</p>` : ''}
        <h3 class="rgrp">${T('or_next_h')}</h3>${st.v > 0 ? `<p class="note">${st.note}</p>` : ''}${fxResult(set, st.v)}<p class="note">${T('or_fit_pre')}</p>
        <div class="btnrow"><button class="btn small pri" data-act="orpr">${T('or_fit_btn')}</button>${btn('orundo', 'or_undo')}${btn('orcorr', 'or_corr')}</div></div>`;
    }
    return `<div class="banner warn"><div><b>${T('or_conf_h')}</b></div><p>${T('or_fit_read').replace('{da}', orPct(f.da)).replace('{f}', f.fit > 0 ? f.fit : '?').replace('{d}', d)}</p>
      <p class="note">${T(o.why === 'nobase' ? 'fit_err_none' : 'or_fit_why')}</p>${orSrc(f.text)}<div class="btnrow">${btn('orcorr', 'or_corr')}</div></div>`;
  }
  async function orderPicked(file) {
    if (!file || OR.busy) return;
    OR.busy = true; UI.or = null;
    const say = t => { const e = $('#or-prog'); if (e) e.textContent = t; }, rs = $('#or-res'); if (rs) rs.innerHTML = '';
    say(T('or_reading'));
    let rd;
    try {
      if (!window.OrderRead) throw new Error('nolib');
      rd = await OrderRead.readFile(file, { want: ['da', 'fit'], progress: p => {
        if (p.stage === 'page') say(T('or_pg').replace('{n}', p.page).replace('{N}', p.of));
        else if (p.stage === 'ocr-start') say(T('or_ocr'));
        else if (p.stage === 'ocr') say(T('or_ocr') + ' ' + Math.round((p.frac || 0) * 100) + '%');
      } });
    } catch (e) { OR.busy = false; UI.or = { err: e && e.message === 'nolib' ? 'nolib' : 'unread', file }; return render(true); }
    const P = OrderRead.parse(rd.text), o = { file, ocr: !!rd.ocr };
    UI.or = o;
    try {
      if (P.fit.ok || (P.fit.fit > 0 && !P.da.ok)) { o.kind = 'fit'; o.fit = P.fit; o.head = { no: P.fit.no || '', date: P.fit.date || '' }; UI.ss = 'fit'; await orderRunFit(); }
      else if (P.da.ok) { o.kind = 'da'; o.head = { no: P.da.no || '', date: P.da.date || '' }; o.skipped = P.da.skipped || []; o.items = P.da.items.map(x => Object.assign({}, x, { st: '' })).sort((a, b) => orSort(a.from, b.from)); UI.ss = 'da'; await orderRun(); }
      else if (P.da.skipped && P.da.skipped.length) { o.kind = 'other'; o.skipped = P.da.skipped; }
      else o.kind = 'none';
    } catch (e) { UI.or = { err: 'unread', file }; }
    OR.busy = false; render(true);
  }
  function orderUndo(i) {
    const o = UI.or; if (!o) return;
    const freeFile = fl => { if (fl && fl.local && !(S.orders || []).some(z => z.file && z.file.id === fl.id)) FILES.del(fl.id).catch(() => { }); };
    if (o.kind === 'da') {
      const it = o.items[i]; if (!it || it.st !== 'done') return;
      S.rules.da = (S.rules.da || []).filter(r => !(r && r.oid === it.oid));
      dropArrears(it.oid); delete it.arr; refreshNow();
      const z = (S.orders || []).find(x => x.id === it.oid); S.orders = (S.orders || []).filter(x => x.id !== it.oid); if (z) freeFile(z.file);
      it.st = 'undone';
    } else if (o.kind === 'fit' && o.st === 'done') {
      const L = S.rules.fit || [], k = L.indexOf(o.set); if (k >= 0) L.splice(k, 1);
      Object.keys(o.snap).forEach(key => { if (o.snap[key] === undefined) delete S.rules[key]; else S.rules[key] = o.snap[key]; });
      const z = (S.orders || []).find(x => x.id === o.oid); S.orders = (S.orders || []).filter(x => x.id !== o.oid); if (z) freeFile(z.file);
      UI.fs = null; UI.fxb = ''; o.st = 'undone';
    } else return;
    Store.touch('profile'); Store.save();
  }
  /* "Wrong? Correct": what was added is taken back and the typed form opens, filled with what was read */
  function orderCorrect(i) {
    const o = UI.or; if (!o) return;
    if (o.kind === 'da') { const it = o.items[i]; if (!it) return; orderUndo(i); o.pre = { from: it.from || '', pct: it.total, no: o.head.no, date: o.head.date, reset: !!(it.reset || it.restart) }; }
    else { const f = o.fit; orderUndo(0); o.pre = { from: f.from || '', no: o.head.no, date: o.head.date, da: f.da, fit: f.fit, on: f.onDa, master: f.master || '' }; }
    o.open = true; render(true);
    const m = $('#or-man'); if (m && m.scrollIntoView) m.scrollIntoView({ block: 'start' });
  }

  /* ---- pay fitment ---- */
  function fitIdx() { const L = S.rules.fit || []; if (UI.fs == null || UI.fs < 0 || UI.fs >= L.length) UI.fs = Math.max(0, L.length - 1); return UI.fs; }
  const fitInUse = set => { const R = C.mergeRules(S.rules); return C.num(R.payFixDa) === C.num(set.da) && C.num(R.payFixFit) === C.num(set.fit) && String(R.payFixOn || '0') === String(set.onDa || '0') && (!set.master || set.master === R.payMaster); };
  function fitUse(set) {
    const R = S.rules;
    R.payFixDa = C.num(set.da); R.payFixFit = C.num(set.fit); R.payFixOn = String(set.onDa) === '1' ? '1' : '0';
    if (set.master) R.payMaster = set.master;
    R.payFixOrder = [set.no ? 'G.O. ' + set.no + (set.date ? ' dt ' + C.fmtDMY(set.date) : '') : '', 'DA ' + set.da + '% merged + fitment ' + set.fit + '% of ' + (R.payFixOn === '1' ? 'basic + merged DA' : 'basic')].filter(Boolean).join(': ');
    Store.touch('profile'); Store.save();
  }
  const ckHtml = r => r.okLo === false || r.okHi === false ? '<i class="ck bad" id="CK">≠</i>' : r.okLo === true && r.okHi === true ? '<i class="ck ok" id="CK">✓</i>' : '<i class="ck" id="CK">–</i>';
  function ckSet(el, r) { const bad = r.okLo === false || r.okHi === false, ok = r.okLo === true && r.okHi === true; el.className = 'ck' + (bad ? ' bad' : ok ? ' ok' : ''); el.textContent = bad ? '≠' : ok ? '✓' : '–'; }
  function fxStart(set) {
    const prev = C.addMonthsKey((set.from || '2000-01-01').slice(0, 7), -1), b = C.basicOn(S.service, prev);
    if (b > 0) return { v: b, note: T('fit_ex_from').replace('{m}', mName(prev) + ' ' + prev.slice(0, 4)) };
    const f = (set.scales || []).find(r => C.num(r.olo) > 0);
    return f ? { v: C.num(f.olo), note: T('fit_ex_first').replace('{n}', f.name) } : { v: '', note: '' };
  }
  function fxResult(set, b) {
    if (!(b > 0)) return `<p class="mut">${T('fit_ex_need')}</p>`;
    const r = C.fitCalc(set, b), nb = C.fitNew(set, b), rise = nb - b;
    return `<div class="arsum">${kv(T('cs_old'), inr(b))}${kv(T('cs_merged'), '+ ' + inr(r.merged))}${kv(T('cs_fit'), '+ ' + inr(r.fit))}${kv(T('cs_raw'), inr(r.raw))}${kv(T('cs_new'), inr(nb), 'big')}${kv(T('cs_rise'), `${inr(rise)} (${Math.round(rise / b * 1e4) / 100}%)`)}</div>`;
  }
  function fitFormulaBody(set) {
    const da = C.num(set.da), ft = C.num(set.fit), on = String(set.onDa) === '1', f = Math.round((on ? (1 + da / 100) * (1 + ft / 100) : 1 + da / 100 + ft / 100) * 1e4) / 1e4;
    const last = C.num(set.step) > 0 ? T('fit_f4s').replace('{s}', n0(C.num(set.step))) : C.masterStages(set.master).length ? T('fit_f4') : T('fit_f4r');
    const st = fxStart(set), b = UI.fxb !== '' && UI.fxb != null ? amtIn(UI.fxb) : st.v;
    const all = C.fitConvert(set).reduce((a, r) => a.concat([r.okLo, r.okHi]), []).filter(x => x !== null), good = all.filter(x => x).length, bad = all.length - good;
    const cmp = !all.length ? T('fit_ex_none') : T('fit_ex_ok').replace('{n}', (set.scales || []).length).replace('{a}', all.length).replace('{b}', good) + (bad ? ' ' + T('fit_ex_bad').replace('{n}', bad) : '');
    return `<ol class="fxf"><li>${T('fit_f1').replace('{da}', da)}</li><li>${T(on ? 'fit_f2b' : 'fit_f2a').replace('{fit}', ft)}</li><li>${T('fit_f3').replace('{f}', f)}</li><li>${last}</li></ol>
      <h3 class="rgrp">${T('fit_ex_h')}</h3>
      <label class="f wide"><span>${T('fit_ex_basic')}</span><input type="text" id="fx-basic" inputmode="decimal" autocomplete="off" value="${esc(b)}"></label>
      ${st.note && (UI.fxb === '' || UI.fxb == null) ? `<p class="note">${st.note}</p>` : ''}
      <div id="fxRes">${fxResult(set, b)}</div><p class="note" id="fxSum">${cmp}</p>`;
  }
  function setFit() {
    PEND.fit = null;
    const R = C.mergeRules(S.rules), L = S.rules.fit || [], k = fitIdx(), set = L[k];
    const wef = x => `${C.fmtDMY(x.from)} · DA ${x.da}% · ${T('cs_fit')} ${x.fit}% · ${String(x.onDa) === '1' ? T('cs_pr_on1') : T('cs_pr_on0')}`;
    const list = card(T('fit_h'), `<p class="note">${T('fit_note')}</p>` + L.map((x, i) => `<div class="entry"><div><b>${x.no ? esc(x.no) : '–'}</b> ${x.date ? pill(C.fmtDMY(x.date)) : ''} ${fitInUse(x) ? pill(T('fit_in_use'), 'ok') : ''}
        <div class="mut">${wef(x)}</div>${orderLink(x.file)}</div><button class="btn small${i === k ? ' pri' : ''}" data-act="fsel" data-v="${i}">${i === k ? T('fit_shown') : T('fit_sel')}</button></div>`).join(''));
    const dflt = (set && set.master) || R.payMaster, o = UI.or, pf = o && o.kind === 'fit' && o.pre || null;
    PEND.fit = pf ? o.file : null;
    const open = o && (o.open && o.kind === 'fit' || o.err || o.kind === 'none') ? ' open' : '';
    const add = `<details class="card add" id="or-man"${open}><summary>${T('or_man_h')}</summary><p class="note">${T('fit_add_note')}</p><div class="grid2">
        ${dateRaw('nf-from', T('fit_wef'), pf ? C.fmtDMY(pf.from || '') : '')}
        <label class="f"><span>${T('gov_no')}</span><input type="text" id="nf-no" autocomplete="off" value="${esc(pf ? pf.no || '' : '')}"></label>
        ${dateRaw('nf-dt', T('ord_date'), pf ? C.fmtDMY(pf.date || '') : '')}
        <label class="f"><span>${T('cs_pr_dam')}</span><input type="text" id="nf-da" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(pf && pf.da != null ? pf.da : '')}"></label>
        <label class="f"><span>${T('cs_pr_fit')}</span><input type="text" id="nf-fit" inputmode="decimal" autocomplete="off" placeholder="0" value="${esc(pf && pf.fit != null ? pf.fit : '')}"></label>
        <label class="f wide"><span>${T('cs_pr_on')}</span><select id="nf-on">${selOpts([['0', T('cs_pr_on0')], ['1', T('cs_pr_on1')]], pf && String(pf.on) === '1' ? '1' : '0')}</select></label>
        <label class="f wide"><span>${T('rr_pm')}</span><input type="text" id="nf-master" autocomplete="off" placeholder="${esc(String(dflt).slice(0, 40))}…" value="${esc(pf ? pf.master || '' : '')}"></label>
        <label class="f wide"><span>${T('fit_step')}</span><input type="text" id="nf-step" inputmode="decimal" autocomplete="off" placeholder="100"></label></div>
      <div class="filerow">${fileBtn('nf-file', '📎 ' + T('ord_pick'))}<span class="mut" id="nf-fn">${PEND.fit ? esc(PEND.fit.name) : T('ord_none')}</span></div><p class="note">${pickHint()}</p>
      <label class="chk"><input type="checkbox" id="nf-use" checked> ${T('fit_use')}</label>
      <button class="btn pri" data-act="fadd">${T('save')}</button></details>`;
    if (!set) return add + list;
    const pre = `R.fit.${k}.`;
    const edit = card((set.no ? esc(set.no) : T('fit_h')), `<div class="grid2">
        ${dateField(pre + 'from', T('fit_wef'))}${textField(pre + 'no', T('gov_no'))}${dateField(pre + 'date', T('ord_date'))}
        ${numField(pre + 'da', T('cs_pr_dam'))}${numField(pre + 'fit', T('cs_pr_fit'))}
        ${selField(pre + 'onDa', T('cs_pr_on'), [['0', T('cs_pr_on0')], ['1', T('cs_pr_on1')]], true)}
        ${textField(pre + 'master', T('rr_pm'), { wide: 1 })}${numField(pre + 'step', T('fit_step'), { wide: 1 })}</div>
      <div class="filerow">${fileBtn('fs-file', '📎 ' + T('fit_attach'))}${orderLink(set.file)}</div>
      <div class="btnrow"><button class="btn small" data-act="fuse">${T('fit_use_btn')}</button>${L.length > 1 ? `<button class="btn small danger" data-act="fdel">✕ ${T('delete')}</button>` : ''}</div>`);
    const formula = card(T('fit_f_h'), `<div id="fxBody">${fitFormulaBody(set)}</div>`);
    const rows = C.fitConvert(set);
    const table = card(T('fit_t_h'), `<p class="note">${T('fit_t_note')}</p>
      <div class="fsr fsh"><span>${T('fit_t_olo')}</span><span>${T('fit_t_ohi')}</span><span>${T('fit_t_nlo')}</span><span>${T('fit_t_nhi')}</span><span></span></div>`
      + rows.map((r, j) => `<div class="fsb"><div class="fsn"><input type="text" class="fsname" data-p="${pre}scales.${j}.name" data-t="t" value="${esc(r.name)}" autocomplete="off" aria-label="${T('fit_t_name')}"><button class="x" data-act="fsdel" data-v="${j}" aria-label="${T('delete')}">✕</button></div>
        <div class="fsr">${['olo', 'ohi', 'nlo', 'nhi'].map(f => `<input type="text" inputmode="decimal" data-p="${pre}scales.${j}.${f}" data-t="n" value="${esc(r[f])}" autocomplete="off">`).join('')}${ckHtml(r).replace('id="CK"', `id="ck-${j}"`)}</div></div>`).join('')
      + `<div class="btnrow"><button class="btn small" data-act="fsadd">${T('fit_row_add')}</button><button class="btn pri small" data-act="fskeep">${T('fit_keep')}</button></div>`);
    return add + list + edit + formula + table;
  }
  function fitLive() {
    const set = (S.rules.fit || [])[fitIdx()]; if (!set) return;
    const b = $('#fxBody'); if (b) b.innerHTML = fitFormulaBody(set);
    C.fitConvert(set).forEach((r, j) => { const el = $('#ck-' + j); if (el) ckSet(el, r); });
  }
  function fxLive(el) {
    const set = (S.rules.fit || [])[fitIdx()]; if (!set) return;
    UI.fxb = el.value; const r = $('#fxRes'); if (r) r.innerHTML = fxResult(set, amtIn(el.value));
  }
  async function fitAdd() {
    const from = C.parseDMY($('#nf-from').value), da = pctIn($('#nf-da').value), fit = pctIn($('#nf-fit').value), master = $('#nf-master').value.trim(), step = amtIn($('#nf-step').value) || '';
    if (!from) return toast(T('fit_err_date'));
    if (!(fit > 0)) return toast(T('fit_err_fit'));
    if (master && !C.masterStages(master).length) return toast(T('fit_err_master'));
    const scales = C.fitBase(S.rules); if (!scales.length) return toast(T('fit_err_none'));
    let file = null, nofile = false;
    try { file = await attachFile(PEND.fit); } catch (e) { return toast(e && e.message && /25 MB/.test(e.message) ? e.message : T('ord_fail')); }
    if (file && file.none) { file = null; nofile = true; }
    const no = $('#nf-no').value.trim(), date = C.parseDMY($('#nf-dt').value) || '', oid = Store.uid();
    const set = { from, no, date, da, fit, onDa: $('#nf-on').value === '1' ? '1' : '0', master, step, file, oid, scales };
    const n = C.fitKeep(set);
    (S.orders || (S.orders = [])).push({ id: oid, title: 'ವೇತನ Fitment ಆದೇಶ · Pay fitment order', no, date: date || from, area: 'pay', note: 'DA ' + da + '% + fitment ' + fit + '%', file });
    const L = S.rules.fit || (S.rules.fit = []); L.push(set); L.sort((a, b) => (a.from || '') < (b.from || '') ? -1 : 1);
    UI.fs = L.indexOf(set); UI.fxb = '';
    if ($('#nf-use').checked) fitUse(set);
    Store.touch('profile'); Store.save(); PEND.fit = null; UI.or = null;
    toast(nofile ? T('ord_nofile') : T('fit_saved').replace('{n}', n)); render(true);
  }
  async function fitAttach(el) {
    const set = (S.rules.fit || [])[fitIdx()], f = el.files && el.files[0]; if (!set || !f) return;
    let file; try { file = await attachFile(f); } catch (e) { return toast(e && e.message && /25 MB/.test(e.message) ? e.message : T('ord_fail')); }
    if (!file || file.none) return toast(T('ord_nofile'));
    set.file = file;
    const o = set.oid ? (S.orders || []).find(z => z.id === set.oid) : null; if (o) o.file = file;
    Store.touch('profile'); Store.save(); toast(T('fit_attached')); render(true);
  }
  function fitKeepAsk() {
    const set = (S.rules.fit || [])[fitIdx()]; if (!set) return;
    const run = () => { const n = C.fitKeep(set); Store.touch('profile'); Store.save(); toast(T('fit_kept').replace('{n}', n)); render(true); };
    C.fitConvert(set).some(r => r.okLo === false || r.okHi === false) ? ask(T('fit_keep_q'), run) : run();
  }

  function attSettings() {
    const g = geoOf(), f = S.profile.face, R = C.mergeRules(S.rules);
    const loc = g ? `${(+g.lat).toFixed(5)}, ${(+g.lng).toFixed(5)}${g.acc ? ' · ±' + g.acc + ' m' : ''}${g.at ? ' · ' + C.fmtDMY(g.at) : ''}` : T('geo_none');
    return card(T('att_set'), `<label class="chk"><input type="checkbox" data-p="P.geo.on" data-t="b"${geoOn() ? ' checked' : ''}> ${T('geo_only')}</label>
      <div class="ln"><span>${T('geo_office')}</span><b>${g && g.name ? esc(g.name) + '<br>' : ''}${loc}</b></div>
      <button class="btn block" data-act="geoset">${T('geo_set_here')}</button>
      ${GEO_PRESETS.map((g, i) => `<button class="btn block" data-act="geopre" data-v="${i}">${T('geo_preset')}: ${esc(g.name)}</button>`).join('')}
      <div class="grid2">${numField('P.geo.lat', T('geo_lat'), { ph: '13.34635' })}${numField('P.geo.lng', T('geo_lng'), { ph: '77.10267' })}</div>
      <div class="grid2">${numField('P.geo.r', T('geo_radius'), { ph: '150' })}${dateField('R.attFrom', T('r_attfrom'))}</div>
      <p class="note">${T('att_from_note')}</p>
      <p class="note">${T('geo_note')}</p>
      <h3>${T('fpr_h')}</h3>
      <div class="ln"><span>${T('face_state')}</span><b>${S.profile.fp && S.profile.fp.id ? T('fp_yes').replace('{d}', C.fmtDMY(S.profile.fp.at)) : T('fp_no')}</b></div>
      <div class="actions"><button class="btn block" data-act="fpenrol">${T(S.profile.fp && S.profile.fp.id ? 'fp_redo' : 'fp_do')}</button>${S.profile.fp && S.profile.fp.id ? `<button class="btn block danger" data-act="fpdel">${T('fp_del')}</button>` : ''}</div>
      <p class="note">${T('fp_note')}</p>
      <h3>${T('face_h')}</h3>
      <div class="ln"><span>${T('face_state')}</span><b>${f && f.d ? T('face_yes').replace('{d}', C.fmtDMY(f.at)) : T('face_no')}</b></div>
      <div class="actions"><button class="btn block" data-act="faceenrol">${T(f && f.d ? 'face_redo' : 'face_do')}</button>${f && f.d ? `<button class="btn block danger" data-act="facedel">${T('face_del')}</button>` : ''}</div>
      <p class="note">${T('face_note')}</p>
      <h3>${T('lunch_h')}</h3>
      <div class="grid2"><label class="f"><span>${T('lunch_from')}</span><input type="time" data-p="R.lunchFrom" data-t="t" value="${esc(R.lunchFrom)}"></label>
      <label class="f"><span>${T('lunch_to')}</span><input type="time" data-p="R.lunchTo" data-t="t" value="${esc(R.lunchTo)}"></label></div>
      <p class="note">${T('lunch_note')}</p>`);
  }
  const wkLabel = w => { const a = +w.from.slice(8), b = +w.to.slice(8), mk = w.from.slice(0, 7); return `${C.pad(a)}${a === b ? '' : '–' + C.pad(b)} ${mName(mk, true)}`; };
  function viewAtt() {
    const mk = UI.am || today.slice(0, 7), y = +mk.slice(0, 4), mo = +mk.slice(5, 7);
    const M = C.attMonth(y, mo, S.att, S.leaves, S.rules, S.holidays, today);
    const R0 = C.mergeRules(S.rules);
    let h = `<button type="button" class="back" data-act="go" data-v="home">‹ ${T('nav_home')}</button><h2 class="pgt">${BI('att_title', '·')}</h2>`;
    const ord = ordersNote(); if (ord) h += card('', ord);
    // month
    const s = M.sum, wd = WD[S.lang === 'en' ? 'en' : 'kn'];
    let cal = wd.map(x => `<span class="wd">${x}</span>`).join('') + '<span></span>'.repeat(M.dow1);
    M.days.forEach(d => {
      const mark = d.st === 'O' && d.vac && !d.off ? (S.lang === 'en' ? 'V' : 'ವೇ') : ({ P: d.fi ? '✓' : '•', L: S.lang === 'en' ? 'L' : 'ರ', H: '½', A: '✗', O: '' }[d.st] || '');
      cal += `<button type="button" class="ad st${d.st}${d.st === 'O' && d.vac && !d.off ? ' vc' : ''} ${d.iso === today ? 'today' : ''} ${UI.ad === d.iso ? 'sel' : ''} ${d.miss ? 'miss' : ''}" data-act="atday" data-v="${d.iso}"${d.iso > today ? ' disabled' : ''} aria-label="${C.fmtDMY(d.iso)}"><b>${d.d}</b><i>${mark}${d.miss ? '!' : ''}</i></button>`;
    });
    const chips = [[T('att_p'), s.P], [T('att_l'), s.L], [T('att_a'), s.A], [T('att_o'), s.O]].map(([l, n]) => `<span class="bchip">${l}: ${n}</span>`);
    if (s.mins) chips.push(`<span class="bchip">${T('att_tot')}: ${hmTxt(s.mins)}</span>`);
    if (s.avg) chips.push(`<span class="bchip">${T('att_avg')}: ${hmTxt(s.avg)}</span>`);
    if (s.noOut) chips.push(`<span class="bchip warn">${T('att_noout')}: ${s.noOut}</span>`);
    h += card(T('att_month'), `<div class="yearnav slim"><button class="btn small" data-act="am" data-v="-1">‹</button><b>${mFull(mk)}</b><button class="btn small" data-act="am" data-v="1">›</button></div>
      <div class="bchips">${chips.join('')}</div>
      <div class="atcal">${cal}</div><p class="note small">${T('att_legend')}</p>
      <p class="note small">${T('rep_lunch').replace('{a}', esc(R0.lunchFrom || '')).replace('{b}', esc(R0.lunchTo || ''))}</p>
      <button class="btn block" data-act="attrep">${T('att_to_rep')}</button>`);
    if (s.mins) h += card(T('att_weeks'), `${M.weeks.map(w => `<div class="ln"><span>${wkLabel(w)} · ${w.worked} ${T('att_days_s')}</span><b>${w.mins > 0 ? hmTxt(w.mins) : '–'}</b></div>`).join('')}
      <div class="ln tot"><span>${T('att_tot')} · ${s.worked} ${T('att_days_s')}</span><b>${hmTxt(s.mins)}</b></div>
      <p class="note small">${T('att_wk_note')}</p>`);
    // one day
    const sel = M.days.find(d => d.iso === UI.ad);
    if (sel) {
      const r = C.attGet(S.att, sel.iso) || {};
      const st = { P: T('att_p'), L: T('att_l'), H: T('att_l') + ' ½', A: T('att_a'), O: T('att_o'), '': '–' }[sel.st];
      const far = [r.di ? `${T('att_in')}: ${r.di} m` : '', r.do ? `${T('att_out')}: ${r.do} m` : ''].filter(Boolean).join(' · ');
      h += card(`${C.fmtDMY(sel.iso)} · ${wd[sel.dow]}`, `<p class="note">${st}${sel.vac && !sel.off ? ' · ' + T('cc_vac_s') + ': ' + esc(sel.vac) : ''}${sel.lt ? ' · ' + esc(lname(sel.lt)) : ''}${sel.mins ? ` · ${T('att_hours')}: ${hmTxt(sel.mins)}` : ''}</p>
        ${far ? `<p class="note small">${T('att_dist')}: ${far}</p>` : ''}
        ${r.ni || r.no ? `<p class="note small">${[r.ni ? T('att_in') : '', r.no ? T('att_out') : ''].filter(Boolean).join(' · ')}: ${T('att_noloc_mark')}</p>` : ''}
        <div class="atrow2"><label class="f"><span>${T('att_in')}</span><input type="time" id="at-i" value="${esc(r.i || '')}"></label>
        <label class="f"><span>${T('att_out')}</span><input type="time" id="at-o" value="${esc(r.o || '')}"></label></div>
        <div class="actions"><button class="btn pri" data-act="atsave" data-v="${sel.iso}">${T('save')}</button>${r.i || r.o ? `<button class="btn danger" data-act="atclear" data-v="${sel.iso}">${T('att_clear')}</button>` : ''}</div>
        ${sel.off || sel.wk || sel.vac ? `<p class="note small">${sel.wk ? `${T('att_wd_is')} ${esc(sel.wn)}` : T('att_wd_q')}</p><button class="btn small block" data-act="wdtog" data-v="${sel.iso}">${T(sel.wk ? 'att_wd_rm' : 'att_wd_mk')}</button>` : ''}`);
    }
    return h;
  }
  /* true (with a message) when the log has not begun on that day */
  function attGate(iso) {
    if (!C.attBefore(S.rules, iso)) return false;
    toast(T('att_not_yet').replace('{d}', C.fmtDMY(C.mergeRules(S.rules).attFrom)));
    return true;
  }
  function markNow(kind, how, d, nl) {
    const t = nowHM(); UI.atErr = null;
    const f = how === 2 ? 2 : how ? 1 : 0;
    const p = kind === 'in' ? { i: t, fi: f, di: d || 0, ni: nl ? 1 : 0 } : { o: t, fo: f, do: d || 0, no: nl ? 1 : 0 };
    attSet(today, p);
    toast(`${T(kind === 'in' ? 'att_in' : 'att_out')} ${t}`);
    render(true);
  }
  /* Attendance is marked only inside the office circle (when that is switched on): first where the phone is, then the face or the plain button */
  async function attStart(kind, byFace, skipLoc) {
    if (attGate(today)) return;
    UI.atErr = null;
    let d = 0, nl = false;
    if (geoOn()) {
      const g = geoOf();
      if (!g) { UI.atErr = { r: 'nooffice' }; return render(true); }
      if (skipLoc) nl = true;
      else {
        toast(T('geo_checking'));
        const p = await Geo.here();
        if (!p.ok) { UI.atErr = { r: p.reason, kind, how: byFace === 'fp' ? 'fp' : byFace ? 'face' : 'man' }; return render(true); }
        d = Math.max(1, Math.round(C.distM(p.lat, p.lng, +g.lat, +g.lng)));
        const rad = C.num(g.r) || 150;
        if (!C.inPremises(d, p.acc, rad)) { UI.atErr = { r: 'faraway', d, rad }; return render(true); }
      }
    }
    return byFace === 'fp' ? fpMark(kind, d, nl) : byFace ? faceMark(kind, d, nl) : markNow(kind, false, d, nl);
  }
  /* the phone's fingerprint (or screen lock): the first time it is registered here, every later time it has to be passed */
  async function fpMark(kind, d, nl) {
    UI.atErr = null;
    const f = S.profile.fp, have = !!(f && f.id);
    toast(T(have ? 'fp_verify' : 'fp_wait'));
    const r = have ? await Auth.verify(f.id) : await Auth.enrol();
    if (!r.ok) { UI.atErr = { r: r.reason, n: r.n }; return render(true); }
    if (!have) { S.profile.fp = { v: 1, at: today, id: r.id }; Store.touch('profile'); Store.save(); toast(T('fp_enrolled')); }
    if (!kind) return render(true);
    return markNow(kind, 2, d, nl);
  }
  /* places that are known and checked: one tap sets the office circle to them (the figures are the ones in the circle of the owner's own copy) */
  const GEO_PRESETS = [{ name: 'Tumkur District Court Complex, Tumkur', lat: 13.34635, lng: 77.10267, r: 300 }];
  function geoPreset(i) {
    const g = GEO_PRESETS[+i]; if (!g) return;
    S.profile.geo = Object.assign({ on: true }, S.profile.geo, { name: g.name, lat: g.lat, lng: g.lng, r: g.r, at: today }); delete S.profile.geo.acc;
    Store.touch('profile'); Store.save(); toast(T('geo_preset_done').replace('{n}', g.name)); render(true);
  }
  async function geoSet() {
    UI.atErr = null;
    toast(T('geo_checking'));
    const p = await Geo.here();
    if (!p.ok) { UI.atErr = { r: p.reason }; return render(true); }
    S.profile.geo = Object.assign({ r: 150, on: true }, S.profile.geo, { name: '', lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6), acc: Math.round(p.acc), at: today });
    Store.touch('profile'); Store.save();
    toast(T('geo_saved').replace('{a}', Math.round(p.acc))); render(true);
  }
  function camOverlay(enrol) {
    const old = $('#camov'); if (old) old.remove();
    const ov = document.createElement('div'); ov.id = 'camov'; ov.className = 'camov';
    ov.innerHTML = `<div class="camin" role="dialog" aria-modal="true"><h3 id="cam-t">${T(enrol ? 'cam_enrol_title' : 'cam_title')}</h3>${enrol ? `<p class="note">${T('cam_enrol_help')}</p>` : ''}<div class="camvw"><video id="cam-v" autoplay muted playsinline></video><div class="camoval"></div></div><p id="cam-s" class="cams"></p><p id="cam-d" class="camd" aria-hidden="true"></p><button class="btn" id="cam-x" type="button">${T('cancel')}</button></div>`;
    document.body.appendChild(ov);
    $('#cam-x').onclick = () => { if (window.Face) Face.stop(); };
    return ov;
  }
  /* The first time the face is registered (a few pictures turned into numbers, no photo kept); every later time it has to match.
     kind is 'in' | 'out', or '' to only register the face (from the settings). */
  async function faceMark(kind, d, nl) {
    UI.atErr = null;
    if (!(window.Face && Face.available())) { UI.atErr = { r: 'nocamera' }; return render(true); }
    const f = S.profile.face, have = !!(f && f.d && f.d.length >= 128 * 3), enrol = !have || !kind;
    const ov = camOverlay(enrol), say = (c, x) => { const s = $('#cam-s'); if (s) { s.textContent = T('cam_' + c) + (x ? ' ' + x : ''); s.dataset.c = c; } const v = $('.camoval'); if (v) v.dataset.c = c; };
    /* what the camera sees, every frame: face size, head turn, eye opening — so that the person can see for themselves what to change */
    const meter = m => { const d = $('#cam-d'); if (d) d.textContent = `${T('cam_m_face')} ${Math.round((m.w || 0) * 100)}%` + (m.dy != null ? ` · ${T('cam_m_turn')} ${m.dy.toFixed(2)}` : '') + (m.eye != null ? ` · ${T('cam_m_eye')} ${Math.round(m.eye * 100)}%` : ''); };
    const r = await Face.scan($('#cam-v'), say, Object.assign(enrol ? { mode: 'enrol' } : { mode: 'verify', tpl: f.d }, { meter }, window.__faceOpts));
    if (r.ok) { say('ok'); await sleep(450); }
    ov.remove();
    if (!r.ok) { if (r.reason !== 'cancel') { UI.atErr = { r: r.reason }; render(true); } return; }
    if (enrol) {
      S.profile.face = { v: 1, at: today, n: r.desc.length / 128, d: r.desc };
      Store.touch('profile'); Store.save(); toast(T('face_enrolled'));
      if (!kind) return render(true);
    }
    return markNow(kind, true, d, nl);
  }

  /* ---- attendance report: one month, day by day: in, out, hours worked (the lunch break is taken off) ---- */
  function attRepHtml(k) {
    const y = +k.slice(0, 4), mo = +k.slice(5, 7), p = S.profile, R = C.mergeRules(S.rules);
    const M = C.attMonth(y, mo, S.att, S.leaves, S.rules, S.holidays, today), s = M.sum, wd = WD[S.lang === 'en' ? 'en' : 'kn'];
    const hol = iso => { const x = (S.holidays || []).find(q => q && q.d === iso); return x && x.n ? esc(x.n) : ''; };
    const rem = d => {
      const wk = d.wk ? esc(d.wn || T('att_wd_s')) : '';
      if (d.st === 'P') return [d.half ? `${T('att_l')} ½ · ${esc(lname(d.lt))}` : '', d.miss ? T('att_noout') : '', wk].filter(Boolean).join(' · ') || T('att_p');
      if (d.st === 'L') return `${T('att_l')} · ${esc(lname(d.lt))}`;
      if (d.st === 'H') return `${T('att_l')} ½ · ${esc(lname(d.lt))}`;
      if (d.st === 'A') return [T('att_a'), wk].filter(Boolean).join(' · ');
      if (d.st === 'O') return hol(d.iso) || (d.off || !d.vac ? (d.dow === 0 ? T('att_sun') : T('att_o')) : `${T('cc_vac_s')} · ${esc(d.vac)}`);
      return '';
    };
    const tk = (t, f) => t ? esc(t) + (f ? ' ✓' : '') : '';
    const rows = M.days.map(d => `<tr class="st${d.st}"><td>${C.pad(d.d)}-${C.pad(mo)}</td><td>${wd[d.dow]}</td><td>${tk(d.i, d.fi)}</td><td>${tk(d.o, d.fo)}</td><td class="r">${d.mins ? hmTxt(d.mins) : ''}</td><td>${rem(d)}</td></tr>`).join('');
    const info = `<table class="info"><tbody>
      <tr><th>${FL('ts_name')}</th><td>${esc(p.name) || '—'}</td><th>${FL('ts_desig')}</th><td>${esc(p.desig) || '—'}</td></tr>
      <tr><th>${FL('ts_office')}</th><td>${esc(p.office) || '—'}</td><th>${FL('cs_h_kgid')}</th><td>${esc(p.kgid) || '—'}</td></tr></tbody></table>`;
    const sumRow = (l, v) => `<div class="ln"><span>${l}</span><b>${v}</b></div>`;
    return `<div class="cts attrep"><h3>${FL('rep_t')}</h3><div class="csub">${mFull(k)}</div>
      ${info}
      <table class="attgrid"><thead><tr><th>${T('rep_date')}</th><th>${T('rep_day')}</th><th>${T('att_in')}</th><th>${T('att_out')}</th><th class="r">${T('rep_work')}</th><th>${T('rep_rem')}</th></tr></thead><tbody>${rows}</tbody>
      <tfoot><tr class="tt"><td colspan="4">${T('rep_tot')}</td><td class="r">${hmTxt(s.mins)}</td><td></td></tr></tfoot></table>
      <div class="attsum">${sumRow(T('rep_ins'), s.ins)}${sumRow(T('rep_outs'), s.outs)}${sumRow(T('rep_days'), s.worked)}${sumRow(T('att_p'), s.P)}${sumRow(T('att_l'), s.L)}${sumRow(T('att_a'), s.A)}${sumRow(T('att_avg'), s.avg ? hmTxt(s.avg) : '–')}</div>
      <div class="csub">${T('att_weeks')}</div>
      <div class="attsum">${M.weeks.map(w => sumRow(wkLabel(w), w.mins > 0 ? hmTxt(w.mins) : '–')).join('')}${sumRow(T('rep_tot'), hmTxt(s.mins))}</div>
      <p class="fnote">${T('rep_lunch').replace('{a}', esc(R.lunchFrom || '')).replace('{b}', esc(R.lunchTo || ''))}</p>
      <div class="cpg">${esc(T('app'))} · ${BI('ts_pageno')} 1 / 1</div></div>`;
  }
  function attRepView() {
    return `<div class="formbar"><button class="btn pri" id="attpdf" data-act="attpdf">${PRINT_ICO} ${T('att_pdf')}</button><button class="btn" data-act="attxl">${T('export_xlsx')}</button></div>
      <section class="card ctscard">${attRepHtml(UI.mk)}</section>`;
  }
  const makeAttPdf = () => savePdf('attpdf', () => ({ pages: [attRepHtml(UI.mk)], name: `Attendance-Report-${UI.mk}.pdf` }));
  async function exportAttRep() {
    if (!window.XLSX) return toast(T('xl_nolib'));
    const dl = await getDl();
    if (!dl) return toast(T('xl_nodl'));
    const k = UI.mk, y = +k.slice(0, 4), mo = +k.slice(5, 7), R = C.mergeRules(S.rules);
    const M = C.attMonth(y, mo, S.att, S.leaves, S.rules, S.holidays, today), s = M.sum;
    const stTxt = { P: 'Present', L: 'Leave', H: 'Half-day leave', A: 'Absent', O: 'Off day', '': '' };
    const rows = [['Attendance report', mName(k) + ' ' + y], [S.profile.name || '', S.profile.desig || '', S.profile.office || ''], [],
      ['Date', 'Day', 'In', 'Out', 'Work minutes (lunch ' + R.lunchFrom + '-' + R.lunchTo + ' not counted)', 'Work hours', 'Status', 'Face / fingerprint check in', 'Face / fingerprint check out']];
    M.days.forEach(d => rows.push([C.fmtDMY(d.iso), WD.en[d.dow], d.i, d.o, d.mins || '', d.mins ? hmTxt(d.mins) : '', stTxt[d.st] + (d.lt ? ' ' + d.lt : ''), d.fi === 2 ? 'fingerprint' : d.fi ? 'face' : '', d.fo === 2 ? 'fingerprint' : d.fo ? 'face' : '']));
    rows.push([], ['Total work hours', '', '', '', s.mins, hmTxt(s.mins)], ['Check-ins recorded (days)', s.ins], ['Check-outs recorded (days)', s.outs], ['Days present', s.P], ['Leave days', s.L], ['Absent days', s.A], ['Average hours per day', '', '', '', s.avg || '', s.avg ? hmTxt(s.avg) : '']);
    rows.push([], ['Week-wise work hours (Monday to Sunday)', 'From', 'To', 'Days worked', 'Work minutes', 'Work hours']);
    M.weeks.forEach(w => rows.push(['', C.fmtDMY(w.from), C.fmtDMY(w.to), w.worked, w.mins, w.mins ? hmTxt(w.mins) : '']));
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Attendance');
    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    try { await dl.save({ filename: 'Attendance-Report-' + k + '.xlsx', data: new Blob([buf], { type: 'application/octet-stream' }) }); toast(T('xl_done')); }
    catch (e) { const c = e && e.code; toast(c === 'declined' ? T('xl_declined') : c === 'host_unavailable' ? T('xl_host') : T('xl_fail')); }
  }

  /* src: 'type' | 'date' | 'days' | 'amt' */
  function lvSync(src) {
    const t = $('#lv-t'); if (!t) return;
    const c = t.value, enc = c === 'ELENC', mens = c === 'MENS', long = LONG.includes(c);
    $('#lv-part-w').hidden = c !== 'CL';
    if (c !== 'CL') $('#lv-part').value = 'full';
    const half = c === 'CL' && $('#lv-part').value !== 'full';   // a half day of casual leave is one date and 0.5 day
    const vac = $('#lv-vac'); if (vac) vac.checked = c === 'VAC';
    const spec = C.LEAVE_TYPES.find(x => x.c === c) || {};
    const pw = $('#lv-pick-w'), pk = $('#lv-pick');
    if (pw && pk) {   // a restricted holiday or the vacation can be picked from the High Court calendar of the year on the screen
      const Rm = C.mergeRules(S.rules), yy = String(UI.ly || today.slice(0, 4));
      const opts = c === 'RH' ? (Rm.rhList || []).filter(h => h && h.d && h.d.slice(0, 4) === yy).sort((a, b) => a.d < b.d ? -1 : 1).map(h => [h.d + '|' + h.d, C.fmtDMY(h.d) + ' · ' + (h.n || '')])
        : c === 'VAC' ? (Rm.vac || []).filter(v => v && v.from && v.from.slice(0, 4) === yy).sort((a, b) => a.from < b.from ? -1 : 1).map(v => [v.from + '|' + (v.to || v.from), (v.n || T('cc_vac_s')) + ' · ' + C.fmtDMY(v.from) + ' → ' + C.fmtDMY(v.to || v.from)]) : [];
      pw.hidden = !opts.length;
      const key = c + ':' + yy + ':' + opts.length;
      if (pk.dataset.k !== key) { pk.dataset.k = key; pk.innerHTML = `<option value="">${T('cc_pick_ph')}</option>` + opts.map(([v, l]) => `<option value="${esc(v)}">${esc(l)}</option>`).join(''); }
    }
    $('#lv-to').closest('label').hidden = enc || mens || half;
    $('#lv-excl-w').hidden = enc || mens || half;
    const excl = !!$('#lv-excl').checked && !enc && !mens && !half;
    $('#lv-amt-w').hidden = !enc; $('#lv-pay-w').hidden = !enc;
    const th = [payLabel(spec.pay), T('lh_' + c)].filter(Boolean).join(' · ');
    $('#lv-th').textContent = th;
    const from = C.parseDMY($('#lv-from').value), to = C.parseDMY($('#lv-to').value);
    const fromUser = src === 'type' || src === 'date';
    if (mens && fromUser) $('#lv-days').value = 1;
    else if (half && (fromUser || src === 'part')) { $('#lv-days').value = 0.5; $('#lv-exh').textContent = ''; }
    else if (fromUser && !enc && from) {
      const d = C.leaveDays(from, to || from, S.rules, S.holidays, excl);
      if (d > 0 || excl) $('#lv-days').value = d;
      const off = excl ? C.offDaysIn(from, to || from, S.rules, S.holidays) : 0;
      $('#lv-exh').textContent = off ? `${off} ${T('lv_excl_n')}` : '';
    }
    if (src === 'days' && long && from && !to) {
      const d = C.num($('#lv-days').value);
      if (d >= 1) $('#lv-to').value = C.fmtDMY(addDaysISO(from, Math.ceil(d) - 1));
    }
    if (enc && from) {
      const mk = from.slice(0, 7), mt = C.monthTotals(S.months[mk]), days = C.num($('#lv-days').value);
      const hint = $('#lv-hint');
      if (mt && mt.bda && days) {
        const a = Math.round(mt.bda / 30 * days);
        hint.textContent = `${T('suggest')}: ${inr(a)} (${T('bda')} ÷ 30 × ${days})`;
        if (fromUser && !$('#lv-amt').dataset.edited) $('#lv-amt').value = a;
      } else hint.textContent = '';
    }
    const days = C.num($('#lv-days').value), warn = $('#lv-warn');
    const keys = from && days > 0 ? C.checkLeave({ t: c, from, to: (mens || enc || half) ? from : (to || from), days }, ctxL()) : [];
    warn.textContent = keys.map(k => '• ' + T('w_' + k)).join('\n'); warn.hidden = !keys.length;
  }
  function addLeave(sure) {
    const t = $('#lv-t').value, from = C.parseDMY($('#lv-from').value);
    const part = t === 'CL' ? $('#lv-part').value : 'full', half = part !== 'full';
    const single = t === 'ELENC' || t === 'MENS' || half;
    const to = t === 'ELENC' ? '' : single ? from : C.parseDMY($('#lv-to').value) || from;
    let days = half ? 0.5 : C.num($('#lv-days').value);
    if (!from) return toast(T('bad_date'));
    if (C.leaveBefore(S.rules, from)) return toast(T('lv_before_start').replace('{d}', C.fmtDMY(C.mergeRules(S.rules).leaveFrom)));
    if (to && to < from) return toast(T('bad_range'));
    if (!days && t === 'MENS') days = 1;
    if (!days) return toast(T('need_days'));
    const st = $('#lv-st').value || 'sanctioned', so = $('#lv-so').value.trim();
    const l = { id: Store.uid(), t, from, to: to || '', days, note: $('#lv-note').value.trim(), st };
    if (so) l.so = so;
    if (!single && $('#lv-excl').checked) l.xd = 1;
    if (half) l.hd = part;
    /* the same day cannot be entered twice (the two halves of one day can), and the days cannot be more than the dates hold */
    if (t !== 'ELENC') {
      const end = to || from;
      const span = Math.round((Date.parse(end) - Date.parse(from)) / 864e5) + 1;
      if (days > (half ? 0.5 : span)) return toast(T('lv_span').replace('{n}', span));
      const hit = (S.leaves || []).find(o => o && o.t !== 'ELENC' && o.from && C.lvCounts(o) && o.from <= end && (o.to || o.from) >= from && !(half && o.hd && o.hd !== part));
      if (C.lvCounts(l) && hit) return toast(T('lv_overlap').replace('{d}', C.fmtDMY(hit.from)));
    }
    const over = C.checkLeave(l, ctxL()).filter(k => /_over$/.test(k));
    if (over.length && !sure) return ask(over.map(k => T('w_' + k)).join('<br>') + '<br>' + T('lv_anyway'), () => addLeave(true));
    let msg = T('saved');
    if (t === 'ELENC') {
      l.amt = C.num($('#lv-amt').value);
      l.padd = $('#lv-pay').checked ? 1 : 0;
      if (st === 'sanctioned' && l.padd && l.amt > 0) {   // the money goes to the statement of the month in which the encashment is taken, and to no other month
        const mk = from.slice(0, 7), cur = S.months[mk];
        if (cur && cur.lock) msg = T('lock_skip');
        else if (cur && cur.mode === 'gn') msg = T('enc_gn');
        else {
          const m = ensureMonth(mk); m.ex = m.ex || [];
          m.ex.push({ n: 'EL encashment', a: l.amt, lid: l.id }); Store.touch('m:' + mk);
          msg = T('enc_added').replace('{a}', n0(l.amt)).replace('{m}', mName(mk) + ' ' + mk.slice(0, 4));
        }
      }
    }
    S.leaves.push(l); Store.touch('y:' + from.slice(0, 4)); Store.save();
    UI.ly = +from.slice(0, 4); toast(msg); render();
  }

  /* ================= TAX ================= */
  const HEADS = () => [
    ['lic', T('h_lic')], ['ppf', T('h_ppf')], ['nsc', T('h_nsc')], ['elss', T('h_elss')], ['hlp', T('h_hlp')], ['ssy', T('h_ssy')], ['fd5', T('h_fd5')], ['oth80c', T('h_oth80c')],
    ['nps1b', T('h_nps1b')], ['d80self', T('h_d80self')], ['d80par', T('h_d80par')], ['d80e', T('h_d80e')], ['d80g', T('h_d80g')], ['hlint', T('h_hlint')], ['sav', T('h_sav')]];
  const FEETYPES = () => [['tuition', T('f_tuition')], ['other', T('f_other')]];

  function taxRow(label, val, cls, sign) {
    return `<tr class="${cls || ''}"><td>${label}</td><td class="r">${sign ? sign + ' ' : ''}${typeof val === 'number' ? n0(val) : val}</td></tr>`;
  }
  function viewTax() {
    if (UI.tsub === 'f16') return viewF16();
    const sub = UI.tsub || 'result';
    return smpCard() + txTabs(sub) + (sub === 'inputs' ? taxInputs() : sub === 'form' ? taxForm() : taxResult());
  }
  function taxCalc() {
    const fy = UI.fy, ti = C.taxInputs(S, fy, UI.est), rn = C.computeTax(ti, 'new', TC()), ro = C.computeTax(ti, 'old', TC());
    const reg = UI.reg || S.profile.regime;
    return { fy, ti, rn, ro, reg, r: reg === 'new' ? rn : ro };
  }
  /* Which extra receipts and arrears are part of the tax computation, and how */
  function taxExtrasCard() {
    const L = extrasList().filter(x => x.src !== 'rc');
    if (!L.length) return '';
    const taxable = L.reduce((t, x) => t + x.taxable, 0), exempt = L.reduce((t, x) => t + x.exempt, 0);
    return card(BI('ttsum_title'), `<div class="exlist">${L.map(x => `<div class="exrow"><span>${mName(x.k, true)} ${x.k.slice(0, 4)} — ${x.n}<br>${ttChip(x)}</span><b class="xp pos">${inr(x.a)}</b></div>`).join('')}</div>
      <div class="ttsum"><div><span>${T('ttsum_tax')}</span><b>${inr(taxable)}</b></div><div><span>${T('ttsum_ex')}</span><b>${inr(exempt)}</b></div></div>
      <p class="note">${T('tt_where')}</p>`, 'tint');
  }
  function taxResult() {
    const fy = UI.fy, ti = C.taxInputs(S, fy, UI.est);
    const rn = C.computeTax(ti, 'new', TC()), ro = C.computeTax(ti, 'old', TC());
    const reg = UI.reg || S.profile.regime;
    const r = reg === 'new' ? rn : ro;
    const best = rn.total <= ro.total ? 'new' : 'old';
    const diff = Math.abs(rn.total - ro.total);
    const regCard = (key, x) => `<button class="regcard${reg === key ? ' on' : ''}" data-act="reg" data-v="${key}">
      <span>${key === 'new' ? T('new_reg') : T('old_reg')}</span><b>${inr(x.total)}</b>
      <small>${T('tds_paid')} ${inr(x.tds)}</small>${best === key ? pill(T('lower_tax'), 'ok') : ''}${S.profile.regime === key ? pill(T('my_choice'), 'gold') : ''}</button>`;
    let h = card('', `<div class="selrow" style="grid-template-columns:1fr"><label class="f"><span>${T('fy')} (${T('ay')} ${fy + 1}-${String((fy + 2) % 100).padStart(2, '0')})</span><select data-act="fysel">${fyOpts()}</select></label>
      <label class="chk"><input type="checkbox" data-act="est"${UI.est ? ' checked' : ''}> ${T('estimate')}</label></div>
      <p class="note">${ti.entered} ${T('months_entered')}${ti.projected ? `, ${ti.projected} ${T('months_est')}` : ''}.</p>
      <div class="two">${regCard('new', rn)}${regCard('old', ro)}</div>
      ${diff ? `<p class="note">${T('save_by')} ${best === 'new' ? T('new_reg') : T('old_reg')}: <b>${inr(diff)}</b></p>` : ''}`);
    h += `<section class="banner ${r.nil ? 'ok' : 'warn'}"><p><b>${r.nil ? T('nil_msg') : `${T('tax_payable')}: ${inr(r.total)}`}</b></p><p>${T('tds_paid')}: ${inr(r.tds)} · ${r.balance > 0 ? T('still_pay') + ' ' + inr(r.balance) : r.balance < 0 ? T('refund_due') + ' ' + inr(-r.balance) : T('settled')}</p></section>`;
    const d = r.ded, isNew = reg === 'new';
    h += card(`${T('income_salary')} · ${reg === 'new' ? T('new_reg') : T('old_reg')}`, `<table class="cmp"><tbody>
      ${taxRow(T('t_gross'), r.gross)}
      ${r.extraExempt ? taxRow(T('ts_exx'), r.extraExempt, '', '−') : ''}
      ${isNew ? '' : taxRow(T('t_hra'), r.hraExempt, '', '−')}
      ${taxRow(T('t_std'), r.std, '', '−')}
      ${isNew ? '' : taxRow(T('t_pt'), r.pt, '', '−')}
      ${taxRow(T('t_inc_sal'), r.salaryIncome, 'sub')}
      ${taxRow(T('t_other'), r.otherInc, '', '+')}
      ${isNew ? '' : taxRow(T('t_hl'), r.hpLoss, '', '−')}
      ${taxRow(T('t_gti'), r.gti, 'sub')}
      ${isNew ? '' : taxRow(T('t_80c'), d.c80c, '', '−') + taxRow(T('t_80ccd1b'), d.nps1b, '', '−') + taxRow(T('t_80d'), d.d80d, '', '−') + taxRow(T('t_80e'), d.d80e, '', '−') + taxRow(T('t_80g'), d.d80g, '', '−') + taxRow(T('t_tta'), d.tta, '', '−')}
      ${taxRow(T('t_80ccd2'), d.nps2, '', '−')}
      ${taxRow(T('t_taxable'), r.taxable, 'sub')}
      ${taxRow(T('t_slab'), r.slabTax)}
      ${taxRow(T('t_rebate'), r.rebate + r.marginal, '', '−')}
      ${taxRow(T('t_cess'), r.cess, '', '+')}
      ${r.relief89 ? taxRow(T('t_89'), r.relief89, '', '−') : ''}
      ${taxRow(T('t_total'), r.total, 'sub big')}
      ${taxRow(T('t_tds'), r.tds, '', '−')}
      ${taxRow(r.balance >= 0 ? T('t_pay') : T('t_refund'), Math.abs(r.balance), 'sub big')}
      </tbody></table>
      ${!isNew && ti.tuitionChildren > 2 ? `<p class="note gold">${T('warn_children')}</p>` : ''}
      <p class="note">${T('tax_disc')}</p>`);
    return h + taxCompare(rn, ro, best) + taxExtrasCard() + gpfTaxCard(ti, ro);
  }
  /* both regimes side by side, line by line (the rows that exist in one regime only show a dash in the other) */
  function taxCompare(rn, ro, best) {
    const dash = '<span class="mut">–</span>', c = (v, on) => on === false ? dash : n0(v);
    const row = (lab, a, b, cls, no, oo) => `<tr class="${cls || ''}"><td>${lab}</td><td class="r">${c(a, no)}</td><td class="r">${c(b, oo)}</td></tr>`;
    const dn = rn.ded, dold = ro.ded;
    return card(T('tc_h'), `<div class="scroll"><table class="cmp ar"><thead><tr><th></th><th class="r">${T('new_reg')}</th><th class="r">${T('old_reg')}</th></tr></thead><tbody>
      ${row(T('t_gross'), rn.gross, ro.gross)}
      ${row(T('ts_exx'), rn.extraExempt, ro.extraExempt)}
      ${row(T('t_hra'), 0, ro.hraExempt, '', false)}
      ${row(T('t_std'), rn.std, ro.std)}
      ${row(T('t_pt'), 0, ro.pt, '', false)}
      ${row(T('t_inc_sal'), rn.salaryIncome, ro.salaryIncome, 'sub')}
      ${row(T('t_other'), rn.otherInc, ro.otherInc)}
      ${row(T('t_hl'), 0, ro.hpLoss, '', false)}
      ${row(T('t_gti'), rn.gti, ro.gti, 'sub')}
      ${row(T('t_80ccd2'), dn.nps2, dold.nps2)}
      ${row(T('t_80c'), 0, dold.c80c, '', false)}${row(T('t_80ccd1b'), 0, dold.nps1b, '', false)}${row(T('t_80d'), 0, dold.d80d, '', false)}${row(T('t_80e'), 0, dold.d80e, '', false)}${row(T('t_80g'), 0, dold.d80g, '', false)}${row(T('t_tta'), 0, dold.tta, '', false)}
      ${row(T('t_taxable'), rn.taxable, ro.taxable, 'sub')}
      ${row(T('t_slab'), rn.slabTax, ro.slabTax)}
      ${row(T('t_rebate'), rn.rebate + rn.marginal, ro.rebate + ro.marginal)}
      ${row(T('t_cess'), rn.cess, ro.cess)}
      ${row(T('t_total'), rn.total, ro.total, 'sub big')}
      ${row(T('t_tds'), rn.tds, ro.tds)}
      ${row(T('tc_bal'), rn.balance, ro.balance, 'sub')}
      </tbody></table></div><p class="note">${T('tc_note').replace('{r}', best === 'new' ? T('new_reg') : T('old_reg'))}</p>`);
  }
  function taxInputs() {
    const fy = UI.fy;
    let h = card('', `<div class="selrow"><label class="f"><span>${T('fy')} (${T('ay')} ${fy + 1}-${String((fy + 2) % 100).padStart(2, '0')})</span><select data-act="fysel">${fyOpts()}</select></label></div>`);
    const fi = fyInp(false);
    h += card(T('fy_inputs'), `<div class="grid2">
      ${numField('FI.rentPm', T('rent_pm'))}
      <label class="chk wide"><input type="checkbox" data-p="FI.metro" data-t="b"${fi.metro ? ' checked' : ''}> ${T('metro')}</label>
      ${numField('FI.savInt', T('sav_int'))}${numField('FI.otherInc', T('other_inc'))}
      <label class="chk wide"><input type="checkbox" data-p="FI.parSenior" data-t="b"${fi.parSenior ? ' checked' : ''}> ${T('par_senior')}</label>
      ${numField('FI.relief89', T('relief89'))}
    </div>`);
    const sv = S.savings.filter(x => +x.fy === fy).sort((a, b) => (a.date || '') < (b.date || '') ? -1 : 1);
    h += card(`${T('savings')} · ${C.fyLabel(fy)}`, `${sv.length ? sv.map(x => `<div class="entry"><div><b>${esc(nameOf(HEADS(), x.head))}</b>${x.desc ? `<div class="mut">${esc(x.desc)}${x.date ? ' · ' + C.fmtDMY(x.date) : ''}</div>` : ''}</div><div class="amt">${inr(x.amt)}</div><button class="x" data-act="delsav" data-v="${x.id}" aria-label="${T('delete')}">✕</button></div>`).join('') : `<p class="mut">${T('none')}</p>`}
      <details class="add"><summary>+ ${T('add_saving')}</summary><div class="grid2">
        <label class="f wide"><span>${T('head')}</span><select id="sv-h">${selOpts(HEADS(), 'lic')}</select></label>
        <label class="f wide"><span>${T('desc')}</span><input type="text" id="sv-d" autocomplete="off"></label>
        <label class="f"><span>${T('amount')}</span><input type="text" id="sv-a" inputmode="decimal" placeholder="0" autocomplete="off"></label>
        ${dateRaw('sv-date', T('date'), '')}
      </div><button class="btn pri" data-act="addsav">${T('save')}</button></details>`);
    const fe = S.fees.filter(x => +x.fy === fy).sort((a, b) => (a.date || '') < (b.date || '') ? -1 : 1);
    const elig = fe.filter(x => x.type === 'tuition').reduce((s, x) => s + C.num(x.amt), 0);
    h += card(`${T('child_fees')} · ${C.fyLabel(fy)}`, `${fe.length ? fe.map(x => `<div class="entry"><div><b>${esc(x.child) || T('child')}</b> ${pill(nameOf(FEETYPES(), x.type), x.type === 'tuition' ? 'ok' : '')}<div class="mut">${esc(x.cls)}${x.date ? ' · ' + C.fmtDMY(x.date) : ''}</div></div><div class="amt">${inr(x.amt)}</div><button class="x" data-act="delfee" data-v="${x.id}" aria-label="${T('delete')}">✕</button></div>`).join('') + `<div class="ln"><span>${T('fee_elig')}</span><b>${inr(elig)}</b></div>` : `<p class="mut">${T('none')}</p>`}
      <details class="add"><summary>+ ${T('add_fee')}</summary><div class="grid2">
        <label class="f"><span>${T('child')}</span><input type="text" id="fe-c" autocomplete="off"></label>
        <label class="f"><span>${T('class')}</span><input type="text" id="fe-k" autocomplete="off"></label>
        <label class="f"><span>${T('fee_type')}</span><select id="fe-t">${selOpts(FEETYPES(), 'tuition')}</select></label>
        <label class="f"><span>${T('amount')}</span><input type="text" id="fe-a" inputmode="decimal" placeholder="0" autocomplete="off"></label>
        ${dateRaw('fe-date', T('date'), '')}
      </div><p class="note">${T('fee_note')}</p><button class="btn pri" data-act="addfee">${T('save')}</button></details>`);
    return h;
  }
  /* ================= FORM 16 STYLE STATEMENT (Part A summary + Part B computation) ================= */
  /* Official wording in English; with the Kannada app language each label also shows a small Kannada line. */
  const FL = k => { const v = K[k]; if (!v) return esc(k); return sec(S.lang === 'kn' ? `${esc(v[1])}<small class="kn">${esc(v[0])}</small>` : esc(v[1])); };
  const FLV = (k, val) => { const v = K[k]; if (!v) return esc(k); const j = t => { t = esc(t); return /:$/.test(t) ? t + ' ' + val : t + ': ' + val; };
    return sec(S.lang === 'kn' ? `${j(v[1])}<small class="kn">${esc(v[0]).replace(/:$/, '')}</small>` : j(v[1])); };
  const fa = v => v === '' || v == null ? '' : (v < 0 ? '−' : '') + n0(Math.abs(v));
  const MN3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function f16Data() { return C.form16(S, UI.fy, UI.reg || S.profile.regime, UI.est, TC()); }

  function f16Pages(F) {
    const p = S.profile, L = F.lines, ch = F.ch, r = F.r;
    const dash = v => (v ? esc(v) : '—');
    const period = `01-04-${F.fy} – 31-03-${F.fy + 1}`;
    const NP = 4;
    const head = (tkey, first) => `<div class="fhead"><div class="fself">${FL('f16_self')}</div><h2>${FL(tkey)}</h2>${first ? `<div class="fsub">${FL('f16_layout')}</div>` : ''}</div>`;
    const foot = n => `<div class="ffoot"><span>${esc(T('app'))} · ${FL('f16_foot')}</span><span>${C.fmtDMY(today)} · ${n} / ${NP}</span></div>`;
    const row = (no, key, a, b, cls) => `<tr class="${cls || ''}"><td class="no">${no}</td><td>${FL(key)}</td><td class="r">${fa(a)}</td><td class="r">${fa(b)}</td></tr>`;
    const grp = (no, key) => `<tr class="grp"><td class="no">${no}</td><td colspan="3">${FL(key)}</td></tr>`;
    const regLine = `<table class="ft freg"><tbody><tr><td>${FL('fb_regime')}<b>${F.regime === 'new' ? T('new_reg') : T('old_reg')}</b></td><td>${act25(F.fy) ? FL('ts_ty') : FL('fa_ay')}<b>${act25(F.fy) ? C.fyLabel(F.fy) : F.ay}</b></td><td>${C.fyLabel(F.fy)}</td></tr></tbody></table>`;
    const open = hd => `<table class="ft b"><thead><tr><th class="no">#</th><th>${FL('fb_part')}</th>${hd}</tr></thead><tbody>`;
    const hd1 = `<th class="r">${FL('fb_gross')}</th><th class="r">${FL('fb_deduct')}</th>`, hd2 = `<th class="r">₹</th><th class="r">₹</th>`;

    const A = `${head('fa_title', 1)}
      <table class="fk"><tbody>
        <tr><th>${FL('fa_employer')}</th><td>${dash(p.office)}${p.ddoAddr ? '<br>' + esc(p.ddoAddr) : ''}</td></tr>
        <tr><th>${FL('fa_employee')}</th><td>${dash(p.name)}${p.desig ? ', ' + esc(p.desig) : ''}${p.kgid ? '<br>KGID: ' + esc(p.kgid) : ''}</td></tr>
        <tr><th>${FL('fa_pan_ded')}</th><td>${dash(p.ddoPan)}</td></tr>
        <tr><th>${FL('fa_tan')}</th><td>${dash(p.tan)}</td></tr>
        <tr><th>${FL('fa_pan_emp')}</th><td>${dash(p.pan)}</td></tr>
        <tr><th>${act25(F.fy) ? FL('ts_ty') : FL('fa_ay')}</th><td>${act25(F.fy) ? C.fyLabel(F.fy) : F.ay}</td></tr>
        <tr><th>${FL('fa_period')}</th><td>${period} (${C.fyLabel(F.fy)})</td></tr>
      </tbody></table>
      <h3 class="fh3">${FL('fa_sum')}</h3>
      <table class="ft"><thead><tr><th>${FL('fa_q')}</th><th>${FL('fa_months')}</th><th>${FL('fa_rcpt')}</th><th class="r">${FL('fa_ded')}</th><th class="r">${FL('fa_dep')}</th></tr></thead><tbody>
        ${F.quarters.map(q => `<tr><td>${q.q}<small class="kn">${q.ms.map(m => MN3[m - 1]).join(', ')}</small></td><td>${q.months} / 3</td><td>${dash(q.receipt)}</td><td class="r">${fa(q.tds)}</td><td class="r">—</td></tr>`).join('')}
        <tr class="sub"><td colspan="3">${FL('total')}</td><td class="r">${fa(F.partATds)}</td><td class="r">—</td></tr>
      </tbody></table>
      <p class="fnote">${FL('fa_note')}</p>
      ${F.fy >= 2026 ? `<p class="fnote">${FL('f16_130')}</p>` : ''}
      ${foot(1)}`;

    const B1 = `${head('fb_title')}${regLine}
      ${open(hd2)}
        ${grp('1', 'f1')}
        ${row('(a)', 'f1a', L.l1a, '')}${row('(b)', 'f1b', L.l1b, '')}${row('(c)', 'f1c', L.l1c, '')}${row('(d)', 'f1d', '', L.l1d, 'sub')}
        ${grp('2', 'f2')}
        ${row('(a)', 'f2a', L.l2, '')}${row('(b)', 'f2b', '', L.l2, 'sub')}
        ${row('3', 'f3', '', L.l3, 'sub')}
        ${grp('4', 'f4')}
        ${row('(a)', 'f4a', L.l4a, '')}${row('(b)', 'f4b', L.l4b, '')}${row('(c)', 'f4c', L.l4c, '')}
        ${row('5', 'f5', '', L.l5, 'sub')}
        ${row('6', 'f6', '', L.l6, 'sub big')}
      </tbody></table>${foot(2)}`;

    const row9 = (no, key, g, d) => `<tr><td class="no">${no}</td><td>${FL(key)}</td><td class="r">${fa(g)}</td><td class="r">${fa(d)}</td></tr>`;
    const B2 = `${head('fb_title')}${regLine}
      ${open(hd1)}
        ${grp('7', 'f7')}
        <tr><td class="no">(a)</td><td>${FL('f7a')}</td><td class="r">${fa(L.l7a)}</td><td class="r"></td></tr>
        <tr><td class="no">(b)</td><td>${FL('f7b')}</td><td class="r">${fa(L.l7b)}</td><td class="r"></td></tr>
        <tr class="sub"><td class="no">(c)</td><td>${FL('f7c')}</td><td class="r"></td><td class="r">${fa(L.l7)}</td></tr>
        ${row('8', 'f8', '', L.l8, 'sub big')}
        ${grp('9', 'f9')}
        ${grp('(A)', 'f9A')}
        ${row9('(a)', 'f9_80c', ch.c80c.gross, ch.c80c.ded)}
        ${grp('(B)', 'f9B')}
        ${row9('(a)', 'f9_1b', ch.nps1b.gross, ch.nps1b.ded)}${row9('(b)', 'f9_2', ch.nps2.gross, ch.nps2.ded)}${row9('(c)', 'f9_d', ch.d80d.gross, ch.d80d.ded)}
        ${row9('(d)', 'f9_e', ch.d80e.gross, ch.d80e.ded)}${row9('(e)', 'f9_g', ch.d80g.gross, ch.d80g.ded)}${row9('(f)', 'f9_t', ch.tta.gross, ch.tta.ded)}
        ${row('10', 'f10', '', L.l10, 'sub')}
        ${row('11', 'f11', '', L.l11, 'sub big')}
      </tbody></table>${foot(3)}`;

    const notes = [FL('fb_n_sur'), FL('fb_n_round'), F.ti.projected ? FLV('fb_n_est', F.ti.projected) : '', F.fy >= 2026 ? FL('f16_130') : ''].filter(Boolean);
    const B3 = `${head('fb_title')}${regLine}
      ${open(hd2)}
        ${row('12', 'f12', '', L.l12)}${row('13', 'f13', '', L.l13)}${row('14', 'f14', '', L.l14, 'sub')}
        ${row('15', 'f15', '', L.l15)}${row('16', 'f16', '', L.l16)}${row('17', 'f17', '', L.l17, 'sub')}
        ${row('18', 'f18', '', L.l18)}${row('19', 'f19', '', L.l19, 'sub big')}
        ${row('', 'f_tds', '', r.tds)}
        ${row('', r.balance >= 0 ? 'f_pay' : 'f_ref', '', Math.abs(r.balance), 'sub big')}
      </tbody></table>
      ${notes.map(n => `<p class="fnote">${n}</p>`).join('')}
      ${foot(4)}`;
    return [A, B1, B2, B3];
  }

  function viewF16() {
    const reg = UI.reg || S.profile.regime;
    const F = f16Data(), pages = f16Pages(F);
    const fi = fyInp(false);
    const seg = `<div class="seg"><button type="button" class="${reg === 'new' ? 'on' : ''}" data-act="reg" data-v="new">${T('new_reg')}</button><button type="button" class="${reg === 'old' ? 'on' : ''}" data-act="reg" data-v="old">${T('old_reg')}</button></div>`;
    let h = `<button class="back" data-act="f16back">‹ ${T('nav_tax')}</button>`;
    h += card(T('f16_title'), `<div class="selrow"><label class="f"><span>${act25(F.fy) ? T('ts_ty') : T('fy') + ' (' + T('ay') + ' ' + F.ay + ')'}</span><select data-act="fysel">${fyOpts()}</select></label>
      <label class="chk"><input type="checkbox" data-act="est"${UI.est ? ' checked' : ''}> ${T('estimate')}</label></div>${seg}
      <p class="note">${T('f16_intro')}</p>
      ${F.ti.projected ? `<p class="note gold">${T('fb_n_est')} ${F.ti.projected}</p>` : ''}
      <button class="btn pri" id="f16pdf" data-act="f16pdf">⤓ ${T('f16_pdf')}</button>`);
    h += `<details class="card add"><summary>${T('f16_details')}</summary><div class="grid2">
        ${textField('P.office', T('f16_employer'), { wide: 1 })}${textField('P.ddoAddr', T('f16_addr'), { wide: 1 })}
        ${textField('P.ddoPan', T('fa_pan_ded'), { max: 10, up: 1 })}${textField('P.tan', T('fa_tan'), { max: 10, up: 1 })}
        ${textField('P.place', T('f16_place'), { wide: 1 })}${textField('P.name', T('name_full'), { wide: 1 })}${textField('P.pan', T('fa_pan_emp'), { max: 10, up: 1 })}${textField('P.desig', T('desig'))}
        ${[1, 2, 3, 4].map(i => textField('FI.rcpt' + i, `${T('fa_rcpt')} Q${i}`, { wide: 1 })).join('')}
      </div><p class="note">${T('f16_details_note')}</p></details>`;
    h += pages.map(pg => `<section class="card f16page">${pg}</section>`).join('');
    return h;
  }

  /* One-page Income Tax Computation Statement (Form 16 Part B layout / self-assessment) */
  function ctsHtml() {
    LAWFY = UI.fy;
    const F = f16Data(), r = F.r, p = S.profile, isNew = F.regime === 'new', cfg = TC();
    const v = (n, sign) => (sign || '') + '₹' + n0(Math.abs(n));
    const row = (key, val, cls) => `<tr class="${cls || ''}"><td>${FL(key).replace(/(<small class="kn">)\d+\.\s*/, '$1')}</td><td class="r">${val}</td></tr>`;
    let rows = row('ts_r1', v(r.gross)) + (r.extraExempt ? row('ts_exx', v(r.extraExempt, '-')) : '') + row('ts_std', v(r.std, '-'));
    if (!isNew) { if (r.hraExempt) rows += row('ts_hra', v(r.hraExempt, '-')); if (r.pt) rows += row('ts_pt', v(r.pt, '-')); }
    rows += row('ts_r2', v(r.salaryIncome), 'b') + row('ts_r3', v(r.otherInc, '+'));
    if (!isNew && r.hpLoss) rows += row('ts_hl', v(r.hpLoss, '-'));
    rows += row('ts_r4', v(r.gti), 'b') + row('ts_r5', v(r.gti - r.taxable, '-')) + row('ts_r6', v(r.taxable), 'b')
      + row('ts_r7', v(r.slabTax)) + row('ts_reb', v(r.rebate + r.marginal, '-')) + row('ts_r8', v(r.cess));
    if (r.relief89) rows += row('ts_89', v(r.relief89, '-'));
    rows += row('ts_total', v(r.total), 'b') + row('ts_tds', v(r.tds, '-')) + row('ts_net', r.balance >= 0 ? v(r.balance) : `(${v(r.balance)})`, 'net');
    const info = `<table class="info"><tbody>
      <tr><th>${FL('ts_name')}</th><td>${esc(p.name) || '—'}</td><th>${FL('ts_desig')}</th><td>${esc(p.desig) || '—'}</td></tr>
      <tr><th>${FL('ts_office')}</th><td>${esc(p.office) || '—'}</td><th>${FL('ts_regime')}</th><td>${FL(isNew ? 'ts_new' : 'ts_old')}</td></tr></tbody></table>`;
    const lakh = ((isNew ? cfg.rebateNew : cfg.rebateOld).upto / 100000).toFixed(1);
    const xr = extrasList().filter(x => x.src !== 'rc'), xTax = xr.reduce((t, x) => t + x.taxable, 0), xEx = xr.reduce((t, x) => t + x.exempt, 0);
    const notes = [xr.length ? FLV('ts_exnote', `${v(xTax)} / ${v(xEx)}`) : '', r.rebate > 0 && r.total === 0 ? FL('ts_note_reb').replace(/\{l\}/g, lakh) : '', F.ti.projected ? FLV('fb_n_est', F.ti.projected) : ''].filter(Boolean);
    return `<div class="cts"><h3>${FL('ts_title')}</h3><div class="csub">${FL('ts_sub')}</div>
      <div class="fyl">${act25(F.fy) ? `<span>${FLV('ts_ty', '<b>' + C.fyLabel(F.fy) + '</b>')}</span>` : `<span>${FLV('ts_fy', '<b>' + C.fyLabel(F.fy) + '</b>')}</span><i></i><span>${FLV('ts_ay', '<b>' + F.ay + '</b>')}</span>`}</div>
      <div class="lawline">${FL(act25(F.fy) ? 'ts_law25' : 'ts_law61')}</div>
      ${info}<table class="comp"><tbody>${rows}</tbody></table>
      ${notes.map(n => `<p class="fnote">${n}</p>`).join('')}
      <div class="cfoot"><div class="dp"><div>${FLV('ts_date', C.fmtDMY(today))}</div><div>${FLV('ts_place', esc(p.place) || '—')}</div></div><div class="sg"><span>${FL('ts_sign')}</span><span class="line"></span></div></div><div class="cpg">${esc(T('app'))} · ${BI('ts_pageno')} 1 / 1</div></div>`;
  }
  const PRINT_ICO = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 8V3h10v5M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2M7 14h10v7H7z"/></svg>';
  function taxForm() {
    const reg = UI.reg || S.profile.regime, fy = UI.fy;
    const seg = `<div class="seg mini"><button type="button" class="${reg === 'new' ? 'on' : ''}" data-act="reg" data-v="new">${T('new_reg')}</button><button type="button" class="${reg === 'old' ? 'on' : ''}" data-act="reg" data-v="old">${T('old_reg')}</button></div>`;
    return `<div class="formbar">${seg}<button class="btn pri" id="ctspdf" data-act="ctspdf">${PRINT_ICO} ${T('ts_print')}</button></div>
      <section class="card ctscard">${ctsHtml()}</section>`
      + card('', `<div class="selrow"><label class="f"><span>${T('fy')} (${T('ay')} ${fy + 1}-${String((fy + 2) % 100).padStart(2, '0')})</span><select data-act="fysel">${fyOpts()}</select></label>
        <label class="chk"><input type="checkbox" data-act="est"${UI.est ? ' checked' : ''}> ${T('estimate')}</label></div>
        <button class="btn" data-act="f16open">${T('ts_full')}</button>`);
  }

  async function savePdf(btnId, make) {
    const btn = $('#' + btnId); if (!btn || btn.disabled) return;
    const dl = await getDl();
    if (!dl) return toast(T('xl_nodl'));
    if (!window.PDF) return toast(T('pdf_nolib'));
    const label = btn.innerHTML; btn.disabled = true; btn.textContent = T('pdf_making');
    try {
      const { pages, name } = make();
      const blob = await window.PDF.build(pages);
      await dl.save({ filename: name, data: blob });
      toast(T('pdf_done'));
    } catch (e) {
      const c = e && e.code;
      toast(c === 'declined' ? T('xl_declined') : c === 'host_unavailable' ? T('xl_host') : (e && e.message === 'nolib') ? T('pdf_nolib') : T('pdf_fail'));
    } finally { const b = $('#' + btnId); if (b) { b.disabled = false; b.innerHTML = label; } }
  }
  const regWord = () => (UI.reg || S.profile.regime) === 'new' ? 'New' : 'Old';
  const makeF16Pdf = () => savePdf('f16pdf', () => { const F = f16Data(); return { pages: f16Pages(F), name: `Form16-style-Tax-${C.fyLabel(F.fy)}-${regWord()}-regime.pdf` }; });
  const makeCtsPdf = () => savePdf('ctspdf', () => { const F = f16Data(); return { pages: [ctsHtml()], name: `Income-Tax-Computation-${C.fyLabel(F.fy)}-${regWord()}-regime.pdf` }; });
  function addSaving() {
    const a = C.num($('#sv-a').value); if (!a) return toast(T('need_amt'));
    const dt = C.parseDMY($('#sv-date').value);
    const fy = dt ? C.fyStart(dt) : UI.fy;
    S.savings.push({ id: Store.uid(), fy, head: $('#sv-h').value, desc: $('#sv-d').value.trim(), amt: a, date: dt });
    Store.touch('f:' + fy); Store.save(); UI.fy = fy; toast(T('saved')); render();
  }
  function addFee() {
    const a = C.num($('#fe-a').value); if (!a) return toast(T('need_amt'));
    const dt = C.parseDMY($('#fe-date').value);
    const fy = dt ? C.fyStart(dt) : UI.fy;
    S.fees.push({ id: Store.uid(), fy, child: $('#fe-c').value.trim(), cls: $('#fe-k').value.trim(), type: $('#fe-t').value, amt: a, date: dt });
    Store.touch('f:' + fy); Store.save(); UI.fy = fy; toast(T('saved')); render();
  }

  /* ================= MORE ================= */
  const SVC = () => [['join', T('s_join')], ['prob', T('s_prob')], ['inc', T('s_inc')], ['promo', T('s_promo')], ['pay', T('s_pay')], ['trans', T('s_trans')], ['other', T('s_other')]];
  function viewMore() {
    const back = `<button class="back" data-act="more" data-v="">‹ ${T('more')}</button>`;
    switch (UI.sub) {
      case 'profile': return back + viewProfile();
      case 'service': return back + viewService();
      case 'rules': return (UI.rs ? '' : back) + viewRules();
      case 'export': return back + viewExport();
      case 'calc': return (UI.cs ? '' : back) + viewCalc();
      case 'gov': return back + viewGov();
      case 'gpf': return back + viewGpf();
      case 'settings': return back + viewSettings();
      case 'backup': return back + viewBackup();
      case 'about': return back + viewAbout();
    }
    const item = (v, t, s) => `<button class="menu" data-act="more" data-v="${v}"><b>${t}</b><small>${s}</small><i>›</i></button>`;
    return `<div class="menus">${item('profile', T('profile'), T('profile_s'))}${item('service', T('service_rec'), T('service_s'))}${item('calc', T('calc'), T('calc_s'))}${S.profile.pf === 'GPF' ? item('gpf', T('gp_t'), T('gp_ts')) : ''}${item('gov', T('gov'), T('gov_s'))}${item('rules', T('rules'), T('rules_s'))}${item('settings', T('settings'), T('settings_s'))}${item('export', T('export'), T('export_s'))}${item('backup', T('backup'), T('backup_s'))}${item('about', T('about'), T('about_s'))}</div>`
      + (S.mode === 'demo' ? `<section class="banner"><p>${T(MINE() ? 'demo_note_mine' : 'demo_note')}</p>${Store.stay() ? '' : `<button class="btn pri" data-act="startreal">${T('start_real')}</button>`}</section>` : '');
  }
  /* Government orders and rules that were uploaded as PDFs: order number + date, oldest first (data: Calc.GOV_ORDERS). */
  function viewGov() {
    const en = S.lang === 'en', pick = a => esc(en ? a[1] : a[0]);
    const items = C.GOV_ORDERS.map(o => ({ key: o.iso || (o.yr ? o.yr + '-12-31' : '9999-99-99'), o, mine: null }));
    (S.orders || []).filter(o => o && (o.title || o.no)).forEach(o => {
      const k = o.date || '9999-99-99', at = items.findIndex(x => x.key > k);
      items.splice(at < 0 ? items.length : at, 0, { key: k, o: null, mine: o });
    });
    const rows = items.map((it, i) => {
      const o = it.o, m = it.mine;
      if (m) return `<article class="gov mine" data-gov="${i + 1}"><div class="gtop"><span class="gn">${i + 1}</span><div class="gno"><small>${T('gov_no')}</small><b>${m.no ? esc(m.no) : T('gov_nonum')}</b></div>
        <div class="gdt"><small>${T('gov_date')}</small><b>${m.date ? C.fmtDMY(m.date) : '–'}</b></div></div>
        <p class="gsub">${esc(m.title || '')}${m.note ? ' — ' + esc(m.note) : ''}</p>
        <p class="guse">${pill(T('gov_mine'), 'gold')}</p>${orderLink(m.file)}</article>`;
      const when = o.iso ? C.fmtDMY(o.iso) : (o.yr ? T('gov_yr') + ' ' + o.yr : '–');
      return `<article class="gov" data-gov="${i + 1}"><div class="gtop"><span class="gn">${i + 1}</span><div class="gno"><small>${T('gov_no')}</small><b>${o.no ? esc(o.no) : T('gov_nonum')}</b></div>
        <div class="gdt"><small>${T('gov_date')}</small><b>${when}</b></div></div>
        <p class="gsub">${pick(o.subj)}</p>
        <p class="guse">${pill(pick(o.use), 'ok')}${o.read ? ' ' + pill(T(readKey(o.read)), o.read === 'full' ? 'ok' : 'gold') : ''}</p>
        <p class="gfile">${T(o.read ? 'gov_src' : 'gov_file')}: ${esc(o.file)}</p>
        ${o.refs && o.refs.length ? `<details class="rhd"><summary>${T('gov_refs')} (${o.refs.length})</summary><ul class="grefs">${o.refs.map(r => `<li>${esc(r)}</li>`).join('')}</ul></details>` : ''}</article>`;
    }).join('');
    return card(T('gov'), `<p class="note">${T('gov_note')}</p><p class="note">${T('gov_asprinted')}</p><p class="note"><b>${T('gov_count')}: ${items.length}</b></p>${rows}<p class="note">${T('gov_flag')}</p>`);
  }
  const BG = ['', 'A+', 'A−', 'B+', 'B−', 'AB+', 'AB−', 'O+', 'O−'];
  function viewProfile() {
    const p = S.profile, rd = retDate();
    let h = card(T('profile'), `<h3>${T('gender')}</h3>${seg('P.gender', [['F', T('female')], ['M', T('male')]], p.gender)}
      <p class="note">${T('gender_note')}</p>
      <div class="grid2">
      ${textField('P.name', T('name_full'), { wide: 1 })}
      ${textField('P.desig', T('desig'))}${textField('P.kgid', T('kgid_no'))}
      ${Array.from({ length: C.kgidCount(S.rules, null) }, (_, i) => textField('P.kb' + (i + 1), T('kb_no') + ' ' + (i + 1))).join('')}${C.kgidCount(S.rules, null) % 2 ? '<span></span>' : ''}
      ${textField('P.office', T('office'), { wide: 1 })}
      ${dateField('P.dob', T('dob'))}${dateField('P.doj', T('doj'))}
      ${numField('R.retAge', T('ret_age'))}${dateField('P.retOverride', T('ret_override'))}
      ${textField('P.pan', T('pan'), { max: 10 })}
    </div><p class="note">${T('ret_note')}: <b>${rd ? C.fmtDMY(rd) : '–'}</b></p>
    <h3>${T('pf_type')}</h3>${seg('P.pf', [['NPS', 'NPS'], ['GPF', 'GPF']], p.pf)}
    <h3>${T('my_regime')}</h3>${seg('P.regime', [['new', T('new_reg')], ['old', T('old_reg')]], p.regime)}`);
    h += card(T('qr_title'), `<div class="grid2">
      <label class="f"><span>${T('blood')}</span><select data-p="P.bg" data-t="s">${selOpts(BG.map(b => [b, b || T('select')]), p.bg)}</select></label>
      ${textField('P.emName', T('em_name'))}${textField('P.emPhone', T('em_phone'), { inputmode: 'tel', max: 15 })}
      </div><div class="qrbox"><div id="qr"></div><p class="note">${T('qr_note')}</p></div>`);
    return h;
  }
  function drawQR() {
    const el = $('#qr'); if (!el) return;
    const p = S.profile;
    if (!p.bg && !p.emPhone) { el.innerHTML = `<p class="mut">${T('qr_empty')}</p>`; return; }
    if (!window.qrcode) { el.innerHTML = `<p class="mut">${T('qr_nolib')}</p>`; return; }
    const lines = [];
    if (p.bg) lines.push('Blood group: ' + p.bg);
    if (p.emName || p.emPhone) lines.push('Emergency contact: ' + [p.emName, p.emPhone].filter(Boolean).join(' '));
    try {
      qrcode.stringToBytes = s => Array.from(new TextEncoder().encode(s));
      const q = qrcode(0, 'M'); q.addData(lines.join('\n'), 'Byte'); q.make();
      el.innerHTML = q.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
      el.insertAdjacentHTML('beforeend', `<pre class="qrtxt">${esc(lines.join('\n'))}</pre>`);
    } catch (e) { el.innerHTML = `<p class="mut">${T('qr_nolib')}</p>`; }
  }
  function viewService() {
    const p = S.profile;
    const ev = S.service.slice().sort((a, b) => a.date < b.date ? -1 : 1);
    const sv = p.doj ? C.span(p.doj, today) : null;
    let h = card(T('service_rec'), `<div class="two">${kv(T('doj'), p.doj ? C.fmtDMY(p.doj) : '–')}${kv(T('served'), sv ? `${sv.y} ${T('yr')} ${sv.m} ${T('mo')}` : '–')}${kv(T('retire_on'), retDate() ? C.fmtDMY(retDate()) : '–')}${kv(T('el_open_on'), S.elOpen.date ? C.fmtDMY(S.elOpen.date) : '–')}</div>`);
    h += card(T('events'), (ev.length ? ev.map(x => `<div class="entry"><div><b>${esc(nameOf(SVC(), x.type))}</b> · ${C.fmtDMY(x.date)}<div class="mut">${esc(x.post || '')}${x.office ? ' · ' + esc(x.office) : ''}${x.basic ? ' · ' + T('basic') + ' ' + inr(x.basic) : ''}${x.note ? ' · ' + esc(x.note) : ''}</div></div><button class="x" data-act="delsvc" data-v="${x.id}" aria-label="${T('delete')}">✕</button></div>`).join('') : `<p class="mut">${T('none')}</p>`) + `
      <details class="add"><summary>+ ${T('add_event')}</summary><div class="grid2">
        <label class="f"><span>${T('event')}</span><select id="sc-t">${selOpts(SVC(), 'inc')}</select></label>
        ${dateRaw('sc-date', T('date'), '')}
        <label class="f"><span>${T('post')}</span><input type="text" id="sc-p" value="${esc(p.desig)}" autocomplete="off"></label>
        <label class="f"><span>${T('basic')}</span><input type="text" id="sc-b" inputmode="decimal" placeholder="0" autocomplete="off"></label>
        <label class="f wide"><span>${T('office')}</span><input type="text" id="sc-o" value="${esc(p.office)}" autocomplete="off"></label>
        <label class="f wide"><span>${T('note')}</span><input type="text" id="sc-n" autocomplete="off"></label>
      </div><button class="btn pri" data-act="addsvc">${T('save')}</button></details>`);
    h += addIncCard();
    const list = fyList().slice().reverse();
    h += card(T('coverage'), `<p class="note">${T('coverage_note')}</p>` + list.map(y => {
      const ks = C.fyMonths(y), n = ks.filter(k => S.months[k]).length;
      return `<button class="cov" data-act="covgo" data-v="${y}"><b>${C.fyLabel(y)}</b><span class="dots">${ks.map(k => `<i class="${S.months[k] ? 'on' : ''}"></i>`).join('')}</span><small>${n}/12</small></button>`;
    }).join(''));
    return h;
  }
  /* Additional increment of the order G.O. No. LAW 128 LAC 2005 (29-10-2010): added to the basic at joining */
  const aiOrder = () => (S.rules.addInc && S.rules.addInc.order) || '';
  const aiInputs = () => ({ stages: plGet('inc.stages'), pct: plGet('inc.pct'), step: plGet('inc.step') });
  const aiJoin = () => S.service.filter(x => x.type === 'join').sort((a, b) => a.date < b.date ? -1 : 1)[0] || null;
  const aiDone = () => S.service.find(x => x.ai) || null;
  const aiCalc = j => C.addIncCalc(j.basic, (S.rules.addInc || {}).n, aiInputs());
  function addIncCard() {
    const A = S.rules.addInc || {}, n = C.num(A.n), p = S.profile;
    let b = `<p class="note">${T('ai_note').replace('{o}', esc(aiOrder())).replace('{n}', n || 0)}</p>`;
    if (!(n > 0)) return card(T('ai_h'), b + `<p class="mut">${T('ai_off')}</p>`);
    b += C.addIncPost(p.desig) ? `<p class="note ok">✓ ${T('ai_post_yes')}</p>` : `<p class="note gold">${T('ai_post_no')}</p>`;
    const done = aiDone(), j = aiJoin();
    if (done) b += `<p class="note ok">✓ ${T('ai_done')} ${C.fmtDMY(done.date)} · ${T('basic')} ${inr(done.basic)}</p>`;
    else if (!j || !(C.num(j.basic) > 0)) b += `<p class="mut">${T('ai_join_none')}</p>`;
    else {
      const r = aiCalc(j);
      b += `<div class="arsum">${kv(T('ai_old'), inr(r.old))}${kv(T('ai_new'), r.nb > r.old ? inr(r.nb) : '–', 'big')}</div>`;
      if (!(r.nb > r.old)) b += `<p class="note gold">${T('ai_set_stages')}</p><div class="grid2">${numField('PL.ai.nb', T('ai_manual'), { wide: 1 })}</div>`;
      b += `<button class="btn pri" data-act="addai">${T('ai_add')}</button>`;
    }
    return card(T('ai_h'), b);
  }
  function addAiEvent() {
    const j = aiJoin(), A = S.rules.addInc || {}; if (!j) return toast(T('ai_join_none'));
    const r = aiCalc(j), nb = r.nb > r.old ? r.nb : C.num(plGet('ai.nb'));
    if (!(nb > r.old)) return toast(T('ai_set_stages'));
    ask(T('ai_ask').replace('{a}', n0(r.old)).replace('{b}', n0(nb)).replace('{d}', C.fmtDMY(j.date)), () => {
      S.service.push({ id: Store.uid(), date: j.date, type: 'inc', post: j.post || S.profile.desig || '', office: j.office || S.profile.office || '', basic: nb, ai: 1, note: T('ai_svc_note') + (A.order ? ' (' + A.order + ')' : '') });
      Store.touch('profile'); Store.save(); toast(T('cs_svc_added')); render(true);
    });
  }
  function addSvc() {
    const dt = C.parseDMY($('#sc-date').value); if (!dt) return toast(T('bad_date'));
    S.service.push({ id: Store.uid(), date: dt, type: $('#sc-t').value, post: $('#sc-p').value.trim(), office: $('#sc-o').value.trim(), basic: C.num($('#sc-b').value), note: $('#sc-n').value.trim() });
    Store.touch('profile'); Store.save(); toast(T('saved')); render();
    const ev = S.service[S.service.length - 1];
    if (ev.type === 'join' && C.num(ev.basic) > 0 && C.num((S.rules.addInc || {}).n) > 0 && !aiDone() && C.addIncPost(S.profile.desig)) {
      const r = aiCalc(ev); if (r.nb > r.old) addAiEvent();
    }
  }
  /* ---------- Rules & Configuration (hub with one Manage screen per area) ---------- */
  const RSTATUS = { CL: 0, RH: 0, EL: 0, ELENC: 0, HPL: 0, COM: 0, LND: 0, EOL: 0, SCL: 0, MENS: 1, ML: 1, MC: 0, AD: 1, PL: 1, SM: 1, OTH: 1 };
  /* Orders found while checking the rules. They are references to confirm, not copies of the orders. */
  const KNOWN_ORDERS = [
    ['leave', 'o_mens', '', 'o_mens_n'],
    ['leave', 'o_ml', '', 'o_ml_n'],
    ['leave', 'o_ad', '', 'o_ad_n'],
    ['leave', 'o_sm', '', 'o_sm_n'],
    ['leave', 'o_cl', '', 'o_cl_n'],
    ['da', 'o_da1', '', 'o_da1_n'],
    ['da', 'o_da2', '', 'o_da2_n'],
    ['da', 'o_da3', '', 'o_da3_n'],
    ['da', 'o_da4', '', 'o_da4_n'],
    ['da', 'o_da5', '', 'o_da5_n'],
    ['da', 'o_hra', '', 'o_hra_n'],
    ['da', 'o_cca', '', 'o_cca_n'],
    ['pay', 'o_pay', '', 'o_pay_n'],
    ['pay', 'o_pt', '', 'o_pt_n'],
    ['tax', 'o_act', '', 'o_act_n']
  ];
  const AREAS = () => [['pay', T('r_pay')], ['da', T('r_dahra')], ['leave', T('r_leave')], ['tax', T('r_tax')], ['nps', T('r_nps')], ['other', T('s_other')]];
  const ICONS = {
    pay: 'M3 7h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 7l2-3h12M16 13.5h2',
    dahra: 'M3 17l6-6 4 4 8-9M15 6h6v6',
    leave: 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4',
    tax: 'M6 3h12v18H6zM9 7h6M9 12h.01M12 12h.01M15 12h.01M9 16h.01M12 16h.01M15 16h.01',
    nps: 'M3 21h18M5 21V11M9 21V11M15 21V11M19 21V11M3 11l9-7 9 7',
    orders: 'M7 3h8l4 4v14H7zM15 3v4h4M10 12h6M10 16h6',
    arrears: 'M12 3v18M16.5 7.5H10a3 3 0 0 0 0 6h4a3 3 0 0 1 0 6H7',
    presets: 'M4 7h16M4 12h16M4 17h10M18 15v4M16 17h4',
    adv: 'M3 11l9-7 9 7M5 10v10h14V10M10 20v-6h4v6',
    ret: 'M12 3v18M7 7h7a3 3 0 0 1 0 6H8a3 3 0 0 0 0 6h9'
  };
  function viewRules() {
    const rs = UI.rs || '';
    const back = `<button class="back" data-act="rsub" data-v="">‹ ${T('rules_cfg')}</button>`;
    switch (rs) {
      case 'pay': return back + rulesPay();
      case 'dahra': return back + rulesDaHra();
      case 'arrears': return back + rulesArrears();
      case 'leave': return back + rulesLeave();
      case 'tax': return back + rulesTax();
      case 'nps': return back + rulesNps();
      case 'orders': return back + rulesOrders();
      case 'adv': return back + rulesAdv();
      case 'ret': return back + rulesRet();
      case 'presets': return back + rulesPresets();
    }
    const R = S.rules, X = TC(), mk = today.slice(0, 7) + '-01';
    const da = C.rateOn(C.daTable(R), mk), hra = C.hraRate(R, S.profile.hraCls, mk), cca = C.ccaAmount(R, S.profile.ccaKey, mk);
    const sums = {
      pay: `${T('pt')} ₹${R.ptAmt}${R.ptFeb ? ` (${T('feb')} ₹${R.ptFeb})` : ''} · ≥ ₹${n0(R.ptMin)}`,
      dahra: `DA ${da == null ? '–' : da + '%'} · HRA ${S.profile.hraCls || ''} ${hra == null ? '–' : hra + '%'}${cca ? ' · CCA ₹' + n0(cca) : ''}`,
      arrears: T('ar_sum_hub'),
      leave: `CL ${R.cl} · RH ${R.rh} · EL ${R.elCredit} + ${R.elCredit} / ${T('per_year')}`,
      tax: `${X.year} · ${T('new_reg')} / ${T('old_reg')}`,
      nps: `${R.npsEmp}% + ${R.npsEr}%`,
      orders: `${KNOWN_ORDERS.length + S.orders.length} ${T('items')}`,
      presets: `${S.presets.length} ${T('items')}`,
      ret: (() => { const st = C.retSetOn(R, mk); return st ? T('ret_sum').replace('{p}', n0(st.maxPen)).replace('{g}', n0(st.gratCap)) : '–'; })(),
      adv: (() => { const st = C.advSetOn(R, mk); return st && st.t.hba ? T('adv_sum').replace('{m}', n0(st.t.hba.max)).replace('{p}', st.cap) : '–'; })()
    };
    const labels = { pay: T('r_pay'), dahra: T('r_dahra'), arrears: T('r_arrears'), leave: T('r_leave'), tax: T('r_tax'), nps: T('r_nps'), orders: T('r_orders'), adv: T('r_adv'), ret: T('r_ret'), presets: T('ps_h') };
    return card(T('rules_cfg'), Object.keys(labels).map(k => `<div class="rrow"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ICONS[k]}"/></svg>
      <div class="rt"><b>${labels[k]}</b><small>${sums[k]}</small></div>
      <button class="btn small" data-act="rsub" data-v="${k}">${T('manage')}</button></div>`).join('')) +
      `<p class="note">${T('rules_hub_note')}</p>`;
  }

  function rulesPay() {
    return card(T('r_pay'), `<h3>${T('pt_title')}</h3><div class="grid2">
        ${numField('R.ptAmt', T('r_pt_amt'))}${numField('R.ptFeb', T('r_pt_feb'))}
        ${numField('R.ptMin', T('r_pt_min'), { wide: 1 })}
      </div>
      <h3>${T('gis_title')}</h3><div class="grid2">${numField('R.gis', T('r_gis'))}</div>
      <h3>${T('spl_title')}</h3><div class="grid2">${numField('R.spl', T('r_spl'), { wide: 1 })}</div>
      <h3>${T('std_ded_title')}</h3><div class="grid2">${numField('R.kgidN', T('kg_count'))}<span></span>${C.KGK.slice(0, C.kgidCount(S.rules, null)).map(k => numField('R.std.' + k, T(k))).join('')}${numField('R.std.lic', T('lic'))}${numField('R.std.srd', T('srd'))}${numField('R.std.medd', T('medd'))}</div>
      <p class="note">${T('std_note')}</p>
      <h3>${T('kass_h')}</h3><p class="note">${T('kass_note')}</p><div class="grid2">
        ${selField('R.kass', T('kass_status'), [['out', T('kass_out')], ['in', T('kass_in')]], true)}
        ${dateField('R.kassFrom', T('kass_from'))}${selField('R.kassGrp', T('kass_grp'), [['A', 'A'], ['B', 'B'], ['C', 'C'], ['D', 'D']])}
        ${['A', 'B', 'C', 'D'].map(g => numField('R.kassRates.' + g, T('kass_rate') + ' ' + g)).join('')}
        ${numField('R.fma', T('fma'), { wide: 1 })}
      </div><p class="note">${T('kass_rates_note')}</p>
      <h3>${T('ai_h')}</h3><div class="grid2">${numField('R.addInc.n', T('ai_n'))}${textField('R.addInc.order', T('ai_order'), { wide: 1 })}</div><p class="note">${T('ai_rule_note')}</p>
      <p class="note">${T('pay_note')}</p>`) +
      card(T('apply_how_t'), `<p>${T('apply_how')}</p>`);
  }

  /* ---------- government advances: the order sets ---------- */
  function advIdx() {
    const a = S.rules.adv || [];
    if (Number.isInteger(UI.advSet) && UI.advSet >= 0 && UI.advSet < a.length) return UI.advSet;
    const i = a.indexOf(C.advSetOn(S.rules, today.slice(0, 7) + '-01'));
    return i >= 0 ? i : 0;
  }
  function advAddSet() {
    const a = S.rules.adv || (S.rules.adv = []);
    const last = JSON.parse(JSON.stringify(C.advSetOn(S.rules, '9999-12-01') || C.DEFAULT_RULES.adv[0]));
    last.from = ''; last.order = '';
    a.push(last); UI.advSet = a.length - 1; Store.touch('profile'); Store.save(); render(true);
  }
  function rulesAdv() {
    const R = S.rules, a = R.adv || [], i = advIdx(), st = a[i];
    if (!st) return card(T('r_adv'), `<p class="mut">${T('adv_noset')}</p>`);
    const pre = `R.adv.${i}.`;
    const seg2 = `<div class="seg">${a.map((x, j) => `<button type="button" class="${j === i ? 'on' : ''}" data-act="advset" data-v="${j}">${x.from ? C.fmtDMY(x.from) : T('adv_set_new')}</button>`).join('')}</div>`;
    const typeBox = k => {
      const t = st.t[k] || (st.t[k] = {}), q = f => pre + 't.' + k + '.' + f;
      const rates = t.slab
        ? numField(q('b1'), T('adv_f_b1')) + numField(q('b2'), T('adv_f_b2')) + numField(q('r1'), T('adv_f_r1')) + numField(q('r2'), T('adv_f_r2')) + numField(q('r3'), T('adv_f_r3'), { wide: 1 })
        : numField(q('rate'), T('adv_f_rate'), { wide: 1 });
      return `<details class="card"><summary>${T('adv_t_' + k)}</summary><div class="grid2">
        ${numField(q('mult'), T('adv_f_mult'))}${numField(q('round'), T('adv_f_round'))}
        ${numField(q('max'), T('adv_f_max'))}${selField(q('price'), T('adv_f_price'), [['', '–'], ['1', T('yes')]])}
        ${numField(q('minSvc'), T('adv_f_minsvc'))}${numField(q('minBasic'), T('adv_f_minb'))}${numField(q('maxBasic'), T('adv_f_maxb'), { wide: 1 })}
        ${rates}${numField(q('prin'), T('adv_f_prin'))}${numField(q('int'), T('adv_f_int'))}</div>
        <p class="note">${T('adv_n_' + k)}</p></details>`;
    };
    return card(T('r_adv'), `<p>${T('adv_r_intro').replace('{o}', esc(a[0] && a[0].order || ''))}</p><p class="note gold">${T('adv_old_warn')}</p>`)
      + card(T('adv_set'), `${seg2}<div class="grid2">
        ${textField(pre + 'order', T('adv_set_ref'), { wide: 1 })}${dateField(pre + 'from', T('eff_from'))}${numField(pre + 'cap', T('adv_cap'))}
        ${selField(pre + 'mode', T('adv_mode'), [['whole', T('adv_mode_whole')], ['slab', T('adv_mode_slab')]], true)}</div><p class="note">${T('adv_mode_note')}</p>
        <div class="rfoot"><button class="btn small" data-act="advadd">${T('adv_set_add')}</button>${a.length > 1 ? `<button class="btn small danger" data-act="advdel">${T('adv_set_del')}</button>` : '<span></span>'}</div>`)
      + C.ADV_TYPES.map(typeBox).join('') + `<p class="note">${T('adv_f_blank')}</p>`;
  }

  /* ---------- retirement benefits: the order sets ---------- */
  function retIdx() {
    const a = S.rules.ret || [];
    if (Number.isInteger(UI.retSet) && UI.retSet >= 0 && UI.retSet < a.length) return UI.retSet;
    const i = a.indexOf(C.retSetOn(S.rules, today.slice(0, 7) + '-01'));
    return i >= 0 ? i : 0;
  }
  function retAddSet() {
    const a = S.rules.ret || (S.rules.ret = []);
    const last = JSON.parse(JSON.stringify(C.retSetOn(S.rules, '9999-12-01') || C.DEFAULT_RULES.ret[0]));
    last.from = ''; last.order = '';
    a.push(last); UI.retSet = a.length - 1; Store.touch('profile'); Store.save(); render(true);
  }
  function rulesRet() {
    const R = S.rules, a = R.ret || [], i = retIdx(), st = a[i];
    if (!st) return card(T('r_ret'), `<p class="mut">${T('adv_noset')}</p>`);
    const pre = `R.ret.${i}.`;
    const seg2 = `<div class="seg">${a.map((x, j) => `<button type="button" class="${j === i ? 'on' : ''}" data-act="retset" data-v="${j}">${x.from ? C.fmtDMY(x.from) : T('adv_set_new')}</button>`).join('')}</div>`;
    const ages = Object.keys(st.cf || {}).map(Number).sort((x, y) => x - y);
    return card(T('r_ret'), `<p>${T('rr_intro')}</p><p class="note gold">${T('rr_warn')}</p>`)
      + card(T('adv_set'), `${seg2}<div class="grid2">
        ${textField(pre + 'order', T('adv_set_ref'), { wide: 1 })}${dateField(pre + 'from', T('eff_from'))}<span></span>
        ${numField(pre + 'penPct', T('rr_penpct'))}${numField(pre + 'fullQs', T('rr_fullqs'))}
        ${numField(pre + 'minSvc', T('rr_minsvc'))}${numField(pre + 'restore', T('rr_restore'))}
        ${numField(pre + 'minPen', T('rr_minpen'))}${numField(pre + 'maxPen', T('rr_maxpen'))}
        ${numField(pre + 'commPct', T('rr_commpct'), { wide: 1 })}
        ${numField(pre + 'gratFactor', T('cs_g_fac'))}${numField(pre + 'gratMax', T('cs_g_max'))}
        ${numField(pre + 'gratQs', T('rr_gratqs'))}${numField(pre + 'gratCap', T('cs_g_cap'))}
        ${numField(pre + 'dg1', T('rr_dg1'))}${numField(pre + 'dg2', T('rr_dg2'))}${numField(pre + 'dg3', T('rr_dg3'))}${numField(pre + 'dgFactor', T('rr_dgf'))}
        ${numField(pre + 'dgMax', T('rr_dgmax'))}${numField(pre + 'dgCap', T('rr_dgcap'))}</div>
        <p class="note">${T('rr_dg_note')}</p>
        <h3 class="sub">${T('rr_fp_h')}</h3><div class="grid2">
        ${numField(pre + 'fpPct', T('rr_fp_pct'))}${numField(pre + 'fpEnhPct', T('rr_fp_enh'))}
        ${numField(pre + 'fpEnhYears', T('rr_fp_yrs'))}${numField(pre + 'fpEnhAge', T('rr_fp_age'))}
        ${numField(pre + 'fpEnhSvc', T('rr_fp_svc'))}<span></span>
        ${numField(pre + 'fpMin', T('rr_fp_min'))}${numField(pre + 'fpMax', T('rr_fp_max'))}</div>
        <p class="note">${T('rr_fp_note')}</p>
        <div class="rfoot"><button class="btn small" data-act="retadd">${T('adv_set_add')}</button>${a.length > 1 ? `<button class="btn small danger" data-act="retdel">${T('adv_set_del')}</button>` : '<span></span>'}</div>`)
      + `<details class="card"><summary>${T('rr_cf')}</summary><p class="note">${T('rr_cf_note')}</p><div class="grid2">${ages.map(g => numField(pre + 'cf.' + g, T('rr_age') + ' ' + g)).join('')}</div></details>`
      + card(T('rr_nps_h'), (R.npsBen || []).map((x, j) => `<div class="rbox"><div class="grid2">${textField(`R.npsBen.${j}.order`, T('adv_set_ref'), { wide: 1 })}${dateField(`R.npsBen.${j}.from`, T('rr_nps_from'))}
          ${selField(`R.npsBen.${j}.dcrg`, T('rr_nps_dcrg'), [['1', T('yes')], ['0', T('rt_no')]])}</div><div class="rfoot"><span></span>${delBtn('npsBen', j)}</div></div>`).join('')
        + `<button class="btn small" data-act="rowadd" data-v="npsBen">+ ${T('add_row')}</button><p class="note">${T('rr_nps_note')}</p>`)
      + card(T('rr_kg_h'), (R.kgidBonus || []).map((x, j) => `<div class="rbox"><div class="grid2">${textField(`R.kgidBonus.${j}.order`, T('adv_set_ref'), { wide: 1 })}${dateField(`R.kgidBonus.${j}.from`, T('rr_kg_from'))}${dateField(`R.kgidBonus.${j}.to`, T('rr_kg_to'))}
          ${numField(`R.kgidBonus.${j}.rate`, T('rr_kg_rate'), { wide: 1 })}</div><div class="rfoot"><span></span>${delBtn('kgidBonus', j)}</div></div>`).join('')
        + `<button class="btn small" data-act="rowadd" data-v="kgidBonus">+ ${T('add_row')}</button><p class="note">${T('rr_kg_note')}</p>`)
      + card(T('rr_ps_h'), (R.payScales || []).map((x, j) => `<div class="rbox"><div class="grid2">${textField(`R.payScales.${j}.name`, T('ps_scale'))}${textField(`R.payScales.${j}.grp`, T('ps_grp'))}
          ${numField(`R.payScales.${j}.lo6`, T('rr_ps_lo6'))}${numField(`R.payScales.${j}.hi6`, T('rr_ps_hi6'))}${numField(`R.payScales.${j}.lo7`, T('rr_ps_lo7'))}${numField(`R.payScales.${j}.hi7`, T('rr_ps_hi7'))}
          ${textField(`R.payScales.${j}.order`, T('adv_set_ref'), { wide: 1 })}</div><div class="rfoot"><span></span>${delBtn('payScales', j)}</div></div>`).join('')
        + `<button class="btn small" data-act="rowadd" data-v="payScales">+ ${T('add_row')}</button><p class="note">${T('rr_ps_note')}</p>`
        + `<h3 class="rgrp">${T('rr_pf_h')}</h3><div class="grid2">${numField('R.payFixDa', T('cs_pr_dam'))}${numField('R.payFixFit', T('cs_pr_fit'))}${textField('R.payFixOrder', T('adv_set_ref'), { wide: 1 })}${textField('R.payMaster', T('rr_pm'), { wide: 1 })}</div><p class="note">${T('rr_pf_note')}</p>`)
      + card(T('rr_assume'), `<div class="grid2">${numField('R.retA.gpfRate', T('rt_g_rate'))}${numField('R.retA.inc', T('rt_f_inc'))}</div><p class="note">${T('rr_assume_note')}</p>`);
  }

  const hraOpts = () => {
    const iso = today.slice(0, 7) + '-01';
    return ['A', 'B', 'C'].map(c => { const r = C.hraRate(S.rules, c, iso); return [c, `${T('cls_' + c.toLowerCase())}${r == null ? '' : ' · ' + r + '%'}`]; });
  };
  const ccaOpts = () => {
    const iso = today.slice(0, 7) + '-01';
    return [['', T('cca_none')]].concat(C.CCA_KEYS.map(k => { const r = C.ccaAmount(S.rules, k, iso); return [k, `${T('cca_' + k)}${r == null ? '' : ' · ₹' + n0(r)}`]; }));
  };
  const delBtn = (key, i) => `<button class="btn small ghost" data-act="rowdel" data-v="${key}:${i}">✕ ${T('delete')}</button>`;
  function rulesDaHra() {
    const R = S.rules, dt = C.daTable(R), iso = today.slice(0, 7) + '-01';
    const place = card(T('place_title'), `<div class="grid2">
        ${selField('P.hraCls', T('hra_cls'), hraOpts(), 1)}
        ${selField('P.ccaKey', T('cca_zone'), ccaOpts(), 1)}
      </div><p class="note">${T('place_note')}</p>`);
    const daRows = (R.da || []).map((x, i) => {
      const t = dt.find(q => q.from === x.from);
      return `<div class="rbox"><div class="grid2">${dateField(`R.da.${i}.from`, T('eff_from'))}${numField(`R.da.${i}.inc`, T('da_inc'))}</div>
        <div class="rfoot"><span class="mut">${T('da_total')}: <b id="datot-${i}">${t ? t.pct + '%' : '–'}</b></span>${delBtn('da', i)}</div></div>`;
    }).join('');
    const da = card(T('da_title'), `<div class="grid2">${numField('R.daBase', T('da_base'), { wide: 1 })}</div>` + daRows +
      `<button class="btn small" data-act="rowadd" data-v="da">+ ${T('add_row')}</button><p class="note">${T('da_note')}</p>`);
    const hraRows = (R.hra || []).map((x, i) => `<div class="rbox"><div class="grid2">${dateField(`R.hra.${i}.from`, T('eff_from'), { wide: 1 })}
        ${numField(`R.hra.${i}.A`, T('hra_a'))}${numField(`R.hra.${i}.B`, T('hra_b'))}${numField(`R.hra.${i}.C`, T('hra_c'))}</div>
        <div class="rfoot"><span></span>${delBtn('hra', i)}</div></div>`).join('');
    const hra = card(T('hra_title'), hraRows + `<button class="btn small" data-act="rowadd" data-v="hra">+ ${T('add_row')}</button><p class="note">${T('hra_note')}</p>`);
    const ccaRows = (R.cca || []).map((x, i) => `<div class="rbox"><div class="grid2">${dateField(`R.cca.${i}.from`, T('eff_from'), { wide: 1 })}
        ${C.CCA_KEYS.map(k => numField(`R.cca.${i}.${k}`, T('ccaf_' + k))).join('')}</div>
        <div class="rfoot"><span></span>${delBtn('cca', i)}</div></div>`).join('');
    const cca = card(T('cca_title'), ccaRows + `<button class="btn small" data-act="rowadd" data-v="cca">+ ${T('add_row')}</button><p class="note">${T('cca_note')}</p>`);
    return card(T('r_dahra'), `<p>${T('dahra_intro')}</p><button class="btn pri" data-act="rsub" data-v="arrears">${T('r_arrears')} ›</button>`) + place + da + hra + cca;
  }

  /* ---------- DA arrears ---------- */
  const prevMonth = ym => { let y = +ym.slice(0, 4), m = +ym.slice(5) - 1; if (m < 1) { m = 12; y--; } return y + '-' + String(m).padStart(2, '0'); };
  function lastBasic() {
    const ks = Object.keys(S.months).sort().reverse();
    for (const k of ks) { const m = S.months[k], b = m && (m.mode === 'gn' ? C.num(m.basic) : C.num(m.e && m.e.basic)); if (b > 0) return b; }
    return '';
  }
  /* A month that has no entry yet is created with its regular pay (basic from the service record, then DA, HRA, NPS ... from the rules),
     so that an arrear or an encashment added to it shows up next to a normal salary and not on its own. */
  /* ---------- annual increment (1 July) ---------- */
  const monthBasic = m => m && m.mode !== 'gn' ? C.num(m.e && m.e.basic) : 0;
  /* the basic for a month: the last month before it, moved up one stage of the master scale for every 1 July passed since;
     a later entry of the service record wins */
  function incBasic(mk) {
    const k = Object.keys(S.months).filter(x => x < mk && monthBasic(S.months[x]) > 0).sort().pop();
    const svc = (S.service || []).filter(x => x && x.date && C.num(x.basic) > 0 && x.date <= mk + '-31').map(x => x.date).sort().pop();
    if (!k || (svc && svc > k + '-31')) return { basic: C.basicOn(S.service, mk), n: 0, from: k };
    const fit = (S.rules.fit || []).slice(-1)[0] || {};
    const p = k >= '2024-07' ? C.projectBasic(monthBasic(S.months[k]), k + '-01', mk + '-01', { stages: C.masterStages(fit.master || C.FIT_2024.master).join(' ') }) : { basic: monthBasic(S.months[k]), n: 0 };
    return { basic: p.basic, n: p.n, from: k };
  }
  /* when a July has passed and this month has no entry yet, it is made from the last month with the new basic */
  function autoIncMonth() {
    try { if (!localStorage.getItem('salrec.own.v1') && !localStorage.getItem('salrec.real.v1')) return; } catch (e) { return; }
    const mk = today.slice(0, 7); if (S.months[mk]) return;
    const x = incBasic(mk); if (!x.n) return;
    const c = JSON.parse(JSON.stringify(S.months[x.from])); if (c.e) { c.e.arr = ''; c.e.basic = x.basic; } c.ex = []; c.rc = []; c.bank = ''; delete c.lock;
    S.months[mk] = c; autoFill(c, '', mk, true); Store.touch('m:' + mk); Store.save();
    toast('ವಾರ್ಷಿಕ increment ಸೇರಿದೆ: Basic ₹' + n0(x.basic) + ' (ಆದೇಶದೊಂದಿಗೆ ಹೋಲಿಸಿ)');
  }
  /* ---------- DA arrears added by themselves when the DA order is read ---------- */
  /* this month's automatic figures follow the new DA rate (typed figures stay as they are) */
  function refreshNow() {
    const mk = today.slice(0, 7), m = S.months[mk];
    if (!m || m.lock || m.mode === 'gn' || (m.ex || []).some(x => x.oid)) return;
    autoFill(m, '', mk); Store.touch('m:' + mk); Store.save();
  }
  function autoArrears(it) {
    const f = it.from.slice(0, 7), to = prevMonth(today.slice(0, 7)), mk = today.slice(0, 7);
    if (it.reset || f > to) return;
    if (Object.values(S.months).some(m => (m.ex || []).some(x => x.oid === it.oid))) return;
    if (!Object.keys(S.months).some(k => k >= f && k <= to && (monthBasic(S.months[k]) > 0 || (S.months[k].mode === 'gn' && C.num(S.months[k].basic) > 0)))) return;
    const r = C.daArrears(S.months, S.rules, { rowFrom: it.from, from: f, to, basic: lastBasic(), pf: S.profile.pf });
    if (!r.ok || !r.rows.length || !r.gross) return;
    const old = S.months[mk]; if (old && (old.mode === 'gn' || old.lock)) return;
    const m = ensureMonth(mk); m.e = m.e || {}; m.d = m.d || {}; m.ex = m.ex || []; m.au = m.au || {};
    m.ex.push({ n: `${T('ex_daar')} (${moLbl(r.rows[0].mk)} – ${moLbl(r.rows[r.rows.length - 1].mk)})`, a: r.gross, oid: it.oid, nps: r.nps, enps: r.enps });
    if (r.nps) { m.d.nps = C.num(m.d.nps) + r.nps; delete m.au.nps; }
    if (r.enps) { m.enps = C.num(m.enps) + r.enps; delete m.au.enps; }
    it.arr = { mk, net: r.net };
    Store.touch('m:' + mk); Store.save();
  }
  function dropArrears(oid) {
    Object.keys(S.months).forEach(k => {
      const m = S.months[k];
      (m.ex || []).filter(x => x.oid === oid).forEach(x => {
        if (x.nps) m.d.nps = C.num(m.d.nps) - x.nps;
        if (x.enps) m.enps = C.num(m.enps) - x.enps;
        m.ex.splice(m.ex.indexOf(x), 1); Store.touch('m:' + k);
      });
    });
  }
  function ensureMonth(mk) {
    let m = S.months[mk]; if (m) return m;
    m = S.months[mk] = { mode: 'parts', e: {}, d: {}, ex: [], rc: [] };
    const b = incBasic(mk).basic || C.num(lastBasic());
    if (b > 0) { m.e.basic = b; autoFill(m, '', mk); }
    Store.touch('m:' + mk);
    return m;
  }
  function arState() {
    const dt = C.daTable(S.rules);
    if (!UI.ar || (dt.length && !dt.some(x => x.from === UI.ar.row))) {
      const last = dt.filter(x => !x.reset).pop();
      UI.ar = { row: last ? last.from : '', from: last ? last.from.slice(0, 7) : '', to: prevMonth(today.slice(0, 7)), basic: lastBasic(), mk: today.slice(0, 7), rec: '' };
    }
    return UI.ar;
  }
  function arrearsCalc() {
    const a = arState();
    return C.daArrears(S.months, S.rules, { rowFrom: a.row, from: a.from, to: a.to, basic: C.num(a.basic), pf: S.profile.pf });
  }
  /* The DA arrears statement, laid out like the Excel sheet: Basic, DA, Gross | NPS, total deductions | net, one row for each month */
  function arrearsResult() {
    const a = arState(), r = arrearsCalc(), gpf = S.profile.pf === 'GPF';
    if (!r.ok) return `<p class="mut">${T('ar_none_row')}</p>`;
    if (!r.rows.length) return `<p class="mut">${T('ar_none')}</p>`;
    const f = r.rows[0], inc = Math.round((r.newPct - r.oldPct) * 1e4) / 1e4;
    let h = `<div class="arform"><div>${T('ar_f_da').replace('{o}', r.oldPct).replace('{i}', inc).replace('{n}', r.newPct)}</div>
      <div>${T('ar_f_calc').replace('{b}', n0(f.basic)).replace('{p}', f.diff).replace('{a}', n0(f.arrear))}</div></div>`;
    const rows = r.rows.map(x => `<tr><td class="mo">${moLbl(x.mk)}${x.src === 'fallback' ? '<sup>*</sup>' : ''}</td><td>${n0(x.basic)}</td><td>${x.diff}%</td><td>${n0(x.arrear)}</td><td class="gr">${n0(x.arrear)}</td><td>${gpf ? '–' : n0(x.nps)}</td><td class="dr">${gpf ? '–' : n0(x.nps)}</td><td class="nt">${n0(x.net)}</td></tr>`).join('');
    h += `<div class="mtabwrap"><table class="mtab full artab"><thead>
      <tr class="grp"><th class="mo" rowspan="2">${T('month')}</th><th class="ge" colspan="4"><span>${T('earn')}</span></th><th class="gd" colspan="2"><span>${T('ded')}</span></th><th rowspan="2">${T('ar_net')}</th></tr>
      <tr><th>Basic</th><th>${T('ar_col_pct')}</th><th>${T('ar_col_da')}</th><th class="gr">${T('sb_gross')}</th><th>NPS</th><th class="dr">${T('sb_ded')}</th></tr></thead>
      <tbody>${rows}</tbody>
      <tfoot><tr><td class="mo">${T('total')}</td><td>–</td><td></td><td>${n0(r.gross)}</td><td class="gr">${n0(r.gross)}</td><td>${gpf ? '–' : n0(r.nps)}</td><td class="dr">${gpf ? '–' : n0(r.nps)}</td><td class="nt">${n0(r.net)}</td></tr></tfoot></table></div>`;
    if (r.rows.some(x => x.src === 'fallback')) h += `<p class="note">* ${T('ar_est')}</p>`;
    if (r.missing) h += `<div class="banner warn"><div>${r.missing} ${T('ar_missing')}</div></div>`;
    h += `<div class="arsum">${kv(T('ar_gross'), '₹' + n0(r.gross))}${kv(gpf ? T('ar_gpf') : `${T('ar_nps')} (${S.rules.npsEmp}%)`, '− ₹' + n0(r.nps))}${kv(T('ar_net'), '₹' + n0(r.net), 'big')}`;
    if (!gpf) h += kv(`${T('ar_enps')} (${S.rules.npsEr}%)`, '₹' + n0(r.enps), 'mut');
    const rec = C.num(a.rec);
    if (rec > 0) h += kv(T('ar_rec'), '− ₹' + n0(rec)) + kv(T('ar_net_rec'), '₹' + n0(r.net - rec), 'big');
    return h + `</div><div class="actrow"><button class="btn small" data-act="arxl">${T('export_xlsx')}</button></div>`;
  }
  async function exportArrears() {
    const r = arrearsCalc(); if (!r.ok || !r.rows.length) return toast(T('ar_none'));
    if (!window.XLSX) return toast(T('xl_nolib'));
    const dl = await getDl();
    if (!dl) return toast(T('xl_nodl'));
    const gpf = S.profile.pf === 'GPF', a = arState();
    const rows = [['Month', 'Basic', 'DA increase %', 'DA arrears', 'Gross', 'NPS', 'Total deductions', 'Net DA arrears']];
    r.rows.forEach(x => rows.push([mName(x.mk) + ' ' + x.mk.slice(0, 4), x.basic, x.diff, x.arrear, x.arrear, gpf ? 0 : x.nps, gpf ? 0 : x.nps, x.net]));
    rows.push(['Total', '', '', r.gross, r.gross, r.nps, r.nps, r.net]);
    if (!gpf) rows.push([], ['Government NPS share (not paid to you)', '', '', '', '', r.enps]);
    const rec = C.num(a.rec);
    if (rec > 0) rows.push(['Recovery adjustment', '', '', '', '', '', rec], ['Net arrear after recovery', '', '', '', '', '', '', r.net - rec]);
    const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'DA arrears');
    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    try { await dl.save({ filename: 'DA-Arrears-' + a.from + '-to-' + a.to + '.xlsx', data: new Blob([buf], { type: 'application/octet-stream' }) }); toast(T('xl_done')); }
    catch (e) { const c = e && e.code; toast(c === 'declined' ? T('xl_declined') : c === 'host_unavailable' ? T('xl_host') : T('xl_fail')); }
  }
  function rulesArrears() {
    const a = arState(), dt = C.daTable(S.rules);
    const rowOpts = dt.filter(x => !x.reset).map(x => [x.from, `${C.fmtDMY(x.from)} · ${incTxt(x.inc)}% → ${x.pct}%`]);
    const sel = `<div class="grid2">
      <label class="f wide"><span>${T('ar_order')}</span><select id="ar-row">${selOpts(rowOpts, a.row)}</select></label>
      <label class="f"><span>${T('ar_from')}</span><input type="month" id="ar-from" value="${esc(a.from)}"></label>
      <label class="f"><span>${T('ar_to')}</span><input type="month" id="ar-to" value="${esc(a.to)}"></label>
      <label class="f wide"><span>${T('ar_basic')}</span><input type="text" inputmode="decimal" autocomplete="off" id="ar-basic" value="${esc(a.basic)}" placeholder="0"></label>
      <label class="f wide"><span>${T('ar_rec')}</span><input type="text" inputmode="decimal" autocomplete="off" id="ar-rec" value="${esc(a.rec)}" placeholder="0"><small>${T('ar_rec_h')}</small></label></div>`;
    return card(T('r_arrears'), `<p class="note">${T('ar_intro')}</p>${sel}<button class="btn small ghost" data-act="rgo" data-v="dahra">${T('ar_rates')} ›</button>`) +
      card(T('ar_result'), `<div id="arRes">${arrearsResult()}</div><p class="note">${T('ar_tax_note')}</p>`) +
      card(T('ar_add_t'), `<div class="grid2"><label class="f wide"><span>${T('ar_add_to')}</span><input type="month" id="ar-mk" value="${esc(a.mk)}"></label></div>
        <button class="btn pri" data-act="aradd">${T('ar_add')}</button><p class="note">${T('ar_add_note')}</p>`);
  }
  function daTotalsLive() {
    const R = S.rules, dt = C.daTable(R);
    (R.da || []).forEach((x, i) => { const el = $('#datot-' + i); if (el) { const t = dt.find(q => q.from === x.from); el.textContent = t ? t.pct + '%' : '–'; } });
  }
  function arChange(el) {
    const a = arState();
    if (el.id === 'ar-row') { a.row = el.value; a.from = a.row.slice(0, 7); const f = $('#ar-from'); if (f) f.value = a.from; }
    else if (el.id === 'ar-from') a.from = el.value;
    else if (el.id === 'ar-to') a.to = el.value;
    else if (el.id === 'ar-basic') { const x = parseFloat(String(el.value).replace(/,/g, '')); a.basic = isFinite(x) ? x : ''; }
    else if (el.id === 'ar-rec') { const x = parseFloat(String(el.value).replace(/,/g, '')); a.rec = isFinite(x) && x > 0 ? x : ''; }
    else if (el.id === 'ar-mk') { a.mk = el.value; return; }
    const box = $('#arRes'); if (box) box.innerHTML = arrearsResult();
  }
  function addArrears() {
    const a = arState(), r = arrearsCalc();
    if (!r.ok || !r.rows.length || !r.gross) return toast(T('ar_none'));
    if (!/^\d{4}-\d{2}$/.test(a.mk || '')) return toast(T('ar_pick_mk'));
    const old = S.months[a.mk];
    if (old && old.mode === 'gn') return toast(T('ar_gn'));
    if (old && old.lock) return toast(T('lock_skip'));
    const rec = C.num(a.rec);
    ask(T('ar_add_q').replace('{m}', mName(a.mk) + ' ' + a.mk.slice(0, 4)).replace('{g}', n0(r.gross)).replace('{n}', n0(r.nps)) + (rec > 0 ? ` ${T('ar_rec')}: ₹${n0(rec)}` : ''), () => {
      const m = ensureMonth(a.mk);
      m.e = m.e || {}; m.d = m.d || {}; m.ex = m.ex || [];
      /* the arrears are an extra line with its own name, so the list, the statement and the pay slip all show it as 'DA arrears (from - to)' */
      m.ex.push({ n: `${T('ex_daar')} (${moLbl(r.rows[0].mk)} – ${moLbl(r.rows[r.rows.length - 1].mk)})`, a: r.gross });
      m.au = m.au || {};
      if (r.nps) { m.d.nps = C.num(m.d.nps) + r.nps; delete m.au.nps; }
      if (r.enps) { m.enps = C.num(m.enps) + r.enps; delete m.au.enps; }
      if (rec > 0) (m.rc = m.rc || []).push({ n: T('ar_rec_name'), a: rec });
      Store.touch('m:' + a.mk); Store.save();
      /* straight to the statement of that month */
      UI.tab = 'stmt'; UI.ssub = 'extra'; UI.fy = C.fyStart(a.mk + '-01'); UI.hl = a.mk;
      toast(T('ar_added_to').replace('{m}', mName(a.mk) + ' ' + a.mk.slice(0, 4)));
      render(); setTimeout(() => { const r2 = document.querySelector('tr.hl'); if (r2) r2.scrollIntoView({ block: 'center' }); }, 60);
      setTimeout(() => { UI.hl = ''; }, 3000);
    });
  }

  const ryYears = () => {
    const cy = +today.slice(0, 4), set = new Set();
    for (let y = cy - 3; y <= cy + 3; y++) set.add(y);
    Object.keys(S.rules.yr || {}).forEach(y => set.add(+y));
    S.leaves.forEach(l => set.add(+(l.from || '').slice(0, 4)));
    return [...set].filter(Boolean).sort((a, b) => a - b);
  };
  function rulesYearCard() {
    const y = UI.rYear || +today.slice(0, 4), R = C.mergeRules(S.rules), o = (R.yr && R.yr[y]) || {};
    const has = Object.keys(o).some(k => o[k] !== '' && o[k] != null);
    const f = (k, label) => numField('RY.' + k, label, { ph: String(R[k]) });
    return card(BI('ry_title'), `<p class="note">${T('ry_note')}</p>
      <div class="selrow"><label class="f"><span>${T('ry_year')}</span><select data-act="rysel">${ryYears().map(v => `<option value="${v}"${v === y ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
      ${has ? `<button class="btn small" data-act="ryreset">${T('ry_clear')}</button>` : ''}</div>
      <div class="grid2">${f('cl', T('r_cl'))}${f('rh', T('r_rh'))}${f('elCredit', T('r_elcredit'))}${f('elMax', T('r_elmax'))}${f('elEncMaxYr', T('r_enc'))}${f('hplCredit', T('r_hplcredit'))}
        ${f('lndMax', T('r_lndmax'))}${f('mlDays', T('r_mldays'))}${f('mcDays', T('r_mcdays'))}${f('adDaysF', T('r_addf'))}${f('adDaysM', T('r_addm'))}${f('plDays', T('r_pldays'))}
        ${f('smDays', T('r_smdays'))}${gender() === 'M' ? '' : f('mensMonth', T('r_mensmonth')) + f('mensYear', T('r_mensyear')) + f('mensAgeMin', T('r_mensagemin')) + f('mensAgeMax', T('r_mensagemax'))}</div>`);
  }
  /* Holidays and working days are kept year-wise: each year's order is added once, and the other years are never touched. */
  const hyear = () => UI.hy || +today.slice(0, 4);
  const yOf = h => (h && h.d ? +h.d.slice(0, 4) : 0);
  const hyYears = () => {
    const cy = +today.slice(0, 4), set = new Set();
    for (let y = cy - 2; y <= cy + 2; y++) set.add(y);
    (S.holidays || []).forEach(h => set.add(yOf(h)));
    (S.rules.workDays || []).forEach(h => set.add(yOf(h)));
    Object.keys(S.rules.dayOrders || {}).forEach(y => set.add(+y));
    return [...set].filter(Boolean).sort((a, b) => a - b);
  };
  const hyCounts = y => ({ h: (S.holidays || []).filter(x => yOf(x) === y).length, w: (S.rules.workDays || C.mergeRules(S.rules).workDays || []).filter(x => yOf(x) === y).length });
  const hyStat = y => {
    const n = hyCounts(y), done = C.dayOrderDone(y, S.holidays, C.mergeRules(S.rules));
    return done ? pill(`${T('hy_done')} · ${n.h} ${T('hy_hol_s')} · ${n.w} ${T('hy_wd_s')}`, 'ok') : pill(T('hy_todo'), 'gold');
  };
  /* A reminder (Leave and Attendance screens) when this year's order, or from November next year's, has not been entered. */
  function ordersNote() {
    const due = C.ordersDue(today, S.holidays, C.mergeRules(S.rules));
    return due.map(y => `<p class="note gold" data-hydue="${y}">${T('hy_due').replace('{y}', y)} <button class="link" data-act="hygo" data-v="${y}">${T('hy_due_go')}</button></p>`).join('');
  }
  function holidayCard() {
    const R = C.mergeRules(S.rules), y = hyear(), o = (S.rules.dayOrders && S.rules.dayOrders[y]) || {};
    if (!Array.isArray(S.rules.workDays)) S.rules.workDays = JSON.parse(JSON.stringify(R.workDays || []));   // the starting list becomes the person's own list, so the boxes below can edit it
    if (!Array.isArray(S.rules.satRules)) S.rules.satRules = [];
    const inY = h => !h.d || yOf(h) === y;   // a row that has no date yet is shown in every year until it gets one
    const byD = (a, b) => (a.h.d || '9999') < (b.h.d || '9999') ? -1 : 1;
    const H = (S.holidays || []).map((h, i) => ({ h, i })).filter(x => inY(x.h)).sort(byD);
    const W = S.rules.workDays.map((h, i) => ({ h, i })).filter(x => inY(x.h)).sort(byD);
    const SR = S.rules.satRules.map((h, i) => ({ h, i })).sort((a, b) => (a.h.from || '9999') < (b.h.from || '9999') ? -1 : 1);
    const dateIn = (p, d) => `<input type="text" inputmode="numeric" maxlength="10" data-p="${p}" data-t="d" value="${d ? esc(C.fmtDMY(d)) : ''}" placeholder="dd-mm-yyyy" autocomplete="off">`;
    const satSel = [['none', T('hol_sat_none')], ['24', T('hol_sat_24')], ['all', T('hol_sat_all')]];
    const dayCount = card(BI('hol_title'), `
      <label class="chk"><input type="checkbox" data-p="R.lvSun" data-t="b"${R.lvSun !== false ? ' checked' : ''}> ${T('hol_sun')}</label>
      <label class="f"><span>${T('hol_sat')}</span><select data-p="R.lvSat" data-t="s">${selOpts(satSel, R.lvSat)}</select></label>
      <label class="chk"><input type="checkbox" data-p="R.lvExclDef" data-t="b"${R.lvExclDef ? ' checked' : ''}> ${T('hol_def')}</label>
      <h3>${T('sat_h')}</h3><p class="note">${T('sat_note')}</p>
      ${SR.length ? SR.map(({ h, i }) => `<div class="satrow">${dateIn('R.satRules.' + i + '.from', h.from)}<select data-p="R.satRules.${i}.v" data-t="s" aria-label="${T('hol_sat')}">${selOpts(satSel, h.v || '24')}</select><button class="x" data-act="delsat" data-v="${i}" aria-label="${T('delete')}">✕</button></div>`).join('') : `<p class="mut">${T('sat_none')}</p>`}
      <div class="quick"><button class="btn small" data-act="addsat">+ ${T('sat_add')}</button></div>`);
    const yearCard = card(T('hy_h'), `<p class="note">${T('hy_note')}</p>
      <div class="selrow"><label class="f"><span>${T('ry_year')}</span><select data-act="hysel">${hyYears().map(v => `<option value="${v}"${v === y ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div id="hyStat" class="hystat">${hyStat(y)}</div>
      <div class="grid2"><label class="f"><span>${T('hy_ord_no')}</span><input type="text" data-p="DO.no" data-t="t" value="${esc(o.no || '')}" placeholder="${esc(T('hy_ord_ph').replace('{y}', y))}" autocomplete="off"></label>
        <label class="f"><span>${T('hy_ord_dt')}</span>${dateIn('DO.dt', o.dt)}</label></div>
      <h3>${T('hol_list')} · ${y}</h3>
      ${H.length ? H.map(({ h, i }) => `<div class="holrow">${dateIn('H.' + i + '.d', h.d)}<input type="text" data-p="H.${i}.n" data-t="t" value="${esc(h.n)}" placeholder="${T('hol_name')}" autocomplete="off"><button class="x" data-act="delhol" data-v="${i}" aria-label="${T('delete')}">✕</button></div>`).join('') : `<p class="mut">${T('hol_none')}</p>`}
      <div class="quick"><button class="btn small" data-act="addhol">+ ${T('hol_add')}</button>${C.HOL_KA && C.HOL_KA[y] ? `<button class="btn small" data-act="holload" data-v="${y}">${T('hol_load')} ${y}</button>` : ''}<button class="btn small" data-act="holcopy">${T('hy_copy')}</button></div>
      <p class="note">${T('hol_load_note')}</p>
      <h3>${T('wd_h')} · ${y}</h3><p class="note">${T('wd_note')}</p>
      ${W.length ? W.map(({ h, i }) => `<div class="wdrow">${dateIn('R.workDays.' + i + '.d', h.d)}<input type="text" data-p="R.workDays.${i}.n" data-t="t" value="${esc(h.n)}" placeholder="${T('wd_name')}" autocomplete="off"><button class="x" data-act="delwd" data-v="${i}" aria-label="${T('delete')}">✕</button></div>`).join('') : `<p class="mut">${T('wd_none')}</p>`}
      <div class="quick"><button class="btn small" data-act="addwd">+ ${T('wd_add')}</button></div>`);
    return dayCount + yearCard;
  }
  /* ---- the court calendar: High Court of Karnataka (sitting and non-sitting days, restricted holidays, vacations) ---- */
  const byDate = k => (a, b) => (a.h[k] || '9999') < (b.h[k] || '9999') ? -1 : 1;
  function courtSummary(y) {
    const cy = C.courtYear(y, S.rules, S.holidays), t = cy.tot;
    const row = (l, m, cls) => `<tr${cls ? ` class="${cls}"` : ''}><th>${l}</th><td class="s">${m.sitting}</td><td>${m.non}</td><td>${m.sun}</td><td>${m.sat}</td><td>${m.hol}</td><td>${m.vac}</td></tr>`;
    return `<div class="mtabwrap"><table class="ccsum"><thead><tr><th>${y}</th><th>${T('cc_c_sit')}</th><th>${T('cc_c_non')}</th><th>${T('cc_c_sun')}</th><th>${T('cc_c_sat')}</th><th>${T('cc_c_hol')}</th><th>${T('cc_c_vac')}</th></tr></thead>
      <tbody>${cy.months.map(m => row(mName(y + '-' + C.pad(m.mo), true), m)).join('')}</tbody><tfoot>${row(T('total'), t, 'tot')}</tfoot></table></div>
      <p class="note">${T('cc_sum_note').replace('{n}', t.decl)}</p>`;
  }
  function courtCard() {
    const R = C.mergeRules(S.rules), y = hyear(), ys = String(y);
    if (!Array.isArray(S.rules.rhList)) S.rules.rhList = JSON.parse(JSON.stringify(R.rhList || []));
    if (!Array.isArray(S.rules.vac)) S.rules.vac = JSON.parse(JSON.stringify(R.vac || []));
    const dateIn = (p, d) => `<input type="text" inputmode="numeric" maxlength="10" data-p="${p}" data-t="d" value="${d ? esc(C.fmtDMY(d)) : ''}" placeholder="dd-mm-yyyy" autocomplete="off">`;
    const RH = S.rules.rhList.map((h, i) => ({ h, i })).filter(x => !x.h.d || x.h.d.slice(0, 4) === ys).sort(byDate('d'));
    const V = S.rules.vac.map((h, i) => ({ h, i })).filter(x => !x.h.from || x.h.from.slice(0, 4) === ys).sort(byDate('from'));
    const ly = C.leaveYear(S.leaves, S.rules, y), hc = C.HC_CAL[y], hasHol = (S.holidays || []).some(h => yOf(h) === y);
    return card(BI('cc_title'), `<p class="note">${T('cc_note')}</p>
      <div class="selrow"><label class="f"><span>${T('ry_year')}</span><select data-act="hysel">${hyYears().map(v => `<option value="${v}"${v === y ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
      ${hc ? `<button class="btn pri block" data-act="hcload" data-v="${y}">${T('cc_load')} ${y}</button><p class="note">${T('cc_load_note')}</p>` : `<p class="note">${T('cc_nocal').replace('{y}', y)}</p>`}
      <h3>${T('cc_sum_h')} · ${y}</h3>
      ${hasHol ? '' : `<p class="note gold">${T('cc_sum_nohol').replace('{y}', y)}</p>`}
      ${courtSummary(y)}
      <h3>${T('lt_RH')} · ${y}</h3><p class="note">${T('cc_rh_note')} ${T('cc_rh_used').replace('{u}', ly.rh.used).replace('{t}', ly.rh.total)}</p>
      ${RH.length ? RH.map(({ h, i }) => `<div class="holrow">${dateIn('R.rhList.' + i + '.d', h.d)}<input type="text" data-p="R.rhList.${i}.n" data-t="t" value="${esc(h.n)}" placeholder="${T('cc_rh_name')}" autocomplete="off"><button class="x" data-act="delrh" data-v="${i}" aria-label="${T('delete')}">✕</button></div>`).join('') : `<p class="mut">${T('cc_rh_none')}</p>`}
      <div class="quick"><button class="btn small" data-act="addrh">+ ${T('cc_rh_add')}</button></div>
      <h3>${T('cc_vac_h')} · ${y}</h3><p class="note">${T('cc_vac_note')}</p>
      ${V.length ? V.map(({ h, i }) => `<div class="vacbox"><div class="holrow vac"><input type="text" data-p="R.vac.${i}.n" data-t="t" value="${esc(h.n)}" placeholder="${T('cc_vac_name')}" autocomplete="off"><button class="x" data-act="delvac" data-v="${i}" aria-label="${T('delete')}">✕</button></div>
        <div class="grid2"><label class="f"><span>${T('la_from')}</span>${dateIn('R.vac.' + i + '.from', h.from)}</label><label class="f"><span>${T('la_to')}</span>${dateIn('R.vac.' + i + '.to', h.to)}</label></div></div>`).join('') : `<p class="mut">${T('cc_vac_none')}</p>`}
      <div class="quick"><button class="btn small" data-act="addvac">+ ${T('cc_vac_add')}</button></div>
      <label class="chk"><input type="checkbox" data-p="R.vacOff" data-t="b"${R.vacOff !== false ? ' checked' : ''}> ${T('cc_vacoff')}</label>
      ${hc ? `<p class="note">${T('cc_n' + String(y).slice(2))}</p>` : ''}`);
  }
  /* A short view of the court calendar on the Leave screen: sitting days, vacations, and the restricted holidays with what was taken */
  function courtBrief(y) {
    const R = C.mergeRules(S.rules), ys = String(y), hset = new Set((S.holidays || []).map(h => h && h.d).filter(Boolean));
    const vacs = (R.vac || []).filter(v => v && v.from && v.from.slice(0, 4) === ys).sort((a, b) => a.from < b.from ? -1 : 1);
    const rhs = (R.rhList || []).filter(h => h && h.d && h.d.slice(0, 4) === ys).sort((a, b) => a.d < b.d ? -1 : 1);
    const go = `<button class="link" data-act="hygo" data-v="${y}">${T('cc_open')}</button>`;
    if (!vacs.length && !rhs.length) return card(BI('cc_brief_h'), `<p class="note gold">${T('cc_brief_none').replace('{y}', y)} ${go}</p>`);
    const t = C.courtYear(y, S.rules, S.holidays).tot, ly = C.leaveYear(S.leaves, S.rules, y), wd = WD[S.lang === 'en' ? 'en' : 'kn'];
    const taken = d => S.leaves.some(l => l && l.t === 'RH' && C.lvCounts(l) && l.from <= d && (l.to || l.from) >= d);
    return card(BI('cc_brief_h'), `
      <div class="ln"><span>${T('cc_sit_l')}</span><b>${t.sitting}</b></div><div class="ln"><span>${T('cc_non_l')}</span><b>${t.non}</b></div>
      ${vacs.map(v => `<div class="ln"><span>${esc(v.n || T('cc_vac_s'))}<br><small>${C.fmtDMY(v.from)} → ${C.fmtDMY(v.to || v.from)}</small></span><b class="nw">${C.leaveDays(v.from, v.to || v.from, S.rules, S.holidays, true)} <small>${T('cc_vac_days')}</small></b></div>`).join('')}
      ${rhs.length ? `<details class="rhd"><summary>${T('lt_RH')} · ${ly.rh.bal} / ${ly.rh.total} ${T('cc_rh_left')}</summary>${rhs.map(h => {
        const off = C.isOffDay(h.d, R, hset), tk = taken(h.d);
        return `<div class="ln"><span>${C.fmtDMY(h.d).slice(0, 5)} ${wd[new Date(h.d + 'T00:00:00Z').getUTCDay()]} · ${esc(h.n)}</span><b>${tk ? pill(T('cc_rh_taken'), 'ok') : off ? `<small class="mut">${T('cc_rh_off')}</small>` : ''}</b></div>`;
      }).join('')}</details>` : ''}
      <p class="note">${go}</p>`);
  }
  function rulesLeave() {
    const whoName = w => T('who_' + w);
    const types = C.LEAVE_TYPES.filter(t => t.c !== 'OTH').map(t => `<div class="entry"><div><b>${lname(t.c)}</b>
      <div class="mut">${whoName(t.who)}${payLabel(t.pay) ? ' · ' + payLabel(t.pay) : ''} · ${limitText(t.c)}</div>
      <div class="mut">${T('lh_' + t.c)}</div></div>${pill(RSTATUS[t.c] ? T('basis_rep') : T('confirm_it'), RSTATUS[t.c] ? 'ok' : 'gold')}</div>`).join('');
    return `<section class="banner gold"><p>${T('rules_warn')}</p></section>` +
      card(T('leave_rules'), `<div class="grid2">
        ${numField('R.cl', T('r_cl'))}${numField('R.rh', T('r_rh'))}
        ${numField('R.elCredit', T('r_elcredit'))}${numField('R.elMax', T('r_elmax'))}
        ${numField('R.elEncMaxYr', T('r_enc'))}${numField('R.hplCredit', T('r_hplcredit'))}
        ${numField('R.lndMax', T('r_lndmax'))}${numField('R.retAge', T('ret_age'))}
        ${numField('R.mlDays', T('r_mldays'))}${numField('R.mcDays', T('r_mcdays'))}
        ${numField('R.adDaysF', T('r_addf'))}${numField('R.adDaysM', T('r_addm'))}
        ${numField('R.plDays', T('r_pldays'))}${numField('R.smDays', T('r_smdays'))}
        ${gender() === 'M' ? '' : numField('R.mensMonth', T('r_mensmonth')) + numField('R.mensYear', T('r_mensyear')) + numField('R.mensAgeMin', T('r_mensagemin')) + numField('R.mensAgeMax', T('r_mensagemax'))}
      </div>`) +
      rulesYearCard() + holidayCard() + courtCard() +
      card(T('opening_bal'), `<div class="grid2">${dateField('R.leaveFrom', T('r_leavefrom'))}<span></span></div><div class="grid2">
        ${dateField('EO.date', T('el_open_on'))}${numField('EO.bal', T('el_open_bal'))}
        ${dateField('HO.date', T('hpl_open_on'))}${numField('HO.bal', T('hpl_open_bal'))}
      </div><p class="note">${T('el_open_note')}</p>`) +
      card(T('kinds'), types + `<p class="note">${T('kinds_note')}</p>`);
  }

  function slabEditor(key, label) {
    const arr = TC()[key];
    return `<h3>${label}</h3><div class="slab hd"><span>${T('from')} → ${T('to')} (₹)</span><span></span><span>%</span><i></i></div>` + arr.map((x, i) => {
      const prev = i ? arr[i - 1][0] : 0, last = i === arr.length - 1;
      return `<div class="slab"><span>${last ? `${T('above')} ${n0(prev)}` : `${n0(prev)} →`}</span>
        ${last ? '<i></i>' : `<input type="text" inputmode="numeric" autocomplete="off" aria-label="${T('upto')}" data-slab="${key}:${i}:l" value="${x[0]}">`}
        <input type="text" inputmode="decimal" autocomplete="off" aria-label="%" data-slab="${key}:${i}:r" value="${+(x[1] * 100).toFixed(2)}"><em>%</em></div>`;
    }).join('');
  }
  function setSlab(el) {
    const [key, i, f] = el.dataset.slab.split(':'), idx = +i;
    const cur = C.slabsToJSON(TC()[key]);
    const x = parseFloat(String(el.value).replace(/,/g, ''));
    if (!isFinite(x) || x < 0) { toast(T('bad_num')); return render(true); }
    if (f === 'l') {
      cur[idx].l = x;
      const okOrder = cur.every((s, j) => j === 0 || s.l == null || cur[j - 1].l == null || s.l > cur[j - 1].l);
      if (!okOrder) { toast(T('slab_order')); return render(true); }
    } else cur[idx].r = Math.round(x * 100) / 10000;
    fyCfg()[key] = cur;
    Store.touch('profile'); Store.save(); render(true);
  }
  function taxRevCard() {
    const t = taxState(UI.fy), kn = S.lang !== 'en', b = C.fmtDMY(t.budget), p = t.packYear == null ? '' : C.fyLabel(t.packYear);
    const msg = T('tx_st_' + t.st).replace('{b}', b).replace('{p}', p).replace('{d}', t.at ? C.fmtDMY(t.at) : '');
    return card(T('tx_rev_h') + ' · ' + C.fyLabel(UI.fy), `<p class="note${t.due ? ' gold' : ''}">${msg}</p>${t.note ? `<p class="note small">${esc(t.note[kn ? 0 : 1])}</p>` : ''}
      ${t.due || t.st === 'carried' ? `<button class="btn small" data-act="taxsame" data-v="${UI.fy}">${T('tx_same_btn')}</button>` : ''}
      <p class="note small">${T('tx_auto_note')}</p>`);
  }
  function rulesTax() {
    const X = TC();
    return `<section class="banner gold"><p>${T('tax_cfg_warn')}</p></section>` +
      card('', `<div class="selrow"><label class="f"><span>${T('fy')}</span><select data-act="fysel">${fyOpts()}</select></label>
        <button class="btn small" data-act="taxcopy">${T('tax_copy')}</button></div>
        <p class="note">${T('tax_fy_note')} ${(S.taxCfgFy || {})[UI.fy] ? T('tax_fy_own') : T('tax_fy_base')}</p>`) + taxRevCard() +
      card(`${T('r_tax')} · ${C.fyLabel(UI.fy)}`, slabEditor('newSlabs', T('new_reg')) + slabEditor('oldSlabs', T('old_reg')) +
        `<h3>${T('std_title')}</h3><div class="grid2">${numField('TX.stdNew', T('std_new'))}${numField('TX.stdOld', T('std_old'))}</div>
         <h3>${T('rebate_title')}</h3><div class="grid2">
         ${numField('TX.rebateNew.upto', T('rebate_new_upto'))}${numField('TX.rebateNew.max', T('rebate_new'))}
         ${numField('TX.rebateOld.upto', T('rebate_old_upto'))}${numField('TX.rebateOld.max', T('rebate_old'))}</div>
         <h3>${T('caps_title')}</h3><div class="grid2">
         ${pctField('TX.cess', T('r_cess'))}${numField('TX.cap80C', sec('{s_c80c}'))}
         ${numField('TX.cap80Dself', T('r_80dself'))}${numField('TX.cap80Dpar', T('r_80dpar'))}
         ${numField('TX.cap80DparSenior', T('r_80dparsr'))}${numField('TX.cap80TTA', sec('{s_tta}'))}
         ${numField('TX.capHomeLoanInt', T('r_hlint'))}</div>
         <p class="note">${T('tax_rules_note')}</p>
         <button class="btn danger" data-act="taxreset">${T('tax_reset')}</button>`) + lawEditor();
  }
  const LAWDESC = {
    rebate: ['ರಿಬೇಟ್', 'Rebate'], std: ['ಸ್ಟ್ಯಾಂಡರ್ಡ್ ಡಿಡಕ್ಷನ್', 'Standard deduction'], sal: ['ಸಂಬಳದ ಕಡಿತಗಳು', 'Deductions from salary'], pt: ['ವೃತ್ತಿ ತೆರಿಗೆ', 'Professional tax'],
    ex10: ['ವಿನಾಯಿತಿ ಆದಾಯ', 'Exempt incomes'], hra: ['HRA ವಿನಾಯಿತಿ', 'HRA exemption'], le: ['ರಜೆ ನಗದೀಕರಣ ವಿನಾಯಿತಿ', 'Leave encashment exemption'],
    c6a: ['ಕಡಿತಗಳ ಅಧ್ಯಾಯ', 'Deductions chapter'], c80c: ['ಉಳಿತಾಯ ಕಡಿತ', 'Savings deduction'], c80ccd1: ['NPS ನೌಕರರ ವಂತಿಗೆ', 'NPS employee'],
    nps1b: ['NPS ಹೆಚ್ಚುವರಿ', 'NPS additional'], nps2: ['NPS ಸರ್ಕಾರದ ವಂತಿಗೆ', 'NPS employer'], d80d: ['ಆರೋಗ್ಯ ವಿಮೆ', 'Health insurance'], d80e: ['ಶಿಕ್ಷಣ ಸಾಲ ಬಡ್ಡಿ', 'Education loan interest'],
    d80g: ['ದಾನ', 'Donations'], tta: ['ಉಳಿತಾಯ ಬಡ್ಡಿ', 'Savings interest'], relief: ['ಬಾಕಿ ವೇತನ ರಿಲೀಫ್', 'Relief for arrears'], f10e: ['ರಿಲೀಫ್ ಫಾರ್ಮ್', 'Relief form'],
    newreg: ['ಹೊಸ ತೆರಿಗೆ ಪದ್ಧತಿ', 'New regime'], tds: ['ಸಂಬಳದ TDS', 'TDS on salary'], form16: ['TDS ಪ್ರಮಾಣಪತ್ರ', 'TDS certificate']
  };
  function lawEditor() {
    const kn = S.lang !== 'en';
    const rows = Object.keys(C.LAW_2025).filter(k => k !== 'c80ccc').map(k =>
      textField('LW.s2025.' + k, `${C.LAW_1961[k]} · ${LAWDESC[k] ? LAWDESC[k][kn ? 0 : 1] : k}`, { ph: C.LAW_2025[k] })).join('');
    return card(T('law_title'), `<p class="note">${T('law_note')}</p>
      <div class="grid2">${numField('LW.from', T('law_from'), { ph: String(C.LAW_FROM) })}</div>
      <h3>${T('law_sections')}</h3><div class="grid2">${rows}</div>
      <button class="btn ghost" data-act="lawreset">${T('law_reset')}</button>`);
  }
  function rulesNps() {
    return card(T('r_nps'), `<h3>${T('nps_contrib')}</h3><div class="grid2">
        ${numField('R.npsEmp', T('r_npsemp'))}${numField('R.npsEr', T('r_npser'))}</div>
        <h3>${T('nps_limits')}</h3><div class="grid2">
        ${pctField('TX.npsEmployeePct', T('r_nps1'))}${pctField('TX.npsEmployerPct', T('r_nps2'))}
        ${numField('TX.cap80CCD1B', sec('{s_nps1b}'), { wide: 1 })}</div>
        <p class="note">${T('nps_note')}</p>`);
  }
  function rulesOrders() {
    const ad = (area, title, date, note, mine) => `<div class="entry"><div><b>${title}</b> ${pill(nameOf(AREAS(), area))}
      <div class="mut">${date ? C.fmtDMY(date) : ''}${note ? (date ? ' · ' : '') + note : ''}</div></div>${mine ? `<button class="x" data-act="delorder" data-v="${mine}" aria-label="${T('delete')}">✕</button>` : ''}</div>`;
    return card(T('r_orders'), `<p class="note">${T('orders_note')}</p>` +
      S.orders.map(o => ad(o.area, esc(o.title), o.date, esc([o.no, o.note].filter(Boolean).join(' · ')), o.id)).join('') +
      `<details class="add"><summary>+ ${T('add_order')}</summary><div class="grid2">
        <label class="f wide"><span>${T('o_title')}</span><input type="text" id="go-t" autocomplete="off"></label>
        <label class="f"><span>${T('o_no')}</span><input type="text" id="go-n" autocomplete="off"></label>
        ${dateRaw('go-d', T('date'), '')}
        <label class="f wide"><span>${T('o_area')}</span><select id="go-a">${selOpts(AREAS(), 'other')}</select></label>
        <label class="f wide"><span>${T('note')}</span><input type="text" id="go-x" autocomplete="off"></label>
      </div><button class="btn pri" data-act="addorder">${T('save')}</button></details>`) +
      card(T('o_known'), `<p class="note">${T('o_known_note')}</p>` + KNOWN_ORDERS.map(([a, t, d, n]) => ad(a, T(t), d, T(n))).join(''));
  }
  function addOrder() {
    const title = $('#go-t').value.trim(); if (!title) return toast(T('o_need_title'));
    S.orders.push({ id: Store.uid(), title, no: $('#go-n').value.trim(), date: C.parseDMY($('#go-d').value), area: $('#go-a').value, note: $('#go-x').value.trim() });
    Store.touch('profile'); Store.save(); toast(T('saved')); render(true);
  }

  function statusText() {
    return { demo: T('st_demo'), local: T(S.own ? 'st_own' : 'st_local'), syncing: T('st_syncing'), saved: T('st_saved'), error: T('st_error'), lsfail: T('st_lsfail') }[Store.status] || '';
  }
  function viewExport() {
    return card(T('export'), `<p>${T('export_text')}</p><button class="btn pri" data-act="export">${T('export_xlsx')}</button>`)
      + card(T('data_where'), `<p>${T('data_where_text')}</p><p class="note"><b>${T('status')}:</b> <span id="stText">${statusText()}</span></p>`)
      + (S.mode === 'demo' ? `<section class="banner"><p>${T(MINE() ? 'demo_note_mine' : 'demo_note')}</p>${Store.stay() ? '' : `<button class="btn pri" data-act="startreal">${T('start_real')}</button>`}</section>` : '');
  }

  /* ---------- Excel ---------- */
  async function exportXlsx() {
    if (!window.XLSX) return toast(T('xl_nolib'));
    const dl = await getDl();
    if (!dl) return toast(T('xl_nodl'));
    const fy = UI.fy, gpf = S.profile.pf === 'GPF';
    const wb = XLSX.utils.book_new();
    const head = ['Month', 'Basic', 'DA', 'HRA', 'CCA', 'Medical allowance', 'Special pay', 'Arrears & extras', 'Gross', 'KGID (3 bonds)', 'GPF', 'NPS', 'GIS', 'Prof. tax', 'Festival advance (FA)', 'KGID loan', 'Society RD', 'Society loan', 'LIC / insurance', 'Medical deduction', 'TDS', 'Other recovery', 'Total deductions', 'Net'];
    const rows = [head]; const tot = new Array(CV_N).fill(0);
    const dh = ['Month', 'KGID (3 bonds)', 'GPF', 'NPS', 'GIS', 'Prof. tax', 'Festival advance (FA)', 'KGID loan', 'Society RD', 'Society loan', 'LIC / insurance', 'Medical deduction', 'TDS', 'Other recovery', 'Total deductions'];
    const dr = [dh];
    C.fyMonths(fy).forEach(k => {
      const m = S.months[k], c = m ? cells(m) : null, lab = mName(k) + ' ' + k.slice(0, 4);
      if (!c) { rows.push([lab, 'not entered']); dr.push([lab, 'not entered']); return; }
      c.forEach((v, i) => { tot[i] += v; });
      rows.push([lab].concat(c)); dr.push([lab].concat(DK.map(i => c[i])));
    });
    rows.push(['Total'].concat(tot.map(C.r2))); dr.push(['Total'].concat(DK.map(i => C.r2(tot[i]))));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Statement ' + C.fyLabel(fy));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(dr), 'Deductions ' + C.fyLabel(fy));
    const ti = C.taxInputs(S, fy, UI.est), rn = C.computeTax(ti, 'new', TC()), ro = C.computeTax(ti, 'old', TC());
    const tr = [['Income from salary', 'New regime', 'Old regime']];
    [['Gross salary (incl. employer NPS)', 'gross'], ['HRA exempt', 'hraExempt'], ['Standard deduction', 'std'], ['Professional tax', 'pt'], ['Income from salary', 'salaryIncome'], ['Other income', 'otherInc'], ['Home loan interest', 'hpLoss'], ['Gross total income', 'gti'], ['Total Chapter VI-A', 'dedTotal'], ['Taxable income', 'taxable'], ['Tax on slabs', 'slabTax'], ['Rebate 87A / marginal relief', null], ['Cess', 'cess'], ['Total tax', 'total'], ['TDS deducted', 'tds'], ['Balance (+ pay / − refund)', 'balance']].forEach(([l, k]) => {
      tr.push([l, k ? C.r2(rn[k]) : C.r2(rn.rebate + rn.marginal), k ? C.r2(ro[k]) : C.r2(ro.rebate + ro.marginal)]);
    });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tr), 'Tax ' + C.fyLabel(fy));
    const lv = [['Type', 'From', 'To', 'Days', 'Amount', 'Note', 'Status', 'Sanction order']];
    S.leaves.slice().sort((a, b) => a.from < b.from ? -1 : 1).forEach(l => lv.push([l.t, C.fmtDMY(l.from), C.fmtDMY(l.to), l.days, l.amt || '', l.note || '', l.st || 'sanctioned', l.so || '']));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(lv), 'Leave');
    const sv = [['Date', 'Event', 'Post', 'Office', 'Basic', 'Note']];
    S.service.slice().sort((a, b) => a.date < b.date ? -1 : 1).forEach(x => sv.push([C.fmtDMY(x.date), x.type, x.post, x.office, x.basic || '', x.note || '']));
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sv), 'Service');
    const all = [['Financial year', 'Months entered', 'Gross', 'Deductions', 'Net', 'TDS']];
    fyList().forEach(y => { const yt = C.yearTotals(S.months, y, false); if (yt.entered) all.push([C.fyLabel(y), yt.entered, yt.acc.gross, yt.acc.ded, yt.acc.net, yt.acc.tds]); });
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(all), 'All years');
    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    try {
      await dl.save({ filename: 'Salary-Record-' + C.fyLabel(fy) + '.xlsx', data: new Blob([buf], { type: 'application/octet-stream' }) });
      toast(T('xl_done'));
    } catch (e) { const c = e && e.code; toast(c === 'declined' ? T('xl_declined') : c === 'host_unavailable' ? T('xl_host') : T('xl_fail')); }
  }

  /* ================= CALCULATORS, BACKUP, LOCK, RULE SETS (Update 2) ================= */
  const APP_VER = '2.8';
  /* a private copy that carries its owner's own salary history says so, instead of 'sample data' */
  const MINE = () => !!(window.PERSONAL_SEED && window.PERSONAL_SEED.hist) || !!S.own;
  const plGet = p => { const o = p.split('.').reduce((a, k) => (a == null ? a : a[k]), S.plan || {}); return o == null || o === '' ? '' : o; };
  const plN = (p, d) => { const v = plGet(p); return v === '' ? d : C.num(v); };
  const lm = () => UI.lm || today.slice(0, 7);
  function lastMonthKey() { return Object.keys(S.months).filter(k => C.monthTotals(S.months[k])).sort().pop() || ''; }
  const lastTotals = () => { const k = lastMonthKey(); return k ? C.monthTotals(S.months[k]) : null; };
  const CALCS = [['pr', 'cs_pr', 'cs_pr_s'], ['inc', 'cs_inc', 'cs_inc_s'], ['da', 'cs_da', 'cs_da_s'], ['loan', 'cs_loan', 'cs_loan_s'], ['adv', 'cs_adv', 'cs_adv_s'], ['fund', 'cs_fund', 'cs_fund_s'], ['ret', 'cs_ret', 'cs_ret_s'], ['el', 'cs_el', 'cs_el_s'], ['cert', 'cs_cert', 'cs_cert_s']];

  function viewCalc() {
    const back = `<button class="back" data-act="calcsub" data-v="">‹ ${T('calc')}</button>`;
    switch (UI.cs) {
      case 'pr': return back + calcPR();
      case 'inc': return back + calcInc();
      case 'da': return back + calcDA();
      case 'loan': return back + viewLoans();
      case 'adv': return back + calcAdv();
      case 'fund': return back + calcFund();
      case 'ret': return back + calcRet();
      case 'el': return back + calcEl();
      case 'cert': return back + calcCert();
    }
    return `<div class="menus">${CALCS.map(([v, t, s]) => `<button class="menu" data-act="calcsub" data-v="${v}"><b>${T(t)}</b><small>${T(s)}</small><i>›</i></button>`).join('')}</div>`;
  }
  const effField = () => dateRaw('cs-eff', T('cs_eff'), '', true);
  const resBox = html => `<div id="calcRes">${html}</div>`;

  /* ---- pay revision ---- */
  const scaleList = () => { const R = C.mergeRules(S.rules); return C.payScaleRows(R).filter(x => C.num(x.lo7) > 0 && C.num(x.hi7) > 0).map(x => ({ x, st: C.scaleStages(x.lo7, x.hi7, R.payMaster) })); };
  const scaleStagesOf = nm => { const f = scaleList().find(q => q.x.name === nm); return f ? f.st.join(' ') : ''; };
  const prInputs = () => ({ basic: C.num(plGet('pr.basic')) || C.num(lastBasic()), daMerge: C.num(plGet('pr.dam')), fit: C.num(plGet('pr.fit')), onDa: plGet('pr.on') !== '0', stages: String(plGet('pr.stages') || '').trim() || scaleStagesOf(plGet('pr.scale')), step: plGet('pr.step') });
  function prResult() {
    const o = prInputs(); if (!(o.basic > 0)) return `<p class="mut">${T('cs_need_basic')}</p>`;
    const r = C.payRevision(o);
    const how = r.how === 'stage' ? T('cs_how_stage') : r.how === 'step' ? T('cs_how_step').replace('{s}', n0(o.step)) : r.how === 'top' ? T('cs_how_top') : '';
    return `<div class="arsum">${kv(T('cs_old'), inr(r.old))}${kv(T('cs_merged'), '+ ' + inr(r.merged))}${kv(T('cs_fit'), '+ ' + inr(r.fit))}${kv(T('cs_raw'), inr(r.raw))}${kv(T('cs_new'), inr(r.nb), 'big')}${kv(T('cs_rise'), `${inr(r.rise)} (${r.risePct}%)`)}</div>${how ? `<p class="note">${how}</p>` : ''}`;
  }
  function calcPR() {
    return card(T('cs_pr'), `<p class="note">${T('cs_pr_note')}</p><div class="grid2">
      ${numField('PL.pr.basic', T('cs_basic'), { wide: true, ph: String(lastBasic() || 0), hint: T('cs_basic_h') })}
      ${numField('PL.pr.dam', T('cs_pr_dam'))}${numField('PL.pr.fit', T('cs_pr_fit'))}
      ${selField('PL.pr.on', T('cs_pr_on'), [['1', T('cs_pr_on1')], ['0', T('cs_pr_on0')]], true)}
      ${selField('PL.pr.scale', T('cs_pr_scale'), [['', T('cs_pr_scale0')]].concat(scaleList().map(q => [q.x.name, `${q.x.name}: ${n0(C.num(q.x.lo7))} – ${n0(C.num(q.x.hi7))}`])), true)}
      ${textField('PL.pr.stages', T('cs_stages'), { wide: true, ph: '42200 43500 44800' })}
      ${numField('PL.pr.step', T('cs_step'), { wide: true, ph: '100' })}</div><p class="note">${T('cs_stages_h')}</p>
      <button class="btn small" data-act="prpre">${T('cs_pr_preset')}</button><p class="note">${T('cs_pr_preset_h')}</p>`)
      + card(T('cs_result'), resBox(prResult()) + `<p class="note">${T('cs_est_note')}</p>`)
      + card(T('cs_to_svc'), `<div class="grid2">${effField()}</div><button class="btn pri" data-act="calcsvc" data-v="pr">${T('cs_to_svc')}</button>`);
  }

  /* ---- increment ---- */
  const incInputs = () => ({ basic: C.num(plGet('inc.basic')) || C.num(lastBasic()), pct: plGet('inc.pct'), step: plGet('inc.step'), stages: plGet('inc.stages') });
  function incResult() {
    const o = incInputs(); if (!(o.basic > 0)) return `<p class="mut">${T('cs_need_basic')}</p>`;
    const r = C.incrementCalc(o);
    const how = r.how === 'stage' ? T('cs_how_next') : r.how === 'top' ? T('cs_how_top2') : r.how === 'pct' ? T('cs_how_pct').replace('{s}', n0(C.num(o.step) || 100)) : '';
    return `<div class="arsum">${kv(T('cs_old'), inr(r.old))}${kv(T('cs_new'), inr(r.nb), 'big')}${kv(T('cs_rise'), inr(r.diff))}</div>${how ? `<p class="note">${how}</p>` : ''}`;
  }
  function calcInc() {
    return card(T('cs_inc'), `<p class="note">${T('cs_inc_note')}</p><div class="grid2">
      ${numField('PL.inc.basic', T('cs_basic'), { wide: true, ph: String(lastBasic() || 0), hint: T('cs_basic_h') })}
      ${numField('PL.inc.pct', T('cs_pct'))}${numField('PL.inc.step', T('cs_step'), { ph: '100' })}
      ${textField('PL.inc.stages', T('cs_stages'), { wide: true, ph: '42200 43500 44800' })}</div><p class="note">${T('cs_stages_h')}</p>`)
      + card(T('cs_result'), resBox(incResult()) + `<p class="note">${T('cs_est_note')}</p>`)
      + card(T('cs_to_svc'), `<div class="grid2">${effField()}</div><button class="btn pri" data-act="calcsvc" data-v="inc">${T('cs_to_svc')}</button>`);
  }
  function calcToSvc(kind) {
    const r = kind === 'pr' ? C.payRevision(prInputs()) : C.incrementCalc(incInputs());
    if (!(r.nb > 0)) return toast(T('cs_need_basic'));
    const dt = C.parseDMY($('#cs-eff').value); if (!dt) return toast(T('cs_need_eff'));
    const type = kind === 'pr' ? 'pay' : 'inc';
    ask(T('cs_svc_q').replace('{t}', nameOf(SVC(), type)).replace('{d}', C.fmtDMY(dt)).replace('{b}', n0(r.nb)), () => {
      S.service.push({ id: Store.uid(), date: dt, type, post: S.profile.desig || '', office: S.profile.office || '', basic: r.nb, note: T(kind === 'pr' ? 'cs_pr' : 'cs_inc') });
      Store.touch('profile'); Store.save(); toast(T('cs_svc_added'));
    });
  }

  /* ---- DA revision ---- */
  function daInputs() {
    const cur = C.rateOn(C.daTable(S.rules), today.slice(0, 7) + '-01');
    return { basic: C.num(plGet('da.basic')) || C.num(lastBasic()), oldP: plGet('da.old') === '' ? (cur == null ? 0 : cur) : C.num(plGet('da.old')), newP: C.num(plGet('da.new')) };
  }
  function daResult() {
    const o = daInputs(); if (!(o.basic > 0)) return `<p class="mut">${T('cs_need_basic')}</p>`;
    const b = Math.round(o.basic * o.oldP / 100), a = Math.round(o.basic * o.newP / 100), inc = a - b;
    const nps = S.profile.pf === 'GPF' ? 0 : Math.round(inc * C.num(S.rules.npsEmp) / 100);
    return `<div class="arsum">${kv(T('cs_da_before'), inr(b))}${kv(T('cs_da_after'), inr(a))}${kv(T('cs_da_inc'), inr(inc))}${kv(T('cs_da_nps'), '− ' + inr(nps))}${kv(T('cs_da_net'), inr(inc - nps), 'big')}</div>`;
  }
  function calcDA() {
    const cur = C.rateOn(C.daTable(S.rules), today.slice(0, 7) + '-01');
    return card(T('cs_da'), `${kv(T('cs_da_cur'), cur == null ? '–' : cur + '%')}<div class="grid2">
      ${numField('PL.da.basic', T('cs_basic'), { wide: true, ph: String(lastBasic() || 0), hint: T('cs_basic_h') })}
      ${numField('PL.da.old', T('cs_da_old'), { ph: cur == null ? '0' : String(cur) })}${numField('PL.da.new', T('cs_da_new'))}</div>`)
      + card(T('cs_result'), resBox(daResult()) + `<p class="note">${T('cs_est_note')}</p>`)
      + card(T('r_arrears'), `<p>${T('ar_intro')}</p><button class="btn pri" data-act="rgo" data-v="arrears">${T('cs_da_go')}</button>`);
  }

  /* ---- loans and recoveries ---- */
  /* the loan as the calculator wants it: `cnt` here is the number of instalments, `n` the name */
  const lnIn = l => ({ amt: l.amt, rate: l.rate, n: l.cnt, n2: l.cnt2, start: l.start, method: l.method });
  function schHtml(sc, hi) {
    return `<details><summary>${T('cs_ln_sched')}</summary><div class="scroll"><table class="cmp ar"><thead><tr><th>${T('cs_c_no')}</th><th>${T('cs_c_mo')}</th><th class="r">${T('cs_c_prin')}</th><th class="r">${T('cs_c_int')}</th><th class="r">${T('cs_c_pay')}</th><th class="r">${T('cs_c_bal')}</th></tr></thead><tbody>${sc.rows.map(x => `<tr class="${x.mk === hi ? 'sub' : ''}"><td>${x.i}</td><td>${mName(x.mk, true)} ${x.mk.slice(2, 4)}</td><td class="r">${n0(x.prin)}</td><td class="r">${n0(x.interest)}</td><td class="r">${n0(x.pay)}</td><td class="r">${n0(x.close)}</td></tr>`).join('')}</tbody></table></div></details>`;
  }
  function loanResult(l) {
    const sc = C.loanSchedule(lnIn(l));
    if (!sc.rows.length) return `<p class="mut">${T('cs_ln_need')}</p>`;
    const st = C.loanState(lnIn(l), lm());
    const sch = schHtml(sc, lm());
    return `<div class="arsum two">${kv(T('cs_ln_pay'), inr(sc.first))}${kv(T('cs_ln_int'), inr(sc.interest))}${kv(T('cs_ln_tot'), inr(sc.total))}
      ${kv(T('cs_ln_paid'), `${st.paid} / ${st.n}`)}${kv(T('cs_ln_left'), st.left)}${kv(T(l.method === 'adv' ? 'cs_adv_out' : 'cs_ln_out') + ' · ' + T('cs_ln_asof').replace('{m}', mName(lm(), true) + ' ' + lm().slice(0, 4)), inr(st.outstanding), 'big')}${kv(T('cs_ln_end'), mName(st.endMk, true) + ' ' + st.endMk.slice(0, 4))}</div>${l.method === 'adv' ? `<p class="note">${T('cs_adv_split').replace('{n}', sc.rows.filter(x => x.ph === 'P').length)}</p>` : ''}${sch}`;
  }
  function loanCard(l, i) {
    const nm = (l.n && String(l.n).trim()) || T('cs_ln_def');
    return `<section class="card loan"><h2>${esc(nm)}</h2><div class="grid2">
      ${textField('LO.' + i + '.n', T('cs_ln_name'), { wide: true, max: 40 })}
      ${numField('LO.' + i + '.amt', T('cs_ln_amt'))}${numField('LO.' + i + '.rate', T('cs_ln_rate'))}
      ${numField('LO.' + i + '.cnt', T(l.method === 'adv' ? 'cs_ln_cnt_adv' : 'cs_ln_cnt'))}${l.method === 'adv' ? numField('LO.' + i + '.cnt2', T('cs_ln_cnt2')) : ''}
      <label class="f"><span>${T('cs_ln_start')}</span><input type="month" data-p="LO.${i}.start" data-t="t" value="${esc(l.start || '')}"></label>
      ${selField('LO.' + i + '.method', T('cs_ln_m'), [['emi', T('cs_ln_emi')], ['prin', T('cs_ln_prin')], ['free', T('cs_ln_free')], ['adv', T('cs_ln_adv')]], true)}</div>
      <div id="lnres-${i}">${loanResult(l)}</div>
      <div class="rfoot"><button class="btn small" data-act="lnapply" data-v="${esc(l.id)}">${T(l.adv === 'fest' ? 'adv_apply_fa' : 'cs_ln_apply').replace('{m}', mName(lm(), true) + ' ' + lm().slice(0, 4))}</button><button class="btn small danger" data-act="lndel" data-v="${esc(l.id)}">${T('delete')}</button></div></section>`;
  }
  function viewLoans() {
    return card(T('cs_loan'), `<p class="note">${T('cs_ln_note')}</p>
      <div class="grid2"><label class="f wide"><span>${T('cs_ln_month')}</span><input type="month" id="ln-mk" value="${esc(lm())}"></label></div>
      ${S.loans.length ? '' : `<p class="mut">${T('cs_ln_none')}</p>`}<button class="btn pri" data-act="lnadd">${T('cs_ln_add')}</button>`)
      + S.loans.map(loanCard).join('');
  }
  function loanApply(id) {
    const l = S.loans.find(x => x.id === id); if (!l) return;
    const mk = lm(), st = C.loanState(lnIn(l), mk);
    if (!st.payNow) return toast(T('cs_ln_noinst'));
    const m = S.months[mk]; if (!m || m.mode === 'gn') return toast(T('cs_ln_nomonth'));
    if (m.lock) return toast(T('lock_skip'));
    const nm = (l.n && String(l.n).trim()) || T('cs_ln_def');
    if (l.adv === 'fest') {   // the festival advance has a deduction head of its own
      m.d = m.d || {}; m.d.fa = st.payNow;
      Store.touch('m:' + mk); Store.save(); toast(T('adv_applied_fa')); return render(true);
    }
    m.rc = m.rc || [];
    const row = m.rc.find(r => r.lid === l.id);
    if (row) { row.a = st.payNow; row.n = nm; } else m.rc.push({ n: nm, a: st.payNow, lid: l.id });
    Store.touch('m:' + mk); Store.save(); toast(T('cs_ln_applied')); render(true);
  }

  /* ---- government advances (HBA etc.) ---- */
  function lastGross() { const t = lastTotals(); return t ? C.num(t.earn) : 0; }
  function advInputs() {
    const g = k => plGet('adv.' + k), mk = g('mk') || today.slice(0, 7), start = C.addMonthsKey(mk, 1);
    const sv = S.profile.doj ? C.span(S.profile.doj, mk + '-01') : null;
    const auto = (S.loans || []).filter(l => l.method === 'adv').reduce((a, l) => a + C.loanState(lnIn(l), start).payNow, 0);
    return {
      type: g('type') || 'hba', mk, start, pay: g('pay') === '' ? C.num(lastBasic()) : C.num(g('pay')), price: g('price'), less: g('less'), req: g('req'), prin: g('prin'), int: g('int'),
      svc: sv ? sv.y + sv.m / 12 : null, gross: g('gross') === '' ? lastGross() : C.num(g('gross')), others: C.r2(auto + C.num(g('other'))), auto
    };
  }
  function advResult() {
    const o = advInputs();
    if (!(o.pay > 0)) return `<p class="mut">${T('cs_need_basic')}</p>`;
    const r = C.advCalc(S.rules, o);
    if (!r) return `<p class="mut">${T('adv_noset')}</p>`;
    const t = r.t, yrs = v => { const mo = Math.round(v * 12); return `${Math.floor(mo / 12)} ${T('yr')} ${mo % 12} ${T('mo')}`; };
    const elig = r.el.map(x => {
      const txt = x.k === 'svc' ? (x.have == null ? T('adv_el_svc_unk').replace('{n}', x.need) : T('adv_el_svc').replace('{h}', yrs(x.have)).replace('{n}', x.need))
        : T(x.k === 'minb' ? 'adv_el_minb' : 'adv_el_maxb').replace('{h}', n0(x.have)).replace('{n}', n0(x.need));
      return x.ok === true ? `<p class="note ok">✓ ${txt}</p>` : x.ok === false ? `<p class="note"><b class="warn">✗ ${txt}</b></p>` : `<p class="note gold">? ${txt}</p>`;
    }).join('');
    const pName = p => p.k === 'mult' ? (C.num(t.round) > 0 && C.num(t.mult) < 1 ? T('adv_p_pct').replace('{m}', +(C.num(t.mult) * 100).toFixed(2)) : T('adv_p_mult').replace('{m}', +C.num(t.mult).toFixed(2))) : p.k === 'max' ? T('adv_p_max') : T('adv_p_price');
    const lim = r.parts.map(p => kv(pName(p), inr(p.v), p.v === r.lim ? 'big' : '')).join('');
    const rows = r.sc.rows, iRow = rows.find(x => x.ph === 'I'), cap = r.cap;
    const capNote = cap.limit > 0
      ? (cap.ok ? `<p class="note ok">${T('adv_cap_ok')}</p>` : `<p class="note"><b class="warn">${T('adv_cap_bad')}</b></p>`).replace(/\{p\}/g, cap.pct).replace('{u}', n0(cap.used)).replace('{l}', n0(cap.limit)).replace('{r}', n0(Math.max(0, cap.room)))
      : `<p class="note gold">${T('adv_cap_none')}</p>`;
    return `<p class="note">${T('cs_adv_note').replace('{o}', esc(r.set.order || '')).replace('{d}', r.set.from ? C.fmtDMY(r.set.from) : '–')}</p>
      <h3>${T('adv_elig')}</h3>${elig}<p class="note ${r.ok ? 'ok' : ''}">${r.ok ? '' : '<b class="warn">'}${T(r.ok ? 'adv_ok' : 'adv_no')}${r.ok ? '' : '</b>'}</p>
      <div class="arsum">${lim}</div>${r.needPrice ? `<p class="note gold">${T('adv_need_price')}</p>` : ''}${r.over ? `<p class="note gold">${T('adv_over')}</p>` : ''}
      <div class="arsum two">${kv(T('adv_amt'), inr(r.amt), 'big')}${kv(T('adv_rate'), r.rate > 0 ? r.rate + '%' : T('adv_free'))}
        ${kv(T('adv_prin_n'), r.prin ? `${r.prin} ${T('mo')} · ₹${n0(rows[0] ? rows[0].prin : 0)}` : '–')}${kv(T('adv_int_n'), iRow ? `${rows.filter(x => x.ph === 'I').length} ${T('mo')} · ₹${n0(iRow.pay)}` : '–')}
        ${kv(T('cs_ln_int'), inr(r.sc.interest))}${kv(T('cs_ln_tot'), inr(r.sc.total))}
        ${kv(T('adv_peak'), inr(r.peak))}${kv(T('cs_ln_end'), rows.length ? mName(rows[rows.length - 1].mk, true) + ' ' + rows[rows.length - 1].mk.slice(0, 4) : '–')}</div>
      ${r.rateKnown ? '' : `<p class="note gold">${T('adv_rate_none')}</p>`}
      ${capNote}${o.auto > 0 ? `<p class="note">${T('adv_cap_auto').replace('{a}', n0(o.auto))}</p>` : ''}
      ${r.sc.rows.length ? schHtml(r.sc, '') : ''}<p class="note">${T('adv_how')}</p>`;
  }
  function calcAdv() {
    const o = advInputs(), r0 = C.advCalc(S.rules, o), t = r0 && r0.t, cond = t ? T('adv_n_' + o.type) : '';
    return card(T('cs_adv'), `<div class="grid2">
      ${selField('PL.adv.type', T('adv_type'), C.ADV_TYPES.map(k => [k, T('adv_t_' + k)]), true)}
      <label class="f wide"><span>${T('adv_mk')}</span><input type="month" data-p="PL.adv.mk" data-t="t" value="${esc(o.mk)}"></label>
      ${numField('PL.adv.pay', T('cs_basic'), { wide: true, ph: String(lastBasic() || 0), hint: T('cs_basic_h') })}
      ${numField('PL.adv.price', T('adv_price'))}${numField('PL.adv.less', T('adv_less'))}
      ${numField('PL.adv.req', T('adv_req'), { wide: true, ph: r0 ? String(r0.lim) : '0' })}
      ${numField('PL.adv.prin', T('adv_prin'), { ph: r0 ? String(r0.maxP) : '0' })}${numField('PL.adv.int', T('adv_int'), { ph: r0 ? String(r0.maxI) : '0' })}
      ${numField('PL.adv.gross', T('adv_gross'), { wide: true, ph: String(lastGross()), hint: T('adv_gross_h') })}
      ${numField('PL.adv.other', T('adv_other'), { wide: true })}</div>
      <p class="note">${T('adv_pay_note')}</p>${cond ? `<p class="note"><b>${T('adv_conds')}:</b> ${cond}</p>` : ''}`)
      + card(T('cs_result'), resBox(advResult()) + `<p class="note">${T('cs_est_note')}</p>`)
      + card('', `<button class="btn pri" data-act="advsave">${T('adv_save')}</button>`);
  }
  function advSave() {
    const o = advInputs(), r = C.advCalc(S.rules, o);
    if (!r || !(r.amt > 0) || !r.ok || !r.sc.rows.length) return toast(T('adv_save_need'));
    S.loans.push({ id: Store.uid(), n: T('adv_t_' + o.type), amt: r.amt, rate: r.rate, cnt: r.prin, cnt2: r.int, start: r.start, method: 'adv', adv: o.type });
    Store.touch('profile'); Store.save(); toast(T('adv_saved')); UI.cs = 'loan'; render(true);
  }

  /* ---- GPF / NPS ---- */
  function fundRows() {
    return fyList().map(y => {
      let nps = 0, enps = 0, gpf = 0, n = 0;
      C.fyMonths(y).forEach(k => { const t = S.months[k] && C.monthTotals(S.months[k]); if (t) { n++; nps += t.nps; enps += t.enps; gpf += t.gpf; } });
      return { y, n, nps: C.r2(nps), enps: C.r2(enps), gpf: C.r2(gpf) };
    }).filter(r => r.n > 0);
  }
  function fundResult() {
    const rows = fundRows(), subs = {}; rows.forEach(r => { subs[r.y] = r.gpf; });
    const hasGpf = rows.some(r => r.gpf > 0);
    if (!hasGpf) return `<p class="mut">${T('cs_f_none_gpf')}</p>`;
    const g = C.gpfProject(plN('fund.gpfOpen', 0), subs, plN('fund.gpfRate', 0));
    return `<div class="scroll"><table class="cmp ar"><thead><tr><th>${T('cs_c_fy')}</th><th class="r">${T('cs_c_open')}</th><th class="r">${T('cs_c_sub')}</th><th class="r">${T('cs_c_int')}</th><th class="r">${T('cs_c_close')}</th></tr></thead><tbody>${g.rows.map(x => `<tr><td>${C.fyLabel(x.fy)}</td><td class="r">${n0(x.open)}</td><td class="r">${n0(x.sub)}</td><td class="r">${n0(x.interest)}</td><td class="r">${n0(x.close)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function calcFund() {
    const rows = fundRows();
    const tot = rows.reduce((t, r) => ({ nps: t.nps + r.nps, enps: t.enps + r.enps, gpf: t.gpf + r.gpf }), { nps: 0, enps: 0, gpf: 0 });
    const yr = rows.length ? `<div class="scroll"><table class="cmp ar"><thead><tr><th>${T('cs_c_fy')}</th><th class="r">${T('cs_f_nps')}</th><th class="r">${T('cs_f_enps')}</th><th class="r">${T('cs_f_gpf')}</th></tr></thead><tbody>${rows.map(r => `<tr><td>${C.fyLabel(r.y)}</td><td class="r">${n0(r.nps)}</td><td class="r">${n0(r.enps)}</td><td class="r">${n0(r.gpf)}</td></tr>`).join('')}<tr class="sub"><td>${T('cs_f_tot')}</td><td class="r">${n0(tot.nps)}</td><td class="r">${n0(tot.enps)}</td><td class="r">${n0(tot.gpf)}</td></tr></tbody></table></div>` : `<p class="mut">${T('cs_f_none')}</p>`;
    return card(T('cs_f_year'), yr)
      + (S.profile.pf === 'GPF' && !(tot.nps > 0) ? '' : card(T('cs_f_nps_h'), `${kv(T('cs_f_nps'), inr(tot.nps))}${kv(T('cs_f_enps'), inr(tot.enps))}${kv(T('cs_f_tot'), inr(tot.nps + tot.enps), 'big')}<p class="note">${T('cs_f_nps_note')}</p><button class="btn" data-act="calcsub" data-v="ret">${T('cs_ret')} ›</button>`))
      + (S.profile.pf !== 'GPF' && !(tot.gpf > 0) && !(plN('fund.gpfOpen', 0) > 0) ? '' : card(T('cs_f_gpf_h'), `<div class="grid2">${numField('PL.fund.gpfOpen', T('cs_f_open'), { wide: true })}${numField('PL.fund.gpfRate', T('cs_f_rate'), { wide: true, hint: T('cs_f_rate_h') })}</div>${resBox(fundResult())}<p class="note">${T('cs_f_gpf_note')}</p>${gpfLed().ok ? `<p class="note">${T('gp_feeds')}</p>` : ''}`));
  }

  /* ---- retirement benefits (KCSR): DCRG, pension and commutation, GPF or NPS, KGID, EL encashment ---- */
  /* a private copy can say its owner has no personal pay (js/personal.js); every other copy shows the field */
  const noPers = () => !!(window.PERSONAL_SEED && window.PERSONAL_SEED.noPersonalPay);
  function retData() {
    const p = S.profile, rd = retDate(); if (!rd || !p.doj) return null;
    const sv = C.span(p.doj, rd), months = sv.y * 12 + sv.m, half = Math.floor(months / 6);
    const left = rd > today ? C.span(today, rd) : { y: 0, m: 0 };
    return { rd, sv, months, half, left, leftMonths: left.y * 12 + left.m };
  }
  function fundGpfBal() {
    const led = gpfLed(); if (led.ok) return led.bal;
    const rows = fundRows(), subs = {}; rows.forEach(r => { subs[r.y] = r.gpf; });
    return rows.some(r => r.gpf > 0) ? C.gpfProject(plN('fund.gpfOpen', 0), subs, plN('fund.gpfRate', 0)).bal : plN('fund.gpfOpen', 0);
  }
  /* every number of the planner, from the profile, the rules and the boxes under the result */
  function retCalc() {
    const D = retData(); if (!D) return null;
    const R = S.rules, p = S.profile, t = lastTotals(), n = C.num, set = C.retSetOn(R, D.rd) || {}, A = R.retA || {};
    const scheme = plGet('ret.scheme') || (p.pf === 'GPF' ? 'GPF' : 'NPS'), isGpf = scheme === 'GPF';
    const incPct = plN('ret.inc', n(A.inc));
    const pj = C.projectBasic(n(lastBasic()), today, D.rd, { pct: incPct, step: 100, stages: plGet('inc.stages') });
    const basic = plGet('ret.basic') === '' ? pj.basic : n(plGet('ret.basic'));
    const spl = plN('ret.spl', n(R.spl)), pers = noPers() ? 0 : plN('ret.pers', 0), emolAuto = basic + spl + pers, emol = plN('ret.emol', emolAuto);
    const over = { gratFactor: plN('ret.fac', n(set.gratFactor)), gratMax: plN('ret.max', n(set.gratMax)), gratCap: plN('ret.cap', n(set.gratCap)), fullQs: plN('ret.full', n(set.fullQs)) };
    /* dearness relief on the pension is at the DA percentage of the employees; the gratuity may be worked on pay + DA when that option is on (the AG Karnataka pages count pay only) */
    const daNow = C.rateOn(C.daTable(R), today.slice(0, 7) + '-01'), da = plN('ret.da', daNow == null ? 0 : daNow);
    const gratDa = plGet('ret.gratDa') === true, daOn = v => v + (gratDa ? Math.round(v * da / 100) : 0), emolG = daOn(emol);
    const b = C.retBenefits({ dob: p.dob, doj: p.doj, ret: D.rd, emol, emolG, dr: da, adj: plN('ret.adj', 0), R, over }), K = b.K, K2 = over;
    const monthly = plGet('ret.monthly') === '' ? (t ? t.nps + t.enps : 0) : n(plGet('ret.monthly'));
    const np = C.npsProject({ corpus: plN('ret.corpus', 0), monthly, months: D.leftMonths, ret: plN('ret.ret', 8), growth: plN('ret.growth', 5), annPct: plN('ret.ann', 40), annRate: plN('ret.annr', 6) });
    const gpfNow = fundGpfBal(), gpfSub = plGet('ret.gpfSub') === '' ? (t ? t.gpf : 0) : n(plGet('ret.gpfSub'));
    const gf = C.gpfFuture({ bal: plN('ret.gpfBal', gpfNow), monthly: gpfSub, months: D.leftMonths, rate: plN('ret.gpfRate', n(A.gpfRate)), growth: plN('ret.gpfGrow', 0), startMk: C.addMonthsKey(today.slice(0, 7), 1) });
    /* EL encashment: the balance now (typed, or from the Leave screen, or an estimate from the joining day), the credits still to come to the retirement day, the limit, then the pay */
    const elTyped = plGet('ret.elNow'), elAvail = plN('ret.elAvail', 0), mx = plN('ret.encMax', n(R.elMax) || 300);
    const hasOpen = !!(S.elOpen && S.elOpen.date), elOpenAuto = hasOpen ? S.elOpen : p.doj ? { date: p.doj, bal: 0 } : null;
    const elNowAuto = elOpenAuto ? C.elLedger(elOpenAuto, S.leaves, R, today).bal : 0;
    const elSrc = elTyped !== '' ? { mode: 'typed', open: { date: today, bal: n(elTyped) } } : elOpenAuto ? { mode: hasOpen ? 'ledger' : 'est', open: elOpenAuto } : null;
    let enc = null;
    if (elSrc) {
      const now = C.elLedger(elSrc.open, S.leaves, R, today).bal, endL = C.elLedger(elSrc.open, S.leaves, R, D.rd);
      const fut = endL.rows.filter(e => e.kind === 'credit' && e.date > today);
      const futCred = C.r2(fut.reduce((a, e) => a + e.d, 0)), futLost = C.r2(fut.reduce((a, e) => a + (e.lost || 0), 0));
      const take = C.r2(Math.max(0, now + futCred - futLost - endL.bal) + elAvail);
      const bal = Math.max(0, C.r2(endL.bal - elAvail)), days = Math.max(0, Math.min(bal, mx));
      const daAmt = Math.round(basic * da / 100), perDay = C.r2((basic + spl + daAmt) / 30);
      enc = { mode: elSrc.mode, now, nFut: fut.length, perCred: fut.length ? fut[0].d : 0, futCred, futLost, take, bal, mx, days, daAmt, perDay, amt: Math.round(perDay * days), cap: n(R.elMax) || 300 };
    }
    /* KGID bonds: the bonus of each bond comes from the orders (rules), month by month from the bond's start day to the retirement day; a bonus typed for a bond replaces it */
    const nb = C.kgidCount(R, null), kg = [], kgRows = C.kgidRows(R), kgLast = kgRows.length ? kgRows[kgRows.length - 1].rate : 0, kgRate = plN('ret.kgRate', kgLast);
    for (let i = 0; i < nb; i++) {
      const sa = n(plGet('ret.kg.' + i + '.sa')), stTyped = plGet('ret.kg.' + i + '.st'), start = stTyped || p.doj, typed = plGet('ret.kg.' + i + '.bn') !== '';
      const kb = C.kgidBonus({ start, end: D.rd, R, rate: kgRate }), auto = C.r2(sa / 1000 * kb.per1000), bonus = typed ? n(plGet('ret.kg.' + i + '.bn')) : auto;
      kg.push({ sa, start, startTyped: !!stTyped, kb, auto, typed, bonus, bn: bonus, no: String(S.profile['kb' + (i + 1)] || ''), prem: n(plGet('ret.kg.' + i + '.prem')), last: String(plGet('ret.kg.' + i + '.last') || '') });
    }
    const kgTot = C.r2(kg.reduce((a, x) => a + x.sa + x.bonus, 0)), gis = plN('ret.gis', 0);
    const nbRule = C.npsBenOn(R, p.doj), nbOn = !!(nbRule && nbRule.dcrg !== '0'), dcrgSel = plGet('ret.dcrgN');
    const dcrgOn = isGpf || (dcrgSel === '1' ? true : dcrgSel === '0' ? false : nbOn), dcrg = dcrgOn ? b.grat.amt : 0;
    const lump = C.r2(dcrg + (isGpf ? b.commValue + gf.bal : np.lump) + (enc ? enc.amt : 0) + kgTot + gis);
    /* death gratuity if death came today, and on the retirement day's service and pay (KCSR rule 292) */
    const nowSv = p.doj ? C.span(p.doj, today) : { y: 0, m: 0 }, nowM = nowSv.y * 12 + nowSv.m, emNowG = daOn(n(lastBasic()) + spl + pers);
    const dgNow = C.deathGratuity({ emol: emNowG, months: nowM, K }), dgRet = C.deathGratuity({ emol: emolG, months: b.months, K });
    /* the ready reckoner: the last pays typed (or a standard list with the projected pay first) against 25, 30 and 33 years */
    const rkTxt = String(plGet('ret.rkBases') || ''), rkTyped = rkTxt.split(/[^0-9.]+/).map(Number).filter(x => x > 0);
    const rkBases = rkTyped.length ? rkTyped : [basic, 35000, 45000, 60000, 80000, 100000, 120000, 135000].filter((x, i, a) => x > 0 && a.indexOf(x) === i);
    const rk = C.dcrgReckoner({ R, on: D.rd, bases: rkBases, halves: [50, 60, 66], withDa: gratDa, daPct: da });
    return { D, R, K, K2, set, A, p, t, scheme, gratDa, emolG, dgNow, dgRet, nowM, emNowG, rk, rkTyped, isGpf, incPct, pj, basic, spl, pers, emolAuto, emol, b, np, monthly, gf, gpfNow, gpfSub, da, daNow, enc, kg, kgTot, kgLast, kgRate, gis, dcrgOn, dcrg, nbRule, nbOn, dcrgSel, elNowAuto, lump, pension: isGpf ? b.reduced : np.pension };
  }
  const stp = (label, formula, val, cls) => `<div class="stp ${cls || ''}"><span class="stl">${label}</span><b>${val}</b>${formula ? `<small>${formula}</small>` : ''}</div>`;
  /* the bonus order by order: the months each bond was in force in the period of an order, the rate of the order, then the bonus per Rs 1,000 and the amounts */
  function kgTable(X, f) {
    const all = X.kg.length ? X.kg[0].kb.rows : [], list = all.map((r, j) => ({ r, j })).filter(o => X.kg.some(x => x.kb.rows[o.j].months > 0));
    if (!list.length) return '';
    const lbl = r => r.est ? `<span style="white-space:nowrap">${C.fmtDMY(r.from)} →</span> <small>${T('rt_k_est')}</small>` : `${r.from.slice(0, 4)}–${r.to.slice(2, 4)}`;
    const body = list.map(o => `<tr class="${o.r.est ? 'est' : ''}"><td>${lbl(o.r)}</td><td class="r">${o.r.rate}</td>${X.kg.map(x => `<td class="r">${x.kb.rows[o.j].months}</td>`).join('')}</tr>`).join('');
    const sum = (k, fn, cls) => `<tr class="${cls || ''}"><td colspan="2">${T(k)}</td>${X.kg.map(fn).map(v => `<td class="r">${v}</td>`).join('')}</tr>`;
    const first = all.find(r => !r.est), after = all[all.length - 1], pre = X.kg.find(x => x.kb.noOrder > 0);
    return `<details class="kgd"><summary>${T('rt_k_tb_h')}</summary><p class="note">${T('rt_k_tb_p')}</p>
      <div class="scroll"><table class="cmp ar"><thead><tr><th>${T('rt_k_th_per')}</th><th class="r">${T('rt_k_th_rate')}</th>${X.kg.map((x, i) => `<th class="r">#${i + 1}</th>`).join('')}</tr></thead><tbody>${body}
      ${sum('rt_k_t_per', x => C.fmtINR(x.kb.per1000, true), 'sub')}${sum('rt_k_t_sa', x => n0(x.sa))}${sum('rt_k_t_bonus', x => n0(x.bonus))}${sum('rt_k_t_mat', x => n0(x.sa + x.bonus), 'sub')}</tbody></table></div></details>
      ${after && X.kg.some(x => x.kb.rows[all.length - 1].months > 0) ? `<p class="note gold">${f(T('rt_k_afterN'), { d: C.fmtDMY(after.from), r: C.fmtINR(after.rate) })}</p>` : ''}
      ${pre && first ? `<p class="note gold">${f(T('rt_k_pre'), { d: C.fmtDMY(first.from), m: pre.kb.noOrder })}</p>` : ''}`;
  }
  function retResult() {
    const X = retCalc(); if (!X) return `<p class="mut">${T('cs_r_noinfo')}</p>`;
    const { D, b, np, gf, enc, K2 } = X, f = (s, o) => Object.keys(o).reduce((a, k) => a.replace(new RegExp('\\{' + k + '\\}', 'g'), o[k]), s);
    const na = `<span class="mut">${T('rt_na')}</span>`, row = (k, v, on) => kv(T(k), on === false ? na : v);
    /* the sum up */
    const sum = `<p>${T('rt_intro')}</p><div class="arsum">
      ${kv(T('cs_r_date'), C.fmtDMY(D.rd))}${kv(T('rt_scheme'), T(X.isGpf ? 'rt_sch_gpf' : 'rt_sch_nps'))}</div>
      ${row('rt_s_dcrg', inr(b.grat.amt), X.dcrgOn)}${row('rt_s_comm', inr(b.commValue), X.isGpf)}${row('rt_s_gpf', inr(gf.bal), X.isGpf)}${row('rt_s_nps', inr(np.lump), !X.isGpf)}
      ${kv(T('rt_s_kgid'), inr(X.kgTot))}${kv(T('rt_s_el'), enc ? inr(enc.amt) : '–')}${kv(T('rt_s_gis'), inr(X.gis))}
      <div class="arsum">${kv(T('rt_s_lump'), inr(X.lump), 'big')}${kv(T(X.isGpf ? 'rt_s_pen' : 'rt_s_pen_nps'), inr(X.pension), 'big')}</div>
      ${X.isGpf && b.commPension > 0 ? `<p class="note">${f(T('rt_s_full'), { y: C.num(X.K.restore) })}: ${inr(b.pension)}</p>` : ''}
      ${X.isGpf && b.pension > 0 ? kv(T('rt_s_pen_dr').replace('{p}', X.da), inr(b.netNow)) : ''}
      <p class="note">${T('rt_summary_note')}</p>`;
    /* service and pay */
    const svc = `${stp(T('cs_r_qs'), `${C.fmtDMY(S.profile.doj)} → ${C.fmtDMY(D.rd)}${C.num(plGet('ret.adj')) ? ` (${C.num(plGet('ret.adj')) > 0 ? '+' : ''}${C.num(plGet('ret.adj'))} ${T('mo')})` : ''}`, `${b.svc.y} ${T('yr')} ${b.svc.m} ${T('mo')}`)}
      ${stp(T('rt_svc_qs'), T('rt_svc_qs_n').replace('{m}', b.months).replace('{h}', b.half), f(T('rt_svc_qs_v'), { h: b.qs, f: b.full }))}
      ${b.capped ? `<p class="note gold">${f(T('rt_svc_cap'), { f: b.full })}</p>` : ''}
      ${stp(T('rt_svc_basic'), '', inr(C.num(lastBasic())))}
      ${stp(T('rt_svc_proj'), f(T('rt_svc_proj_f'), { n: X.pj.n, p: X.incPct }), inr(X.basic))}
      ${stp(T(noPers() ? 'rt_svc_emol2' : 'rt_svc_emol'), `${inr(X.basic)} + ${inr(X.spl)}${noPers() ? '' : ' + ' + inr(X.pers)}`, inr(X.emol), 'big')}
      <p class="note">${T(noPers() ? 'rt_svc_emol_f2' : 'rt_svc_emol_f')}</p>
      ${stp(T('rt_svc_age'), `${C.fmtDMY(S.profile.dob)} → ${C.fmtDMY(D.rd)}`, b.age)}`;
    /* DCRG */
    const gr = b.grat, dcrg = `${X.dcrgOn ? '' : `<p class="note gold">${T('rt_dcrg_off')}</p>`}
      ${!X.isGpf && X.nbOn ? `<p class="note ok">${T('rt_d_src')}<br><small>${esc(X.nbRule.order || '')}</small></p>` : ''}
      ${X.gratDa ? stp(T('rt_d_0'), `${inr(X.emol)} + ${inr(X.emolG - X.emol)} DA ${X.da}%`, inr(X.emolG), 'big') + `<p class="note gold">${T('rt_d_da')}</p>` : ''}
      ${stp(T('rt_d_1'), `${inr(X.emolG)} × ${K2.gratFactor} × ${b.qsG}`, inr(gr.byService))}
      ${stp(f(T('rt_d_2'), { m: K2.gratMax }), `${inr(X.emolG)} × ${K2.gratMax}`, inr(gr.byMax))}
      ${stp(T('rt_d_3'), '', gr.cap > 0 ? inr(gr.cap) : '–')}
      ${stp(T('rt_d_4'), gr.limited ? T('cs_g_lim') : '', inr(gr.amt), 'big')}
      <p class="note">${T('rt_d_note')}</p>`;
    /* pension and commutation */
    const pen = `${X.isGpf ? '' : `<p class="note gold">${T('rt_p_na')}</p>`}${b.pensionOk ? '' : `<p class="note gold">${T('rt_p_min').replace('{n}', C.num(X.K.minSvc))}</p>`}
      ${stp(T('rt_p_1'), `${inr(X.emol)} × ${C.num(X.K.penPct)}% × ${b.qs} ÷ ${b.full}`, inr(b.pRaw), 'big')}
      <p class="note">${f(T('rt_p_full_n'), { f: b.full, y: C.fmtINR(b.full / 2) })}</p>
      ${b.pension !== b.pRaw ? stp(T(b.pension > b.pRaw ? 'rt_p_lim_min' : 'rt_p_lim_max'), `${T('rt_p_lim_f')} ${inr(b.minP)} – ${inr(b.maxP)}`, inr(b.pension), 'big') : ''}
      ${stp(T('rt_p_2'), `${inr(b.pension)} × ${+C.num(X.K.commPct).toFixed(2)}%`, inr(b.commPension))}
      ${stp(f(T('rt_p_3'), { a: b.age }), T('rt_p_3f'), b.factor)}
      ${stp(T('rt_p_4'), `${inr(b.commPension)} × 12 × ${b.factor}`, inr(b.commValue), 'big')}
      ${stp(T('rt_p_5'), `${inr(b.pension)} − ${inr(b.commPension)}`, inr(b.reduced))}
      ${X.isGpf && b.pension > 0 ? stp(T('rt_p_dr'), `${inr(b.pension)} × ${X.da}% (${T('rt_p_dr_f')})`, inr(b.dr)) + stp(T('rt_p_net'), `${inr(b.reduced)} + ${inr(b.dr)}`, inr(b.netNow), 'big') + (b.commPension > 0 ? stp(f(T('rt_p_rest'), { y: C.num(X.K.restore) }), `${inr(b.pension)} + ${inr(b.dr)}`, inr(b.restored)) : '') + `<p class="note">${T('rt_p_dr_note')}</p>` : ''}
      ${b.restoreDate ? stp(T('rt_p_6'), f(T('rt_p_6f'), { y: C.num(X.K.restore) }), mName(b.restoreDate.slice(0, 7), true) + ' ' + b.restoreDate.slice(0, 4)) : ''}
      <p class="note">${T('rt_p_note')}</p>`;
    /* GPF or NPS */
    const fund = X.isGpf
      ? `${stp(T('rt_g_bal'), '', inr(plN('ret.gpfBal', X.gpfNow)))}${stp(T('rt_g_sub'), `${D.leftMonths} ${T('mo')} × ${inr(X.gpfSub)}`, inr(gf.put))}
        ${stp(T('rt_g_gain'), `${plN('ret.gpfRate', C.num(X.A.gpfRate))}% ${T('rt_g_py')}`, inr(gf.gain))}${stp(T('rt_g_end'), `${inr(plN('ret.gpfBal', X.gpfNow))} + ${inr(gf.put)} + ${inr(gf.gain)}`, inr(gf.bal), 'big')}
        ${plN('ret.gpfBal', X.gpfNow) > 0 ? '' : `<p class="note gold">${T('rt_g_none')}</p>`}<p class="note">${T('rt_g_note')}</p>`
      : `${stp(T('cs_r_corpus'), '', inr(plN('ret.corpus', 0)))}${stp(f(T('rt_n_2'), { m: D.leftMonths }), '', inr(np.put))}${stp(T('cs_r_gain'), '', inr(np.gain))}
        ${stp(T('cs_r_cend'), `${inr(plN('ret.corpus', 0))} + ${inr(np.put)} + ${inr(np.gain)}`, inr(np.corpus), 'big')}
        ${stp(f(T('rt_n_5'), { p: 100 - plN('ret.ann', 40) }), `${inr(np.corpus)} × ${100 - plN('ret.ann', 40)}%`, inr(np.lump), 'big')}
        ${stp(f(T('rt_n_6'), { p: plN('ret.ann', 40) }), `${inr(np.corpus)} × ${plN('ret.ann', 40)}%`, inr(np.annuityPart))}
        ${stp(T('cs_r_pen'), `${inr(np.annuityPart)} × ${plN('ret.annr', 6)}% ÷ 12`, inr(np.pension))}<p class="note">${T('rt_n_note')}</p>`;
    /* EL encashment */
    const el = enc ? `${enc.mode === 'est' ? `<p class="note gold">${T('rt_e_est')}</p>` : ''}
        ${stp(T('rt_e_0'), f(T('rt_e_0f_' + enc.mode), { d: C.fmtDMY(S.profile.doj) }), dayTxt(enc.now))}
        ${stp(f(T('rt_e_fut'), { n: enc.nFut, c: enc.perCred }), T('rt_e_futf'), '+ ' + dayTxt(enc.futCred))}
        ${enc.futLost > 0 ? stp(T('rt_e_lost'), f(T('rt_e_lostf'), { m: enc.cap }), '− ' + dayTxt(enc.futLost)) : ''}
        ${enc.take > 0 ? stp(T('rt_e_take'), T('rt_e_takef'), '− ' + dayTxt(enc.take)) : ''}
        ${stp(T('rt_e_1'), `${enc.now} + ${enc.futCred} − ${enc.futLost} − ${enc.take}`, dayTxt(enc.bal), 'big')}
        ${stp(T('rt_e_2'), f(T('rt_e_2f'), { m: enc.mx }), dayTxt(enc.days))}
        ${stp(T('rt_e_3'), `(${inr(X.basic)} + ${inr(X.spl)} + ${inr(enc.daAmt)} DA ${X.da}%) ÷ 30`, inr(enc.perDay))}
        ${stp(T('rt_e_4'), `${inr(enc.perDay)} × ${enc.days}`, inr(enc.amt), 'big')}<p class="note">${T('rt_e_note')}</p>`
      : `<p class="mut">${T('cs_e_noel')}</p>`;
    /* KGID and GIS */
    const kgid = X.kg.map((x, i) => stp(f(T('rt_k_bond'), { i: i + 1 }) + (x.no ? ` · ${esc(x.no)}` : ''), `${inr(x.sa)} + ${inr(x.bonus)} ${T('rt_k_bonus')} · ${x.typed ? T('rt_k_typed') : f(T('rt_k_per'), { p: C.fmtINR(x.kb.per1000, true) })}${x.prem ? ` · ${f(T('rt_k_prem'), { p: n0(x.prem) })}` : ''}${/^\d{4}-\d{2}$/.test(x.last) ? ` · ${f(T('rt_k_last'), { d: moLbl(x.last) })}` : ''}`, inr(x.sa + x.bonus))).join('')
      + stp(T('kgid_tot'), '', inr(X.kgTot), 'big') + kgTable(X, f) + stp(T('rt_gis_f'), '', inr(X.gis)) + `<p class="note">${T('rt_k_note')}</p>`;
    /* death gratuity (rule 292) */
    const dv = (x, d) => (x === undefined || x === null || x === '' ? d : C.num(x)), KK = X.K;
    const dgRow = (lab, d, em, mo) => `<tr><td>${lab}</td><td>${Math.floor(mo / 12)} ${T('yr')} ${mo % 12} ${T('mo')}</td><td class="r">${n0(em)}</td><td>${d.slab === 4 ? `½ × ${d.half} = ${+d.times.toFixed(2)}×` : d.times + '×'}</td><td class="r"><b>${n0(d.amt)}</b></td></tr>`;
    const dg = `<p>${T('rt_dg_intro')}</p><div class="scroll"><table class="cmp ar"><thead><tr><th></th><th>${T('rt_dg_svc')}</th><th class="r">${T('rt_dg_em')}</th><th>${T('rt_dg_rate')}</th><th class="r">₹</th></tr></thead><tbody>${dgRow(T('rt_dg_now'), X.dgNow, X.emNowG, X.nowM)}${dgRow(T('rt_dg_ret'), X.dgRet, X.emolG, b.months)}</tbody></table></div>
      ${X.dgNow.limited || X.dgRet.limited ? `<p class="note gold">${f(T('rt_dg_cap'), { c: C.fmtINR(X.dgRet.cap) })}</p>` : ''}
      <ol class="nd"><li>${f(T('rt_dg_s1'), { t: dv(KK.dg1, 2) })}</li><li>${f(T('rt_dg_s2'), { t: dv(KK.dg2, 6) })}</li><li>${f(T('rt_dg_s3'), { t: dv(KK.dg3, 12) })}</li><li>${f(T('rt_dg_s4'), { h: dv(KK.dgFactor, 0.5), m: dv(KK.dgMax, 33) })}</li></ol>
      ${X.isGpf ? '' : `<p class="note gold">${T('rt_dg_nps')}</p>`}<p class="note">${T('rt_dg_note')}</p>`;
    /* ready reckoner */
    const rkd = X.rk, rk = `<p>${f(T('rt_rk_intro'), { b: X.gratDa ? `${T('rt_rk_with')} ${X.da}%` : T('rt_rk_pay') })}</p><div class="scroll"><table class="cmp ar"><thead><tr><th class="r">${T('rt_rk_last')}</th>${X.gratDa ? `<th class="r">${T('rt_rk_em')}</th>` : ''}${rkd.halves.map(h => `<th class="r">${h / 2} ${T('yr')}<br><small>${h} ${T('rt_rk_hy')}</small></th>`).join('')}</tr></thead>
      <tbody>${rkd.rows.map(r => `<tr><td class="r">${n0(r.base)}</td>${X.gratDa ? `<td class="r">${n0(r.em)}</td>` : ''}${r.cells.map(c => `<td class="r">${n0(c.amt)}${c.capped ? ' *' : ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
      <p class="note">${f(T('rt_rk_star'), { c: C.fmtINR(rkd.cap) })} ${rkd.capFrom.map(x => `${x.half / 2} ${T('yr')}: ₹${n0(x.em)}`).join(' · ')}</p>`;
    return { sum, svc, dcrg, pen, fund, el, kgid, dg, rk };
  }
  function retHtml(k) {
    const r = retResult(); if (typeof r === 'string') return card(T('cs_ret'), r);
    const isG = (retCalc() || {}).isGpf;
    switch (k) {
      case 'sum': return card(T('rt_h'), r.sum);
      case 'svc': return card(T('rt_svc_h'), r.svc);
      case 'pen': return card(T('rt_p_h'), r.pen);
      case 'dcrg': return card(T('rt_d_h'), r.dcrg);
      case 'fund': return card(T(isG ? 'rt_g_h' : 'rt_n_h'), r.fund);
      case 'el': return card(T('rt_e_h').replace('{m}', plN('ret.encMax', C.num(S.rules.elMax) || 300)), r.el);
      case 'kgid': return card(T('rt_k_h'), r.kgid);
      case 'nd': return card(T('rt_nd_h'), ndHtml());
      case 'rk': return card(T('rt_rk_h'), r.rk);
      case 'dg': return card(T('rt_dg_h'), r.dg);
    }
    return '';
  }
  /* what the NPS orders say when an employee dies in service (words only: the amounts come from the NSDL-CRA statement) */
  function ndHtml() {
    const li = k => `<li>${T(k)}</li>`;
    return `<p>${T('rt_nd_p1')}</p><p>${T('rt_nd_p2')}</p><ol class="nd">${['rt_nd_c1', 'rt_nd_c2', 'rt_nd_c3', 'rt_nd_c4'].map(li).join('')}</ol>
      <p class="note">${T('rt_nd_p3')}</p><p class="note gold">${T('rt_nd_p4')}</p>`;
  }
  /* ---- quick what-if: any last pay and any length of service (like the public pension calculators); uses the order set in force today ---- */
  const fmtT = (s, o) => Object.keys(o).reduce((a, k) => a.replace(new RegExp('\\{' + k + '\\}', 'g'), o[k]), s);
  function quickData() {
    const R = S.rules, n = C.num, set = C.retSetOn(R, today) || {}, daNow = C.rateOn(C.daTable(R), today.slice(0, 7) + '-01');
    const basic = plN('ret.q.basic', n(lastBasic())), yrs = plN('ret.q.yrs', 30), mo = plN('ret.q.mo', 0), age = plN('ret.q.age', 60), da = plN('ret.q.da', daNow == null ? 0 : daNow);
    const months = Math.max(0, Math.round(yrs * 12 + mo)), gratDa = plGet('ret.gratDa') === true, emolG = basic + (gratDa ? Math.round(basic * da / 100) : 0);
    const b = C.retBenefits({ R, ret: today, months, age: Math.round(age) + 1, emol: basic, emolG, dr: da, over: { fullQs: plN('ret.q.full', n(set.fullQs)) } });
    return { basic, yrs, mo, age, da, daNow, months, gratDa, emolG, b, set, dg: C.deathGratuity({ emol: emolG, months, K: b.K }) };
  }
  function quickResult() {
    const Q = quickData(), b = Q.b;
    if (!(Q.basic > 0)) return `<p class="mut">${T('qk_none')}</p>`;
    return `${b.pensionOk ? '' : `<p class="note gold">${T('rt_p_min').replace('{n}', C.num(b.K.minSvc))}</p>`}
      ${stp(T('qk_svc'), T('rt_svc_qs_n').replace('{m}', b.months).replace('{h}', b.half), fmtT(T('rt_svc_qs_v'), { h: b.qs, f: b.full }))}
      ${stp(T('qk_pen'), `${inr(Q.basic)} × ${C.num(b.K.penPct)}% × ${b.qs} ÷ ${b.full}${b.pRaw > 0 && b.pension !== b.pRaw ? ` · ${T(b.pension > b.pRaw ? 'rt_p_lim_min' : 'rt_p_lim_max')} (${inr(b.minP)} – ${inr(b.maxP)})` : ''}`, inr(b.pension), 'big')}
      ${stp(T('rt_p_2'), `${inr(b.pension)} × ${+C.num(b.K.commPct).toFixed(2)}%`, inr(b.commPension))}
      ${stp(T('rt_p_4'), `${inr(b.commPension)} × 12 × ${b.factor} (${T('qk_age')} ${b.age})`, inr(b.commValue), 'big')}
      ${stp(T('rt_p_5'), `${inr(b.pension)} − ${inr(b.commPension)}`, inr(b.reduced))}
      ${stp(T('rt_p_dr'), `${inr(b.pension)} × ${Q.da}%`, inr(b.dr))}
      ${stp(T('rt_p_net'), `${inr(b.reduced)} + ${inr(b.dr)}`, inr(b.netNow), 'big')}
      ${b.commPension > 0 ? stp(fmtT(T('rt_p_rest'), { y: C.num(b.K.restore) }), `${inr(b.pension)} + ${inr(b.dr)}`, inr(b.restored)) : ''}
      ${stp(T('rt_d_4'), `${inr(Q.emolG)} × ${C.num(b.K.gratFactor)} × ${b.qsG}${b.grat.limited ? ' · ' + T('cs_g_lim') : ''}`, inr(b.grat.amt), 'big')}
      ${stp(T('rt_dg_h'), Q.dg.slab === 4 ? `${inr(Q.emolG)} × ½ × ${Q.dg.half} = ${+Q.dg.times.toFixed(2)}×${Q.dg.limited ? ' · ' + T('cs_g_lim') : ''}` : `${inr(Q.emolG)} × ${Q.dg.times}`, inr(Q.dg.amt), 'big')}`;
  }
  /* the rules as the order set in force says them, for the quick calculator */
  function quickRules() {
    const Q = quickData(), K = Q.b.K, C0 = C.num, full = Math.max(1, Math.round(C0(K.fullQs)) || 66);
    return fmtT(T('qk_rules'), { y: full / 2, h: full, p: +C0(K.penPct).toFixed(2), mn: n0(K.minPen), mx: n0(K.maxPen), c: +C0(K.commPct).toFixed(2), f: Q.b.factor, a: Q.b.age - 1, r: C0(K.restore), o: esc(String(K.order || '')) });
  }
  /* ---- pension ready reckoner: last pays against the full pension, commutation and DR ---- */
  function pkData() {
    const R = S.rules, n = C.num, set = C.retSetOn(R, today) || {}, daRow = C.rowOn(C.daTable(R), today), daNow = C.rateOn(C.daTable(R), today.slice(0, 7) + '-01');
    const full = Math.max(1, Math.round(n(set.fullQs)) || 66), yrs = plN('ret.pk.yrs', full / 2), age = plN('ret.pk.age', 60), dr = plN('ret.pk.da', daNow == null ? 0 : daNow);
    const typed = String(plGet('ret.pk.bases') || '').split(/[^0-9.]+/).map(Number).filter(x => x > 0), X = retCalc();
    const k = C.pensionReckoner({ R, on: today, bases: typed, months: Math.round(yrs * 12), age, dr, own: X ? n(X.basic) : n(lastBasic()) });
    return { k, yrs, age, dr, daNow, daRow, full, typed, set };
  }
  function pkHtml() {
    const P = pkData(), k = P.k, f = fmtT, full = k.qs >= k.full;
    const yl = full ? (k.full / 2) + '+' : String(+P.yrs.toFixed(2));
    const rows = k.rows.map(r => `<tr class="${r.mine ? 'mine' : ''}"><td class="r">${n0(r.base)}${r.mine ? ' ★' : ''}</td><td class="r">${n0(r.pension)}${r.atMin ? ' ↑' : r.atMax ? ' ↓' : ''}</td><td class="r">${n0(r.comm)}</td><td class="r"><b>${n0(r.lump)}</b></td><td class="r">${n0(r.reduced)}</td><td class="r">${n0(r.dr)}</td><td class="r"><b>${n0(r.net)}</b></td><td class="r">${n0(r.restored)}</td></tr>`).join('');
    const mine = k.rows.some(r => r.mine), lim = k.rows.some(r => r.atMin || r.atMax);
    return `<p><b>${f(T('pk_title'), { y: yl, a: k.age, f: k.factor, dr: +k.drPct.toFixed(2) })}</b></p>
      <p class="note">${f(T('pk_intro'), { y: yl, c: +k.commPct.toFixed(2), a1: k.ageNext, f: k.factor, dr: +k.drPct.toFixed(2), o: esc(String(k.set.order || '')) })}</p>
      ${k.rows.some(r => !r.ok) ? `<p class="note gold">${T('rt_p_min').replace('{n}', C.num(k.set.minSvc))}</p>` : ''}
      <p class="note">${T('scroll_note')}</p>
      <div class="scroll"><table class="cmp ar stk"><thead><tr><th class="r">${T('pk_c_last')}</th><th class="r">${T('pk_c_pen')}</th><th class="r">${T('pk_c_comm')}</th><th class="r">${T('pk_c_lump')}</th><th class="r">${T('pk_c_red')}</th><th class="r">${f(T('pk_c_dr'), { dr: +k.drPct.toFixed(2) })}</th><th class="r">${T('pk_c_net')}</th><th class="r">${f(T('pk_c_rest'), { y: k.restore })}</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="note">${mine ? T('pk_n_mine') + ' ' : ''}${lim ? f(T('pk_n_lim'), { mn: n0(k.minPen), mx: n0(k.maxPen) }) + ' ' : ''}${f(T('pk_n_minmax'), { bn: n0(k.minB), bx: n0(k.maxB) })}</p>
      <p class="note">${f(T('pk_n_calc'), { c: +k.commPct.toFixed(2), f: k.factor, a1: k.ageNext, r: k.restore })} ${P.daRow && P.daNow != null && Math.abs(P.dr - P.daNow) < 1e-9 ? f(T('pk_n_dr'), { d: C.fmtDMY(P.daRow.from), p: +P.daNow.toFixed(2) }) : ''}</p>`;
  }
  /* ---- the Retirement planner tab: the parts that are not in the plan itself ---- */
  const typedList = path => String(plGet(path) || '').split(/[^0-9.]+/).map(Number).filter(x => x > 0);
  /* family pension */
  function famData() {
    const R = S.rules, n = C.num, daNow = C.rateOn(C.daTable(R), today.slice(0, 7) + '-01'), X = retCalc(), own = X ? n(X.basic) : n(lastBasic());
    const basic = plN('ret.fp.basic', own), yrs = plN('ret.fp.yrs', 30), dr = plN('ret.fp.da', daNow == null ? 0 : daNow), inService = plGet('ret.fp.after') !== true, months = Math.round(yrs * 12);
    const f = C.familyPension({ R, on: today, basic, months, dr, inService });
    const rk = C.familyReckoner({ R, on: today, bases: typedList('ret.fp.bases'), own, months, dr });
    return { f, rk, basic, yrs, dr, daNow, own, months };
  }
  function famResult() {
    const F = famData(), f = F.f, K = f.set;
    if (!(f.basic > 0)) return `<p class="mut">${T('qk_none')}</p>`;
    const mk = (basicAmt, dr, tot, pct) => `${stp(T('fp_basic'), `${inr(f.basic)} × ${pct}%`, inr(basicAmt))}${stp(`DR ${+f.drPct.toFixed(2)}%`, `${inr(basicAmt)} × ${+f.drPct.toFixed(2)}%`, inr(dr))}`;
    const why = !f.inSvc ? T('fp_not_svc') : !f.serviceOk ? fmtT(T('fp_not_yrs'), { n: f.eS }) : '';
    const p1 = f.eligible ? `<p class="note"><b>${fmtT(T('fp_p1'), { y: f.eY, a: f.eA })}</b></p>${mk(f.enhanced, f.enhDr, f.enhTot, f.eP)}${stp(T('fp_tot'), `${inr(f.enhanced)} + ${inr(f.enhDr)}`, inr(f.enhTot), 'big')}` : `<p class="note gold">${why}</p>`;
    const p2 = `<p class="note"><b>${T('fp_p2')}</b></p>${mk(f.normal, f.normDr, f.normTot, f.nP)}${f.normAtMin || f.normAtMax ? `<p class="note gold">${f.normAtMin ? `↑ ${fmtT(T('fp_min'), { m: n0(f.mn) })}` : `↓ ${fmtT(T('fp_max'), { m: n0(f.mx) })}`}</p>` : ''}${stp(T('fp_tot'), `${inr(f.normal)} + ${inr(f.normDr)}`, inr(f.normTot), 'big')}`;
    return p1 + p2;
  }
  function famTable() {
    const F = famData(), rk = F.rk, f = fmtT;
    const rows = rk.rows.map(r => `<tr class="${r.mine ? 'mine' : ''}"><td class="r">${n0(r.base)}${r.mine ? ' ★' : ''}</td><td class="r">${n0(r.enhanced)}</td><td class="r"><b>${n0(r.enhTot)}</b></td><td class="r">${n0(r.normal)}${r.normAtMin ? ' ↑' : r.normAtMax ? ' ↓' : ''}</td><td class="r"><b>${n0(r.normTot)}</b></td></tr>`).join('');
    return `<p><b>${f(T('fp_rk_h'), { dr: +rk.drPct.toFixed(2) })}</b></p><p class="note">${T('scroll_note')}</p><div class="scroll"><table class="cmp ar stk"><thead><tr><th class="r">${T('pk_c_last')}</th><th class="r">${f(T('fp_c_eb'), { p: C.num(F.f.eP) })}</th><th class="r">${T('fp_c_ed')}</th><th class="r">${f(T('fp_c_nb'), { p: C.num(F.f.nP) })}</th><th class="r">${T('fp_c_nd')}</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="note">${rk.rows.some(r => r.mine) ? T('pk_n_mine') + ' ' : ''}${f(T('fp_rk_n'), { mn: n0(F.f.mn) })}</p>`;
  }
  function retFam() {
    const F = famData(), f = F.f, K = f.set, n = C.num;
    const chips = [[T('qk_c_now'), n(lastBasic())], [T('qk_c_ret'), F.own]].filter(x => x[1] > 0);
    return card(T('fp_h'), `<p class="note">${T('fp_intro')}</p>${chips.length ? `<div class="pchips">${chips.map(x => `<button type="button" data-act="fpbasic" data-v="${x[1]}">${x[0]} · ${inr(x[1])}</button>`).join('')}</div>` : ''}
      <div class="grid2">${numField('PL.ret.fp.basic', T('fp_basic_in'), { wide: true, ph: String(F.own) })}
        ${numField('PL.ret.fp.yrs', T('qk_yrs'), { ph: '30' })}${numField('PL.ret.fp.da', T('pk_f_dr'), { ph: String(F.daNow == null ? 0 : F.daNow) })}
        <label class="chk wide"><input type="checkbox" data-p="PL.ret.fp.after" data-t="b"${plGet('ret.fp.after') === true ? ' checked' : ''}> ${T('fp_after')}</label></div>
      <div id="famRes">${famResult()}</div>`)
      + card(T('fp_rules_h'), `<p class="note">${fmtT(T('fp_rules'), { n: +n(f.nP), e: +n(f.eP), y: n(f.eY), a: n(f.eA), s: n(f.eS), mn: n0(f.mn), o: esc(String(K.order || '')) })}</p><p class="note gold">${T('fp_warn')}</p>`);
  }
  function retFamT() {
    const F = famData();
    return card(T('fp_rk_t'), `<div class="grid2">${numField('PL.ret.fp.yrs', T('qk_yrs'), { ph: '30' })}${numField('PL.ret.fp.da', T('pk_f_dr'), { ph: String(F.daNow == null ? 0 : F.daNow) })}
      ${textField('PL.ret.fp.bases', T('pk_f_bases'), { wide: true, ph: F.rk.rows.map(r => r.base).join(', '), inputmode: 'numeric' })}</div><div id="famTab">${famTable()}</div>`);
  }
  /* the retirement package: commutation + DCRG + EL encashment, and the one-page statement */
  function pgData() {
    const R = S.rules, n = C.num, set = C.retSetOn(R, today) || {}, daNow = C.rateOn(C.daTable(R), today.slice(0, 7) + '-01'), X = retCalc(), own = X ? n(X.basic) : n(lastBasic());
    const full = Math.max(1, Math.round(n(set.fullQs)) || 66), yrs = plN('ret.pg.yrs', full / 2), age = plN('ret.pg.age', 60), dr = plN('ret.pg.da', daNow == null ? 0 : daNow);
    const mx = n(R.elMax) || 300, days = Math.max(0, Math.min(plN('ret.pg.el', mx), mx));
    const k = C.packageReckoner({ R, on: today, bases: typedList('ret.pg.bases'), own, months: Math.round(yrs * 12), age, dr, elDays: days, gratDa: plGet('ret.gratDa') === true });
    return { k, yrs, age, dr, days, daNow, full, mx, own, set };
  }
  function pgTable() {
    const P = pgData(), k = P.k, f = fmtT;
    const rows = k.rows.map(r => `<tr class="${r.mine ? 'mine' : ''}"><td class="r">${n0(r.base)}${r.mine ? ' ★' : ''}</td><td class="r">${n0(r.comm)}</td><td class="r">${n0(r.dcrg)}${r.dcrgCapped ? ' *' : ''}</td><td class="r">${n0(r.enc)}</td><td class="r"><b>${n0(r.total)}</b></td><td class="r">${n0(r.net)}</td></tr>`).join('');
    return `<p><b>${f(T('pg_rk_h'), { y: k.months >= C.num(P.set.fullQs) * 6 ? (P.full / 2) + '+' : +P.yrs.toFixed(2), d: k.days, dr: +k.drPct.toFixed(2) })}</b></p><p class="note">${f(T('pg_rk_i'), { b: k.gratDa ? T('rt_rk_with') : T('rt_rk_pay') })}</p><p class="note">${T('scroll_note')}</p>
      <div class="scroll"><table class="cmp ar stk"><thead><tr><th class="r">${T('pk_c_last')}</th><th class="r">${T('pg_c_comm')}</th><th class="r">DCRG</th><th class="r">${f(T('pg_c_el'), { d: k.days })}</th><th class="r">${T('pg_c_tot')}</th><th class="r">${T('pk_c_net')}</th></tr></thead><tbody>${rows}</tbody></table></div>
      <p class="note">${k.rows.some(r => r.mine) ? T('pk_n_mine') + ' ' : ''}${k.rows.some(r => r.dcrgCapped) ? f(T('rt_rk_star'), { c: C.fmtINR(P.set.gratCap) }) + ' ' : ''}${T('pg_rk_n')}</p>`;
  }
  /* the statement of her own retirement, one A4 page */
  function pgLines() {
    const D = retData(), X = retCalc(); if (!D || !X) return null;
    const p = S.profile, b = X.b, n = C.num, isG = X.isGpf, rows = [];
    if (isG) rows.push(['pg_l_comm', `${inr(b.commPension)} × 12 × ${b.factor}`, b.commValue]);
    rows.push(['pg_l_dcrg', X.dcrgOn ? `${inr(X.emolG)} × ${n(b.K.gratFactor)} × ${b.qsG}${b.grat.limited ? ' · ' + T('cs_g_lim') : ''}` : T('pg_l_na'), X.dcrg]);
    rows.push(['pg_l_el', X.enc ? `${inr(X.enc.perDay)} × ${X.enc.days}` : '', X.enc ? X.enc.amt : 0]);
    rows.push([isG ? 'pg_l_gpf' : 'pg_l_nps', '', isG ? X.gf.bal : X.np.lump]);
    if (X.kgTot) rows.push(['pg_l_kgid', '', X.kgTot]);
    if (X.gis) rows.push(['pg_l_gis', '', X.gis]);
    const fam = C.familyPension({ R: S.rules, on: D.rd, basic: X.basic, months: b.months, dr: X.da });
    return { D, X, p, b, isG, rows, fam };
  }
  function pkgPageHtml() {
    const L = pgLines(); if (!L) return '';
    const { D, X, p, b, isG, rows, fam } = L, dm = v => (v ? C.fmtDMY(v) : '—');
    const info = `<table class="info"><tbody>
      <tr><th>${FL('ts_name')}</th><td>${esc(p.name) || '—'}</td><th>${FL('cs_h_kgid')}</th><td>${esc(p.kgid) || '—'}</td></tr>
      <tr><th>${FL('ts_desig')}</th><td>${esc(p.desig) || '—'}</td><th>${FL('ts_office')}</th><td>${esc(p.office) || '—'}</td></tr>
      <tr><th>${FL('pg_dob')}</th><td>${dm(p.dob)} / ${dm(p.doj)}</td><th>${FL('pg_sup')}</th><td>${dm(D.rd)}</td></tr>
      <tr><th>${FL('pg_qs')}</th><td>${Math.floor(b.months / 12)}y ${b.months % 12}m (${b.half} HY)</td><th>${FL('pg_last')}</th><td>${n0(X.basic)}</td></tr></tbody></table>`;
    const body = rows.map(([k, f, v]) => `<tr><td>${FL(k)}</td><td>${f}</td><td class="r">${n0(v)}</td></tr>`).join('');
    const mon = isG
      ? `<tr><td>${FL('pg_m_full')}</td><td class="r">${n0(b.pension)}</td></tr><tr><td>${FL('pg_m_now')}</td><td class="r">${n0(b.netNow)}</td></tr><tr><td>${FL('pg_m_rest')} ${dm(b.restoreDate)}</td><td class="r">${n0(b.restored)}</td></tr>`
      : `<tr><td>${FL('pg_m_ann')}</td><td class="r">${n0(X.np.pension)}</td></tr>`;
    return `<div class="cts cert"><h3>${FL('pg_title')}</h3><div class="csub">${FL('pg_sub')}</div>${info}
      <table class="ctab"><thead><tr><th>${FL('pg_part2')}</th><th>${FL('pg_formula')}</th><th class="r">₹</th></tr></thead><tbody>${body}<tr class="tot"><td>${FL('pg_total')}</td><td></td><td class="r">${n0(X.lump)}</td></tr></tbody></table>
      <table class="ctab"><thead><tr><th>${FL('pg_part3')}</th><th class="r">₹ / ${FL('pg_pm')}</th></tr></thead><tbody>${mon}
        <tr><td>${FL('pg_m_fam')}</td><td class="r">${fam.eligible ? n0(fam.enhTot) + ' / ' : ''}${n0(fam.normTot)}</td></tr></tbody></table>
      <p class="cbody">${FL('pg_note')}</p></div>`;
  }
  const makePkgPdf = () => savePdf('pkgpdf', () => ({ pages: [pkgPageHtml()], name: 'Retirement-Statement.pdf' }));
  /* the same page as the PDF, as rows that fit a phone */
  function pkgSummary(L) {
    const { D, X, b, isG, rows, fam } = L, dm = v => (v ? C.fmtDMY(v) : '—'), P = S.profile;
    const lump = rows.map(([k, f, v]) => stp(T(k), f, inr(v))).join('') + stp(T('pg_total'), '', inr(X.lump), 'big');
    const mon = isG
      ? kv(T('pg_m_full'), inr(b.pension)) + kv(T('pg_m_now'), inr(b.netNow)) + kv(`${T('pg_m_rest')} ${dm(b.restoreDate)}`, inr(b.restored))
      : kv(T('pg_m_ann'), inr(X.np.pension));
    return `${kv(T('pg_sup'), dm(D.rd))}${kv(T('pg_qs'), `${Math.floor(b.months / 12)}y ${b.months % 12}m`)}${kv(T('pg_last'), inr(X.basic))}
      <p class="note"><b>${T('pg_part2')}</b></p>${lump}<p class="note"><b>${T('pg_part3')}</b></p>${mon}${kv(T('pg_m_fam'), (fam.eligible ? inr(fam.enhTot) + ' / ' : '') + inr(fam.normTot))}<p class="note">${T('pg_note')}</p>`;
  }
  function retPkgS() {
    const L = pgLines();
    const stmt = L ? `${pkgSummary(L)}<button class="btn pri" id="pkgpdf" data-act="pkgpdf">${T('pg_pdf')}</button>` : `<p class="mut">${T('cs_r_noinfo')}</p>`;
    return card(T('pg_h'), `<p class="note">${T('pg_intro')}</p>${stmt}`);
  }
  function retPkgT() {
    const P = pgData();
    return card(T('pg_rk_t'), `<div class="grid2">
        ${numField('PL.ret.pg.yrs', T('qk_yrs'), { ph: String(P.full / 2) })}${numField('PL.ret.pg.age', T('qk_age_in'), { ph: '60' })}
        ${numField('PL.ret.pg.da', T('pk_f_dr'), { ph: String(P.daNow == null ? 0 : P.daNow) })}${numField('PL.ret.pg.el', T('pg_f_el'), { ph: String(P.mx) })}
        <label class="chk wide"><input type="checkbox" data-p="PL.ret.gratDa" data-t="b"${plGet('ret.gratDa') === true ? ' checked' : ''}> ${T('rt_f_gratda')}</label>
        ${textField('PL.ret.pg.bases', T('pk_f_bases'), { wide: true, ph: P.k.rows.map(r => r.base).join(', '), inputmode: 'numeric' })}</div><div id="pgTab">${pgTable()}</div>`);
  }
  /* tables: the commutation factors (rule 377), the DA/DR in force, the pay scales */
  function cfTable() {
    const R = S.rules, set = C.retSetOn(R, today) || {}, cf = set.cf || C.RET_CF, ages = Object.keys(cf).map(Number).filter(a => C.num(cf[a]) > 0).sort((a, b) => a - b);
    const f = UI.cff || 'core', q = String(UI.cfq || '').trim(), D = retData(), mine = D ? C.ageNextBirthday(S.profile.dob, D.rd) : 0;
    const vis = ages.filter(a => (f === 'all' || (f === 'core' && a >= 40 && a <= 61) || (f === 'low' && a < 40) || (f === 'high' && a > 61)) && (!q || String(a) === q || String(C.num(cf[a]).toFixed(2)).startsWith(q)));
    const unver = a => a < 40 || a > 61;
    if (!vis.length) return `<p class="mut">${T('ps_none')}</p>`;
    return `<div class="scroll"><table class="cmp ar"><thead><tr><th>${T('cf_age')}</th><th class="r">${T('cf_f')}</th><th class="r">${T('cf_per')}</th></tr></thead><tbody>${vis.map(a => `<tr class="${a === 61 ? 'sub' : ''}${a === mine ? ' mine' : ''}"><td>${a}${a === 61 ? ` <small class="mut">· ${T('cf_std')}</small>` : ''}${a === mine ? ' ★' : ''}${unver(a) ? ' <small class="mut">†</small>' : ''}</td><td class="r">${C.num(cf[a]).toFixed(2)}</td><td class="r">${n0(Math.round(C.num(cf[a]) * 12000))}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function daRows() {
    const R = S.rules, t = C.daTable(R), now = C.rowOn(t, today);
    return `<div class="scroll"><table class="cmp ar"><thead><tr><th>${T('cf_from')}</th><th class="r">DA / DR %</th><th class="r">+</th></tr></thead><tbody>${t.slice(-8).reverse().map(x => `<tr class="${now && x.from === now.from ? 'sub' : ''}"><td>${C.fmtDMY(x.from)}</td><td class="r">${+x.pct.toFixed(2)}</td><td class="r">${x.reset ? '↺' : +x.inc.toFixed(2)}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function retCf() {
    const f = UI.cff || 'core', set = C.retSetOn(S.rules, today) || {};
    const chips = [['all', T('ps_all')], ['low', T('cf_low')], ['core', T('cf_core')], ['high', T('cf_high')]];   // all, below 40, 40-61, above 61
    return card(T('cf_h'), `<p class="note">${fmtT(T('cf_intro'), { f: C.commFactor(set, 61), p: n0(Math.round(C.commFactor(set, 61) * 12000)) })}</p>
      <div class="pchips">${chips.map(([v, l]) => `<button type="button" class="${f === v ? 'on' : ''}" data-act="cff" data-v="${v}">${l}</button>`).join('')}</div>
      <label class="f wide"><span>${T('cf_search')}</span><input type="text" id="cf-q" autocomplete="off" inputmode="decimal" value="${esc(UI.cfq || '')}"></label>
      <div id="cfTab">${cfTable()}</div><p class="note gold">† ${T('cf_warn')}</p>`);
  }
  function retDa() {
    return card(T('da_h'), `<p class="note">${T('da_intro')}</p>${daRows()}<button class="btn" data-act="rgo" data-v="da">${T('da_rules')} ›</button>`);
  }
  /* the Retirement tab: a grid of buttons, and one screen for each */
  const RGROUPS = () => [
    ['rg_my', ['sum', 'svc', 'pen', 'dcrg', 'fund', 'el', 'kgid', 'nd', 'cmp']],
    ['rg_calc', ['qk', 'pk', 'rk', 'dg', 'fam', 'famt', 'pgs', 'pgt']],
    ['rg_ref', ['cf', 'da', 'ps', 'rules']]
  ];
  const RICON = { sum: '📊', svc: '⏳', pen: '💵', dcrg: '🎁', fund: '🏦', el: '🌴', kgid: '🛡️', nd: '📜', cmp: '⚖️', qk: '🧮', pk: '📋', rk: '📑', dg: '🕊️', fam: '👪', famt: '📋', pgs: '🖨️', pgt: '📦', cf: '🔢', da: '📈', ps: '🪜', rules: '⚙️' };
  function retTileVals() {
    const X = retCalc(), V = {}; if (!X) return V;
    const b = X.b || {};
    V.sum = inr(X.lump); V.dcrg = X.dcrgOn ? inr(X.dcrg) : '';
    V.pen = X.isGpf ? inr(b.pension) : (X.np ? inr(X.np.pension) : '');
    V.fund = X.isGpf ? (X.gf ? inr(X.gf.bal) : '') : (X.np ? inr(X.np.lump) : '');
    V.el = X.enc ? inr(X.enc.amt) : ''; V.kgid = X.kgTot ? inr(X.kgTot) : '';
    V.svc = b.months != null ? `${Math.floor(b.months / 12)}y ${b.months % 12}m` : '';
    return V;
  }
  function retHub() {
    const X = retCalc(), V = retTileVals();
    const tile = k => {
      if (k === 'nd' && (!X || X.isGpf)) return '';
      if (k === 'cmp' && !X) return '';
      const act = k === 'rules' ? `data-act="rgo" data-v="ret"` : `data-act="rtab" data-v="${k}"`;
      const val = V[k];
      return `<button type="button" class="rtile${val ? ' val' : ''}" ${act}><span class="ic" aria-hidden="true">${RICON[k]}</span><b>${T('rh_' + k)}</b><small>${val || T('rhh_' + k)}</small></button>`;
    };
    return retGlance() + `<p class="note">${T('rh_intro')}</p>` + RGROUPS().map(([g, ks]) => `<h3 class="rgrp">${T(g)}</h3><div class="rtiles">${ks.map(tile).join('')}</div>`).join('');
  }
  function viewRet() {
    const k = UI.rsub || '';
    if (!k) return retHub();
    return `<button class="back" data-act="rtab" data-v="">‹ ${T('rh_title')}</button>${calcRet(k)}`;
  }
  /* ---- pay-scale reference list (rules, so a new order is a new row) ---- */
  function psTable() {
    const rows = C.payScaleRows(S.rules), g = UI.psg || '', q = String(UI.psq || '').trim().toLowerCase();
    const vis = rows.filter(x => (!g || String(x.grp || '').trim() === g) && (!q || [x.name, x.grp, x.lo6, x.hi6, x.lo7, x.hi7].join(' ').toLowerCase().includes(q)));
    const rg = (a, b) => (C.num(a) > 0 || C.num(b) > 0) ? `${C.num(a) > 0 ? n0(a) : '–'} – ${C.num(b) > 0 ? n0(b) : '–'}` : '–';
    if (!vis.length) return `<p class="mut">${T('ps_none')}</p>`;
    /* the order text is shown under a scale only when it differs from the one most rows carry (that one is in the note below); the group column only when a group is used */
    const cnt = {}; rows.forEach(x => { const o = String(x.order || ''); cnt[o] = (cnt[o] || 0) + 1; });
    const common = Object.keys(cnt).sort((p, q) => cnt[q] - cnt[p])[0] || '', useGrp = rows.some(x => String(x.grp || '').trim());
    return `<div class="scroll"><table class="cmp ar"><thead><tr>${useGrp ? `<th>${T('ps_grp')}</th>` : ''}<th>${T('ps_scale')}</th><th class="r">${T('ps_6')}</th><th class="r">${T('ps_7')}</th></tr></thead><tbody>${vis.map(x =>
      `<tr>${useGrp ? `<td>${esc(x.grp || '')}</td>` : ''}<td>${esc(x.name)}${x.order && String(x.order) !== common ? `<br><small class="mut">${esc(x.order)}</small>` : ''}</td><td class="r">${rg(x.lo6, x.hi6)}</td><td class="r">${C.num(x.lo7) > 0 ? `<button type="button" class="btn small" data-act="qbasic" data-v="${C.num(x.lo7)}">${n0(x.lo7)}</button> – ${C.num(x.hi7) > 0 ? n0(x.hi7) : '–'}` : '–'}</td></tr>`).join('')}</tbody></table></div>`;
  }
  function psHtml() {
    const rows = C.payScaleRows(S.rules), groups = Array.from(new Set(rows.map(x => String(x.grp || '').trim()).filter(Boolean))).sort(), g = UI.psg || '';
    const none = !rows.some(x => C.num(x.lo7) > 0 || C.num(x.hi7) > 0);
    return `${groups.length ? `<div class="pchips">${[''].concat(groups).map(v => `<button type="button" class="${g === v ? 'on' : ''}" data-act="psg" data-v="${esc(v)}">${v || T('ps_all')}</button>`).join('')}</div>` : ''}
      <label class="f wide"><span>${T('ps_search')}</span><input type="text" id="ps-q" autocomplete="off" value="${esc(UI.psq || '')}" placeholder="${T('ps_search_ph')}"></label>
      <div id="psTab">${psTable()}</div>${none ? `<p class="note gold">${T('ps_note7')}</p>` : ''}<p class="note">${T('ps_note')}</p>`;
  }
  function quickCard() {
    const X = retCalc();
    const qd = quickData(), qchips = [[T('qk_c_now'), C.num(lastBasic())], [T('qk_c_ret'), X ? X.basic : 0]].filter(x => x[1] > 0);
    const qk = card(T('qk_h'), `<p class="note">${T('qk_intro')}</p>${qchips.length ? `<div class="pchips">${qchips.map(x => `<button type="button" data-act="qbasic" data-v="${x[1]}">${x[0]} · ${inr(x[1])}</button>`).join('')}</div>` : ''}
      <div class="grid2">${numField('PL.ret.q.basic', T('qk_basic'), { wide: true, ph: String(C.num(lastBasic())) })}
        ${numField('PL.ret.q.yrs', T('qk_yrs'), { ph: '30' })}${numField('PL.ret.q.mo', T('qk_mo'), { ph: '0' })}
        ${numField('PL.ret.q.age', T('qk_age_in'), { ph: '60' })}${numField('PL.ret.q.da', T('rt_f_da'), { ph: String(qd.daNow == null ? 0 : qd.daNow) })}
        ${numField('PL.ret.q.full', T('rt_f_full'), { wide: true, ph: String(C.num(qd.set.fullQs)) })}</div>
      <div id="qRes">${quickResult()}</div><p class="note">${T('qk_note')}</p><p class="note" id="qRules">${quickRules()}</p>`);
    return qk;
  }
  function pkCard() {
    const pd = pkData(), pk = card(T('pk_h'), `<div class="grid2">${numField('PL.ret.pk.yrs', T('qk_yrs'), { ph: String(pd.full / 2) })}${numField('PL.ret.pk.age', T('qk_age_in'), { ph: '60' })}
        ${numField('PL.ret.pk.da', T('pk_f_dr'), { ph: String(pd.daNow == null ? 0 : pd.daNow) })}
        ${textField('PL.ret.pk.bases', T('pk_f_bases'), { wide: true, ph: pd.k.rows.map(r => r.base).join(', '), inputmode: 'numeric' })}</div><div id="pkRes">${pkHtml()}</div>`);
    return pk;
  }
  function retInCards() {
    const X = retCalc(), K = X.K, t = X.t, p = X.p;
    const pay = card(T('rt_in_pay'), `<div class="grid2">
        ${numField('PL.ret.basic', T('rt_f_basic'), { wide: true, ph: String(X.pj.basic), hint: T('rt_f_basic_h') })}
        ${numField('PL.ret.inc', T('rt_f_inc'), { ph: String(C.num(X.A.inc)) })}${numField('PL.ret.adj', T('rt_f_adj'))}
        ${numField('PL.ret.spl', T('rt_f_spl'), { ph: String(C.num(S.rules.spl)) })}${noPers() ? '' : numField('PL.ret.pers', T('rt_f_pers'))}
        ${numField('PL.ret.da', T('rt_f_da'), { ph: String(X.daNow == null ? 0 : X.daNow) })}</div><p class="note">${T('rt_f_adj_h')}</p>
        <div class="grid2">${selField('PL.ret.scheme', T('rt_scheme'), [['', T('rt_sch_auto') + ' (' + T(p.pf === 'GPF' ? 'rt_sch_gpf' : 'rt_sch_nps') + ')'], ['GPF', T('rt_sch_gpf')], ['NPS', T('rt_sch_nps')]], true)}</div>`);
    const dc = card(T('rt_d_h') + ' · ' + T('cs_inputs'), `<div class="grid2">
        ${numField('PL.ret.emol', T('rt_f_emol'), { wide: true, ph: String(X.emolAuto), hint: T(noPers() ? 'rt_f_emol_h2' : 'rt_f_emol_h') })}
        ${numField('PL.ret.fac', T('cs_g_fac'), { ph: String(K.gratFactor) })}${numField('PL.ret.max', T('cs_g_max'), { ph: String(K.gratMax) })}
        ${numField('PL.ret.cap', T('cs_g_cap'), { wide: true, ph: String(K.gratCap) })}
        ${numField('PL.ret.full', T('rt_f_full'), { wide: true, ph: String(K.fullQs), hint: T('rt_f_full_h') })}
        <label class="chk wide"><input type="checkbox" data-p="PL.ret.gratDa" data-t="b"${X.gratDa ? ' checked' : ''}> ${T('rt_f_gratda')}</label>
        ${selField('PL.ret.dcrgN', T('rt_dcrg_nps'), [['', T('rt_dcrg_auto') + ' (' + T(X.nbOn ? 'yes' : 'rt_no') + ')'], ['1', T('yes')], ['0', T('rt_no')]], true)}</div><p class="note">${T(X.nbOn ? 'rt_dcrg_nps_h' : 'rt_dcrg_nps_h0')}</p>`);
    const gp = card(T('rt_g_h') + ' · ' + T('cs_inputs'), `<div class="grid2">
        ${numField('PL.ret.gpfBal', T('rt_g_bal'), { wide: true, ph: String(X.gpfNow || 0), hint: T('rt_g_bal_h') })}
        ${numField('PL.ret.gpfSub', T('rt_g_sub'), { ph: String(t ? t.gpf : 0) })}${numField('PL.ret.gpfRate', T('rt_g_rate'), { ph: String(C.num(X.A.gpfRate)) })}
        ${numField('PL.ret.gpfGrow', T('rt_g_grow'), { wide: true, ph: '0' })}</div>`);
    const nps = card(T('cs_r_nps_h') + ' · ' + T('cs_inputs'), `<div class="grid2">
        ${numField('PL.ret.corpus', T('cs_r_corpus'), { wide: true })}
        ${numField('PL.ret.monthly', T('cs_r_monthly'), { wide: true, ph: String(t ? t.nps + t.enps : 0), hint: T('cs_r_monthly_h') })}
        ${numField('PL.ret.growth', T('cs_r_growth'), { ph: '5' })}${numField('PL.ret.ret', T('cs_r_ret'), { ph: '8' })}
        ${numField('PL.ret.ann', T('cs_r_ann'), { ph: '40' })}${numField('PL.ret.annr', T('cs_r_annr'), { ph: '6' })}</div><p class="note">${T('cs_r_assume')}</p>`);
    const elIn = card(T('cs_e_h') + ' · ' + T('cs_inputs'), `<div class="grid2">
        ${numField('PL.ret.elNow', T('rt_e_in_now'), { wide: true, ph: String(X.elNowAuto), hint: T('rt_e_in_now_h') })}
        ${numField('PL.ret.elAvail', T('rt_e_in_avail'), { ph: '0' })}${numField('PL.ret.encMax', T('cs_e_max'), { ph: String(C.num(S.rules.elMax) || 300) })}</div>
        <div id="elRes" class="elres">${(retResult() || {}).el || ''}</div><p class="note">${T('cs_e_note')}</p>`);
    const kgLab = i => T('rt_k_bond').replace('{i}', i + 1) + ' · ';
    const kg = card(T('rt_k_h') + ' · ' + T('cs_inputs'), `<div class="grid2">${X.kg.map((x, i) => numField('PL.ret.kg.' + i + '.sa', kgLab(i) + T('rt_k_sa'))
          + dateField('PL.ret.kg.' + i + '.st', kgLab(i) + T('rt_k_st'))
          + numField('PL.ret.kg.' + i + '.bn', kgLab(i) + T('rt_k_bonus'), { wide: true, ph: String(Math.round(x.auto)), hint: T('rt_k_bn_h') })).join('')}
        ${numField('PL.ret.kgRate', T('rt_k_rate'), { wide: true, ph: String(X.kgLast), hint: T('rt_k_rate_h') })}
        ${numField('PL.ret.gis', T('rt_gis_f'), { wide: true })}</div><p class="note">${T('rt_k_st_h')}</p>`);
    return { pay, dc, gp, nps, elIn, kg };
  }
  const RNEED = ['sum', 'svc', 'pen', 'dcrg', 'fund', 'el', 'kgid', 'nd', 'rk', 'dg', 'pgs', 'cmp'];
  function calcRet(k) {
    k = k || UI.rsub || '';
    if (RNEED.includes(k) && !retData()) return card(T('cs_ret'), `<p>${T('cs_r_noinfo')}</p><button class="btn" data-act="more" data-v="profile">${T('profile')} ›</button>`);
    const res = () => `<div id="retRes">${retHtml(k)}</div>`;
    switch (k) {
      case 'sum': case 'pen': return res() + retInCards().pay;
      case 'dcrg': return res() + retInCards().dc;
      case 'fund': { const I = retInCards(); return res() + I.gp + I.nps; }
      case 'el': return res() + retInCards().elIn;
      case 'kgid': return res() + retInCards().kg;
      case 'svc': case 'nd': case 'dg': return res();
      case 'rk': {
        const G = retCalc();
        return card(T('rt_rk_h') + ' · ' + T('cs_inputs'), `<div class="grid2"><label class="chk wide"><input type="checkbox" data-p="PL.ret.gratDa" data-t="b"${G.gratDa ? ' checked' : ''}> ${T('rt_f_gratda')}</label>
          ${textField('PL.ret.rkBases', T('rt_f_rk'), { wide: true, ph: G.rk.rows.map(r => r.base).join(', '), inputmode: 'numeric' })}</div>`) + res();
      }
      case 'cmp': return retCompare();
      case 'qk': return quickCard();
      case 'pk': return pkCard();
      case 'fam': return retFam();
      case 'famt': return retFamT();
      case 'pgs': return retPkgS();
      case 'pgt': return retPkgT();
      case 'cf': return retCf();
      case 'da': return retDa();
      case 'ps': return card(T('ps_h'), psHtml());
    }
    return '';
  }

  /* ---- EL year by year, encashment limit ---- */
  function calcEl() {
    const open = S.elOpen;
    if (!open || !open.date) return card(T('cs_el'), `<p>${T('cs_el_noopen')}</p><button class="btn" data-act="go" data-v="leave">${T('cs_el_open')}</button>`);
    const y1 = +today.slice(0, 4), y0 = +open.date.slice(0, 4), rows = C.elYears(open, S.leaves, S.rules, y0, y1), enc = C.leaveYear(S.leaves, S.rules, y1).enc;
    const tb = `<div class="scroll"><table class="cmp ar"><thead><tr><th>${T('cs_c_fy')}</th><th class="r">${T('cs_c_open')}</th><th class="r">${T('cs_c_credit')}</th><th class="r">${T('cs_c_lapsed')}</th><th class="r">${T('cs_c_availed')}</th><th class="r">${T('cs_c_enc')}</th><th class="r">${T('cs_c_end')}</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r.year}</td><td class="r">${r.opening}</td><td class="r">${r.credit}</td><td class="r">${r.lapsed}</td><td class="r">${r.availed}</td><td class="r">${r.enc}</td><td class="r"><b>${r.closing}</b></td></tr>`).join('')}</tbody></table></div>`;
    return card(T('cs_el_y'), tb + `<p class="note">${T('cs_el_note')}</p>`)
      + card(T('cs_el_enc').replace('{y}', y1), `${kv(T('cs_el_now'), elNow().bal)}${kv(T('cs_el_enc_u'), `${enc.used} / ${enc.max}`)}${kv(T('cs_el_enc_b'), enc.bal, 'big')}<button class="btn" data-act="go" data-v="leave">${T('cs_el_open')}</button>`);
  }

  /* ---- annual salary certificate ---- */
  function certRows() {
    const keys = C.fyMonths(UI.fy), tot = { basic: 0, da: 0, hra: 0, oth: 0, gross: 0, ded: 0, net: 0 };
    let miss = 0, n = 0;
    const rows = keys.map(k => {
      const m = S.months[k], t = m ? C.monthTotals(m) : null;
      if (!t) { miss++; return { k, t: null }; }
      n++;
      const r = { basic: t.basic, da: t.da, hra: t.hra, oth: C.r2(t.gross - t.basic - t.da - t.hra), gross: t.gross, ded: t.ded, net: t.net };
      Object.keys(tot).forEach(x => { tot[x] += r[x]; });
      return { k, t: r };
    });
    Object.keys(tot).forEach(x => { tot[x] = C.r2(tot[x]); });
    return { rows, tot, miss, n };
  }
  function certHtml() {
    LAWFY = UI.fy;
    const p = S.profile, R = certRows(), fy = UI.fy;
    const body = R.rows.map(({ k, t }) => t
      ? `<tr><td>${mName(k, true)} ${k.slice(0, 4)}</td><td class="r">${n0(t.basic)}</td><td class="r">${n0(t.da)}</td><td class="r">${n0(t.hra)}</td><td class="r">${n0(t.oth)}</td><td class="r">${n0(t.gross)}</td><td class="r">${n0(t.ded)}</td><td class="r">${n0(t.net)}</td></tr>`
      : `<tr class="na"><td>${mName(k, true)} ${k.slice(0, 4)}</td><td colspan="7" class="c">—</td></tr>`).join('');
    const T0 = R.tot;
    const info = `<table class="info"><tbody>
      <tr><th>${FL('ts_name')}</th><td>${esc(p.name) || '—'}</td><th>${FL('ts_desig')}</th><td>${esc(p.desig) || '—'}</td></tr>
      <tr><th>${FL('ts_office')}</th><td>${esc(p.office) || '—'}</td><th>${FL('cs_h_kgid')}</th><td>${esc(p.kgid) || '—'}</td></tr>
      <tr><th>${FL('cs_h_pan')}</th><td>${esc(p.pan) || '—'}</td><th>${FL('cs_cert_fy')}</th><td><b>${C.fyLabel(fy)}</b></td></tr></tbody></table>`;
    return `<div class="cts cert"><h3>${FL('cs_h_title')}</h3><div class="csub">${FL('cs_h_sub')}</div>${info}
      <p class="cbody">${FL('cs_h_body')}</p>
      <table class="ctab"><thead><tr><th>${FL('cs_h_mo')}</th><th class="r">${FL('cs_h_basic')}</th><th class="r">${FL('cs_h_da')}</th><th class="r">${FL('cs_h_hra')}</th><th class="r">${FL('cs_h_oth')}</th><th class="r">${FL('cs_h_gross')}</th><th class="r">${FL('cs_h_ded')}</th><th class="r">${FL('cs_h_net')}</th></tr></thead><tbody>${body}
      <tr class="tot"><td>${FL('cs_h_total')}</td><td class="r">${n0(T0.basic)}</td><td class="r">${n0(T0.da)}</td><td class="r">${n0(T0.hra)}</td><td class="r">${n0(T0.oth)}</td><td class="r">${n0(T0.gross)}</td><td class="r">${n0(T0.ded)}</td><td class="r">${n0(T0.net)}</td></tr></tbody></table>
      ${R.miss ? `<p class="fnote">${FLV('cs_h_miss', R.miss)}<br>${FL('cs_h_est')}</p>` : ''}
      <div class="cfoot"><div class="dp"><div>${FLV('ts_date', C.fmtDMY(today))}</div><div>${FLV('ts_place', esc(p.place) || '—')}</div></div><div class="sg"><span>${FL('cs_h_sign')}</span><span class="line"></span></div></div>
      <div class="cpg">${esc(T('app'))} · ${BI('ts_pageno')} 1 / 1</div></div>`;
  }
  const makeCertPdf = () => savePdf('certpdf', () => ({ pages: [certHtml()], name: `Salary-Certificate-${C.fyLabel(UI.fy)}.pdf` }));
  function calcCert() {
    const R = certRows();
    return card(T('cs_cert'), `${fyLine()}${R.n ? `${kv(T('cs_cert_months'), `${R.n} / 12`)}${kv(T('cs_h_gross'), inr(R.tot.gross))}${kv(T('cs_h_ded'), inr(R.tot.ded))}${kv(T('cs_h_net'), inr(R.tot.net), 'big')}<button class="btn pri" id="certpdf" data-act="certpdf">${PRINT_ICO} ${T('cs_cert_btn')}</button>` : `<p class="mut">${T('cs_cert_none')}</p>`}<p class="note">${T('cs_cert_note')}</p>`);
  }

  /* ---- results that follow typing in a calculator ---- */
  function calcLive() {
    const box = $('#calcRes');
    if (box) box.innerHTML = { pr: prResult, inc: incResult, da: daResult, adv: advResult, fund: fundResult }[UI.cs]();
    const rr = $('#retRes'); if (rr) { const was = Array.from(rr.querySelectorAll('details')).map(d => d.open); rr.innerHTML = retHtml(UI.rsub || ''); rr.querySelectorAll('details').forEach((d, i) => { if (was[i]) d.open = true; }); }
    const qr = $('#qRes'); if (qr) qr.innerHTML = quickResult();
    const qx = $('#qRules'); if (qx) qx.innerHTML = quickRules();
    const pr2 = $('#pkRes'); if (pr2) pr2.innerHTML = pkHtml();
    const fr = $('#famRes'); if (fr) fr.innerHTML = famResult();
    const ft = $('#famTab'); if (ft) ft.innerHTML = famTable();
    const gt = $('#pgTab'); if (gt) gt.innerHTML = pgTable();
    const er = $('#elRes'); if (er) { const r = retResult(); er.innerHTML = typeof r === 'string' ? '' : r.el; }
    /* the bonus boxes show the worked-out bonus as their hint */
    if (rr) { const X = retCalc(); if (X) X.kg.forEach((x, i) => { const el = $(`[data-p="PL.ret.kg.${i}.bn"]`); if (el) el.placeholder = String(Math.round(x.auto)); }); }
  }

  /* ---- backup, restore, PIN ---- */
  /* Backup file (Update 43). One tap saves a dated file: through Claude's save box when the app is opened in Claude,
     otherwise through the phone's share sheet (Drive, WhatsApp, Files), otherwise as a browser download.
     A password, if given, locks the file with AES-GCM; the key comes from the password by PBKDF2 (the password is never stored). */
  const BK_ITER = 310000, BK_DAYS = 7;
  const b64e = u8 => { let s = ''; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); };
  const b64d = t => Uint8Array.from(atob(t), c => c.charCodeAt(0));
  async function bkKey(pw, salt, it) {
    const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pw), 'PBKDF2', false, ['deriveKey']);
    return crypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: it, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }
  async function bkLock(payload, pw) {
    const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await bkKey(pw, salt, BK_ITER);
    const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(payload))));
    return { app: 'salary-record', ver: APP_VER, saved: payload.saved, enc: { v: 1, alg: 'AES-GCM', kdf: 'PBKDF2-SHA256', it: BK_ITER, salt: b64e(salt), iv: b64e(iv) }, ct: b64e(ct) };
  }
  async function bkUnlock(o, pw) {
    const e = o.enc, key = await bkKey(pw, b64d(e.salt), e.it || BK_ITER);
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64d(e.iv) }, key, b64d(o.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }
  /* Claude's file saving when the app runs in Claude; outside Claude (the app installed on the phone) the same save() goes to the share sheet or a download */
  async function getDl() {
    const c = window.claude && window.claude.use ? await window.claude.use('downloads').catch(() => null) : null;
    if (c) return c;
    return { save: async ({ filename, data }) => { const r = await saveFileAny(filename, data); if (r === 'cancelled') { const e = new Error('declined'); e.code = 'declined'; throw e; } if (r === 'none') throw new Error('fail'); } };
  }
  const MIME = { json: 'application/json', pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' };
  /* saves a file by the first way that works here; says which: saved, shared, downloaded, cancelled or none */
  async function saveFileAny(filename, blob) {
    const dl = window.claude && window.claude.use ? await window.claude.use('downloads').catch(() => null) : null;
    if (dl) {
      try { await dl.save({ filename, data: blob }); return 'saved'; }
      catch (e) { if (e && e.code === 'declined') return 'cancelled'; }
    }
    try {
      const file = new File([blob], filename, { type: MIME[String(filename).split('.').pop().toLowerCase()] || blob.type || 'application/octet-stream' });
      if (navigator.canShare && navigator.share && navigator.canShare({ files: [file] })) {
        try { await navigator.share({ files: [file], title: filename }); return 'shared'; }
        catch (e) { if (e && e.name === 'AbortError') return 'cancelled'; }
      }
    } catch (e) { /* no share sheet here */ }
    try {
      const url = URL.createObjectURL(blob), a = document.createElement('a');
      a.href = url; a.download = filename; a.rel = 'noopener'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 30000);
      return 'downloaded';
    } catch (e) { return 'none'; }
  }
  const bkAllowed = () => S.mode === 'real';
  const bkLast = () => (S.bk && S.bk.last) || '';
  const bkAge = () => { const l = bkLast(); return l ? Math.floor((Date.parse(today + 'T00:00:00') - Date.parse(l.slice(0, 10) + 'T00:00:00')) / 864e5) : null; };
  const bkDue = () => bkAllowed() && (bkAge() == null || bkAge() >= BK_DAYS) && !(S.bkSnooze && S.bkSnooze >= today);
  async function downloadBackup() {
    if (!bkAllowed()) return toast(T('bk_demo'));
    const on = $('#bk-pw-on') && $('#bk-pw-on').checked;
    let pw = '';
    if (on) {
      if (!(window.crypto && crypto.subtle)) return toast(T('bk_pw_nosupport'));
      pw = ($('#bk-pw1') || {}).value || ''; const pw2 = ($('#bk-pw2') || {}).value || '';
      if (pw.length < 6) return toast(T('bk_pw_len'));
      if (pw !== pw2) return toast(T('bk_pw_mismatch'));
    }
    const btn = $('#bkdl'); if (btn) btn.disabled = true;
    try {
      const payload = { app: 'salary-record', ver: APP_VER, saved: new Date().toISOString(), data: Store.backupData() };
      const body = on ? await bkLock(payload, pw) : payload;
      const name = 'Salary-Record-Backup-' + today + (on ? '-locked' : '') + '.json';
      const how = await saveFileAny(name, new Blob([JSON.stringify(body)], { type: 'application/json' }));
      if (how === 'cancelled') return toast(T('xl_declined'));
      if (how === 'none') return toast(T('bk_fail'));
      Store.markBackup(how + (on ? '+pw' : ''));
      ['#bk-pw1', '#bk-pw2'].forEach(id => { const el = $(id); if (el) el.value = ''; });
      render(true);
      toast(T(how === 'downloaded' ? 'bk_done_dl' : how === 'shared' ? 'bk_done_sh' : 'bk_done') + (on ? ' · ' + T('bk_done_pw') : ''));
    } catch (e) { toast(T('bk_fail')); }
    finally { const b2 = $('#bkdl'); if (b2) b2.disabled = false; }
  }
  function askPw(msg, done) {
    const m = $('#modal');
    m.innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><p>${msg}</p><label class="f"><span>${T('bk_pw')}</span><input type="password" id="bk-upw" autocomplete="off"></label><p class="note" id="bk-upw-msg"></p><div class="actions"><button class="btn" data-m="no">${T('cancel')}</button><button class="btn pri" data-m="ok">${T('bk_open')}</button></div></div>`;
    m.classList.add('show');
    const inp = $('#bk-upw'); if (inp) inp.focus();
    m.onclick = async e => {
      const b = e.target.closest('[data-m]'); if (!b) return;
      if (b.dataset.m === 'no') { m.classList.remove('show'); m.innerHTML = ''; return; }
      const r = await done(($('#bk-upw') || {}).value || '');
      if (r === true) { /* done has opened its own dialog */ } else { const t = $('#bk-upw-msg'); if (t) t.textContent = r || ''; }
    };
  }
  /* what a backup holds, for the look before a restore */
  function bkSummary(d) {
    const ks = Object.keys(d.months || {}).filter(k => /^\d{4}-\d{2}$/.test(k)).sort();
    const att = Object.keys(d.att || {}).reduce((n, y) => n + Object.keys((d.att || {})[y] || {}).length, 0);
    return { m: ks.length, first: ks[0] || '', last: ks[ks.length - 1] || '', l: (d.leaves || []).length, s: (d.savings || []).length + (d.fees || []).length, a: att, sv: (d.service || []).length, n: (d.loans || []).length, name: (d.profile && d.profile.name) || '' };
  }
  const mLab = k => k ? mName(k, true) + ' ' + k.slice(0, 4) : '–';
  function restorePreview(d, saved, locked, opt) {
    opt = opt || {};
    const b = bkSummary(d), c = bkSummary(S);
    const row = (l, x, y, warn) => `<tr class="${warn ? 'bkless' : ''}"><td>${l}</td><td class="r">${x}</td><td class="r">${y}</td></tr>`;
    const tbl = `<table class="cmp bkcmp"><thead><tr><th></th><th class="r">${esc(opt.label || T('bk_pv_file'))}</th><th class="r">${T('bk_pv_now')}</th></tr></thead><tbody>
      ${row(T('bk_pv_months'), b.m, c.m, b.m < c.m)}
      ${row(T('bk_pv_leaves'), b.l, c.l, b.l < c.l)}${row(T('bk_pv_sav'), b.s, c.s, b.s < c.s)}${row(T('bk_pv_att'), b.a, c.a, b.a < c.a)}${row(T('bk_pv_svc'), b.sv, c.sv, b.sv < c.sv)}${row(T('bk_pv_loans'), b.n, c.n, b.n < c.n)}</tbody></table>`;
    const fewer = b.m < c.m || b.l < c.l || b.s < c.s || b.a < c.a;
    const m = $('#modal');
    m.innerHTML = `<div class="dlg wide" role="dialog" aria-modal="true"><h3>${T('bk_pv_h')}</h3>
      <p class="note">${T('bk_pv_saved')}: ${saved ? C.fmtDMY(String(saved).slice(0, 10)) : '–'}${locked ? ' · ' + T('bk_pv_locked') : ''}${b.name ? ' · ' + esc(b.name) : ''}</p>
      ${tbl}
      <p class="note">${T('bk_pv_range')}: ${esc(opt.label || T('bk_pv_file'))} ${mLab(b.first)} – ${mLab(b.last)}<br>${T('bk_pv_now')} ${mLab(c.first)} – ${mLab(c.last)}</p>
      ${fewer ? `<p class="bkwarn">${T('bk_pv_fewer')}</p>` : ''}
      <p class="note">${T('bk_pv_undo')}</p>
      <div class="actions"><button class="btn" data-m="no">${T('cancel')}</button><button class="btn pri" data-m="yes">${T('bk_pv_go')}</button></div></div>`;
    m.classList.add('show');
    m.onclick = e => {
      const btn = e.target.closest('[data-m]'); if (!btn && e.target !== m) return;
      m.classList.remove('show'); m.innerHTML = '';
      if (!btn || btn.dataset.m !== 'yes') return;
      const snap = Store.snapshot('restore');
      const ok = Store.restore(d);
      UI.reg = S.profile.regime; UI.mk = today.slice(0, 7); UI.tab = 'more'; UI.sub = 'backup'; render();
      toast(!ok ? T('sv_fail') : snap ? T('bk_rs_done_undo') : T('bk_rs_done'));
      if (opt.after) opt.after(!!ok);
    };
  }
  async function pickBackup(el) {
    const f = el.files && el.files[0]; if (!f) return;
    let o = null;
    try { o = JSON.parse(await f.text()); } catch (e) { /* not a JSON file */ }
    el.value = '';
    if (!o || o.app !== 'salary-record') return toast(T('bk_bad'));
    const check = d => {
      if (!d || typeof d !== 'object' || !d.profile || typeof d.months !== 'object') return T('bk_bad');
      if (d.mode !== 'real' && !MINE()) return T('bk_rs_demo');
      return '';
    };
    if (o.enc && o.ct) {
      if (!(window.crypto && crypto.subtle)) return toast(T('bk_pw_nosupport'));
      return askPw(T('bk_pw_ask'), async pw => {
        let inner = null;
        try { inner = await bkUnlock(o, pw); } catch (e) { return T('bk_pw_wrong'); }
        const d = inner && inner.data, bad = check(d); if (bad) return bad;
        const m = $('#modal'); m.classList.remove('show'); m.innerHTML = '';
        restorePreview(d, inner.saved || o.saved, true); return true;
      });
    }
    const d = o.data, bad = check(d); if (bad) return toast(bad);
    restorePreview(d, o.saved, false);
  }
  function bkUndo() {
    const u = Store.undoInfo(); if (!u) return;
    ask(T(u.why === 'sample-clear' ? 'sm_undo_q' : u.why === 'excel-import' ? 'xl_undo_q' : 'bk_undo_q').replace('{d}', C.fmtDMY(u.at.slice(0, 10))).replace('{m}', u.months), () => {
      const ok = Store.undo(); UI.smpUndo = 0; UI.reg = S.profile.regime; render(true); toast(ok ? T('bk_undo_done') : T('sv_fail'));
    });
  }
  function bkLastLine() {
    const a = bkAge();
    if (a == null) return `<p class="bkwarn">${T('bk_never')}</p>`;
    const txt = T('bk_last').replace('{d}', C.fmtDMY(bkLast().slice(0, 10))).replace('{n}', a);
    return a >= BK_DAYS ? `<p class="bkwarn">${txt}</p>` : `<p class="note">${txt}</p>`;
  }
  function viewBackup() {
    const cnt = T('bk_count').replace('{m}', Object.keys(S.months).length).replace('{l}', S.leaves.length).replace('{s}', S.savings.length + S.fees.length).replace('{n}', (S.loans || []).length);
    const u = Store.undoInfo();
    const pwOn = !!UI.bkpw;
    const pwBox = pwOn ? `<div class="grid2"><label class="f"><span>${T('bk_pw')}</span><input type="password" id="bk-pw1" autocomplete="new-password"></label><label class="f"><span>${T('bk_pw2')}</span><input type="password" id="bk-pw2" autocomplete="new-password"></label></div><p class="note">${T('bk_pw_note')}</p>` : '';
    const smu = u && u.why === 'sample-clear', xlu = u && u.why === 'excel-import';
    return (u ? card(T(smu ? 'sm_undo_h' : xlu ? 'xl_undo_h' : 'bk_undo_h'), `<p>${T(smu ? 'sm_undo_text' : xlu ? 'xl_undo_text' : 'bk_undo_text').replace('{d}', C.fmtDMY(u.at.slice(0, 10))).replace('{m}', u.months)}</p><button class="btn" data-act="bkundo">${T(smu ? 'sm_undo_btn' : xlu ? 'xl_undo_btn' : 'bk_undo_btn')}</button>`, 'bkundo') : '')
      + ext('backup')
      + card(T('bk_h'), `${bkAllowed() ? bkLastLine() : ''}<p>${T('bk_text2')}</p><p class="note">${cnt}</p>${bkAllowed() ? '' : `<p class="note">${T('bk_demo')}</p>`}
        <label class="chk"><input type="checkbox" id="bk-pw-on"${pwOn ? ' checked' : ''}> ${T('bk_pw_on')}</label>${pwBox}
        <button class="btn pri block" id="bkdl" data-act="bkdl">${T('bk_btn2')}</button><p class="note">${T('bk_where')}</p>`)
      + card(T('bk_rs_h'), `<p>${T('bk_rs_text2')}</p><label class="btn filebtn">${T('bk_pick')}<input type="file" id="bk-file" accept=".json,application/json"></label>`)
      + card(T('pin_h'), pinBody())
      + card(T('bk_acct_h'), `<p>${T(S.own ? 'bk_own_where' : 'bk_acct')}</p><p class="note"><b>${T('status')}:</b> <span id="stText">${statusText()}</span></p>`)
      + card(T('export'), `<p class="note">${T('bk_xl_note')}</p><button class="btn" data-act="more" data-v="export">${T('bk_xl')}</button>`);
  }
  /* Home: a weekly reminder to take a backup, a warning when this phone could not save, and a note when this phone started from the app's built-in details */
  function bkHomeCards() {
    let h = '';
    if (Store.status === 'lsfail') h += `<section class="banner warn"><p>${T('sv_fail_home')}</p><div class="actions"><button class="btn small pri" data-act="more" data-v="backup">${T('bk_now')}</button></div></section>`;
    if (S.freshEmpty && !S.own) h += `<section class="banner gold"><p>${T('bk_empty')}</p><div class="actions"><button class="btn small pri" data-act="more" data-v="backup">${T('bk_fresh_btn')}</button><button class="btn small" data-act="bkfreshok">${T('bk_empty_ok')}</button></div></section>`;
    else if (S.own && S.freshSeed) h += `<section class="banner gold"><p>${T('bk_fresh')}</p><div class="actions"><button class="btn small pri" data-act="more" data-v="backup">${T('bk_fresh_btn')}</button><button class="btn small" data-act="bkfreshok">${T('bk_fresh_ok')}</button></div></section>`;
    else if (bkDue()) {
      const a = bkAge(), old = a == null || a >= 14;   // never backed up, or two weeks and more: the banner turns red
      h += `<section class="banner ${old ? 'warn' : 'gold'}"><p>${a == null ? T('bk_rem_never') : T(old ? 'bk_rem_old' : 'bk_rem').replace('{n}', a)}</p><div class="actions"><button class="btn small pri" data-act="more" data-v="backup">${T('bk_now')}</button><button class="btn small" data-act="bksnooze">${T('bk_later')}</button></div></section>`;
    }
    return h;
  }
  const hasPin = () => !!(S.pin && S.pin.h);
  const pinIn = (id, label) => `<label class="f"><span>${label}</span><input type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off" id="${id}"></label>`;
  function pinBody() {
    return `<p>${hasPin() ? T('pin_on') : T('pin_off')}</p><div class="grid2">${hasPin() ? pinIn('pin-cur', T('pin_cur')) : ''}${pinIn('pin-new', T('pin_new'))}${pinIn('pin-again', T('pin_again'))}</div>
      <div class="rfoot"><button class="btn pri" data-act="pinset">${hasPin() ? T('pin_change') : T('pin_set')}</button>${hasPin() ? `<button class="btn danger" data-act="pinrm">${T('pin_rm')}</button>` : ''}</div><p class="note">${T('pin_note')}</p>`;
  }
  async function sha(pin, salt) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(salt + ':' + pin));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const pinOk = async pin => hasPin() && (await sha(pin, S.pin.s)) === S.pin.h;
  /* wrong tries are counted in this phone: after every 5th wrong one in a row the lock makes the person wait (30 s, 1 min, 5 min, 15 min, 30 min, then 1 h) */
  const PINF = 'salrec.pinfail.v1', PIN_WAITS = [30, 60, 300, 900, 1800, 3600];
  const pfGet = () => { try { return JSON.parse(localStorage.getItem(PINF) || '{}') || {}; } catch (e) { return {}; } };
  const pfSet = o => { try { localStorage.setItem(PINF, JSON.stringify(o)); } catch (e) { } };
  const pinWait = () => { const f = pfGet(); return f.until && f.until > Date.now() ? Math.ceil((f.until - Date.now()) / 1000) : 0; };
  function pinMiss() { const f = pfGet(); f.n = (f.n || 0) + 1; if (f.n % 5 === 0) f.until = Date.now() + PIN_WAITS[Math.min(f.n / 5, PIN_WAITS.length) - 1] * 1000; pfSet(f); }
  const pinClear = () => pfSet({});
  async function pinTry(pin) {
    const w = pinWait(); if (w) return { wait: w };
    if (await pinOk(pin)) { pinClear(); return { ok: true }; }
    pinMiss(); return { wrong: true, wait: pinWait() };
  }
  const pinMsg = r => r.wait ? T('pin_wait').replace('{s}', r.wait) : T('pin_wrong');
  function lockMsg(r) {
    const m = $('#lk-msg'); if (!m) return; clearInterval(lockMsg.t);
    const w = (r && r.wait) || pinWait();
    if (!w) { m.textContent = r && r.text ? r.text : r && r.wrong ? T('pin_wrong') : ''; return; }
    const tick = () => { const x = pinWait(); m.textContent = x ? T('pin_wait').replace('{s}', x) : ''; if (!x) clearInterval(lockMsg.t); };
    tick(); lockMsg.t = setInterval(tick, 1000);
  }
  const canPin = () => !!(window.crypto && window.crypto.subtle);
  async function pinSet() {
    if (!canPin()) return toast(T('pin_nosupport'));
    const nw = $('#pin-new').value, again = $('#pin-again').value;
    if (hasPin()) { const r = await pinTry(($('#pin-cur') || {}).value || ''); if (!r.ok) return toast(pinMsg(r)); }
    if (!/^\d{4,6}$/.test(nw)) return toast(T('pin_len'));
    if (nw !== again) return toast(T('pin_mismatch'));
    const salt = Store.uid() + Store.uid();
    S.pin = { s: salt, h: await sha(nw, salt) };
    Store.touch('profile'); Store.save(); UI.unlocked = true; toast(T('pin_done')); render(true);
  }
  async function pinRemove() {
    if (!canPin()) return toast(T('pin_nosupport'));
    { const r = await pinTry(($('#pin-cur') || {}).value || ''); if (!r.ok) return toast(pinMsg(r)); }
    S.pin = ''; Store.touch('profile'); Store.save(); toast(T('pin_removed')); render(true);
  }
  function showLock() {
    if (!hasPin()) return hideLock();
    let el = $('#lockscr');
    if (!el) { el = document.createElement('div'); el.id = 'lockscr'; document.body.appendChild(el); }
    el.className = 'lockscr show';
    el.innerHTML = `<div class="lockbox"><h2>${esc(T('app'))}</h2><p>${T('pin_enter')}</p><input id="lk-pin" type="password" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="off"><button class="btn pri" data-act="unlock">${T('pin_unlock')}</button><p class="note" id="lk-msg" role="alert"></p><button type="button" class="link lkforgot" data-act="pinforgot">${T('pin_forgot')}</button></div>`;
    UI.unlocked = false; document.body.classList.add('locked');
    lockMsg({});
    const i = $('#lk-pin'); if (i) setTimeout(() => i.focus(), 50);
  }
  function hideLock() { const el = $('#lockscr'); if (el) el.className = 'lockscr'; document.body.classList.remove('locked'); UI.unlocked = true; }
  async function doUnlock() {
    const i = $('#lk-pin'); if (!i) return;
    const r = await pinTry(i.value); i.value = '';
    if (r.ok) { clearInterval(lockMsg.t); hideLock(); } else lockMsg(r);
  }
  /* forgot the PIN (2.5): the phone's own fingerprint or screen lock, registered in Settings → attendance, takes the PIN off;
     the dates of birth and joining no longer do, because people at the office can know them.
     Without a registered fingerprint the only way in is to empty this app on this phone and restore a backup file:
     the entries cannot be read that way, only removed. */
  const hasFp = () => !!(S.profile && S.profile.fp && S.profile.fp.id);
  function pinForgotForm() {
    const el = $('#lockscr'); if (!el) return;
    clearInterval(lockMsg.t);
    const fp = hasFp() && window.Auth && Auth.available();
    el.innerHTML = `<div class="lockbox"><h2>${esc(T('app'))}</h2>
      ${fp ? `<p>${T('pin_fp_text')}</p><button class="btn pri" data-act="pinfprecover">${T('pin_fp_btn')}</button>` : `<p>${T('pin_fp_none')}</p>`}
      <details class="pinwipe"><summary>${T('pin_wipe_h')}</summary><p class="note">${T('pin_wipe_text')}</p>
        <label class="f"><span>${T('pin_wipe_type')}</span><input id="lk-wipe" autocomplete="off" autocapitalize="characters"></label>
        <button class="btn danger" data-act="pinwipe">${T('pin_wipe_btn')}</button></details>
      <button class="btn" data-act="pinfgback">${T('pin_back')}</button>
      <p class="note" id="lk-msg" role="alert"></p></div>`;
    lockMsg({});
  }
  async function pinFpRecover() {
    const m = $('#lk-msg'); if (!m || !hasFp()) return;
    const r = await Auth.verify(S.profile.fp.id);
    if (r.ok) { S.pin = ''; Store.touch('profile'); Store.save(); pinClear(); clearInterval(lockMsg.t); hideLock(); UI.tab = 'more'; UI.sub = 'backup'; render(); toast(T('pin_fg_done')); return; }
    m.textContent = T(r.reason === 'fpblocked' ? 'pin_fp_cancel' : 'pin_fp_fail');
  }
  function pinWipe() {
    const v = (($('#lk-wipe') || {}).value || '').trim().toUpperCase(), m = $('#lk-msg');
    if (v !== 'RESET') { if (m) m.textContent = T('pin_wipe_word'); return; }
    Store.wipeHere(); pinClear(); clearInterval(lockMsg.t); location.reload();
  }

  /* ---- department rule sets ---- */
  function rulesPresets() {
    const list = S.presets.length ? S.presets.map(p => `<div class="rrow"><div class="rt"><b>${esc(p.n)}</b></div><button class="btn small" data-act="psapply" data-v="${esc(p.id)}">${T('ps_apply')}</button><button class="x" data-act="psdel" data-v="${esc(p.id)}" aria-label="${T('delete')}">✕</button></div>`).join('') : `<p class="mut">${T('ps_none')}</p>`;
    return card(T('ps_h'), `<p>${T('ps_intro')}</p>`) + card('', list)
      + card('', `<label class="f wide"><span>${T('ps_name')}</span><input type="text" id="ps-name" maxlength="40" autocomplete="off"></label><button class="btn pri" data-act="pssave">${T('ps_save')}</button>`);
  }
  function presetSave() {
    const nm = $('#ps-name').value.trim(); if (!nm) return toast(T('ps_need_name'));
    const cp = x => JSON.parse(JSON.stringify(x == null ? null : x));
    S.presets.push({ id: Store.uid(), n: nm, rules: cp(S.rules), hol: cp(S.holidays || []), tax: { cfg: cp(S.taxCfg || {}), fy: cp(S.taxCfgFy || {}), law: cp(S.taxLaw || {}) } });
    Store.touch('profile'); Store.save(); toast(T('ps_saved')); render(true);
  }
  function presetApply(id) {
    const p = S.presets.find(x => x.id === id); if (!p) return;
    ask(T('ps_apply_q').replace('{n}', esc(p.n)), () => {
      const cp = x => JSON.parse(JSON.stringify(x == null ? null : x));
      S.rules = C.mergeRules(cp(p.rules)); S.holidays = cp(p.hol) || [];
      if (p.tax) { S.taxCfg = cp(p.tax.cfg) || {}; S.taxCfgFy = cp(p.tax.fy) || {}; S.taxLaw = cp(p.tax.law) || {}; }
      Store.touch('profile'); Store.save(); toast(T('ps_applied')); render(true);
    });
  }

  /* ---- about, privacy, terms ---- */
  /* "check for a new version": compares the version the server holds with the one kept on this phone; a newer one is fetched and the app reopens by itself (the entries stay) */
  async function updCheck() {
    try {
      const r = await fetch('sw.js', { cache: 'no-store' }); if (!r.ok) throw new Error('x');
      const m = /VER\s*=\s*'([^']+)'/.exec(await r.text()), latest = m && m[1];
      const mine = window.caches ? (await caches.keys()).filter(k => k.indexOf('salrec-') === 0) : [];
      if (latest && mine.length && mine.every(k => k === latest)) { toast(T('uc_latest').replace('{v}', latest.replace('salrec-', ''))); return; }
      toast(T('uc_found'));
      try { const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration(); if (reg) await reg.update(); } catch (e) { }
      setTimeout(() => location.reload(), 700);
    } catch (e) { toast(T('uc_off')); }
  }
  function viewAbout() {
    const para = t => t.split('\n').map(x => `<p>${esc(x)}</p>`).join('');
    return card(T('about'), `<p>${T('about_text')}</p>${kv(T('ver_h'), APP_VER)}<button class="btn" data-act="updcheck">${T('uc_btn')}</button><p class="note">${T('uc_note')}</p>`)
      + card(T('ver_log'), `<ul class="vlog">${[['2.8', 16], ['2.7.1', 15], ['2.7', 14], ['2.6', 13], ['2.5.5', 12], ['2.5.4', 11], ['2.5.3', 10], ['2.5.2', 9], ['2.5.1', 8], ['2.5', 7], ['2.4', 6], ['2.3', 5], ['2.1', 4], ['2.0', 3], ['1.1', 2], ['1.0', 1]].map(x => `<li><b>${x[0]}</b> ${T('ver_' + x[1])}</li>`).join('')}</ul>`)
      + card(T('pv_h'), para(T('pv_text'))) + card(T('tm_h'), para(T('tm_text')));
  }

  /* ================= SHELL ================= */
  const NAV = [['home', 'nav_home', 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z'], ['entry', 'nav_entry', 'M4 20h4L19 9l-4-4L4 16zM14 6l4 4'], ['stmt', 'nav_stmt', 'M4 5h16M4 10h16M4 15h16M4 20h16M9 5v15'], ['leave', 'nav_leave', 'M5 5h14v15H5zM5 10h14M9 3v4M15 3v4'], ['tax', 'nav_tax', 'M6 18L18 6M8 8h.01M16 16h.01'], ['ret', 'nav_ret', 'M7 5h10M7 9h10M8 5c5 0 7 2 7 4s-2 4-7 4h-1l8 6']];
  const VIEWS = { home: viewHome, entry: viewEntry, stmt: viewStatement, leave: viewLeave, att: viewAtt, tax: viewTax, ret: viewRet, more: viewMore };

  function renderNav() {
    $('#nav').innerHTML = NAV.map(([k, l, d]) => `<button class="${UI.tab === k || (k === 'home' && UI.tab === 'att') ? 'on' : ''}" data-act="go" data-v="${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg><span>${T(l)}</span></button>`).join('');
  }
  function renderSum() {
    const el = $('#sumbar'); if (!el) return;
    const hide = () => { el.hidden = true; document.body.classList.remove('hassum'); };
    let g, d, n, nl = T('sb_net');
    if (UI.tab === 'stmt' || UI.tab === 'leave' || UI.tab === 'att') {
      const ks = Object.keys(S.months).filter(k => C.monthTotals(S.months[k])).sort();
      const k = ks.includes(UI.mk) ? UI.mk : (ks.filter(x => x <= UI.mk).pop() || ks[ks.length - 1]);
      if (!k) return hide();
      const t = C.monthTotals(S.months[k]); g = t.gross; d = t.ded; n = t.net; el.title = mFull(k);
    } else if (UI.tab === 'tax' && UI.tsub !== 'f16') {
      const r = taxCalc().r; g = r.gross; d = (r.gross - r.salaryIncome) + (r.gti - r.taxable);
      n = Math.abs(r.balance); nl = r.balance >= 0 ? T('sb_nettax') : T('t_refund'); el.title = '';
    } else return hide();
    el.innerHTML = `<span>${T('sb_gross')}: <b>${inr(g)}</b></span><span>${T('sb_ded')}: <b>${inr(d)}</b></span><span>${nl}: <b>${inr(n)}</b></span>`;
    el.hidden = false; document.body.classList.add('hassum');
  }
  function renderTop() {
    $('#ttl').textContent = T('app');
    $('#langBtn').textContent = T('lang_btn');
    $('#moreBtn').setAttribute('aria-label', T('more'));
    const st = $('#stDot'); if (st) { st.className = 'dot ' + Store.status; st.title = statusText(); }
    $('#stLabel').textContent = S.mode === 'demo' ? T(MINE() ? 'mine' : 'sample') : statusText();
    document.documentElement.lang = S.lang === 'en' ? 'en' : 'kn';
  }
  /* The phone's Back button: each screen change (tab, More item, sub-tab) is a history entry, so Back goes to the screen before instead of leaving the app.
     An open dialog is closed first; a locked app stays locked. Where the page may not use the history, nothing here has any effect. */
  const NAVK = ['tab', 'sub', 'tsub', 'rs', 'cs', 'rsub', 'ssub', 'ss', 'gs'];
  let navSig = '', navPop = false;
  const navNow = () => { const o = {}; NAVK.forEach(k => { o[k] = UI[k] == null ? '' : UI[k]; }); return o; };
  function navHistory() {
    const o = navNow(), sg = NAVK.map(k => o[k]).join('|');
    if (sg === navSig) return;
    const first = !navSig; navSig = sg;
    if (navPop) return;
    try { if (first) history.replaceState({ sal: o }, ''); else history.pushState({ sal: o }, ''); } catch (e) { /* history not available here */ }
  }
  function onPop(e) {
    const st = e.state && e.state.sal; if (!st) return;
    const keep = () => { try { history.pushState({ sal: navNow() }, ''); } catch (er) { } };
    if (hasPin() && !UI.unlocked) return keep();
    const m = $('#modal');
    if (m && m.classList.contains('show')) { m.classList.remove('show'); m.innerHTML = ''; return keep(); }
    NAVK.forEach(k => { UI[k] = st[k]; });
    navPop = true; try { render(); } finally { navPop = false; }
  }
  function render(keepScroll) {
    const y = window.scrollY;
    if (!keepScroll && UI.smpUndo && UI.tab !== 'home') UI.smpUndo = 0;
    LAWFY = UI.fy;
    $('#main').innerHTML = VIEWS[UI.tab]();
    renderNav(); renderTop(); renderSum();
    const on = $('.subtabs .on'); if (on) on.parentElement.scrollLeft = Math.max(0, on.offsetLeft - 24);
    if (UI.tab === 'entry') { refreshEntry(); applyLock(); }
    if (UI.tab === 'more' && UI.sub === 'profile') drawQR();
    window.scrollTo(0, keepScroll ? y : 0);
    navHistory();
  }

  /* a "saved" message is not shown when the phone refused the last write: the warning is shown instead */
  const OK_KEYS = ['saved', 'adv_saved', 'att_saved', 'geo_saved', 'ps_saved', 'pin_done', 'pin_removed', 'sch_done', 'upd_done', 'bk_rs_done'];
  function toast(msg) {
    const t = $('#toast');
    const fail = Store.lastSaveOk === false && OK_KEYS.some(k => T(k) === msg);
    if (fail) msg = T('sv_fail');
    t.classList.toggle('bad', fail);
    t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600);
  }
  function ask(msg, yes) {
    const m = $('#modal');
    m.innerHTML = `<div class="dlg" role="dialog" aria-modal="true"><p>${msg}</p><div class="actions"><button class="btn" data-m="no">${T('cancel')}</button><button class="btn danger" data-m="yes">${T('yes')}</button></div></div>`;
    m.classList.add('show');
    m.onclick = e => {
      const b = e.target.closest('[data-m]'); if (!b && e.target !== m) return;
      m.classList.remove('show'); m.innerHTML = '';
      if (b && b.dataset.m === 'yes') yes();
    };
  }

  /* ---------- input binding ---------- */
  const NEG_OK = /^M\.(ex|rc)\.\d+\.a$|^M\.e\.arr$/;   // an adjustment line or arrears may be a minus figure; no other number may
  function parseNum(raw, path) {
    const s0 = String(raw).replace(/[೦-೯]/g, c => '೦೧೨೩೪೫೬೭೮೯'.indexOf(c)).replace(/[₹,%\s]|rs\.?|inr/gi, '');
    if (s0 === '' || s0 === '-' || s0 === '+' || s0 === '.') return { v: '' };   // emptied, or still being typed
    if (!/^[+-]?(\d+\.?\d*|\.\d+)$/.test(s0)) return { bad: 'num_bad' };
    const x = parseFloat(s0);
    if (x < 0 && !NEG_OK.test(path || '')) return { bad: 'num_neg' };
    if (Math.abs(x) > 1e9) return { bad: 'num_big' };
    return { v: x };
  }
  const typed = v => { const d = v.replace(/\D/g, '').slice(0, 8); let o = d.slice(0, 2); if (d.length > 2) o += '-' + d.slice(2, 4); if (d.length > 4) o += '-' + d.slice(4); return o; };
  function bind(el) {
    const parts = el.dataset.p.split('.'), root = parts.shift(), t = el.dataset.t || 'n';
    let obj = resolveRoot(root, true);
    for (let i = 0; i < parts.length - 1; i++) { const k = parts[i]; if (obj[k] == null) obj[k] = isNaN(parts[i + 1]) ? {} : []; obj = obj[k]; }
    const last = parts[parts.length - 1]; let v = el.value;
    if (t === 'n' || t === 'p') {
      /* ₹, commas, spaces and Kannada digits are accepted; text that is not a number, a minus sign where it makes no sense and absurdly large figures are refused
         (the earlier value stays, the box turns red and a message comes when the box is left) instead of being cleared silently */
      const r = parseNum(v, el.dataset.p);
      if (r.bad) { el.classList.add('bad'); el.dataset.bad = r.bad; return; }
      el.classList.remove('bad'); delete el.dataset.bad;
      v = r.v === '' ? '' : t === 'p' ? Math.round(r.v * 1e4) / 1e6 : r.v;
    }
    else if (t === 'd') {
      v = typed(v); el.value = v;
      if (v.length === 10) { const iso = C.parseDMY(v); el.classList.toggle('bad', !iso); if (!iso) return; v = iso; }
      else { el.classList.remove('bad'); if (v.length) return; v = ''; }
    } else if (t === 'b') v = el.checked;
    else if (el.dataset.up) v = v.toUpperCase().replace(/\s+/g, '');
    obj[last] = v;
    if (root === 'M') { const mm = S.months[UI.mk]; if (mm && mm.au && parts.length <= 2 && mm.au[last]) delete mm.au[last]; Store.touch('m:' + UI.mk); refreshEntry(); }
    else Store.touch('profile');
    
    saveSoon();
  }

  function onInput(e) {
    const el = e.target;
    if (el.classList && el.classList.contains('dmy') && !el.dataset.p) {
      el.value = typed(el.value);
      if (el.id === 'lv-from' || el.id === 'lv-to') lvSync('date');
      if (el.id === 'nd-from') daHint();
      return;
    }
    if (el.id === 'nd-pct' || el.id === 'nd-reset') return daHint();
    if (el.id === 'fx-basic') return fxLive(el);
    if (el.id === 'gw-c') { UI.gwc = el.value; const r = $('#gwRes'); if (r) r.innerHTML = gpPwRes(); return; }
    if (el.id === 'gl-pay' || el.id === 'gl-bal') { if (el.id === 'gl-pay') UI.glp = el.value; else UI.glb = el.value; const r = $('#glRes'); if (r) r.innerHTML = gpLimRes(); const r2 = $('#gwRes'); if (r2) r2.innerHTML = gpPwRes(); return; }
    if (el.id === 'cf-q') { UI.cfq = el.value; const t = $('#cfTab'); if (t) t.innerHTML = cfTable(); return; }
    if (el.id === 'ps-q') { UI.psq = el.value; const t = $('#psTab'); if (t) t.innerHTML = psTable(); return; }
    if (el.id === 'ar-basic' || el.id === 'ar-rec') return arChange(el);
    if (el.dataset && el.dataset.p && /^PL\./.test(el.dataset.p)) { bind(el); calcLive(); return; }
    if (el.dataset && el.dataset.p && /^LO\./.test(el.dataset.p)) { bind(el); const i = el.dataset.p.split('.')[1], b = $('#lnres-' + i); if (b && S.loans[+i]) b.innerHTML = loanResult(S.loans[+i]); return; }
    if (el.id === 'lv-days') lvSync('days');
    if (el.id === 'lv-amt') el.dataset.edited = '1';
    if (el.dataset && el.dataset.p && el.dataset.t !== 's') {
      bind(el); if (/^R\.da/.test(el.dataset.p)) daTotalsLive(); if (/^R\.fit\./.test(el.dataset.p)) fitLive();
      if (/^M\.e\.(basic|da)$/.test(el.dataset.p)) { autoFill(S.months[UI.mk], el.dataset.p === 'M.e.da' ? 'da' : ''); syncAutoInputs(); refreshEntry(); }
    }
  }
  function setLvStatus(id, v) {
    const l = S.leaves.find(x => x.id === id); if (!l || !C.LV_ST.includes(v)) return;
    l.st = v; Store.touch('y:' + l.from.slice(0, 4));
    if (l.t === 'ELENC') {   // the encashment money is in its own month only while the leave is sanctioned
      const mk = l.from.slice(0, 7); let m = S.months[mk];
      const want = v === 'sanctioned' && l.padd !== 0 && C.num(l.amt) > 0;
      if (m && m.lock) toast(T('lock_skip'));
      else if (m && m.mode === 'gn') { if (want) toast(T('enc_gn')); }
      else {
        const has = !!m && (m.ex || []).some(r => r.lid === id);
        if (!want && has) { m.ex = m.ex.filter(r => r.lid !== id); Store.touch('m:' + mk); }
        else if (want && !has) {
          m = ensureMonth(mk); (m.ex = m.ex || []).push({ n: 'EL encashment', a: l.amt, lid: l.id }); Store.touch('m:' + mk);
          toast(T('enc_added').replace('{a}', n0(l.amt)).replace('{m}', mName(mk) + ' ' + mk.slice(0, 4)));
        }
      }
    }
    Store.save(); render(true);
  }
  function setTT(el) {
    const d = el.dataset, m = S.months[d.k]; if (!m) return;
    const sel = d.act === 'ttsel', v = sel ? el.value : (parseFloat(String(el.value).replace(/,/g, '')) || 0);
    if (d.s === 'arr') { if (sel) m.arrT = v; else m.arrX = v; }
    else { const r = (m.ex || [])[+d.i]; if (!r) return; if (sel) r.tt = v; else r.xa = v; }
    Store.touch('m:' + d.k); Store.save(); render(true);
  }
  function onChange(e) {
    const el = e.target;
    if (el && el.dataset && el.dataset.bad) { toast(T(el.dataset.bad)); return; }
    if (el.classList && el.classList.contains('dpick')) {
      const t = document.getElementById(el.dataset.for);
      if (t && el.value) { t.value = C.fmtDMY(el.value); t.dispatchEvent(new Event('input', { bubbles: true })); }
      return;
    }
    if (el.id === 'lv-vac') {
      const t = $('#lv-t'); if (!t) return;
      if (el.checked) { if (t.value !== 'VAC') t.dataset.prev = t.value; t.value = 'VAC'; } else t.value = t.dataset.prev && t.dataset.prev !== 'VAC' ? t.dataset.prev : 'CL';
      return lvSync('type');
    }
    if (el.id === 'lv-pick') {
      const [a, b] = String(el.value || '').split('|'); if (!a) return;
      $('#lv-from').value = C.fmtDMY(a); $('#lv-to').value = C.fmtDMY(b || a);
      return lvSync('date');
    }
    if (el.id === 'lv-t') return lvSync('type');
    if (el.id === 'lv-part') return lvSync('part');
    if (el.id === 'nd-reset') return daHint();
    if (el.id === 'bk-file') return pickBackup(el);
    if (el.id === 'bk-pw-on') { UI.bkpw = el.checked; return render(true); }
    if (el.id === 'nd-file' || el.id === 'nf-file') { const k = el.id === 'nd-file' ? 'da' : 'fit'; PEND[k] = el.files && el.files[0] || null; const nm = $('#' + (k === 'da' ? 'nd-fn' : 'nf-fn')); if (nm) nm.textContent = PEND[k] ? PEND[k].name : T('ord_none'); return; }
    if (el.id === 'or-file') { const f = el.files && el.files[0]; el.value = ''; return orderPicked(f); }
    if (el.id === 'fs-file') return fitAttach(el);
    if (el.id === 'gw-p') { UI.gwp = el.value; const r = $('#gwRes'); if (r) r.innerHTML = gpPwRes(); return; }
    if (el.dataset && el.dataset.p && /^G\.(rates|ag|open|scale)/.test(el.dataset.p)) { bind(el); Store.save(); return render(true); }
    if (el.dataset && el.dataset.p && /^R\.fit\.\d+\.onDa$/.test(el.dataset.p)) { bind(el); Store.save(); return render(true); }
    if (el.id === 'ln-mk') { UI.lm = el.value || today.slice(0, 7); return render(true); }
    if (el.dataset && el.dataset.p && /^PL\./.test(el.dataset.p)) { bind(el); Store.save(); return calcLive(); }
    if (el.dataset && el.dataset.p && /^LO\.\d+\.method$/.test(el.dataset.p)) { bind(el); Store.save(); return render(true); }
    if (el.dataset && el.dataset.p && el.dataset.p === 'PL.adv.type') { bind(el); Store.save(); return render(true); }
    if (el.dataset && el.dataset.p && /^LO\./.test(el.dataset.p)) { bind(el); Store.save(); const i = el.dataset.p.split('.')[1], b = $('#lnres-' + i); if (b && S.loans[+i]) b.innerHTML = loanResult(S.loans[+i]); return; }
    if (el.id === 'lv-excl') return lvSync('date');
    if (el.dataset && el.dataset.act === 'lvst') return setLvStatus(el.dataset.id, el.value);
    if (el.dataset && el.dataset.p && el.dataset.p.startsWith('RY.')) { bind(el); Store.save(); return render(true); }
    if (el.dataset && el.dataset.act === 'rysel') { UI.rYear = +el.value; return render(true); }
    if (el.dataset && el.dataset.act === 'hysel') { UI.hy = +el.value; return render(true); }
    if (el.dataset && el.dataset.p && /^(DO\.|H\.\d+\.d$|R\.workDays\.\d+\.d$|R\.rhList\.\d+\.d$|R\.vac\.\d+\.from$)/.test(el.dataset.p)) {   // a holiday, working-day, restricted-holiday or vacation date, or the order reference
      bind(el); Store.save();
      const iso = /\.(d|from)$/.test(el.dataset.p) ? C.parseDMY(el.value) : '';
      if (iso && +iso.slice(0, 4) !== hyear()) { UI.hy = +iso.slice(0, 4); return render(true); }   // follow the row to its own year
      const st = $('#hyStat'); if (st) st.innerHTML = hyStat(hyear());
      return;
    }
    if (el.id && el.id.startsWith('ar-')) return arChange(el);
    if (el.dataset && el.dataset.slab) return setSlab(el);
    if (el.dataset && el.dataset.act === 'fysel') { UI.fy = +el.value; if (!C.fyMonths(UI.fy).includes(UI.mk)) UI.mk = C.fyMonths(UI.fy)[0]; return render(true); }
    if (el.dataset && el.dataset.act === 'est') { UI.est = el.checked; return render(true); }
    if (el.dataset && (el.dataset.act === 'ttsel' || el.dataset.act === 'ttx')) return setTT(el);
    if (el.dataset && el.dataset.p && /^M\.(ex\.\d+\.tt|arrT)$/.test(el.dataset.p)) { bind(el); Store.save(); return render(true); }
    if (el.dataset && el.dataset.p && (el.dataset.t === 's' || el.dataset.t === 'b')) { bind(el); if (el.dataset.t === 's') { Store.save(); if (el.dataset.p === 'P.bg') drawQR(); } else Store.save(); if (el.dataset.p.startsWith('FI.')) render(true); return; }
    if (el.dataset && el.dataset.p) { Store.save(); if (el.dataset.p.startsWith('P.em')) drawQR(); }
  }

  function onClick(e) {
    const b = e.target.closest('[data-act]'); if (!b || b.tagName === 'SELECT' || b.tagName === 'INPUT') return;
    const act = b.dataset.act, v = b.dataset.v;
    switch (act) {
      case 'go': UI.tab = v; UI.sub = ''; UI.tsub = ''; UI.rs = ''; UI.cs = ''; if (v === 'ret') UI.rsub = ''; render(); break;
      case 'more': UI.tab = 'more'; UI.sub = v; UI.rs = ''; UI.tsub = ''; UI.cs = ''; if (v === 'settings') UI.ss = 'att'; if (v === 'gpf') UI.gs = 'pass'; render(); break;
      case 'calcsub': if (v === 'ret') { UI.tab = 'ret'; UI.rsub = ''; render(); break; } UI.tab = 'more'; UI.sub = 'calc'; UI.cs = v; render(); break;
      case 'calcsvc': calcToSvc(v); break;
      case 'sset': UI.ss = v; render(); break;
      case 'scheme': S.profile.pf = v === 'GPF' ? 'GPF' : 'NPS'; S.profile.schemeSet = true; Store.touch('profile'); Store.save(); toast(T('sch_done')); render(true); break;
      case 'gset': UI.gs = v; render(); break;
      case 'gadd': gpAdd(); break;
      case 'gdel': ask(T('ask_del'), () => { const g = gpfS(); g.adv = g.adv.filter(a => a.id !== v); Store.touch('profile'); Store.save(); render(true); }); break;
      case 'gapply': gpApply(v); break;
      case 'grate': { const R = S.rules.gpfr || (S.rules.gpfr = {}), r = R.rates || (R.rates = {}), mr = C.mergeRules(S.rules).gpfr.rates, ys = Object.keys(mr).map(Number).sort((a, b) => a - b), ny = ys.length ? ys[ys.length - 1] + 1 : +today.slice(0, 4); r[ny] = ys.length ? mr[ys[ys.length - 1]] : 7.1; Store.touch('profile'); Store.save(); render(true); break; }
      case 'daord': daOrderSave(); break;
      case 'orpr': { const R = C.mergeRules(S.rules), pl = S.plan || (S.plan = {}), q = pl.pr || (pl.pr = {}); q.dam = String(R.payFixDa); q.fit = String(R.payFixFit); q.on = String(R.payFixOn) === '1' ? '1' : '0'; Store.touch('profile'); Store.save(); UI.tab = 'more'; UI.sub = 'calc'; UI.cs = 'pr'; render(); break; }
      case 'orundo': orderUndo(+v); toast(T('or_undone')); render(true); break;
      case 'orcorr': orderCorrect(+v); break;
      case 'orapply': { const it = UI.or && UI.or.items && UI.or.items[+v]; if (it) { it.force = true; orderRun().then(() => render(true)); } break; }
      case 'orar': { const it = UI.or && UI.or.items && UI.or.items[+v]; if (!it) break; UI.ar = { row: it.from, from: it.from.slice(0, 7), to: prevMonth(today.slice(0, 7)), basic: lastBasic(), mk: today.slice(0, 7), rec: '' }; UI.tab = 'more'; UI.sub = 'rules'; UI.rs = 'arrears'; render(); break; }
      case 'fsel': UI.fs = +v; UI.fxb = ''; render(true); break;
      case 'fadd': fitAdd(); break;
      case 'fuse': { const st = (S.rules.fit || [])[fitIdx()]; if (st) { fitUse(st); toast(T('fit_used')); render(true); } break; }
      case 'fdel': ask(T('ask_del'), () => { const L = S.rules.fit || []; if (L.length > 1) { L.splice(fitIdx(), 1); UI.fs = null; UI.fxb = ''; Store.touch('profile'); Store.save(); render(true); } }); break;
      case 'fskeep': fitKeepAsk(); break;
      case 'fsadd': { const st = (S.rules.fit || [])[fitIdx()]; if (st) { (st.scales || (st.scales = [])).push({ name: '', olo: '', ohi: '', nlo: '', nhi: '' }); Store.touch('profile'); Store.save(); render(true); } break; }
      case 'fsdel': ask(T('ask_del'), () => { const st = (S.rules.fit || [])[fitIdx()]; if (st && st.scales) { st.scales.splice(+v, 1); Store.touch('profile'); Store.save(); render(true); } }); break;
      case 'advsave': advSave(); break;
      case 'retset': UI.retSet = +v; render(true); break;
      case 'retadd': retAddSet(); break;
      case 'retdel': ask(T('ask_del'), () => { const a = S.rules.ret || []; if (a.length > 1) { a.splice(retIdx(), 1); UI.retSet = 0; Store.touch('profile'); Store.save(); render(true); } }); break;
      case 'advset': UI.advSet = +v; render(true); break;
      case 'advadd': advAddSet(); break;
      case 'advdel': ask(T('ask_del'), () => { const a = S.rules.adv || []; if (a.length > 1) { a.splice(advIdx(), 1); UI.advSet = 0; Store.touch('profile'); Store.save(); render(true); } }); break;
      case 'certpdf': makeCertPdf(); break;
      case 'lnadd': S.loans.push({ id: Store.uid(), n: '', amt: '', rate: '', cnt: '', start: lm(), method: 'emi' }); Store.touch('profile'); Store.save(); render(true); break;
      case 'lndel': ask(T('ask_del'), () => { S.loans = S.loans.filter(x => x.id !== v); Store.touch('profile'); Store.save(); render(true); }); break;
      case 'lnapply': loanApply(v); break;
      case 'bkdl': downloadBackup(); break;
      case 'bkundo': bkUndo(); break;
      case 'smpclear': smpClear(); break;
      case 'smpkeep': S.smpKeep = true; Store.save(); render(true); break;
      case 'bksnooze': S.bkSnooze = today; Store.save(); render(true); break;
      case 'bkfreshok': delete S.freshSeed; delete S.freshEmpty; Store.save(); render(true); break;
      case 'pinset': pinSet(); break;
      case 'pinrm': pinRemove(); break;
      case 'unlock': doUnlock(); break;
      case 'updcheck': updCheck(); break;
      case 'pinforgot': pinForgotForm(); break;
      case 'pinfgback': showLock(); break;
      case 'pinfprecover': pinFpRecover(); break;
      case 'pinwipe': pinWipe(); break;
      case 'pssave': presetSave(); break;
      case 'psapply': presetApply(v); break;
      case 'psdel': ask(T('ask_del'), () => { S.presets = S.presets.filter(x => x.id !== v); Store.touch('profile'); Store.save(); render(true); }); break;
      case 'rgo': UI.tab = 'more'; UI.sub = 'rules'; UI.rs = v; render(); break;
      case 'rsub': UI.rs = v; render(); break;
      case 'psg': UI.psg = v; render(true); break;
      case 'qbasic': { const pl = S.plan || (S.plan = {}), rt = pl.ret || (pl.ret = {}), qq = rt.q || (rt.q = {}); qq.basic = +v; Store.touch('profile'); Store.save(); render(true); break; }
      case 'rowadd': { const a = S.rules[v] || (S.rules[v] = []); a.push(v === 'npsBen' ? { from: '', dcrg: '1', order: '' } : v === 'kgidBonus' ? { from: '', to: '', rate: '', order: '' } : v === 'payScales' ? { grp: '', name: '', lo6: '', hi6: '', lo7: '', hi7: '', order: '' } : v === 'hra' ? { from: '', A: '', B: '', C: '' } : v === 'cca' ? { from: '', a1: '', a2: '', b1: '', b2: '' } : { from: '', inc: '' }); Store.touch('profile'); Store.save(); render(true); break; }
      case 'aradd': addArrears(); break;
      case 'arxl': exportArrears(); break;
      case 'rowdel': { const [k, i] = v.split(':'); ask(T('ask_del'), () => { (S.rules[k] || []).splice(+i, 1); Store.touch('profile'); Store.save(); render(true); }); break; }
      case 'taxreset': ask(T('tax_reset_q'), () => { S.taxCfg = {}; if (S.taxCfgFy) delete S.taxCfgFy[UI.fy]; Store.touch('profile'); Store.save(); render(true); }); break;
      case 'taxcopy': { const prev = (S.taxCfgFy || {})[UI.fy - 1]; S.taxCfgFy = S.taxCfgFy || {}; S.taxCfgFy[UI.fy] = JSON.parse(JSON.stringify(prev || taxOver(UI.fy - 1))); Store.touch('profile'); Store.save(); toast(T('saved')); render(true); break; }
      case 'lawreset': ask(T('law_reset_q'), () => { S.taxLaw = S.taxLaw && S.taxLaw.rev ? { rev: S.taxLaw.rev } : {}; Store.touch('profile'); Store.save(); render(true); }); break;
      case 'addorder': addOrder(); break;
      case 'applyrules': {
        const m0 = S.months[UI.mk];
        if (!(m0 && C.num(m0.e && m0.e.basic) > 0)) return toast(T('rules_need_basic'));
        const got = autoFill(m0);
        if (!got.length) return toast(T('rules_nothing'));
        Store.touch('m:' + UI.mk); Store.save(); render(true);
        toast(T('filled') + ': ' + got.map(k => T(k)).join(', '));
        break;
      }
      case 'kgadd': { const m0 = S.months[UI.mk], kn = C.kgidCount(S.rules, m0 && m0.d); if (kn >= C.KG_MAX) break; S.rules.kgidN = kn + 1; Store.touch('profile'); Store.save(); render(true); break; }
      case 'kgdel': {
        const m0 = S.months[UI.mk], kn = C.kgidCount(S.rules, m0 && m0.d), k = C.KGK[kn - 1];
        if (kn <= 1) break;
        if (C.num(m0 && m0.d && m0.d[k]) > 0 || C.num(S.rules.std && S.rules.std[k]) > 0) { toast(T('kg_del_no')); break; }
        S.rules.kgidN = kn - 1; Store.touch('profile'); Store.save(); render(true); break;
      }
      case 'updparts': {
        const m = S.months[UI.mk];
        if (!(m && m.mode !== 'gn' && C.num(m.e && m.e.basic) > 0)) return toast(T('rules_need_basic'));
        if (m.lock) return;
        const pl = updPlan(m, UI.mk);
        if (!pl.ch.length) return toast(C.kgidSum(m.d) === 0 ? T('kg_empty') : T('upd_same'));
        const go = () => { autoFill(m, null, null, true); Store.touch('m:' + UI.mk); Store.save(); render(true); toast(T('upd_done') + ': ' + pl.ch.map(x => T(x.k)).join(', ')); };
        if (!pl.typed.length) return go();
        ask(`${esc(T('upd_ask'))}<br>${pl.typed.map(x => `<b>${esc(T(x.k))}</b>: ${inr(x.from)} → ${inr(x.to)}`).join('<br>')}`, go);
        break;
      }
      case 'f16open': UI.tsub = 'f16'; render(); break;
      case 'f16back': UI.tsub = 'form'; render(); break;
      case 'stab': UI.atErr = null; if (v === 'leave' || v === 'att') UI.tab = v; else { UI.tab = 'stmt'; UI.ssub = v; } render(); break;
      case 'ttab': UI.tsub = v; render(); break;
      case 'taxrules': UI.tab = 'more'; UI.sub = 'rules'; UI.rs = 'tax'; UI.fy = +v; render(); break;
      case 'taxsame': { S.taxLaw = S.taxLaw || {}; S.taxLaw.rev = Object.assign({}, S.taxLaw.rev); S.taxLaw.rev[+v] = { same: true, at: today }; Store.touch('profile'); Store.save(); render(true); break; }
      case 'ctspdf': makeCtsPdf(); break;
      case 'slippdf': makeSlipPdf(); break;
      case 'svcbasic': { const b = C.basicOn(S.service, UI.mk), m = getMonth(true); if (!(b > 0) || !m || m.lock) break; m.e = m.e || {}; m.e.basic = b; autoFill(m); Store.touch('m:' + UI.mk); Store.save(); render(true); break; }
      case 'f16pdf': makeF16Pdf(); break;
      case 'delorder': ask(T('ask_del'), () => { S.orders = S.orders.filter(o => o.id !== v); Store.touch('profile'); Store.save(); render(true); }); break;
      case 'rtab': UI.rsub = v; render(); window.scrollTo(0, 0); break;
      case 'fpbasic': { const pl = S.plan || (S.plan = {}), rt = pl.ret || (pl.ret = {}), q = rt.fp || (rt.fp = {}); q.basic = +v; Store.touch('profile'); Store.save(); render(true); break; }
      case 'prpre': { const R = C.mergeRules(S.rules), pl = S.plan || (S.plan = {}), q = pl.pr || (pl.pr = {}); q.dam = String(R.payFixDa); q.fit = String(R.payFixFit); q.on = String(R.payFixOn) === '1' ? '1' : '0'; Store.touch('profile'); Store.save(); render(true); break; }
      case 'cff': UI.cff = v; render(true); break;
      case 'pkgpdf': makePkgPdf(); break;
      case 'goentry': UI.tab = 'entry'; UI.fy = C.fyStart(today); UI.mk = today.slice(0, 7); render(); break;
      case 'gomonth': UI.tab = 'entry'; UI.mk = v; render(); break;
      case 'covgo': UI.tab = 'entry'; UI.fy = +v; UI.mk = C.fyMonths(+v)[0]; render(); break;
      case 'month': UI.mk = v; render(true); break;
      case 'mode': { const m = getMonth(false); if (m) { const cc = m.calc; m.mode = v; Store.touch('m:' + UI.mk); if (cc) m.calc = cc; Store.save(); } UI.mode = v; render(true); break; }
      case 'calcok': { const m = S.months[UI.mk]; if (m && m.calc) { delete m.calc; Store.touch('m:' + UI.mk); Store.save(); render(true); } break; }
      case 'set': {
        const parts = b.dataset.p.split('.'), root = parts.shift(); resolveRoot(root, true)[parts[0]] = v;
        Store.touch('profile'); Store.save(); if (b.dataset.p === 'P.regime') UI.reg = v; render(true); break;
      }
      case 'reg': UI.reg = v; render(true); break;
      case 'ly': { const lf = C.mergeRules(S.rules).leaveFrom; if (lf && UI.ly + +v < +lf.slice(0, 4)) break; UI.ly += +v; render(true); break; }
      case 'am': { const k = UI.am || today.slice(0, 7); UI.am = C.addMonthsKey(k, +v); UI.ad = ''; render(true); break; }
      case 'atday': UI.ad = UI.ad === v ? '' : v; render(true); break;
      case 'openfile': e.preventDefault(); openFile(v); break;
      case 'atmore': { e.preventDefault(); const open = UI.atMore || UI.atErr; UI.atMore = !open; UI.atErr = null; render(true); break; }
      case 'attchk': {
        if (attGate(today)) break;
        const rec = C.attGet(S.att, today) || {}, t = nowHM(), k = v === 'in' ? 'i' : 'o';
        if (rec[k]) ask(T('att_untick_q'), () => { attSet(today, { [k]: '' }); render(true); });
        else if ((v === 'in' && rec.o && C.hmMin(t) > C.hmMin(rec.o)) || (v === 'out' && rec.i && C.hmMin(t) < C.hmMin(rec.i))) toast(T('att_bad'));
        else markNow(v, 0, 0, false);
        break;
      }
      case 'attface': UI.atMore = true; attStart(v, true); break;
      case 'attman': UI.atMore = true; attStart(v, false); break;
      case 'attfp': UI.atMore = true; attStart(v, 'fp'); break;
      case 'attnoloc': UI.atMore = true; attStart(v, b.dataset.m === 'fp' ? 'fp' : b.dataset.m === 'face' ? true : false, true); break;
      case 'fpenrol': fpMark('', 0, false); break;
      case 'fpdel': ask(T('fp_del_q'), () => { delete S.profile.fp; Store.touch('profile'); Store.save(); toast(T('fp_deleted')); render(true); }); break;
      case 'geoset': geoSet(); break;
      case 'geopre': geoPreset(v); break;
      case 'faceenrol': faceMark('', 0); break;
      case 'facedel': ask(T('face_del_q'), () => { delete S.profile.face; Store.touch('profile'); Store.save(); toast(T('face_deleted')); render(true); }); break;
      case 'attrep': UI.tab = 'stmt'; UI.ssub = 'attr'; UI.mk = UI.am || today.slice(0, 7); UI.fy = C.fyStart(UI.mk + '-01'); render(); break;
      case 'attpdf': makeAttPdf(); break;
      case 'attxl': exportAttRep(); break;
      case 'atsave': {
        if (attGate(v)) break;
        const i = ($('#at-i').value || '').trim(), o = ($('#at-o').value || '').trim(), r = C.attGet(S.att, v) || {};
        if (i && o && C.hmMin(o) <= C.hmMin(i)) { toast(T('att_bad')); break; }
        attSet(v, { i, o, fi: i && i === r.i ? r.fi : 0, fo: o && o === r.o ? r.fo : 0, di: i && i === r.i ? r.di : 0, do: o && o === r.o ? r.do : 0 });
        toast(T('att_saved')); render(true); break;
      }
      case 'atclear': ask(T('att_clear_q'), () => { attSet(v, { i: '', o: '' }); UI.ad = ''; render(true); }); break;
      case 'lang': S.lang = S.lang === 'kn' ? 'en' : 'kn'; Store.touch('profile'); Store.save(); render(true); break;
      case 'npsauto': { const m = getMonth(true), bda = C.num(m.e && m.e.basic) + C.num(m.e && m.e.da); m.d = m.d || {}; m.d.nps = Math.round(bda * 0.10); Store.touch('m:' + UI.mk); Store.save(); render(true); break; }
      case 'enpsauto': { const m = getMonth(true), bda = C.num(m.e && m.e.basic) + C.num(m.e && m.e.da); m.enps = Math.round(bda * 0.14); Store.touch('m:' + UI.mk); Store.save(); render(true); break; }
      case 'addrow': { const m = getMonth(true); (m[v] = m[v] || []).push({ n: '', a: '' }); Store.touch('m:' + UI.mk); Store.save(); render(true); break; }
      case 'delrow': {
        const [l, i] = v.split('.'), m = getMonth(false), row = m && m[l] && m[l][+i]; if (!row) break;
        const go = () => { m[l].splice(+i, 1); Store.touch('m:' + UI.mk); Store.save(); render(true); };
        if ((row.n && String(row.n).trim()) || C.num(row.a)) ask(T('ask_del'), go); else go();   // an empty row goes without asking
        break;
      }
      case 'copyprev': {
        const ks = C.fyMonths(UI.fy), i = ks.indexOf(UI.mk), mk = UI.mk;
        const pk = i > 0 ? ks[i - 1] : (C.fyMonths(UI.fy - 1))[11];
        const pm = S.months[pk]; if (!pm) return toast(T('no_prev'));
        if (S.months[mk] && S.months[mk].lock) return toast(T('lock_skip'));
        const go = () => {
          const old = S.months[mk] ? JSON.stringify(S.months[mk]) : null;
          const c = JSON.parse(JSON.stringify(pm)); if (c.e) c.e.arr = ''; c.ex = []; c.bank = ''; delete c.lock;
          const up = incBasic(mk); if (up.n && up.from === pk && c.e) { c.e.basic = up.basic; autoFill(c, '', mk, true); }
          S.months[mk] = c; Store.touch('m:' + mk); Store.save(); UI.cpUndo = { mk, old, now: JSON.stringify(c) }; toast(T('copied')); render(true);
        };
        if (S.months[mk]) ask(T('copy_ask'), go); else go();
        break;
      }
      case 'copyundo': {
        const u = UI.cpUndo; if (!u) break;
        if (u.old === null) delete S.months[u.mk]; else S.months[u.mk] = JSON.parse(u.old);
        Store.touch('m:' + u.mk); Store.save(); UI.cpUndo = null; toast(T('copy_undone')); render(true); break;
      }
      case 'clearmonth': if (!S.months[UI.mk]) return toast(T('nothing'));
        ask(T('ask_clear'), () => { delete S.months[UI.mk]; Store.touch('m:' + UI.mk); Store.save(); render(true); }); break;
      case 'addleave': addLeave(); break;
      case 'lockmonth': {
        const m = S.months[UI.mk]; if (!m) return;
        const go = () => { const cc = m.calc; if (m.lock) delete m.lock; else m.lock = true; Store.touch('m:' + UI.mk); if (cc) m.calc = cc; Store.save(); render(true); };
        if (m.lock) ask(T('unlock_q'), go); else go();
        break;
      }
      case 'lhall': UI.lhAll = v === '1'; render(true); break;
      case 'addwd': { const R0 = C.mergeRules(S.rules); if (!Array.isArray(S.rules.workDays)) S.rules.workDays = JSON.parse(JSON.stringify(R0.workDays)); S.rules.workDays.push({ d: '', n: '' }); Store.touch('profile'); Store.save(); render(true); break; }
      case 'hygo': UI.hy = +v; UI.tab = 'more'; UI.sub = 'rules'; UI.rs = 'leave'; render(); break;
      case 'addsat': { const R0 = C.mergeRules(S.rules); if (!Array.isArray(S.rules.satRules)) S.rules.satRules = []; S.rules.satRules.push({ from: '', v: R0.lvSat || '24' }); Store.touch('profile'); Store.save(); render(true); break; }
      case 'delsat': ask(T('ask_del'), () => { (S.rules.satRules || []).splice(+v, 1); Store.touch('profile'); Store.save(); render(true); }); break;
      case 'holcopy': {
        const add = C.fixedHolidaysFor(hyear(), S.holidays || []);
        if (!add.length) { toast(T('hy_copy_none')); break; }
        S.holidays = S.holidays || []; add.forEach(h => S.holidays.push(h));
        S.holidays.sort((a, b) => (a.d || '9999') < (b.d || '9999') ? -1 : 1);
        Store.touch('profile'); Store.save(); toast(T('hol_loaded')); render(true); break;
      }
      case 'hcload': {
        S.holidays = S.holidays || [];
        const add = C.hcApply(+v, S.holidays, S.rules); if (!add) break;
        UI.hy = +v;
        Store.touch('profile'); Store.save();
        toast(add.hol + add.sit + add.rh + add.vac ? T('cc_loaded_n').replace('{h}', add.hol).replace('{s}', add.sit).replace('{r}', add.rh).replace('{v}', add.vac) : T('cc_nothing_new'));
        render(true); break;
      }
      case 'addrh': { if (!Array.isArray(S.rules.rhList)) S.rules.rhList = []; S.rules.rhList.push({ d: '', n: '' }); Store.touch('profile'); Store.save(); render(true); break; }
      case 'delrh': ask(T('ask_del'), () => { (S.rules.rhList || []).splice(+v, 1); Store.touch('profile'); Store.save(); render(true); }); break;
      case 'addvac': { if (!Array.isArray(S.rules.vac)) S.rules.vac = []; S.rules.vac.push({ k: '', n: '', from: '', to: '' }); Store.touch('profile'); Store.save(); render(true); break; }
      case 'delvac': ask(T('ask_del'), () => { (S.rules.vac || []).splice(+v, 1); Store.touch('profile'); Store.save(); render(true); }); break;
      case 'delwd': ask(T('ask_del'), () => { (S.rules.workDays || []).splice(+v, 1); Store.touch('profile'); Store.save(); render(true); }); break;
      case 'wdtog': {   // from a day of the attendance calendar: this date is (or is no longer) a working day although it would be off
        const R0 = C.mergeRules(S.rules); if (!Array.isArray(S.rules.workDays)) S.rules.workDays = JSON.parse(JSON.stringify(R0.workDays));
        const k = S.rules.workDays.findIndex(x => x && x.d === v);
        if (k >= 0) S.rules.workDays.splice(k, 1); else S.rules.workDays.push({ d: v, n: '' });
        S.rules.workDays.sort((a, b) => (a.d || '9999') < (b.d || '9999') ? -1 : 1);
        Store.touch('profile'); Store.save(); render(true); break;
      }
      case 'addhol': (S.holidays || (S.holidays = [])).push({ d: '', n: '' }); Store.touch('profile'); Store.save(); render(true); break;
      case 'delhol': ask(T('ask_del'), () => { (S.holidays || []).splice(+v, 1); Store.touch('profile'); Store.save(); render(true); }); break;
      case 'holload': {
        S.holidays = S.holidays || [];
        (C.HOL_KA[+v || hyear()] || []).forEach(h => { if (!S.holidays.some(x => x.d === h.d)) S.holidays.push({ d: h.d, n: h.n }); });
        S.holidays.sort((a, b) => (a.d || '9999') < (b.d || '9999') ? -1 : 1);
        Store.touch('profile'); Store.save(); toast(T('hol_loaded')); render(true); break;
      }
      case 'ryreset': ask(T('ry_clear_q'), () => { const y = UI.rYear || +today.slice(0, 4); if (S.rules.yr) delete S.rules.yr[y]; Store.touch('profile'); Store.save(); render(true); }); break;
      case 'delleave': ask(T('ask_del'), () => {
        const l = S.leaves.find(x => x.id === v); if (!l) return;
        S.leaves = S.leaves.filter(x => x.id !== v); Store.touch('y:' + l.from.slice(0, 4));
        const mk = l.from.slice(0, 7); const m = S.months[mk];
        if (m && m.ex && !m.lock) { const n = m.ex.length; m.ex = m.ex.filter(r => r.lid !== v); if (m.ex.length !== n) Store.touch('m:' + mk); }
        Store.save(); render(true);
      }); break;
      case 'addsav': addSaving(); break;
      case 'delsav': ask(T('ask_del'), () => { const x = S.savings.find(s => s.id === v); S.savings = S.savings.filter(s => s.id !== v); if (x) Store.touch('f:' + x.fy); Store.save(); render(true); }); break;
      case 'addfee': addFee(); break;
      case 'delfee': ask(T('ask_del'), () => { const x = S.fees.find(s => s.id === v); S.fees = S.fees.filter(s => s.id !== v); if (x) Store.touch('f:' + x.fy); Store.save(); render(true); }); break;
      case 'addsvc': addSvc(); break;
      case 'addai': addAiEvent(); break;
      case 'delsvc': ask(T('ask_del'), () => { S.service = S.service.filter(s => s.id !== v); Store.touch('profile'); Store.save(); render(true); }); break;
      case 'export': exportXlsx(); break;
      case 'startreal': if (Store.stay()) break; ask(T('ask_start'), () => { Store.startReal(); UI.tab = 'more'; UI.sub = 'profile'; UI.fy = C.fyStart(today); UI.mk = today.slice(0, 7); UI.reg = ''; render(); toast(T('real_started')); Store.connect(); }); break;
      default: if (window.SalExt && window.SalExt.act) window.SalExt.act(act, v, b);
    }
  }

  function init() {
    Store.init();
    UI.reg = S.profile.regime;
    { const lf = C.mergeRules(S.rules).leaveFrom; if (lf && UI.ly < +lf.slice(0, 4)) UI.ly = +lf.slice(0, 4); }
    document.addEventListener('input', onInput);
    document.addEventListener('change', onChange);
    document.addEventListener('click', onClick);
    $('#langBtn').dataset.act = 'lang'; $('#moreBtn').dataset.act = 'more'; $('#moreBtn').dataset.v = '';
    Store.on(st => { renderTop(); const s = $('#stText'); if (s) s.textContent = statusText(); if (st === 'lsfail' && UI.tab === 'home' && !$('.banner.warn')) render(true); });
    Store.onLoaded = wasDemo => { UI.reg = S.profile.regime; render(true); if (wasDemo) toast(T('loaded_db')); if (hasPin() && !UI.unlocked) showLock(); else if (!hasPin()) hideLock(); };
    document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target && e.target.id === 'lk-pin') doUnlock(); });
    window.addEventListener('popstate', onPop);
    let hiddenAt = 0;
    document.addEventListener('visibilitychange', () => { if (document.hidden && window.Face) Face.stop(); if (document.hidden) hiddenAt = Date.now(); else if (hasPin() && hiddenAt && Date.now() - hiddenAt > 60000) showLock(); });
    autoIncMonth();
    render();
    if (hasPin()) showLock();
    Store.connect();
  }
  window.SalUI = { UI, render, init, toast, ask, restorePreview };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

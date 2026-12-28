/* Bringing an old salary Excel (and, optionally, a history file) into this phone.
   Everything is read and worked out inside this phone: the file is never sent anywhere and nothing of it is kept except the entries that are made from it.
   Only the sheets that hold salary figures are used ('Salary Details', 'KGID', 'DA Arrears Details'). Every other sheet of the workbook (accounts, loans, cards ...) is dropped at once after the file is decoded
   (an old .xls is decoded whole by the reader; an .xlsx is decoded sheet by sheet): it is never turned into rows, shown, kept or sent.
   What is brought in: month by month Basic, DA, HRA, other pay, special pay, medical allowance; NPS, KGID (bond by bond), festival advance recovery, GIS, professional tax,
   medical deduction, other recovery / society RD; and the rows between the months (EL encashment, festival advance received, DA arrears with their periods, pay revision arrears ...).
   Rows of the Excel that are only a plan for the coming months (no basic pay yet) are left out, so the months after the last real pay slip start fresh in this app.
   The result is shown first, with the Excel's own totals checked against what will be entered; nothing changes until the button is pressed, and Undo brings the old data back. */
(function () {
  'use strict';
  const MON3 = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const MI = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
  const pad = n => String(n).padStart(2, '0');
  const TX = {
    h: ['ಹಳೆಯ Excel ಇಂದ ಡೇಟಾ ತರುವುದು', 'Bring in data from the old Excel'],
    intro: ['ನಿಮ್ಮ ಹಳೆಯ Salary Excel (.xls / .xlsx) ಅನ್ನು ಈ ಫೋನ್‌ನಿಂದ ಆರಿಸಿ. ಫೈಲ್ ಈ ಫೋನ್‌ನಲ್ಲೇ ಓದಲಾಗುತ್ತದೆ; ಯಾರಿಗೂ, GitHub ಗೂ, Claude ಗೂ ಹೋಗುವುದಿಲ್ಲ. ಸಂಬಳದ ಹಾಳೆ, KGID ಮತ್ತು DA Arrears ಹಾಳೆಗಳನ್ನು ಮಾತ್ರ ಬಳಸಲಾಗುತ್ತದೆ; ಉಳಿದ ಹಾಳೆಗಳನ್ನು (ಖಾತೆ, ಸಾಲ ಇತ್ಯಾದಿ) ಓದುವುದಿಲ್ಲ, ತೋರಿಸುವುದಿಲ್ಲ, ಉಳಿಸುವುದಿಲ್ಲ.',
      'Choose your old Salary Excel (.xls / .xlsx) from this phone. The file is read on this phone only; it goes to nobody, not to GitHub, not to Claude. Only the salary sheet, the KGID sheet and the DA Arrears sheet are used; the other sheets (accounts, loans and so on) are not read, shown or kept.'],
    intro2: ['ಬದಲಾವಣೆ ಮಾಡುವ ಮೊದಲು ಏನೇನು ಬರುತ್ತದೆ ಎಂದು ತೋರಿಸುತ್ತದೆ. ಒಪ್ಪಿದ ಮೇಲೆ ಮಾತ್ರ ಸೇರಿಸುತ್ತದೆ; ಬೇಡವಾದರೆ Undo ಇದೆ.', 'It shows what will come in before anything changes. It adds only after you agree; Undo is there if you do not want it.'],
    pick: ['Excel ಆರಿಸಿ', 'Choose the Excel'], pickDa: ['DA Arrears Excel ಬೇರೆ ಫೈಲ್ ಆಗಿದ್ದರೆ ಆರಿಸಿ', 'Choose the DA Arrears Excel if it is a separate file'],
    pickHist: ['ಇತಿಹಾಸ ಫೈಲ್ (.json) ಸೇರಿಸಿ', 'Add a history file (.json)'], histNote: ['ಇತಿಹಾಸ ಫೈಲ್ = Excel ನಲ್ಲಿ ಇಲ್ಲದ ತಿಂಗಳುಗಳು (ಉದಾ. 2013–2016) ಮತ್ತು KGID bond ವಿವರ. ಅದು ನಿಮ್ಮ ವೈಯಕ್ತಿಕ ಡೇಟಾ: GitHub ಗೆ ಹಾಕಬೇಡಿ, ಫೋನ್‌ನಲ್ಲೇ ಇಟ್ಟು ತಂದ ಮೇಲೆ ಅಳಿಸಿ.', 'A history file holds the months that are not in the Excel (for example 2013–2016) and the KGID bond details. It is your personal data: do not put it on GitHub; keep it on the phone and delete it after bringing it in.'],
    reading: ['ಓದುತ್ತಿದ್ದೇನೆ…', 'Reading…'], cancel: ['ರದ್ದು', 'Cancel'], done_btn: ['ಮುಗಿಯಿತು', 'Done'],
    choose_h: ['ಸಂಬಳದ ಹಾಳೆ ಯಾವುದು?', 'Which sheet holds the monthly salary?'], choose_btn: ['ಈ ಹಾಳೆಯನ್ನು ಓದಿ', 'Read this sheet'],
    choose_note: ['"Salary Details" ಹೆಸರಿನ ಹಾಳೆ ಸಿಗಲಿಲ್ಲ. ಸಂಬಳ ಇರುವ ಹಾಳೆ ಆರಿಸಿ; ಅದನ್ನು ಮಾತ್ರ ಬಳಸುತ್ತೇನೆ.', 'No sheet named "Salary Details" was found. Choose the sheet with the salary; only that one is used.'],
    e_read: ['ಫೈಲ್ ಓದಲಾಗಲಿಲ್ಲ. .xls ಅಥವಾ .xlsx ಫೈಲ್ ಆರಿಸಿ.', 'The file could not be read. Choose an .xls or .xlsx file.'],
    e_none: ['ಈ ಹಾಳೆಯಲ್ಲಿ ತಿಂಗಳ ಸಂಬಳದ ಸಾಲುಗಳು ಸಿಗಲಿಲ್ಲ (Months, Basic, DA … ಶೀರ್ಷಿಕೆ ಬೇಕು).', 'No monthly salary rows were found in this sheet (a heading with Months, Basic, DA … is needed).'],
    e_hist: ['ಇದು ಇತಿಹಾಸ ಫೈಲ್ ಅಲ್ಲ.', 'This is not a history file.'], e_room: ['ಫೋನ್‌ನಲ್ಲಿ ಜಾಗ ಸಾಲದು; Undo ನಕಲು ಇಡಲಾಗಲಿಲ್ಲ. ಏನೂ ಬದಲಾಗಿಲ್ಲ.', 'There is not enough room on the phone to keep an Undo copy. Nothing was changed.'],
    e_save: ['ಉಳಿಸಲಾಗಲಿಲ್ಲ.', 'It could not be saved.'],
    found: ['ಸಿಕ್ಕಿದ್ದು', 'Found'], months: ['ತಿಂಗಳು', 'months'], skipped: ['ಖಾಲಿ ಅಥವಾ ಮುಂದಿನ ತಿಂಗಳ ಸಾಲುಗಳನ್ನು ಬಿಟ್ಟಿದೆ', 'empty or future rows left out'],
    fresh: ['{m} ನಿಂದ ಹೊಸದಾಗಿ ಆರಂಭ: ಅದರ ಮೊದಲು ಅಸಲಿ ಸಂಬಳ ಇಲ್ಲದ ಸಾಲುಗಳು ಬರುವುದಿಲ್ಲ.', 'Fresh from {m}: rows with no real pay are not brought in.'],
    check_h: ['Excel ನ ಲೆಕ್ಕ ತಾಳೆ', 'Excel totals checked'],
    check_ok: ['ಎಲ್ಲಾ {n} ತಿಂಗಳ Gross, ಕಡಿತ, Net Excel ನಂತೆಯೇ ತಾಳೆಯಾಗಿದೆ ✓', 'Gross, deductions and Net of all {n} months agree with the Excel ✓'],
    check_bad: ['{b} ತಿಂಗಳುಗಳಲ್ಲಿ ತಾಳೆಯಾಗಿಲ್ಲ (ಕೆಳಗೆ). ಈ ತಿಂಗಳುಗಳನ್ನು ಸೇರಿಸಿದ ಮೇಲೆ ನೋಡಿ ಸರಿಪಡಿಸಿ.', '{b} months do not agree (below). Look at them after adding and correct them.'],
    check_row: ['{k}: Excel Gross {eg}, ಕಡಿತ {ed}; ಇಲ್ಲಿ Gross {gg}, ಕಡಿತ {gd}', '{k}: Excel gross {eg}, deductions {ed}; here gross {gg}, deductions {gd}'],
    fy_h: ['ವರ್ಷವಾರು (ಏಪ್ರಿಲ್–ಮಾರ್ಚ್)', 'Year by year (April–March)'], fy: ['ವರ್ಷ', 'Year'], gross: ['Gross', 'Gross'], ded: ['ಕಡಿತ', 'Deductions'], net: ['Net', 'Net'], mo: ['ತಿಂ.', 'Mo.'],
    items_h: ['ಏನೇನು ಸಿಕ್ಕಿದೆ', 'What was found'],
    i_nps: ['NPS ಕಡಿತ', 'NPS deduction'], i_kgid: ['KGID', 'KGID'], i_fa: ['Festival advance recovery (FA)', 'Festival advance recovery (FA)'], i_gis: ['GIS (EGIS)', 'GIS (EGIS)'], i_pt: ['Professional tax', 'Professional tax'],
    i_medd: ['Medical ಕಡಿತ', 'Medical deduction'], i_oth: ['Other recovery', 'Other recovery'], i_med: ['Medical allowance', 'Medical allowance'], i_ir: ['Interim relief (IR)', 'Interim relief (IR)'],
    i_da: ['DA arrears', 'DA arrears'], i_el: ['EL encashment', 'EL encashment'], i_fest: ['Festival advance received', 'Festival advance received'], i_oth_ex: ['ಇತರ ಹೆಚ್ಚುವರಿ', 'Other extras'],
    i_bonds: ['KGID bond ಗಳು', 'KGID bonds'], kg_split: ['ಪ್ರತಿ bond ನ ಮಾಸಿಕ ಮೊತ್ತ KGID ಹಾಳೆಯಿಂದ', 'each bond\'s monthly amount from the KGID sheet'], kg_tot: ['KGID ಹಾಳೆ ಸಿಗಲಿಲ್ಲ: ಒಟ್ಟು ಮೊತ್ತ bond 1 ರಲ್ಲಿ ಹೋಗುತ್ತದೆ', 'no KGID sheet: the total goes into bond 1'],
    kg_bad: ['{n} ತಿಂಗಳಲ್ಲಿ KGID ಹಾಳೆಯ ಮೊತ್ತ ಸಂಬಳದ ಹಾಳೆಗೆ ಹೊಂದಿಲ್ಲ; ಅಲ್ಲಿ ಒಟ್ಟು ಮೊತ್ತ bond 1 ರಲ್ಲಿ ಹೋಗುತ್ತದೆ', 'in {n} months the KGID sheet does not agree with the salary sheet; there the total goes into bond 1'],
    da_h: ['DA arrears ಅವಧಿ', 'DA arrears periods'], da_found: ['{n} ಸಾಲುಗಳಿಗೆ ಅವಧಿ ಸಿಕ್ಕಿದೆ', 'a period was found for {n} rows'], da_none: ['{n} ಸಾಲುಗಳಿಗೆ ಅವಧಿ ಸಿಗಲಿಲ್ಲ', 'no period was found for {n} rows'],
    rows_h: ['ತಿಂಗಳುಗಳ ನಡುವಿನ ಸಾಲುಗಳು: ಯಾವ ತಿಂಗಳ ಸಂಬಳದೊಂದಿಗೆ ಬಂತು?', 'Rows between the months: with which month\'s pay did each come?'],
    rows_note: ['ಇವು Excel ನಲ್ಲಿ ಎರಡು ತಿಂಗಳ ನಡುವೆ ಇವೆ, ತಿಂಗಳ ಹೆಸರಿಲ್ಲ. ನಾನು ಒಂದು ತಿಂಗಳನ್ನು ಸೂಚಿಸಿದ್ದೇನೆ; ನಿಮ್ಮ ಪೇ ಸ್ಲಿಪ್ ನೋಡಿ ತಪ್ಪಿದ್ದರೆ ಬದಲಿಸಿ.', 'These sit between two months in the Excel with no month name. A month is suggested; check your pay slip and change it where it is wrong.'],
    cells_h: ['ಒಂದು ತಿಂಗಳ ಸಾಲಿನಲ್ಲಿರುವ ಹೆಚ್ಚುವರಿ ಮೊತ್ತಗಳು: ಯಾವ ರೀತಿಯದು?', 'Extra amounts inside a month row: what kind is each?'],
    ty_fest: ['Festival advance received', 'Festival advance received'], ty_el: ['EL encashment', 'EL encashment'], ty_ir: ['Interim relief (IR)', 'Interim relief (IR)'], ty_cca: ['CCA', 'CCA'], ty_oth: ['ಇತರ ಹೆಚ್ಚುವರಿ', 'Other extra'],
    kd_el: ['EL encashment', 'EL encashment'], kd_elfest: ['EL encashment + Festival advance', 'EL encashment + Festival advance'], kd_da: ['DA arrears', 'DA arrears'], kd_diff: ['Pay revision difference arrears', 'Pay revision difference arrears'], kd_tb: ['Time-bound increment arrears', 'Time-bound increment arrears'], kd_other: ['ಇತರ', 'Other'],
    opt_h: ['ಆಯ್ಕೆಗಳು', 'Options'],
    o_oth: ['Excel ನ "Other" ಕಾಲಮ್ ಯಾವುದು?', 'What is the "Other" column of the Excel?'], o_oth_a: ['Other recovery', 'Other recovery'], o_oth_b: ['Society RD', 'Society RD'],
    o_keep: ['ಈ ಫೋನ್‌ನಲ್ಲಿ ಈಗಾಗಲೇ ಇರುವ ತಿಂಗಳುಗಳನ್ನು ಹಾಗೇ ಬಿಡಿ (ಹೊಸ ತಿಂಗಳುಗಳನ್ನು ಮಾತ್ರ ಸೇರಿಸಿ)', 'Leave the months already on this phone as they are (add only new months)'],
    o_std: ['ಕೊನೆಯ ತಿಂಗಳ KGID bond ಮೊತ್ತ ಮತ್ತು Medical ಕಡಿತವನ್ನು ಮುಂದಿನ ತಿಂಗಳುಗಳಿಗೆ ಸ್ಥಿರ ಮೊತ್ತವಾಗಿ ಇಡಿ', 'Keep the last month\'s KGID bond amounts and medical deduction as the standing amounts for the new months'],
    hist_h: ['ಇತಿಹಾಸ ಫೈಲ್', 'History file'], hist_months: ['{n} ತಿಂಗಳು ({a} – {b}); {c} ತಿಂಗಳನ್ನು ನಿಯಮದಂತೆ ಲೆಕ್ಕಿಸಿದ್ದು (ಗುರುತಿರುತ್ತದೆ)', '{n} months ({a} – {b}); {c} of them calculated by the rules (marked)'],
    hist_set: ['ಸೆಟ್ಟಿಂಗ್: {t}', 'Settings: {t}'], hist_set_att: ['ಹಾಜರಾತಿ {d} ರಿಂದ', 'attendance from {d}'], hist_set_lv: ['ರಜೆ ದಾಖಲೆ {d} ರಿಂದ', 'leave records from {d}'], hist_set_geo: ['ಕಚೇರಿ ಸ್ಥಳ: {n}', 'office location: {n}'],
    hist_set_el: ['EL ಆರಂಭಿಕ ಬಾಕಿ {b} ದಿನ ({d} ರಂದು)', 'EL opening balance {b} days (on {d})'], hist_set_hpl: ['HPL ಆರಂಭಿಕ ಬಾಕಿ {b} ದಿನ ({d} ರಂದು)', 'HPL opening balance {b} days (on {d})'],
    hist_bonds: ['KGID bond ವಿವರ {n}', 'KGID bond details: {n}'], hist_only: ['ಈ ಫೋನ್‌ನಲ್ಲಿ ಇಲ್ಲದ ತಿಂಗಳುಗಳನ್ನು ಮಾತ್ರ ಸೇರಿಸುತ್ತದೆ; Excel ನ ತಿಂಗಳುಗಳು ಬದಲಾಗುವುದಿಲ್ಲ.', 'Only months that are not on this phone are added; the months from the Excel are not changed.'],
    go: ['ಸೇರಿಸಿ', 'Add to this app'], go_note: ['ಒತ್ತಿದ ಮೇಲೆ ಮಾತ್ರ ಡೇಟಾ ಬದಲಾಗುತ್ತದೆ. ಹಿಂದಿನ ಡೇಟಾದ ನಕಲು Undo ಗಾಗಿ ಈ ಫೋನ್‌ನಲ್ಲಿ ಇರುತ್ತದೆ.', 'The data changes only after you press this. A copy of the earlier data stays on this phone for Undo.'],
    ok_h: ['ಸೇರಿಸಲಾಗಿದೆ ✓', 'Added ✓'], ok_t: ['{a} ತಿಂಗಳು ಸೇರಿದೆ, {s} ತಿಂಗಳು ಹಾಗೇ ಇದೆ, {r} ತಿಂಗಳು ಬದಲಾಗಿದೆ.', '{a} months added, {s} months left as they were, {r} months replaced.'],
    ok_next: ['Statement ನಲ್ಲಿ ತಿಂಗಳುಗಳನ್ನು ನೋಡಿ. ತಾಳೆಯಾಗದ ತಿಂಗಳುಗಳು ಇದ್ದರೆ ಅವುಗಳನ್ನು ತೆರೆದು ಸರಿಪಡಿಸಿ. ತಪ್ಪಾಗಿದ್ದರೆ ಮೇಲಿನ Undo ಒತ್ತಿ.', 'Look at the months in the Statement. Open and correct any month that did not agree. If it is wrong, press Undo above.'],
    undo_btn: ['Undo: ಹಿಂದಿನ ಡೇಟಾ ತನ್ನಿ', 'Undo: bring back the earlier data'],
    xl_undo_h: ['Excel ಇಂದ ತಂದಿದ್ದನ್ನು ರದ್ದುಮಾಡಿ (Undo)', 'Undo the import from the Excel'],
    need_real: ['ಮೊದಲು ನಿಮ್ಮ ಸ್ವಂತ ದಾಖಲೆ ಆರಂಭಿಸಿ (ಈಗ ಇರುವುದು ನಮೂನೆ ಡೇಟಾ). ನಂತರ ಇಲ್ಲಿಂದ Excel ತನ್ನಿ.', 'Start your own record first (what is here now is sample data). Then bring in the Excel from here.'],
    note_priv: ['Excel / ಇತಿಹಾಸ ಫೈಲ್ ನಲ್ಲಿ ನಿಮ್ಮ ಸಂಬಳ ಮಾಹಿತಿ ಇರುತ್ತದೆ; ಈ app ನಲ್ಲಿ ಸೇರಿದ ಮೇಲೆ ಆ ಫೈಲ್‌ಗಳನ್ನು ಫೋನ್‌ನಿಂದ ಅಳಿಸಬಹುದು.', 'The Excel and the history file hold your pay details; once they are in this app you can delete those files from the phone.']
  };
  const S = () => window.Store && window.Store.S;
  const lang = () => (S() && S().lang === 'en' ? 1 : 0);
  const t = (k, o) => { let s = (TX[k] || ['', ''])[lang()]; if (o) Object.keys(o).forEach(x => { s = s.split('{' + x + '}').join(o[x]); }); return s; };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = n => Math.round(n).toLocaleString('en-IN');
  const num = v => { if (v === '' || v == null) return 0; const n = typeof v === 'number' ? v : parseFloat(String(v).replace(/[,\s₹]/g, '')); return isFinite(n) ? Math.round(n) : 0; };
  const mkLabel = k => (MON3[+k.slice(5, 7) - 1] || '?') + ' ' + k.slice(0, 4);
  const fmtD = iso => iso.slice(8) + '-' + iso.slice(5, 7) + '-' + iso.slice(0, 4);
  const addM = (k, n) => { let y = +k.slice(0, 4), m = +k.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + pad(m + 1); };
  const fyOf = k => { const y = +k.slice(0, 4), m = +k.slice(5, 7); const s = m >= 4 ? y : y - 1; return s + '-' + String(s + 1).slice(2); };

  /* ---------- reading a workbook: names first, then only the wanted sheets ---------- */
  async function readSheets(file, pick) {
    const buf = await file.arrayBuffer();
    const names = (window.XLSX.read(buf, { type: 'array', bookSheets: true }).SheetNames || []).slice();
    const want = pick(names).filter(n => names.indexOf(n) >= 0);
    const out = {};
    if (want.length) {
      const wb = window.XLSX.read(buf, { type: 'array', sheets: want.map(n => names.indexOf(n)) });
      /* an .xlsx is read sheet by sheet; the reader of an old .xls decodes all of its sheets in memory. Either way every sheet that is not wanted is dropped at once: it is never turned into rows, shown or kept */
      Object.keys(wb.Sheets || {}).forEach(n => { if (want.indexOf(n) < 0) delete wb.Sheets[n]; });
      want.forEach(n => { const ws = wb.Sheets[n]; out[n] = ws ? window.XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: '' }) : []; });
    }
    return { names, sheets: out };
  }
  const findSheet = (names, res) => { for (const re of res) { const n = names.find(x => re.test(String(x).trim())); if (n) return n; } return null; };
  const pickSalary = names => findSheet(names, [/^salary\s*details$/i, /^salary$/i, /salary/i]);
  const pickKgid = names => findSheet(names, [/^kgid$/i]);
  const pickDa = names => findSheet(names, [/^da\s*arrears?\s*details$/i, /da.*arrear/i, /arrear/i]);

  /* ---------- the sheet of monthly salary ---------- */
  const monthKey = label => {
    const m = /^[\s\u2018\u2019'`]*([A-Za-z]{3})[A-Za-z]*[\s\-\/.]+(\d{4})\s*$/.exec(String(label == null ? '' : label));
    if (!m) return null; const mi = MI[m[1].toLowerCase()]; const y = +m[2];
    return mi && y >= 1990 && y <= 2100 ? y + '-' + pad(mi) : null;
  };
  /* the heading row decides what each column is (Excel blocks of different years have different headings) */
  function mapHeader(cells) {
    const roles = {}; let after = false;
    for (let c = 1; c < Math.min(cells.length, 24); c++) {
      const h = String(cells[c] == null ? '' : cells[c]).trim().toLowerCase(); if (!h) continue;
      if (h === 'grand total' || h === 'gross' || h === 'gross pay' || h === 'total earnings') { roles[c] = 'grand'; after = true; continue; }
      if (!after) {
        if (h === 'basic') roles[c] = 'basic'; else if (h === 'da') roles[c] = 'da'; else if (h === 'hra') roles[c] = 'hra';
        else if (h === 'cca') roles[c] = 'x:cca'; else if (h === 'ir') roles[c] = 'x:ir'; else if (h === 'other') roles[c] = 'x:other';
        else if (h === 'sa') roles[c] = 'spl'; else if (h === 'ma') roles[c] = 'med';
      } else {
        if (h === 'nps') roles[c] = 'nps'; else if (h === 'kgid') roles[c] = 'kgid'; else if (h === 'fa') roles[c] = 'fa'; else if (h === 'egis' || h === 'gis') roles[c] = 'gis';
        else if (h === 'pt') roles[c] = 'pt'; else if (h === 'ma') roles[c] = 'medd'; else if (h === 'other') roles[c] = 'oth';
        else if (/^tot(al)?\s*ded/.test(h)) roles[c] = 'ded'; else if (/^net/.test(h)) { roles[c] = 'net'; break; }
      }
    }
    return roles;
  }
  const DEDK = ['nps', 'kgid', 'fa', 'gis', 'pt', 'medd', 'oth'];
  /* the figures of one row: only the columns that the heading names are read */
  function pick(r, roles) {
    const v = { basic: 0, da: 0, hra: 0, spl: 0, med: 0, x: 0, xk: '', grand: 0, nps: 0, kgid: 0, fa: 0, gis: 0, pt: 0, medd: 0, oth: 0, ded: null, net: null, hasGrand: false };
    Object.keys(roles).forEach(c => {
      const role = roles[c], raw = r[c]; const n = num(raw); const blank = raw === '' || raw == null;
      if (role.slice(0, 2) === 'x:') { v.x += n; if (n && !v.xk) v.xk = role.slice(2); } else if (role === 'ded' || role === 'net') v[role] = blank ? null : n;
      else if (role === 'grand') { v.grand = n; v.hasGrand = !blank; } else v[role] += n;
    });
    const earn = v.basic + v.da + v.hra + v.spl + v.med + v.x;
    if (!v.hasGrand) v.grand = earn;
    const dsum = DEDK.reduce((a, k) => a + v[k], 0);
    if (v.ded == null) v.ded = dsum;
    if (v.net == null) v.net = v.grand - v.ded;
    return v;
  }
  const kindOf = lab => {
    const s = lab.toLowerCase();
    if (/^el\b/.test(s) && /fest/.test(s)) return 'elfest';
    if (/^el\b|encash/.test(s)) return 'el';
    if (/da\s*arrear/.test(s)) return 'da';
    if (/diff/.test(s)) return 'diff';
    if (/(10|ten)\s*year|time.?bound/.test(s)) return 'tb';
    return 'other';
  };
  function parseSalary(rows) {
    let roles = null, block = 0; const seq = [], totals = []; const seen = {};
    rows.forEach((r, i) => {
      const first = String(r[0] == null ? '' : r[0]).trim();
      if (!first) return;
      if (first.toLowerCase() === 'months') { roles = mapHeader(r); block++; return; }
      if (!roles) return;
      if (/^total$/i.test(first)) { totals.push({ block, v: pick(r, roles) }); return; }
      const v = pick(r, roles), mk = monthKey(first);
      const hdrX = Object.keys(roles).map(c => roles[c]).filter(x => x.slice(0, 2) === 'x:').map(x => x.slice(2))[0] || '';
      if (mk) {
        const real = v.basic > 0 || (v.grand > 0 && v.net > 0);
        if (real && seen[mk]) return;
        if (real) seen[mk] = 1;
        seq.push({ type: 'm', mk, v, real, block, row: i, hdrX });
      } else {
        const real = v.grand > 0 && v.net >= 0;
        seq.push({ type: 's', label: first, kind: kindOf(first), v, real, block, row: i, hdrX });
      }
    });
    return { seq, totals };
  }
  /* DA arrears blocks: months of the arrears, closed by a Total row */
  function parseDaBlocks(rows) {
    const out = []; let roles = null, cur = null;
    rows.forEach(r => {
      const first = String(r[0] == null ? '' : r[0]).trim(); if (!first) return;
      if (first.toLowerCase() === 'months') { roles = mapHeader(r); cur = []; return; }
      if (!roles) return;
      if (/^total$/i.test(first)) { if (cur && cur.length) { const v = pick(r, roles); out.push({ from: cur[0], to: cur[cur.length - 1], da: v.da, hra: v.hra, used: false }); } cur = []; return; }
      const mk = monthKey(first); if (mk && cur) cur.push(mk);
    });
    return out;
  }
  function parseKgid(rows) {
    const map = {}; let cols = null;
    rows.forEach(r => {
      const first = String(r[0] == null ? '' : r[0]).trim(); if (!first) return;
      if (first.toLowerCase() === 'months') { cols = []; r.forEach((h, c) => { const x = String(h).toLowerCase(); if (c > 0 && /k[ig]?i?gid/.test(x.replace(/\s/g, '')) && !/total/.test(x)) cols.push(c); }); return; }
      const mk = monthKey(first); if (!mk || !cols) return;
      map[mk] = cols.map(c => num(r[c]));
    });
    return map;
  }

  /* ---------- what the Excel becomes ---------- */
  const periodText = b => b ? (b.from === b.to ? mkLabel(b.from) : mkLabel(b.from) + ' – ' + mkLabel(b.to)) : '';
  function festPart(v) { const c = [v.x, v.spl].filter(a => a >= 5000 && a % 5000 === 0); return c.length ? c[0] : 0; }
  function analyse(P, K, DA) {
    const months = P.seq.filter(e => e.type === 'm' && e.real);
    const keys = months.map(m => m.mk).sort();
    const last = keys[keys.length - 1] || '';
    const skipped = P.seq.filter(e => (e.type === 'm' && !e.real) || (e.type === 's' && !e.real)).length;
    const items = [];
    const blocks = (DA || []).map(b => Object.assign({}, b, { used: false }));
    P.seq.forEach((e, idx) => {
      if (e.type !== 's' || !e.real) return;
      let prev = null, next = null, prevSame = null;
      for (let j = idx - 1; j >= 0; j--) if (P.seq[j].type === 'm' && P.seq[j].real) { prev = P.seq[j].mk; if (P.seq[j].block === e.block) prevSame = prev; break; }
      for (let j = idx + 1; j < P.seq.length; j++) if (P.seq[j].type === 'm' && P.seq[j].real) { next = P.seq[j].mk; break; }
      const v = e.v, it = { id: 'r' + e.row, src: 'row', kind: e.kind, label: e.label, v, prev, next, def: null, lines: [], period: '' };
      const fest = e.kind === 'da' ? 0 : festPart(v);
      if (e.kind === 'da') {
        const b = blocks.find(x => !x.used && x.da === v.da && (v.hra === 0 || x.hra === v.hra));
        if (b) { b.used = true; it.period = periodText(b); it.blk = b; }
        const nm = it.period ? ' (' + it.period + ')' : '';
        if (v.da > 0) it.lines.push({ n: 'DA arrears' + nm, a: v.da });
        if (v.hra > 0) it.lines.push({ n: 'HRA arrears' + nm, a: v.hra });
        const rest = v.grand - v.da - v.hra; if (rest > 0) it.lines.push({ n: 'Arrears' + nm, a: rest });
      } else {
        const rest = v.grand - fest;
        const nm = { el: 'EL encashment', elfest: 'EL encashment', diff: 'Pay revision difference arrears', tb: 'Time-bound increment arrears (10 years)', other: e.label }[e.kind];
        if (rest > 0) it.lines.push({ n: nm, a: rest });
        if (fest > 0) it.lines.push({ n: 'Festival advance received', a: fest, tt: 'na' });
      }
      /* the suggested month */
      const has = k => k && keys.indexOf(k) >= 0;
      let d = null;
      if (e.kind === 'da' && it.blk && (has(prev) || has(next))) {
        /* the row sits between two months of the sheet: it is one of those two; the one nearer to the month after the arrears period is taken (later one when equal) */
        const want = addM(it.blk.to, 1), dist = k => Math.abs((+k.slice(0, 4) - +want.slice(0, 4)) * 12 + (+k.slice(5, 7) - +want.slice(5, 7)));
        const c = [next, prev].filter(has); d = c.sort((x, y) => dist(x) - dist(y))[0];
      }
      else if (e.kind === 'da' || e.kind === 'diff') d = next || prev;
      else if (e.kind === 'el' || e.kind === 'elfest') {
        const ok = k => k && /-0[34]$/.test(k);
        if (fest > 0) d = [prev, next].find(k => k && /-03$/.test(k)) || prevSame || next || prev;
        else d = [next, prev].find(k => ok(k) && /-04$/.test(k)) || [prev, next].find(k => ok(k)) || prevSame || next || prev;
      } else d = prevSame || next || prev;
      if (!has(d)) d = has(next) ? next : has(prev) ? prev : null;
      it.def = d; items.push(it);
    });
    /* amounts inside a month row's own extra column (CCA / Other / IR) */
    months.forEach(m => {
      const v = m.v; if (!(v.x > 0)) return;
      if (v.xk === 'ir' || m.hdrX === 'ir' && v.xk === 'ir') return;
      const fest = festPart(v) && v.x >= 5000 && v.x % 5000 === 0 ? v.x : 0;
      items.push({ id: 'c' + m.row, src: 'cell', mk: m.mk, label: (v.xk || 'x').toUpperCase(), a: v.x, defType: fest ? 'fest' : (v.xk === 'cca' ? 'oth' : 'oth') });
    });
    return { months, keys, last, skipped, items };
  }
  const EXN = { fest: 'Festival advance received', el: 'EL encashment', ir: 'Interim relief (IR)', oth: 'Other pay' };
  function build(P, K, A, sel, typ, opt) {
    const recs = {}, exp = {}, kgBad = [], counts = { nps: 0, kgid: 0, fa: 0, gis: 0, pt: 0, medd: 0, oth: 0, med: 0, ir: 0, da: 0, el: 0, fest: 0, oth_ex: 0 };
    const othKey = opt.other === 'srd' ? 'srd' : 'oth';
    A.months.forEach(m => {
      const v = m.v, e = {}, d = {}, ex = [];
      ['basic', 'da', 'hra', 'med', 'spl'].forEach(k => { if (v[k]) e[k] = v[k]; });
      ['nps', 'fa', 'gis', 'pt', 'medd'].forEach(k => { if (v[k]) d[k] = v[k]; });
      if (v.oth) d[othKey] = v.oth;
      if (v.kgid) {
        const kk = K && K[m.mk];
        if (kk && kk.reduce((a, b) => a + b, 0) === v.kgid) kk.forEach((a, i) => { if (a) d[i ? 'kgid' + (i + 1) : 'kgid'] = a; });
        else { d.kgid = v.kgid; if (K) kgBad.push(m.mk); }
      }
      if (v.x > 0 && v.xk === 'ir') ex.push({ n: EXN.ir, a: v.x });
      recs[m.mk] = { mode: 'parts', e, d, ex, rc: [], au: {} };
      exp[m.mk] = { grand: v.grand, ded: v.ded, net: v.net };
    });
    A.items.forEach(it => {
      if (it.src === 'cell') {
        const r = recs[it.mk]; if (!r) return; const ty = typ[it.id] || it.defType;
        if (ty === 'cca') r.e.cca = (r.e.cca || 0) + it.a; else if (ty === 'ir') r.ex.push({ n: EXN.ir, a: it.a });
        else r.ex.push(ty === 'fest' ? { n: EXN.fest, a: it.a, tt: 'na' } : { n: EXN[ty] || ('Other pay (' + it.label + ')'), a: it.a });
        return;
      }
      const mk = sel[it.id] || it.def, r = recs[mk]; if (!r) return;
      it.lines.forEach(l => r.ex.push(Object.assign({}, l)));
      DEDK.forEach(k => { const a = it.v[k]; if (!a) return; const kk = k === 'oth' ? othKey : k; r.d[kk] = (r.d[kk] || 0) + a; });
      const x = exp[mk]; x.grand += it.v.grand; x.ded += it.v.ded; x.net += it.v.net;
    });
    const bad = [];
    Object.keys(recs).sort().forEach(k => {
      const r = recs[k]; const g = Object.keys(r.e).reduce((a, z) => a + r.e[z], 0) + r.ex.reduce((a, z) => a + z.a, 0), dd = Object.keys(r.d).reduce((a, z) => a + r.d[z], 0);
      r.bank = g - dd;
      const x = exp[k]; if (g !== x.grand || dd !== x.ded) bad.push({ k, eg: x.grand, ed: x.ded, gg: g, gd: dd });
      Object.keys(r.e).forEach(z => { if (!r.e[z]) delete r.e[z]; });
    });
    Object.keys(recs).forEach(k => { const r = recs[k]; r.ex.forEach(x => { if (x.n === EXN.el || x.n === 'EL encashment') counts.el++; else if (/^DA arrears/.test(x.n)) counts.da++; else if (x.n === EXN.fest) counts.fest++; else if (x.n === EXN.ir) counts.ir++; else counts.oth_ex++; }); ['nps', 'fa', 'gis', 'pt', 'medd'].forEach(c => { if (r.d[c]) counts[c]++; }); if (r.d.oth || r.d.srd) counts.oth++; if (r.e.med) counts.med++; if (Object.keys(r.d).some(z => /^kgid/.test(z) && r.d[z])) counts.kgid++; });
    return { recs, exp, bad, counts, kgBad };
  }
  function fySummary(recs) {
    const o = {};
    Object.keys(recs).sort().forEach(k => { const r = recs[k], f = fyOf(k); const g = Object.keys(r.e).reduce((a, z) => a + r.e[z], 0) + r.ex.reduce((a, z) => a + z.a, 0), d = Object.keys(r.d).reduce((a, z) => a + r.d[z], 0); const x = o[f] || (o[f] = { n: 0, g: 0, d: 0 }); x.n++; x.g += g; x.d += d; });
    return o;
  }

  /* ---------- state and screens ---------- */
  const st = { step: 'idle', busy: false, err: '', names: null, file: null, fname: '', da: null, daName: '', P: null, K: null, DA: null, A: null, B: null, sel: {}, typ: {}, opt: { other: 'oth', keep: true, std: true }, hist: null, histName: '', done: null };
  /* an opening leave balance from a history file: a date and a number of days, nothing else */
  const opening = x => x && typeof x === 'object' && /^\d{4}-\d{2}-\d{2}$/.test(x.date) && isFinite(x.bal) && +x.bal >= 0 && +x.bal <= 5000 ? { date: x.date, bal: +x.bal } : null;
  const reset = () => { st.step = 'idle'; st.busy = false; st.err = ''; st.names = null; st.file = null; st.fname = ''; st.da = null; st.daName = ''; st.P = st.K = st.DA = st.A = st.B = null; st.sel = {}; st.typ = {}; st.hist = null; st.histName = ''; st.done = null; };
  const refresh = () => { if (st.A) st.B = build(st.P, st.K, st.A, st.sel, st.typ, st.opt); };
  function paint() { try { const el = document.getElementById('xlCard'); if (el) el.outerHTML = cardHtml(); } catch (e) { /* the screen is not there */ } }

  async function loadMain(file, chosen) {
    st.busy = true; st.err = ''; paint();
    try {
      const names = (window.XLSX.read(await file.arrayBuffer(), { type: 'array', bookSheets: true }).SheetNames || []).slice();
      const sName = chosen || pickSalary(names);
      if (!sName) { st.names = names; st.file = file; st.fname = file.name; st.step = 'choose'; st.busy = false; paint(); return; }
      const sheets = await readSheets(file, names => [sName, pickKgid(names), pickDa(names) && pickDa(names) !== sName ? pickDa(names) : null].filter(Boolean));
      const P = parseSalary(sheets.sheets[sName] || []);
      if (!P.seq.some(e => e.type === 'm' && e.real)) { st.err = t('e_none'); st.step = 'idle'; st.busy = false; paint(); return; }
      const kn = pickKgid(sheets.names), dn = pickDa(sheets.names);
      st.P = P; st.K = kn && sheets.sheets[kn] ? parseKgid(sheets.sheets[kn]) : null; st.DA = dn && dn !== sName && sheets.sheets[dn] ? parseDaBlocks(sheets.sheets[dn]) : (st.DA || null);
      st.file = file; st.fname = file.name; st.names = null; st.sel = {}; st.typ = {};
      st.A = analyse(st.P, st.K, st.DA); refresh(); st.step = 'preview';
    } catch (e) { st.err = t('e_read'); st.step = 'idle'; }
    st.busy = false; paint();
  }
  async function loadDa(file) {
    st.busy = true; st.err = ''; paint();
    try {
      const r = await readSheets(file, names => { const n = pickDa(names) || names[0]; return n ? [n] : []; });
      const rows = r.sheets[Object.keys(r.sheets)[0]] || [];
      st.DA = parseDaBlocks(rows); st.daName = file.name;
      if (st.P) { st.A = analyse(st.P, st.K, st.DA); st.sel = {}; refresh(); }
    } catch (e) { st.err = t('e_read'); }
    st.busy = false; paint();
  }
  async function loadHist(file) {
    st.busy = true; st.err = ''; paint();
    try {
      const o = JSON.parse(await file.text());
      if (!o || o.kind !== 'salary-record-history' || !o.months || typeof o.months !== 'object') throw new Error('shape');
      const ks = Object.keys(o.months).filter(k => /^\d{4}-\d{2}$/.test(k)).sort();
      const q = o.settings && typeof o.settings === 'object' ? o.settings : null, isD = x => typeof x === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(x);
      const set = { att: q && isD(q.attFrom) ? q.attFrom : '', lv: q && isD(q.leaveFrom) ? q.leaveFrom : '', geo: q && q.geo && isFinite(q.geo.lat) && isFinite(q.geo.lng) && Math.abs(q.geo.lat) <= 90 && Math.abs(q.geo.lng) <= 180 ? q.geo : null,
        el: q && opening(q.elOpen), hpl: q && opening(q.hplOpen) };
      st.hist = { o, keys: ks, calc: ks.filter(k => o.months[k] && o.months[k].calc).length, bonds: Array.isArray(o.bonds) ? o.bonds.length : 0, set };
      st.histName = file.name; if (st.step === 'idle') st.step = 'preview';
    } catch (e) { st.err = t('e_hist'); }
    st.busy = false; paint();
  }

  function apply() {
    const Store = window.Store, s = Store.S; let added = 0, skipped = 0, replaced = 0;
    if (s.mode !== 'real') return;
    if (!Store.snapshot('excel-import')) { st.err = t('e_room'); paint(); return; }
    const put = (k, rec, keep) => { const cur = s.months[k]; if (cur && keep) { skipped++; return; } if (cur) replaced++; else added++; s.months[k] = JSON.parse(JSON.stringify(rec)); };
    if (st.B) {
      Object.keys(st.B.recs).sort().forEach(k => put(k, st.B.recs[k], st.opt.keep));
      if (st.opt.std && st.A.last) {
        const d = st.B.recs[st.A.last].d, R = s.rules = s.rules || {}; R.std = Object.assign({}, R.std);
        let n = 0; ['kgid', 'kgid2', 'kgid3', 'kgid4', 'kgid5', 'kgid6', 'kgid7', 'kgid8', 'kgid9', 'kgid10'].forEach((k, i) => { if (d[k] > 0) { R.std[k] = d[k]; n = i + 1; } });
        if (d.medd > 0) R.std.medd = d.medd;
        if (n) R.kgidN = Math.max(n, 3);
      }
    }
    if (st.hist) {
      const o = st.hist.o;
      st.hist.keys.forEach(k => { if (!s.months[k]) { s.months[k] = JSON.parse(JSON.stringify(o.months[k])); added++; } });
      if (o.kgid && !s.profile.kgid) s.profile.kgid = o.kgid;
      if (o.profile && typeof o.profile === 'object') ['name', 'dob', 'doj', 'gender', 'office', 'place', 'desig', 'kgid', 'noPersonalPay'].forEach(k => { const v = o.profile[k]; if (v !== undefined && v !== '' && (s.profile[k] === undefined || s.profile[k] === '' || s.profile[k] === null)) s.profile[k] = v; });   // only fields that are still empty
      s.plan = s.plan || {}; s.plan.ret = s.plan.ret || {}; s.plan.ret.kg = s.plan.ret.kg || {};
      (o.bonds || []).forEach((b, i) => { if (b.no && !s.profile['kb' + (i + 1)]) s.profile['kb' + (i + 1)] = b.no; s.plan.ret.kg[i] = Object.assign({}, s.plan.ret.kg[i], { sa: b.sa, st: b.st, prem: b.prem, last: b.last, mat: b.mat || '', prop: b.prop || '' }); });
      s.service = Array.isArray(s.service) ? s.service : [];
      (o.service || []).forEach(e => { const same = s.service.find(x => x && x.date === e.date); if (same) { if (!(same.basic > 0)) same.basic = e.basic; return; } s.service.push({ id: Math.random().toString(36).slice(2, 9), date: e.date, type: e.type, post: e.post || '', office: '', basic: e.basic, note: e.type === 'join' ? 'Joined service' : 'Basic as paid from this month (salary records)' }); });
      s.service.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    }
    if (st.hist && st.hist.set) {
      const q = st.hist.set; s.rules = s.rules || {};
      if (q.att) s.rules.attFrom = q.att;
      if (q.lv) s.rules.leaveFrom = q.lv;
      /* a leave balance already typed on this phone is kept */
      if (q.el && !(s.elOpen && s.elOpen.date)) s.elOpen = { date: q.el.date, bal: q.el.bal };
      if (q.hpl && !(s.hplOpen && s.hplOpen.date)) s.hplOpen = { date: q.hpl.date, bal: q.hpl.bal };
      if (q.geo) s.profile.geo = Object.assign({ on: true }, s.profile.geo, { name: String(q.geo.name || ''), lat: +q.geo.lat, lng: +q.geo.lng, r: +q.geo.r > 0 ? +q.geo.r : 150, at: new Date().toISOString().slice(0, 10) });
    }
    delete s.freshEmpty;
    if (s.mode === 'real' && Store.touchAll) Store.touchAll();
    const ok = Store.save();
    if (!ok) { st.err = t('e_save'); paint(); return; }
    st.done = { added, skipped, replaced }; st.step = 'done'; st.A = st.B = st.P = null; st.hist = null;
    try { window.SalUI.render(true); } catch (e) { paint(); }
  }

  const sel = (attr, id, opts, cur) => `<select data-xl="${attr}" data-id="${esc(id)}">${opts.map(o => `<option value="${esc(o[0])}"${o[0] === cur ? ' selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`;
  function previewHtml() {
    const A = st.A, B = st.B; let h = '';
    if (A && B) {
      const first = A.keys[0], keys = A.keys;
      h += `<p><b>${t('found')}:</b> ${keys.length} ${t('months')} (${mkLabel(first)} – ${mkLabel(A.last)})${A.skipped ? `; ${A.skipped} ${t('skipped')}` : ''}</p>`;
      if (A.skipped) h += `<p class="note">${t('fresh', { m: mkLabel(addM(A.last, 1)) })}</p>`;
      h += `<h3>${t('check_h')}</h3>` + (B.bad.length ? `<p class="bkwarn">${t('check_bad', { b: B.bad.length })}</p>` + B.bad.slice(0, 8).map(x => `<p class="note">${t('check_row', { k: mkLabel(x.k), eg: inr(x.eg), ed: inr(x.ed), gg: inr(x.gg), gd: inr(x.gd) })}</p>`).join('') : `<p class="note">${t('check_ok', { n: keys.length })}</p>`);
      const fy = fySummary(B.recs);
      h += `<h3>${t('fy_h')}</h3><div class="scroll"><table class="cmp ar"><thead><tr><th>${t('fy')}</th><th>${t('mo')}</th><th>${t('gross')}</th><th>${t('ded')}</th><th>${t('net')}</th></tr></thead><tbody>` + Object.keys(fy).sort().map(f => `<tr><td>${f}</td><td>${fy[f].n}</td><td>${inr(fy[f].g)}</td><td>${inr(fy[f].d)}</td><td>${inr(fy[f].g - fy[f].d)}</td></tr>`).join('') + '</tbody></table></div>';
      const c = B.counts; const L = [['i_nps', c.nps], ['i_kgid', c.kgid], ['i_fa', c.fa], ['i_gis', c.gis], ['i_pt', c.pt], ['i_medd', c.medd], ['i_oth', c.oth], ['i_med', c.med], ['i_ir', c.ir], ['i_da', c.da], ['i_el', c.el], ['i_fest', c.fest], ['i_oth_ex', c.oth_ex]].filter(x => x[1] > 0);
      h += `<h3>${t('items_h')}</h3><p class="note">` + L.map(x => `${t(x[0])}: ${x[1]}`).join(' · ') + '</p>';
      const lastD = B.recs[A.last].d, nb = Object.keys(lastD).filter(k => /^kgid/.test(k)).length;
      h += `<p class="note"><b>${t('i_bonds')}:</b> ${st.K ? t('kg_split') : t('kg_tot')}${nb ? ' (' + Object.keys(lastD).filter(k => /^kgid/.test(k)).map(k => inr(lastD[k])).join(' + ') + ')' : ''}</p>`;
      if (B.kgBad.length) h += `<p class="bkwarn">${t('kg_bad', { n: B.kgBad.length })}</p>`;
      const rowsI = A.items.filter(i => i.src === 'row'), da = rowsI.filter(i => i.kind === 'da');
      if (da.length) h += `<p class="note"><b>${t('da_h')}:</b> ${t('da_found', { n: da.filter(i => i.period).length })}${da.some(i => !i.period) ? '; ' + t('da_none', { n: da.filter(i => !i.period).length }) : ''}</p>`;
      if (rowsI.length) {
        const opts = A.keys.map(k => [k, mkLabel(k)]);
        h += `<h3>${t('rows_h')}</h3><p class="note">${t('rows_note')}</p>` + rowsI.map(i => `<div class="f"><span>${esc(t('kd_' + i.kind))}${i.period ? ' (' + esc(i.period) + ')' : ''} — <b>₹${inr(i.v.grand)}</b></span>${sel('rowmk', i.id, opts, st.sel[i.id] || i.def)}</div>`).join('');
      }
      const cells = A.items.filter(i => i.src === 'cell');
      if (cells.length) {
        const to = [['fest', t('ty_fest')], ['el', t('ty_el')], ['ir', t('ty_ir')], ['cca', t('ty_cca')], ['oth', t('ty_oth')]];
        h += `<h3>${t('cells_h')}</h3>` + cells.map(i => `<div class="f"><span>${mkLabel(i.mk)} (${esc(i.label)}) — <b>₹${inr(i.a)}</b></span>${sel('celltype', i.id, to, st.typ[i.id] || i.defType)}</div>`).join('');
      }
    }
    if (st.hist) {
      const H = st.hist;
      h += `<h3>${t('hist_h')} (${esc(st.histName)})</h3><p class="note">${H.keys.length ? t('hist_months', { n: H.keys.length, a: mkLabel(H.keys[0]), b: mkLabel(H.keys[H.keys.length - 1]), c: H.calc }) : ''}${H.bonds ? ' · ' + t('hist_bonds', { n: H.bonds }) : ''}</p><p class="note">${t('hist_only')}</p>`;
      const q = H.set, parts = [q.att ? t('hist_set_att', { d: fmtD(q.att) }) : '', q.lv ? t('hist_set_lv', { d: fmtD(q.lv) }) : '', q.geo ? t('hist_set_geo', { n: esc(q.geo.name || (q.geo.lat + ', ' + q.geo.lng)) }) : '', q.el ? t('hist_set_el', { b: q.el.bal, d: fmtD(q.el.date) }) : '', q.hpl ? t('hist_set_hpl', { b: q.hpl.bal, d: fmtD(q.hpl.date) }) : ''].filter(Boolean);
      if (parts.length) h += `<p class="note">${t('hist_set', { t: parts.join('; ') })}</p>`;
    }
    h += `<h3>${t('opt_h')}</h3>`;
    if (st.A) h += `<div class="f"><span>${t('o_oth')}</span>${sel('oth', 'o', [['oth', t('o_oth_a')], ['srd', t('o_oth_b')]], st.opt.other)}</div>`
      + `<label class="chk"><input type="checkbox" data-xl="keep"${st.opt.keep ? ' checked' : ''}> ${t('o_keep')}</label><label class="chk"><input type="checkbox" data-xl="std"${st.opt.std ? ' checked' : ''}> ${t('o_std')}</label>`;
    h += `<div class="actrow"><button class="btn pri" data-act="xl_go">${t('go')}</button><button class="btn" data-act="xl_cancel">${t('cancel')}</button></div><p class="note">${t('go_note')}</p>`;
    return h;
  }
  function cardHtml() {
    if (st.step === 'done') { const u = window.Store && Store.undoInfo && Store.undoInfo(); if (!u || u.why !== 'excel-import') reset(); }   // after an Undo the old result is no longer true
    let b = '';
    const pickBtns = `<label class="btn pri filebtn">${t('pick')}<input type="file" id="xl-file" accept=".xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>`;
    const extra = `<label class="btn filebtn">${t('pickDa')}<input type="file" id="xl-da" accept=".xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"></label>`;
    const histBtn = `<label class="btn filebtn">${t('pickHist')}<input type="file" id="xl-hist" accept=".json,application/json"></label>`;
    if (S() && S().mode !== 'real') b = `<p class="bkwarn">${t('need_real')}</p>`;
    else if (st.busy) b = `<p class="note">${t('reading')}</p>`;
    else if (st.step === 'choose') b = `<h3>${t('choose_h')}</h3><p class="note">${t('choose_note')}</p><div class="f">${sel('sheet', 's', st.names.map(n => [n, n]), st.names[0])}</div><div class="actrow"><button class="btn pri" data-act="xl_sheet">${t('choose_btn')}</button><button class="btn" data-act="xl_cancel">${t('cancel')}</button></div>`;
    else if (st.step === 'preview') b = `<p class="note">${esc(st.fname)}${st.daName ? ' · ' + esc(st.daName) : ''}</p>` + previewHtml() + (st.A ? `<div class="actrow">${extra}</div>` : '');
    else if (st.step === 'done') b = `<p><b>${t('ok_h')}</b> ${t('ok_t', { a: st.done.added, s: st.done.skipped, r: st.done.replaced })}</p><p class="note">${t('ok_next')}</p><p class="note">${t('note_priv')}</p><div class="actrow"><button class="btn" data-act="xl_cancel">${t('done_btn')}</button></div>`;
    else b = `<p>${t('intro')}</p><p class="note">${t('intro2')}</p><div class="actrow">${pickBtns}${extra}</div><div class="actrow">${histBtn}</div><p class="note">${t('histNote')}</p>`;
    return `<section class="card" id="xlCard"><h2>${t('h')}</h2>${st.err ? `<p class="bkwarn">${esc(st.err)}</p>` : ''}${b}</section>`;
  }
  function act(a) {
    if (a === 'xl_cancel') { reset(); paint(); return true; }
    if (a === 'xl_go') { apply(); return true; }
    if (a === 'xl_sheet') { const el = document.querySelector('[data-xl="sheet"]'); if (el && st.file) loadMain(st.file, el.value); return true; }
    return false;
  }
  document.addEventListener('change', e => {
    const el = e.target; if (!el) return;
    if (el.id === 'xl-file' || el.id === 'xl-da' || el.id === 'xl-hist') {
      const f = el.files && el.files[0]; if (!f) return; const id = el.id; el.value = '';
      if (id === 'xl-file') loadMain(f); else if (id === 'xl-da') loadDa(f); else loadHist(f);
      return;
    }
    const k = el.getAttribute && el.getAttribute('data-xl'); if (!k) return;
    if (k === 'rowmk') st.sel[el.getAttribute('data-id')] = el.value; else if (k === 'celltype') st.typ[el.getAttribute('data-id')] = el.value;
    else if (k === 'oth') st.opt.other = el.value; else if (k === 'keep') st.opt.keep = el.checked; else if (k === 'std') st.opt.std = el.checked; else return;
    refresh(); paint();
  });
  window.SalExt = { backup: () => { try { return cardHtml(); } catch (e) { return ''; } }, act: (a, v, b) => { try { return act(a, v, b); } catch (e) { return false; } } };
  window.XlImport = { parseSalary, parseKgid, parseDaBlocks, analyse, build, monthKey, state: st, _reset: reset, TX };
})();

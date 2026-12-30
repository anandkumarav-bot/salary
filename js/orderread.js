/* Reads a government order (a PDF or a photo) and takes the DA or pay-fitment figures out of it.
   1. A PDF that has text is read with pdf.js. A scanned PDF or a photo is read letter by letter (OCR, tesseract.js); the
      files for both (about 10 MB) are fetched once and then kept on the phone.
   2. parseDa / parseFit look for the sentences an order of the Karnataka Finance Department is written in
      ("... from the existing 27.25% to 31% of Basic Pay with effect from 1st July 2022").
   Nothing here changes any entry: it only returns what was read, with the sentence it came from, so the app can show it. */
(function (root) {
  'use strict';
  const KN = '೦೧೨೩೪೫೬೭೮೯';
  const MON = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };
  const MONRE = 'january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept|sep|oct|nov|dec';

  /* one line of text: Kannada digits to 0-9, quotes and dashes made plain, spaces joined */
  function norm(t) {
    return String(t == null ? '' : t)
      .replace(/[೦-೯]/g, c => String(KN.indexOf(c)))
      .replace(/[\u00a0\u2007\u202f\u200b]/g, ' ')
      .replace(/[“”„]/g, '"').replace(/[‘’]/g, "'")
      .replace(/[–—−]/g, '-')
      .replace(/\s+/g, ' ').trim();
  }
  /* a percent sign as printed, or as a scanner often misreads it (o/o, oh, 0/0, 7o) */
  const PCT = '\\s*(?:%|per\\s*cent|percent|o\\/ol?|0\\/0|oh(?![a-z])|7o(?![a-z0-9])|"h)';
  const NUM = '(\\d{1,3}(?:[.,]\\d{1,3})?)';
  const num = s => parseFloat(String(s).replace(',', '.'));
  const pad = n => String(n).padStart(2, '0');
  const okDate = (y, m, d) => { if (!(y >= 1990 && y <= 2100 && m >= 1 && m <= 12 && d >= 1 && d <= 31)) return ''; const t = new Date(Date.UTC(y, m - 1, d)); return t.getUTCMonth() === m - 1 ? y + '-' + pad(m) + '-' + pad(d) : ''; };

  /* the first date written in a text: 1st July 2021, 01.07.2021, 01-07-2021, 1/7/2021, July 1, 2021 */
  function firstDate(s) {
    s = String(s || '');
    /* letters a scanner puts for digits inside a number (2O27, 1O.O7.2O21) and for the 1 of "1st" (Ist, lst) */
    for (let i = 0; i < 2; i++) s = s.replace(/(\d)[Oo](?=\d|\b)/g, '$10').replace(/(^|[^A-Za-z0-9])[Oo](?=\d)/g, '$10');
    const cands = [];
    let m = new RegExp('(\\d{1,2}|[Il|!])\\s*(?:st|nd|rd|th|"|\'|™)?\\s*(?:day\\s+of\\s+)?(' + MONRE + ')\\b\\.?,?\\s*(\\d{4})', 'i').exec(s);
    if (m && !/^\d/.test(m[1]) && !/^\s*(?:st|nd|rd|th)/i.test(s.slice(m.index + m[1].length, m.index + m[1].length + 4))) m = null;   // a letter stands for the 1 only before st / nd / rd / th
    if (m) { const iso = okDate(+m[3], MON[m[2].toLowerCase()], /^\d/.test(m[1]) ? +m[1] : 1); if (iso) cands.push({ iso, at: m.index, end: m.index + m[0].length }); }
    m = /(\d{1,2})\s*[.\-\/]\s*(\d{1,2})\s*[.\-\/]\s*(\d{4})/.exec(s);
    if (m) { const iso = okDate(+m[3], +m[2], +m[1]); if (iso) cands.push({ iso, at: m.index, end: m.index + m[0].length }); }
    m = new RegExp('\\b(' + MONRE + ')\\b\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s*,?\\s*(\\d{4})', 'i').exec(s);
    if (m) { const iso = okDate(+m[3], MON[m[1].toLowerCase()], +m[2]); if (iso) cands.push({ iso, at: m.index, end: m.index + m[0].length }); }
    cands.sort((a, b) => a.at - b.at);
    return cands[0] || null;
  }
  const fmtNo = (a, b, c) => 'FD ' + a + ' ' + String(b).toUpperCase() + ' ' + c;
  /* the number and date of the order itself: "GOVERNMENT ORDER NO. FD 18 SRP 2021, BANGALORE, DATED 26th JULY 2021" */
  function orderHead(t) {
    const m = /government\s*order\s*no\.?\s*[:.,]?\s*FD\s*(\d{1,3})\s*([A-Z]{2,5})\s*(\d{4})/i.exec(t);
    if (!m) return { no: '', date: '' };
    const d = firstDate(t.slice(m.index + m[0].length, m.index + m[0].length + 90));
    return { no: fmtNo(m[1], m[2], m[3]), date: d ? d.iso : '' };
  }
  const clip = (t, a, b) => t.slice(Math.max(0, a), Math.min(t.length, b)).trim();

  /* ---------- Dearness Allowance order ---------- */
  const PENS = /pension|pensioner|dearness\s+relief|family\s+pension/i;
  const OTHER = /judicial\s+(?:service\s+)?officers|NJPC|\bUGC\b|ICAR|AICTE|teaching|medical\s+education|polytechnic|universit/i;
  function parseDa(text) {
    const t = norm(text), head = orderHead(t);
    const out = { kind: 'da', no: head.no, date: head.date, items: [], skipped: [], chars: t.length };
    const hasDa = /dearness\s+(?:allowance|relief)/i.test(t);
    const re = new RegExp('from\\s+(?:the\\s+)?(?:existing\\s+|present\\s+|current\\s+)?' + NUM + PCT + '\\s*(?:of\\s+(?:the\\s+)?basic\\s+(?:pay|pension))?\\s*to\\s+' + NUM + PCT, 'gi');
    let m;
    const seen = {};
    const take = (old, total, idx, len, low) => {
      let left = t.slice(Math.max(0, idx - 340), idx);
      const cut = Math.max(left.lastIndexOf('Government are'), left.lastIndexOf('Government is'), left.search(/accordingly/i) >= 0 ? left.search(/accordingly/i) : -1);
      if (cut > 0) left = left.slice(cut);
      /* the sentence is about DA when it says so, or the order does and the sentence is not about another allowance */
      if (!/dearness\s+(?:allowance|relief)|\bDA\b|\bDR\b/i.test(left)) {
        if (!hasDa || /house\s+rent|\bHRA\b|compensatory|\bCCA\b|medical|contribution|gratuity|\bNPS\b/i.test(left.slice(-220))) return;
      }
      const right = t.slice(idx + len, idx + len + 260);
      let from = '', at = -1;
      const w = /(?:with\s+e[a-z]{1,3}ct\s+from|w\.?\s?e\.?\s?f\.?|effective\s+from|effective)/i.exec(right);
      if (w) { const d = firstDate(right.slice(w.index, w.index + 90)); if (d && d.at < 40) { from = d.iso; at = w.index; } }
      if (!from) { const lw = /(?:with\s+e[a-z]{1,3}ct\s+from|w\.?\s?e\.?\s?f\.?|effective\s+from)\s*(?:the\s+)?/gi; let last = null, x; while ((x = lw.exec(left))) last = x; if (last) { const d = firstDate(left.slice(last.index, last.index + 90)); if (d && d.at < 40) from = d.iso; } }
      const sentence = clip(t, idx - (left.length), idx + len + (at >= 0 ? at + 60 : 120));
      const who = PENS.test(left) ? 'pension' : OTHER.test(left) || OTHER.test(right.slice(0, 160)) ? 'other' : 'employee';
      if (who !== 'employee') { out.skipped.push({ who, old, total, from, text: sentence }); return; }
      if (!(total > 0 && total < 300 && (old == null || (old >= 0 && old < 300 && old !== total)))) return;
      const key = from + '|' + total; if (seen[key]) return; seen[key] = 1;
      out.items.push({ from, old, total, low: !!low, text: sentence });
    };
    while ((m = re.exec(t))) take(num(m[1]), num(m[2]), m.index, m[0].length, false);
    if (!out.items.length && !out.skipped.length) {
      /* no "from X% to Y%": "... Dearness Allowance ... to 18% ... with effect from 1st January 2027" (the old rate is not in the sentence) */
      const r2 = new RegExp('dearness\\s+allowance[^.%]{0,200}?\\bto\\s+' + NUM + PCT + '[^.]{0,140}?(?:with\\s+effect\\s+from|w\\.?\\s?e\\.?\\s?f\\.?)\\s*', 'gi');
      while ((m = r2.exec(t))) {
        const d = firstDate(t.slice(m.index + m[0].length, m.index + m[0].length + 60));
        if (d && d.at < 6) { const tot = num(m[1]); const ctx = t.slice(Math.max(0, m.index - 60), m.index + m[0].length); if (PENS.test(ctx) || OTHER.test(ctx)) continue; out.items.push({ from: d.iso, old: null, total: tot, low: true, text: clip(t, m.index, m.index + m[0].length + 40) }); }
      }
    }
    out.items = out.items.filter(x => x.from || true).sort((a, b) => (a.from || '9') < (b.from || '9') ? -1 : 1);
    out.ok = out.items.length > 0;
    return out;
  }

  /* ---------- pay fitment order ---------- */
  function parseFit(text) {
    const t = norm(text), head = orderHead(t);
    const out = { kind: 'fit', no: head.no, date: head.date, chars: t.length, notes: [] };
    const first = (res, g) => { for (const r of res) { const m = r.exec(t); if (m) return { v: num(m[g || 1]), at: m.index, text: clip(t, m.index - 40, m.index + m[0].length + 60) }; } return null; };
    const fit = first([
      new RegExp('fitment\\s*(?:benefit|factor|percentage|increase)?\\s*(?:of|at|@|is|shall\\s+be|to\\s+be|:)?\\s*(?:the\\s+)?(?:basic\\s+pay\\s+)?(?:of\\s+)?' + NUM + PCT, 'i'),
      new RegExp(NUM + PCT + '\\s*(?:\\w+\\s+){0,3}?fitment', 'i')]);
    const da = first([
      new RegExp('(?:merg\\w+|add\\w*|incorporat\\w+|absorb\\w*)\\s+(?:of\\s+)?(?:the\\s+)?(?:existing\\s+)?' + NUM + PCT + '\\s*(?:of\\s+)?(?:dearness\\s+allowance|DA\\b)', 'i'),
      new RegExp('(?:dearness\\s+allowance|\\bDA\\b)\\s*(?:of|at|@)?\\s*' + NUM + PCT + '[^.]{0,80}?(?:merg\\w+|added|incorporat\\w+|absorb\\w*)', 'i'),
      new RegExp('(?:merg\\w+|add\\w*)[^.%]{0,70}?(?:dearness\\s+allowance|\\bDA\\b)\\s*(?:of|at|@)?\\s*' + NUM + PCT, 'i')]);
    out.fit = fit ? fit.v : null; out.da = da ? da.v : null;
    out.text = [fit && fit.text, da && da.text].filter(Boolean).join(' … ');
    /* the date the pay is fixed from (the old pay is taken as on that date) */
    const D = '(\\d{1,2}\\s*(?:st|nd|rd|th)?\\s*[A-Za-z]{3,9}\\.?,?\\s*\\d{4}|\\d{1,2}\\s*[.\\-\\/]\\s*\\d{1,2}\\s*[.\\-\\/]\\s*\\d{4})';
    const dpat = [
      new RegExp('(?:basic\\s+pay|pay)\\s+(?:as\\s+)?(?:on|drawn\\s+on|as\\s+on)\\s+(?:the\\s+)?' + D, 'i'),
      new RegExp('notional(?:ly)?[^.]{0,60}?(?:w\\.?e\\.?f\\.?|with\\s+effect\\s+from|from|as\\s+on)\\s*' + D, 'i'),
      new RegExp('(?:fitment|merg\\w+)[^.]{0,220}?(?:w\\.?e\\.?f\\.?|with\\s+effect\\s+from|as\\s+on)\\s*' + D, 'i'),
      new RegExp('(?:w\\.?e\\.?f\\.?|with\\s+effect\\s+from)\\s*' + D + '[^.]{0,200}?(?:fitment|merg\\w+)', 'i')];
    out.from = '';
    for (const r of dpat) { const m = r.exec(t); if (m) { const d = firstDate(m[1]); if (d) { out.from = d.iso; break; } } }
    const cash = /(?:monetary|cash|actual)[^.]{0,80}?(?:w\.?e\.?f\.?|with\s+effect\s+from|from)\s*(.{0,40})/i.exec(t);
    if (cash) { const d = firstDate(cash[1]); if (d && d.iso !== out.from) out.cash = d.iso; }
    /* fitment on the basic pay alone, or on the basic pay with the merged DA */
    const near = fit ? clip(t, fit.at - 160, fit.at + 260) : '';
    if (/(?:basic\s+pay|pay)\s*(?:\+|plus|and)\s*(?:the\s+)?(?:merged\s+)?(?:DA|dearness)|merged\s+(?:pay|basic)|(?:pay|basic)\s+(?:after|including)\s+(?:the\s+)?(?:DA\s+)?merg/i.test(near)) out.onDa = '1';
    else if (/fitment(?:[^.]|\.\d){0,100}?(?:on|of)\s+(?:the\s+)?(?:existing\s+)?basic\s+pay(?!\s*(?:\+|plus|and))/i.test(near)) out.onDa = '0';
    else out.onDa = null;
    const ms = /\b\d{4,6}(?:\s*-\s*\d{2,4}\s*-\s*\d{4,6}){4,}\b/.exec(t);
    out.master = ms ? ms[0].replace(/\s+/g, '') : '';
    out.ok = !!(out.fit > 0 && out.da != null && out.from);
    return out;
  }
  /* which kind of order is it, if the text is for the other tab */
  function parse(text) { return { da: parseDa(text), fit: parseFit(text) }; }

  /* ---------- reading the file ---------- */
  const LIB = { pdf: 'lib/pdfjs/pdf.min.js', worker: 'lib/pdfjs/pdf.worker.min.js', ocr: 'lib/ocr/tesseract.min.js', ocrWorker: 'lib/ocr/worker.min.js', ocrDir: 'lib/ocr' };
  const abs = p => new URL(p, document.baseURI).href;
  const loaded = {};
  const load = src => loaded[src] || (loaded[src] = new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = () => res(); s.onerror = () => { delete loaded[src]; rej(new Error('nolib')); }; document.head.appendChild(s); }));
  async function pdfLib() { await load(LIB.pdf); const L = root.pdfjsLib; if (!L) throw new Error('nolib'); L.GlobalWorkerOptions.workerSrc = abs(LIB.worker); return L; }
  let ocrW = null;
  async function ocrWorker(prog) {
    if (ocrW) return ocrW;
    await load(LIB.ocr);
    if (!root.Tesseract) throw new Error('nolib');
    ocrW = root.Tesseract.createWorker('eng', 1, {
      workerPath: abs(LIB.ocrWorker), corePath: abs(LIB.ocrDir), langPath: abs(LIB.ocrDir), gzip: true, workerBlobURL: true,
      logger: m => { if (m && m.status === 'recognizing text' && prog) prog({ stage: 'ocr', frac: m.progress || 0 }); }
    }).catch(e => { ocrW = null; throw e; });
    return ocrW;
  }
  async function ocrCanvas(cv, prog) {
    const w = await ocrWorker(prog);
    const r = await w.recognize(cv);
    return (r && r.data && r.data.text) || '';
  }
  /* the lines of a PDF page, top to bottom, left to right */
  function lines(items) {
    const rows = [];
    items.forEach(it => {
      if (!it.str || !it.str.trim()) return;
      const y = it.transform[5], x = it.transform[4];
      let r = rows.find(q => Math.abs(q.y - y) < 3.5);
      if (!r) rows.push(r = { y, parts: [] });
      r.parts.push({ x, s: it.str });
    });
    return rows.sort((a, b) => b.y - a.y).map(r => r.parts.sort((a, b) => a.x - b.x).map(p => p.s).join(' ')).join('\n');
  }
  /* The text of a picture of a page, a few passes: the page is drawn big enough for small print to be read */
  async function pageOcr(page, prog) {
    const v0 = page.getViewport({ scale: 1 }), scale = Math.min(3, Math.max(1.6, 2000 / v0.width)), v = page.getViewport({ scale });
    const cv = document.createElement('canvas'); cv.width = Math.round(v.width); cv.height = Math.round(v.height);
    await page.render({ canvasContext: cv.getContext('2d'), viewport: v }).promise;
    try { return await ocrCanvas(cv, prog); } finally { cv.width = cv.height = 0; }
  }
  /* want: the kinds to look for ('da', 'fit'); reading stops as soon as one of them is found.
     Returns { text, pages, read, ocr, n } or throws Error('nolib') | Error('unreadable'). */
  async function readFile(file, o) {
    o = o || {}; const prog = o.progress || (() => { });
    const want = o.want || ['da', 'fit'], found = t => want.some(k => (k === 'da' ? parseDa(t).ok : parseFit(t).ok));
    if (!file) throw new Error('unreadable');
    if (/^image\//.test(file.type || '') || /\.(jpe?g|png|webp|bmp)$/i.test(file.name || '')) {
      prog({ stage: 'ocr-start' });
      const bmp = await createImageBitmap(file), k = Math.min(1, 2600 / Math.max(bmp.width, bmp.height)), cv = document.createElement('canvas');
      cv.width = Math.round(bmp.width * k); cv.height = Math.round(bmp.height * k); cv.getContext('2d').drawImage(bmp, 0, 0, cv.width, cv.height);
      const text = await ocrCanvas(cv, prog); cv.width = cv.height = 0;
      return { text, pages: 1, read: 1, ocr: true, n: 1 };
    }
    const L = await pdfLib();
    const doc = await L.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
    const n = doc.numPages, parts = []; let ocr = false, read = 0;
    const maxText = Math.min(n, 60), maxOcr = 8; let ocrDone = 0;
    for (let i = 1; i <= maxText; i++) {
      prog({ stage: 'page', page: i, of: n });
      const page = await doc.getPage(i);
      let txt = lines((await page.getTextContent()).items);
      if (norm(txt).length < 80) {   // a picture of a page: read its letters
        if (ocrDone >= maxOcr) { parts.push(txt); continue; }
        prog({ stage: 'ocr-start', page: i, of: n });
        txt = await pageOcr(page, f => prog(Object.assign({ page: i, of: n }, f))); ocr = true; ocrDone++;
      }
      parts.push(txt); read = i;
      if (found(parts.join('\n'))) break;
    }
    return { text: parts.join('\n'), pages: parts.length, read, ocr, n };
  }
  const API = { norm, firstDate, parseDa, parseFit, parse, readFile, LIB };
  if (typeof module !== 'undefined' && module.exports) module.exports = API; else root.OrderRead = API;
})(typeof window !== 'undefined' ? window : globalThis);

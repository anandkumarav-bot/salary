/* PDF from the statement pages.
   Each A4 page is drawn by the browser itself (so Kannada letters are joined correctly),
   photographed by html2canvas and placed on a page of a jsPDF document.
   The two libraries load only when a PDF is asked for. */
(function () {
  'use strict';
  const LIBS = [
    'lib/html2canvas.min.js',
    'lib/jspdf.umd.min.js'
  ];
  const loaded = {};
  const load = url => loaded[url] || (loaded[url] = new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = url; s.onload = () => res(); s.onerror = () => { delete loaded[url]; rej(new Error('nolib')); };
    document.head.appendChild(s);
  }));

  async function build(pages) {
    await Promise.all(LIBS.map(load));
    if (!window.html2canvas || !(window.jspdf && window.jspdf.jsPDF)) throw new Error('nolib');
    const host = document.createElement('div');
    host.className = 'pdfhost'; host.setAttribute('aria-hidden', 'true');
    host.innerHTML = pages.map(h => `<div class="pdfpage">${h}</div>`).join('');
    document.body.appendChild(host);
    try {
      if (document.fonts) {
        await document.fonts.ready;
        try { await document.fonts.load('13px "Noto Sans Kannada"', 'ಕನ್ನಡ'); await document.fonts.load('600 13px "Noto Sans"', 'Abc'); } catch (e) { /* the system font is used */ }
      }
      const doc = new window.jspdf.jsPDF({ unit: 'pt', format: 'a4', compress: true });
      const W = doc.internal.pageSize.getWidth(), H = doc.internal.pageSize.getHeight();
      const els = host.querySelectorAll('.pdfpage');
      for (let i = 0; i < els.length; i++) {
        const cv = await window.html2canvas(els[i], {
          scale: 2, backgroundColor: '#ffffff', logging: false, useCORS: true,
          windowWidth: 900, windowHeight: 1200,
          onclone: d => { const h = d.querySelector('.pdfhost'); if (h) { h.style.left = '0'; h.style.top = '0'; } }
        });
        if (i) doc.addPage();
        doc.addImage(cv.toDataURL('image/jpeg', 0.92), 'JPEG', 0, 0, W, H, undefined, 'FAST');
      }
      return doc.output('blob');
    } finally { host.remove(); }
  }

  window.PDF = { build };
})();

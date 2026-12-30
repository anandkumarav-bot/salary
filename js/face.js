/* Face check and location check for the attendance screen.
   Face: the face is registered once (a few pictures turned into numbers, 128 per picture) and every later check compares the
   camera with those numbers. No photo or video is kept or sent anywhere; the pictures are looked at on the phone and thrown away.
   Before the face is registered or matched the person has to show that a live head is there, asked once: close the eyes for a moment and
   open them, or turn the head to a side (either one). A photo held in front of the camera cannot do that. (A video of the person played on
   another screen could, so this is a strong convenience check for a personal record, not a security system.)
   The detector, landmark and recognition nets (face-api, MIT licence) are kept in this app's own files (models/*.js) and load only
   when a face check is used.
   Geo: where the phone is now, to be compared with the office. */
(function () {
  'use strict';
  const Face = {}, Geo = {};
  let loading = null, stream = null, stopped = true;

  Face.available = () => !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);

  const script = src => new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = src; s.onload = res; s.onerror = () => rej(new Error('script'));
    document.head.appendChild(s);
  });
  const bytes = parts => {
    const bins = parts.map(p => atob(p)), u = new Uint8Array(bins.reduce((a, s) => a + s.length, 0));
    let o = 0;
    bins.forEach(s => { for (let i = 0; i < s.length; i++) u[o + i] = s.charCodeAt(i); o += s.length; });
    return u.buffer;
  };
  const weights = (tf, w) => tf.io.decodeWeights(bytes(w.parts || [w.b64]), w.specs);

  Face.load = function () {
    if (!loading) {
      loading = (async () => {
        if (!window.faceapi) await script('lib/face-api.js');
        const fa = window.faceapi, tf = fa.tf;
        let ok = false;
        try { ok = await tf.setBackend('webgl'); } catch (e) { ok = false; }
        if (!ok) await tf.setBackend('cpu');
        await tf.ready();
        const nets = [['__tinyFace', 'models/tinyface.js', fa.nets.tinyFaceDetector], ['__faceLm', 'models/facelm.js', fa.nets.faceLandmark68TinyNet], ['__faceRec', 'models/facerec.js', fa.nets.faceRecognitionNet]];
        for (const [g, src, net] of nets) {
          if (net.isLoaded) continue;
          if (!window[g]) await script(src);
          net.loadFromWeightMap(weights(tf, window[g]));
          window[g] = null;   // the numbers are in the net now; free the text copy
        }
      })();
      loading.catch(() => { loading = null; });
    }
    return loading;
  };

  Face.stop = function () {
    stopped = true;
    if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; }
  };

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const dist = (a, b) => { let s = 0; for (let i = 0; i < 128; i++) { const d = a[i] - b[i]; s += d * d; } return Math.sqrt(s); };
  Face.dist = dist;
  /* the best (smallest) distance from a descriptor to a registered flat list of 128-number vectors */
  Face.best = (d, flat) => { let b = Infinity; for (let o = 0; o + 128 <= flat.length; o += 128) b = Math.min(b, dist(d, flat.slice(o, o + 128))); return b; };

  /* Two measures from the 68 landmark points (usual numbering: 0 and 16 are the jaw ends, 30 the nose tip, 36-41 and 42-47 the eyes).
     yaw: where the nose tip sits between the jaw ends, measured along the line joining them (so a head tilted to a shoulder does not look like a turn); about 0.5 looking straight, and it moves a lot when a real head turns.
     ear: how open the eyes are (eye height over eye width, both eyes averaged); it drops when the eyes close. */
  const pd = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  Face.feat = pts => {
    if (!pts || pts.length < 48) return null;
    const ax = pts[16].x - pts[0].x, ay = pts[16].y - pts[0].y, L2 = ax * ax + ay * ay;   // the line from jaw end to jaw end: when the head is tilted (rolled) to a shoulder the line tilts with it
    if (!(ax > 1) || !(L2 > 1)) return null;
    const eye = o => { const h = pd(pts[o], pts[o + 3]); return h > 0 ? (pd(pts[o + 1], pts[o + 5]) + pd(pts[o + 2], pts[o + 4])) / (2 * h) : null; };
    const a = eye(36), b = eye(42);
    if (a == null || b == null) return null;
    return { yaw: ((pts[30].x - pts[0].x) * ax + (pts[30].y - pts[0].y) * ay) / L2, ear: (a + b) / 2 };
  };
  const median = xs => { const v = xs.slice().sort((p, q) => p - q), m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };

  /* Opens the front camera in <video> and watches it.
     First the live-head test, asked ONCE: opts.challenges is a list; the default ['live'] means "close the eyes for a moment and open them, OR turn the head
     to one side": whichever the camera sees first is enough. ('blink' and 'turn' alone are still understood, and several in a row too; [] switches the test off, for tests.)
     mode 'verify': then resolves when the face matches the registered numbers in opts.tpl (a flat list) in several frames in a row.
     mode 'enrol': then resolves with opts.samples descriptors (flat list, as plain numbers) of the same person.
     say(code, extra) is told what is going on: load | cam | look | closer | back | live | blink | turn | straight | hold | ok | nomatch | enrol.
     opts.meter({ w, dy, eye }) is told every frame how the camera sees the head: w = width of the face as a share of the picture, dy = how far the head has turned
     from its first look, eye = how open the eyes are compared with their first look (1 = as at the start).
     Resolves { ok: true, ... } or { ok: false, reason: 'nocamera' | 'denied' | 'model' | 'timeout' | 'nolive' | 'nomatch' | 'cancel' }. */
  Face.scan = async function (video, say, opts) {
    opts = opts || {};
    const mode = opts.mode || 'verify', need = opts.hits || 2, want = opts.samples || 6, thr = opts.thr || 0.5, minW = opts.minWidth || 0.2, maxW = opts.maxWidth || 0.85;
    const chal = Array.isArray(opts.challenges) ? opts.challenges : ['live'];
    const live = chal.length > 0, straightTol = mode === 'enrol' ? 0.13 : 0.12, meter = opts.meter || (() => { });
    const limit = opts.timeout || (mode === 'enrol' ? 80000 : 45000), tpl = opts.tpl || [];
    Face.stop(); stopped = false;
    if (!Face.available()) return { ok: false, reason: 'nocamera' };
    say('load');
    try { await Face.load(); } catch (e) { Face.stop(); return { ok: false, reason: 'model' }; }
    if (stopped) return { ok: false, reason: 'cancel' };
    say('cam');
    try {
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false });
    } catch (e) {
      Face.stop();
      return { ok: false, reason: e && /NotFound|Overconstrained|NotReadable/.test(e.name || '') ? 'nocamera' : 'denied' };
    }
    if (stopped) { Face.stop(); return { ok: false, reason: 'cancel' }; }
    video.srcObject = stream;
    try { await video.play(); } catch (e) { /* autoplay is allowed for a muted, inline video; ignore */ }
    const fa = window.faceapi, o = new fa.TinyFaceDetectorOptions({ inputSize: 224, scoreThreshold: 0.4 }), oFast = new fa.TinyFaceDetectorOptions({ inputSize: 160, scoreThreshold: 0.4 });
    /* cheap look (box and landmarks, a smaller picture so that more frames are seen: a blink is over in a fraction of a second) while the live test runs;
       the face numbers are made only when they are needed */
    const look = async wantDesc => {
      if (opts.detect) return opts.detect(video, wantDesc);
      let t = fa.detectSingleFace(video, wantDesc ? o : oFast).withFaceLandmarks(true);
      if (wantDesc) t = t.withFaceDescriptor();
      const d = await t;
      return d ? { box: d.detection.box, score: d.detection.score, pts: d.landmarks.positions, descriptor: d.descriptor } : null;
    };
    const t0 = performance.now();
    let hits = 0, other = false, got = [], lastAt = -1e9, best = Infinity, miss = 0;
    let stage = 0, base = null, warm = [], closed = false, turnN = 0, turnSeen = false;
    const finish = r => { Face.stop(); video.srcObject = null; return r; };
    while (!stopped) {
      const inLive = live && stage < chal.length;
      if (performance.now() - t0 > limit) {
        return finish({ ok: false, reason: inLive && base ? 'nolive' : mode === 'verify' && other ? 'nomatch' : 'timeout' });
      }
      if (video.readyState >= 2 && video.videoWidth) {
        let r = null;
        try { r = await look(!inLive && (!live || !!base)); } catch (e) { r = null; }
        const w = r && r.box ? r.box.width / video.videoWidth : 0;
        const f = r && live ? Face.feat(r.pts) : null;
        meter({ w, dy: f && base ? Math.abs(f.yaw - base.yaw) : null, eye: f && base ? f.ear / base.ear : null });
        if (!r || (live && !f)) {
          // one or two frames without a face (a blink, a shake of the camera) are not a reason to start again; and a head turned so far that the
          // detector loses it, after it was seen turning, counts as a turn
          miss++;
          if (miss >= 2 && inLive && base && chal[stage] !== 'blink' && turnSeen) { stage++; closed = false; turnN = 0; turnSeen = false; }
          else if (miss >= 3) { hits = 0; turnN = 0; say('look'); }
        } else {
          miss = 0;
          if (w < minW) { hits = 0; turnN = 0; say('closer'); }
          else if (w > maxW) { hits = 0; turnN = 0; say('back'); }
          else if (inLive) {
            const c = chal[stage], n = chal.length > 1 ? (stage + 1) + ' / ' + chal.length : '';
            if (!base) {   // the neutral look (straight, eyes open) that the blink and the turn are measured against
              if (Math.abs(f.yaw - 0.5) < 0.18 && f.ear > 0.1) warm.push(f);
              say(c, n);
              if (warm.length >= 3) base = { yaw: median(warm.map(x => x.yaw)), ear: median(warm.map(x => x.ear)) };
            } else {
              say(c, n);
              let passed = false;
              if (c !== 'turn') {   // the eyes close (less than 80% of their open size) and open again
                if (f.ear < base.ear * 0.8) closed = true;
                else if (closed && f.ear > base.ear * 0.88) passed = true;
              }
              if (c !== 'blink') {   // the head is turned (about 12% of the jaw width) in two frames in a row; coming back is not asked
                const dyy = Math.abs(f.yaw - base.yaw);
                turnN = dyy >= 0.12 ? turnN + 1 : 0;
                if (dyy >= 0.12) turnSeen = true; else if (dyy < 0.06) turnSeen = false;
                if (turnN >= 2) passed = true;
              }
              if (passed) { stage++; closed = false; turnN = 0; turnSeen = false; }
            }
          } else if (live && base && Math.abs(f.yaw - base.yaw) > straightTol) { hits = 0; say('straight'); }
          else if (mode === 'verify') {
            best = Face.best(r.descriptor, tpl);
            if (best <= thr) { hits++; say(hits >= need ? 'ok' : 'hold'); }
            else { hits = 0; other = true; say('nomatch'); }
            if (hits >= need) return finish({ ok: true, dist: best, live });
          } else if (performance.now() - lastAt > 700 && (r.score == null || r.score >= 0.6)) {
            if (got.length && dist(got[0], r.descriptor) > 0.55) { say('nomatch'); }   // another person came into the picture
            else {
              got.push(Array.from(r.descriptor)); lastAt = performance.now();
              say(got.length >= want ? 'ok' : 'enrol', got.length + ' / ' + want);
              if (got.length >= want) return finish({ ok: true, live, desc: got.reduce((a, d) => a.concat(d.map(v => Math.round(v * 1e4) / 1e4)), []) });
            }
          }
        }
      }
      await sleep(inLive || (live && !base) ? 30 : 220);
    }
    video.srcObject = null;
    return { ok: false, reason: 'cancel' };
  };

  /* Where the phone is now. Resolves { ok, lat, lng, acc } or { ok: false, reason: 'nogeo' | 'geodenied' | 'geotimeout' | 'geofail' }. */
  Geo.here = () => new Promise(res => {
    if (!navigator.geolocation) return res({ ok: false, reason: 'nogeo' });
    navigator.geolocation.getCurrentPosition(
      p => res({ ok: true, lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }),
      e => res({ ok: false, reason: e && e.code === 1 ? 'geodenied' : e && e.code === 3 ? 'geotimeout' : 'geofail' }),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });

  /* The phone's own fingerprint (or screen lock) as a check that the owner is holding the phone. It uses the browser's passkey call (WebAuthn) with the
     built-in authenticator: nothing leaves the phone and no fingerprint is ever seen by this page; only "the owner was verified" comes back.
     Resolves { ok: true, id } (enrol) or { ok: true } (verify), or { ok: false, reason: 'fpblocked' | 'fpnouv' | 'fpfail', n: error name }.
     fpblocked: the person cancelled, or this window does not allow it (the browser gives the same answer for both). */
  const Auth = {};
  const b64 = buf => btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64 = t => { const x = atob(String(t).replace(/-/g, '+').replace(/_/g, '/')); const a = new Uint8Array(x.length); for (let i = 0; i < x.length; i++) a[i] = x.charCodeAt(i); return a.buffer; };
  const rnd = n => crypto.getRandomValues(new Uint8Array(n));
  const authErr = e => {
    const n = e && e.name || 'Error';
    return { ok: false, n, reason: /NotAllowed|Security|Abort|Timeout/.test(n) ? 'fpblocked' : /NotSupported|Constraint/.test(n) ? 'fpnouv' : 'fpfail' };
  };
  Auth.available = () => !!(window.PublicKeyCredential && navigator.credentials && navigator.credentials.create && navigator.credentials.get && window.crypto && crypto.getRandomValues);
  Auth.enrol = async () => {
    if (!Auth.available()) return { ok: false, reason: 'fpnouv', n: 'NoWebAuthn' };
    try {
      const c = await navigator.credentials.create({ publicKey: {
        challenge: rnd(32), rp: { name: 'Salary Record' },
        user: { id: rnd(16), name: 'owner', displayName: 'Owner' },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
        attestation: 'none', timeout: 60000 } });
      if (!c || !c.rawId) return { ok: false, reason: 'fpfail', n: 'NoCredential' };
      return { ok: true, id: b64(c.rawId) };
    } catch (e) { return authErr(e); }
  };
  Auth.verify = async id => {
    if (!Auth.available()) return { ok: false, reason: 'fpnouv', n: 'NoWebAuthn' };
    try {
      const a = await navigator.credentials.get({ publicKey: {
        challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64(id), transports: ['internal'] }],
        userVerification: 'required', timeout: 60000 } });
      const ad = a && a.response && a.response.authenticatorData ? new Uint8Array(a.response.authenticatorData) : null;
      if (!ad || ad.length < 33 || !(ad[32] & 4)) return { ok: false, reason: 'fpfail', n: 'NotVerified' };   // bit 2 of the flags = the person was verified, not only present
      return { ok: true };
    } catch (e) { return authErr(e); }
  };

  window.Face = Face; window.Geo = Geo; window.Auth = Auth;
})();

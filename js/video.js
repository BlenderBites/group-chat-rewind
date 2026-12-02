/*! Group Chat Rewind — video.js
 * Records the rewind as a video. Every slide is drawn on a 720×1280 canvas in
 * real time, with the transitions, music and sound effects, and MediaRecorder
 * captures picture and sound together. iPhone and recent Chrome give an .mp4;
 * older browsers give a .webm.
 */
(function (root) {
  'use strict';

  var W = 720, H = 1280, K = W / 1080, TAIL = 0.7, FADE = 0.5;

  function pickType() {
    if (!root.MediaRecorder || !MediaRecorder.isTypeSupported) return null;
    var types = ['video/mp4;codecs=avc1.42E01F,mp4a.40.2', 'video/mp4;codecs=avc1,mp4a.40.2', 'video/mp4',
      'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    for (var i = 0; i < types.length; i++) if (MediaRecorder.isTypeSupported(types[i])) return types[i];
    return null;
  }
  function supported() {
    return !!(pickType() && root.HTMLCanvasElement && HTMLCanvasElement.prototype.captureStream);
  }

  // Each slide stays up just long enough for its animation to land.
  function clipLength(sl) {
    if (sl.id === 'intro') return 3.6;
    if (sl.id === 'summary') return 6;
    var last = 0;
    (sl.cues || []).forEach(function (c) { last = Math.max(last, c[0]); });
    return Math.min(6, Math.max(3.4, last + 1.8));
  }
  function plan(slides) {
    var t = 0;
    return slides.map(function (sl) { var d = clipLength(sl), p = { sl: sl, start: t, d: d }; t += d; return p; });
  }
  function length(slides) {
    var p = plan(slides), last = p[p.length - 1];
    return last ? last.start + last.d + TAIL : 0;
  }

  // o: { slides, stats, canvas, audio (RewindSound.recorder() or null), onProgress(fraction, seconds, total) }
  function record(o) {
    var type = pickType();
    if (!type) return Promise.reject(new Error('unsupported'));
    var cv = o.canvas, c = cv.getContext('2d');
    cv.width = W; cv.height = H;
    var snap = document.createElement('canvas'); snap.width = W; snap.height = H;
    var P = plan(o.slides), total = length(o.slides);

    var tracks = cv.captureStream(30).getVideoTracks();
    if (o.audio) tracks = tracks.concat(o.audio.stream.getAudioTracks());
    var rec = new MediaRecorder(new MediaStream(tracks), { mimeType: type, videoBitsPerSecond: 2500000, audioBitsPerSecond: 128000 });
    var chunks = [], cancelled = false, finished = false, raf = 0;
    rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };

    function draw(i, t, g) {
      var sl = P[i].sl, f = { H: 1920, t: t, g: g, top: 110, bot: 180, live: false };
      c.setTransform(K, 0, 0, K, 0, 0);
      sl.draw(c, f);
      RewindSlides.footer(c, f, o.stats, sl.foot);
    }

    var lead = 0.3, a0 = o.audio ? o.audio.now() + lead : 0, w0 = performance.now() + lead * 1000;
    var cur = 0, scheduled = -1, trans = null;
    if (o.audio) {
      var mainAt = P.length > 1 ? a0 + P[1].start : Infinity;
      o.audio.start(a0, function (t) { return t >= mainAt ? 'main' : 'intro'; });
      o.audio.fadeOut(a0 + total - 1.6, 1.4);
    }

    var result = new Promise(function (resolve, reject) {
      rec.onstop = function () {
        cancelAnimationFrame(raf);
        if (o.audio) o.audio.stop();
        tracks.forEach(function (tr) { try { tr.stop(); } catch (e) { /* ignore */ } });
        if (cancelled) { reject(new Error('cancelled')); return; }
        var mime = (rec.mimeType || type).split(';')[0];
        resolve({ blob: new Blob(chunks, { type: mime }), mime: mime, ext: /mp4/.test(mime) ? 'mp4' : 'webm', seconds: total });
      };
      rec.onerror = function (e) { cancelAnimationFrame(raf); if (o.audio) o.audio.stop(); reject(e && e.error ? e.error : new Error('recorder')); };
    });

    function stop() {
      if (finished) return;
      finished = true;
      cancelAnimationFrame(raf);
      try { if (rec.state !== 'inactive') rec.stop(); } catch (e) { /* ignore */ }
    }

    function tick() {
      raf = requestAnimationFrame(tick);
      var el = (performance.now() - w0) / 1000;
      // Queue each slide's sounds a little before it appears, at exact audio times.
      while (o.audio && scheduled + 1 < P.length && el >= P[scheduled + 1].start - 0.6) {
        scheduled++;
        var p = P[scheduled], at = a0 + p.start;
        if (scheduled > 0) o.audio.whoosh(at, 1);
        (p.sl.cues || []).forEach(function (q) { if (q[0] < p.d) o.audio.cue(q, at + q[0]); });
      }
      if (el < 0) { draw(0, 0, 0); return; }
      if (el >= total) { stop(); return; }
      var i = P.length - 1;
      for (var k = 0; k < P.length; k++) if (el < P[k].start + P[k].d) { i = k; break; }
      if (i !== cur) { snap.getContext('2d').drawImage(cv, 0, 0); trans = P[i].start; cur = i; }
      draw(i, Math.min(el - P[i].start, P[i].d), el);
      if (trans != null) {
        var q2 = (el - trans) / FADE;
        if (q2 >= 1) trans = null;
        else {
          var r = Math.hypot(W, H) * RewindSlides.ease.io(Math.max(0, q2));
          c.save(); c.setTransform(1, 0, 0, 1, 0, 0);
          c.beginPath(); c.rect(0, 0, W, H); c.arc(W, H * 0.55, r, 0, Math.PI * 2, true); c.clip();
          c.drawImage(snap, 0, 0); c.restore();
        }
      }
      if (o.onProgress) o.onProgress(Math.min(1, el / total), el, total);
    }

    draw(0, 0, 0);
    rec.start(1000);
    raf = requestAnimationFrame(tick);

    return {
      done: result,
      cancel: function () { cancelled = true; stop(); },
      total: total
    };
  }

  var api = { supported: supported, record: record, length: length, type: pickType };
  root.RewindVideo = api;
})(typeof self !== 'undefined' ? self : this);

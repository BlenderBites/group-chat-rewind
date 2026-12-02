/*! Group Chat Rewind — audio.js
 * Every sound is synthesised live with the Web Audio API: a chill-pop loop
 * (pads, plucked arpeggio, bass, soft drums) and the swooshes, pops, ticks
 * and dings that go with the slides. No audio files.
 */
(function (root) {
  'use strict';

  var AC = root.AudioContext || root.webkitAudioContext;
  var BPM = 118, STEP = 60 / BPM / 4;            // one 16th note
  // C(add9) – G/B – F(add9)/C – G: bright, major, loops forever. Voiced for short stabs.
  var CHORDS = [[60, 64, 67, 74], [59, 62, 67, 71], [60, 65, 67, 69], [59, 62, 67, 74]];
  var ROOTS = [48, 43, 41, 43];                  // C3, G2, F2, G2
  var STABS = [0, 3, 6, 8, 11, 14];              // 3-3-2 syncopation, the upbeat pop bounce
  var ARP = [0, 1, 2, 3, 2, 1, 2, 3];            // intro music-box pattern (8th notes)
  var PENT = [72, 74, 76, 79, 81, 84, 86, 88, 91, 93];  // C major pentatonic from C5
  var MUSIC_LEVEL = 0.24;                        // music sits well under the effects

  function mtof(m) { return 440 * Math.pow(2, (m - 69) / 12); }
  function pent(n) { return mtof(PENT[Math.max(0, Math.min(PENT.length - 1, n | 0))]); }

  // The synth graph. Works on a live AudioContext or an OfflineAudioContext (for tests).
  function Engine(ctx, dest) {
    var E = {};
    var comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 10; comp.ratio.value = 3.5; comp.attack.value = 0.004; comp.release.value = 0.25;
    var out = ctx.createGain(); out.gain.value = 1;
    comp.connect(out); out.connect(dest || ctx.destination);
    var music = ctx.createGain(); music.gain.value = MUSIC_LEVEL; music.connect(comp);
    var pump = ctx.createGain(); pump.connect(music);
    var sfx = ctx.createGain(); sfx.gain.value = 0.9; sfx.connect(comp);

    function impulse(sec, decay) {
      var rate = ctx.sampleRate, len = Math.floor(rate * sec), b = ctx.createBuffer(2, len, rate);
      for (var ch = 0; ch < 2; ch++) {
        var d = b.getChannelData(ch);
        for (var i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
      }
      return b;
    }
    // A short room for the music; its return goes into the music bus so fades take the tail too.
    var mVerb = ctx.createConvolver(); mVerb.buffer = impulse(1.4, 3.2);
    var mSend = ctx.createGain(); mSend.gain.value = 0.5; mSend.connect(mVerb);
    var mRet = ctx.createGain(); mRet.gain.value = 0.3; mVerb.connect(mRet); mRet.connect(music);
    var sVerb = ctx.createConvolver(); sVerb.buffer = impulse(1.5, 3);
    var sRet = ctx.createGain(); sRet.gain.value = 0.5; sVerb.connect(sRet); sRet.connect(sfx);

    var noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    (function () { var d = noise.getChannelData(0); for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; })();

    function panner(v) {
      if (ctx.createStereoPanner) { var p = ctx.createStereoPanner(); p.pan.value = v || 0; return p; }
      return ctx.createGain();
    }
    function osc(type, f) { var o = ctx.createOscillator(); o.type = type; o.frequency.value = f; return o; }
    function filt(type, f, q) { var b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q == null ? 0.7 : q; return b; }
    function perc(g, t, peak, a, d) {
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(peak, t + a);
      g.gain.exponentialRampToValueAtTime(0.0001, t + a + d);
    }
    function noiseSrc(t, len) {
      var s = ctx.createBufferSource(); s.buffer = noise;
      s.start(t, Math.random() * 1.2); s.stop(t + len + 0.05);
      return s;
    }
    function toSfx(node, pan, send) {
      var p = panner(pan); node.connect(p); p.connect(sfx);
      if (send) { var s = ctx.createGain(); s.gain.value = send; p.connect(s); s.connect(sVerb); }
      return p;
    }
    function noiseHit(t, type, f, q, len, v, dest, send) {
      var s = noiseSrc(t, len), b = filt(type, f, q), g = ctx.createGain();
      perc(g, t, v, 0.002, len);
      s.connect(b); b.connect(g); g.connect(dest || music);
      if (send) { var sg = ctx.createGain(); sg.gain.value = send; g.connect(sg); sg.connect(mSend); }
      return g;
    }

    // ---------- intro theme: warm chords, a music box, a soft clock tick ----------
    function pad(notes, t, dur) {
      var lp = filt('lowpass', 900, 0.5);
      lp.frequency.setValueAtTime(700, t);
      lp.frequency.linearRampToValueAtTime(1500, t + dur * 0.6);
      lp.frequency.linearRampToValueAtTime(900, t + dur);
      var g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.linearRampToValueAtTime(0.05, t + 0.3);
      g.gain.setValueAtTime(0.05, t + dur - 0.05);
      g.gain.linearRampToValueAtTime(0.0001, t + dur + 0.6);
      lp.connect(g); g.connect(music); g.connect(mSend);
      notes.forEach(function (m, i) {
        ['triangle', 'sine'].forEach(function (type, k) {
          var o = osc(type, mtof(i === 0 ? m - 12 : m)); o.detune.value = k ? 6 : -6;
          var p = panner(((i / (notes.length - 1)) - 0.5) * 0.7 * (k ? -1 : 1));
          o.connect(p); p.connect(lp); o.start(t); o.stop(t + dur + 0.7);
        });
      });
    }
    function celesta(m, t, v, pan) {
      var f = mtof(m), o = osc('sine', f), o2 = osc('sine', f * 4), g = ctx.createGain(), g2 = ctx.createGain();
      perc(g, t, 0.06 * v, 0.003, 0.55); perc(g2, t, 0.012 * v, 0.002, 0.1);
      o.connect(g); o2.connect(g2);
      var p = panner(pan); g.connect(p); g2.connect(p); p.connect(music); p.connect(mSend);
      o.start(t); o2.start(t); o.stop(t + 0.65); o2.stop(t + 0.15);
    }
    function tock(t, v) {
      var o = osc('sine', 1650), g = ctx.createGain();
      perc(g, t, 0.035 * v, 0.002, 0.045);
      o.connect(g); g.connect(music); o.start(t); o.stop(t + 0.08);
    }
    E.stepIntro = function (s, t) {
      var bar = Math.floor(s / 16) % 4, st = s % 16, ch = CHORDS[bar];
      if (st === 0) pad(ch, t, STEP * 16);
      if (st % 2 === 0) celesta(ch[ARP[st / 2]] + 12, t, st % 4 === 0 ? 1 : 0.7, (st / 2) % 2 ? 0.3 : -0.3);
      if (st % 4 === 0) tock(t, st === 0 ? 1 : 0.55);
    };

    // ---------- main loop: soft four-on-the-floor, offbeat bass and hats, short major stabs ----------
    function stab(notes, t, v) {
      var lp = filt('lowpass', 2600, 0.6), hp = filt('highpass', 220, 0.6), g = ctx.createGain();
      perc(g, t, 0.055 * v, 0.004, 0.17);
      lp.connect(hp); hp.connect(g); g.connect(pump);
      var sg = ctx.createGain(); sg.gain.value = 0.25; g.connect(sg); sg.connect(mSend);
      notes.forEach(function (m, i) {
        var a = osc('triangle', mtof(m)), b = osc('square', mtof(m)), bg = ctx.createGain();
        bg.gain.value = 0.22; b.detune.value = 5;
        var p = panner(((i / (notes.length - 1)) - 0.5) * 0.6);
        a.connect(p); b.connect(bg); bg.connect(p); p.connect(lp);
        a.start(t); b.start(t); a.stop(t + 0.25); b.stop(t + 0.25);
      });
    }
    function bassNote(m, t) {
      var o = osc('triangle', mtof(m)), o2 = osc('sawtooth', mtof(m)), g = ctx.createGain(), g2 = ctx.createGain(), lp = filt('lowpass', 900, 0.8);
      g2.gain.value = 0.18;
      perc(g, t, 0.22, 0.006, 0.17);
      o.connect(g); o2.connect(g2); g2.connect(g); g.connect(lp); lp.connect(music);
      o.start(t); o2.start(t); o.stop(t + 0.22); o2.stop(t + 0.22);
    }
    function kick(t, v) {
      var o = osc('sine', 130), g = ctx.createGain();
      o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(52, t + 0.09);
      perc(g, t, 0.5 * v, 0.003, 0.2);
      o.connect(g); g.connect(music); o.start(t); o.stop(t + 0.25);
      noiseHit(t, 'bandpass', 3000, 1, 0.008, 0.03 * v);       // a click so phone speakers hear the beat
      pump.gain.cancelScheduledValues(t);
      pump.gain.setValueAtTime(0.55, t);
      pump.gain.linearRampToValueAtTime(1, t + 0.2);
    }
    function clap(t) {
      for (var k = 0; k < 3; k++) noiseHit(t + k * 0.01, 'bandpass', 1700, 1.1, 0.018, 0.1);
      noiseHit(t + 0.028, 'bandpass', 1500, 0.9, 0.16, 0.12, music, 0.4);
    }
    function hat(t, v) { noiseHit(t, 'highpass', 8000, 0.7, 0.09, 0.055 * v); }
    function shaker(t, v) { noiseHit(t, 'bandpass', 6500, 1.2, 0.035, 0.022 * v); }
    function crash(t) { noiseHit(t, 'highpass', 4500, 0.6, 1.4, 0.05, music, 0.5); }
    E.stepMain = function (s, t, enter) {
      var bar = Math.floor(s / 16) % 4, st = s % 16, ch = CHORDS[bar];
      if (enter) crash(t);
      if (st % 4 === 0) kick(t, st === 0 ? 1 : 0.85);
      if (st === 4 || st === 12) clap(t);
      if (st % 4 === 2) { hat(t, 1); bassNote(ROOTS[bar] + (st === 14 && bar % 2 ? 12 : 0), t); }
      if (st % 2 === 1) shaker(t, st % 4 === 3 ? 1 : 0.6);
      if (STABS.indexOf(st) >= 0) stab(ch, t, st === 0 ? 1 : 0.8);
    };

    // Used by a few sound effects below.
    function pluck(m, t, v, pan, dest) {
      var f = mtof(m), o = osc('triangle', f), o2 = osc('sine', f * 2), g = ctx.createGain(), g2 = ctx.createGain(), lp = filt('lowpass', 2800);
      var peak = 0.11 * (v || 1);
      perc(g, t, peak, 0.004, 0.42); perc(g2, t, peak * 0.35, 0.003, 0.12);
      o.connect(g); o2.connect(g2); g.connect(lp); g2.connect(lp);
      var p = panner(pan); lp.connect(p); p.connect(dest || sfx);
      o.start(t); o2.start(t); o.stop(t + 0.5); o2.stop(t + 0.2);
      return p;
    }
    // FM bell: ratio 3.5 sounds like glass.
    function bell(m, t, v, len, ratio, dest, send) {
      var f = mtof(m), car = osc('sine', f), mod = osc('sine', f * (ratio || 2)), mg = ctx.createGain(), g = ctx.createGain();
      mg.gain.setValueAtTime(f * 1.4, t); mg.gain.exponentialRampToValueAtTime(f * 0.04, t + len * 0.7);
      mod.connect(mg); mg.connect(car.frequency);
      perc(g, t, v, 0.005, len);
      car.connect(g); g.connect(dest || sfx);
      if (send) { var s = ctx.createGain(); s.gain.value = send; g.connect(s); s.connect(sVerb); }
      car.start(t); mod.start(t); car.stop(t + len + 0.1); mod.stop(t + len + 0.1);
    }

    // ---------- sound effects (t = start time) ----------
    E.whoosh = function (t, dir, len, top) {
      len = len || 0.5; dir = dir || 1;
      var s = noiseSrc(t, len), bp = filt('bandpass', 300, 0.9), hp = filt('highpass', 180), g = ctx.createGain();
      bp.frequency.setValueAtTime(300, t);
      bp.frequency.exponentialRampToValueAtTime(top || 3200, t + len * 0.42);
      bp.frequency.exponentialRampToValueAtTime(700, t + len);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.5, t + len * 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + len);
      s.connect(bp); bp.connect(hp); hp.connect(g);
      var p = toSfx(g, 0, 0.25);
      if (p.pan) { p.pan.setValueAtTime(-0.75 * dir, t); p.pan.linearRampToValueAtTime(0.75 * dir, t + len); }
      var o = osc('sine', 90), og = ctx.createGain();
      o.frequency.setValueAtTime(70, t); o.frequency.exponentialRampToValueAtTime(140, t + len * 0.4);
      perc(og, t, 0.07, len * 0.3, len * 0.6);
      o.connect(og); og.connect(sfx); o.start(t); o.stop(t + len + 0.05);
    };
    E.pop = function (t, n, big, pan) {
      var f = pent(n), o = osc('sine', f), g = ctx.createGain();
      o.frequency.setValueAtTime(f * 0.5, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.035);
      perc(g, t, big ? 0.36 : 0.26, 0.006, big ? 0.22 : 0.13);
      o.connect(g); toSfx(g, pan, 0.2); o.start(t); o.stop(t + 0.3);
    };
    E.blip = function (t, n, pan) {
      var o = osc('triangle', pent(n) * 2), g = ctx.createGain();
      perc(g, t, 0.09, 0.003, 0.07);
      o.connect(g); toSfx(g, pan, 0.15); o.start(t); o.stop(t + 0.1);
    };
    E.tick = function (t, v) {
      var g = noiseHit(t, 'bandpass', 2600, 2.2, 0.016, 0.12 * v, sfx);
      var o = osc('sine', 1300), og = ctx.createGain();
      perc(og, t, 0.025 * v, 0.002, 0.02);
      o.connect(og); og.connect(sfx); o.start(t); o.stop(t + 0.04);
      return g;
    };
    // Ticks that follow the expo-eased count-up on screen, then a soft ding.
    E.count = function (t, d) {
      var n = 14;
      for (var k = 1; k <= n; k++) {
        var y = k / (n + 1), p = -Math.log(1 - y) / (10 * Math.LN2);
        E.tick(t + p * d, 0.6 + 0.4 * (k / n));
      }
      E.chime(t + d * 0.45, 5, 0.6);
    };
    E.chime = function (t, n, v) {
      var m = PENT[Math.max(0, Math.min(PENT.length - 3, n | 0))];
      bell(m, t, 0.1 * (v || 1), 1.4, 3.5, sfx, 0.35);
      bell(m + 7, t + 0.07, 0.06 * (v || 1), 1.2, 3.5, sfx, 0.35);
    };
    E.thump = function (t, v) {
      v = v || 1;
      var o = osc('sine', 120), g = ctx.createGain();
      o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.22);
      perc(g, t, 0.5 * v, 0.005, 0.45);
      o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.5);
      noiseHit(t, 'lowpass', 260, 0.7, 0.14, 0.18 * v, sfx);
    };
    E.reveal = function (t) {
      E.thump(t + 0.02, 0.8);
      E.whoosh(t - 0.18, 1, 0.3, 5200);
      bell(PENT[5], t + 0.05, 0.045, 0.9, 3.5, sfx, 0.4);
    };
    E.sent = function (t) {
      var o = osc('sine', 420), g = ctx.createGain();
      o.frequency.setValueAtTime(420, t); o.frequency.exponentialRampToValueAtTime(980, t + 0.09);
      perc(g, t, 0.18, 0.008, 0.12);
      o.connect(g); toSfx(g, 0.4, 0.2); o.start(t); o.stop(t + 0.2);
      noiseHit(t, 'highpass', 4200, 0.7, 0.08, 0.04, sfx);
    };
    E.womp = function (t) {
      pluck(76, t, 1.4, 0, sfx);
      pluck(72, t + 0.2, 1.4, 0, sfx);
      pluck(67, t + 0.42, 1.2, 0, sfx);
    };
    E.bleep = function (t) {
      var o = osc('sine', 1000), g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.13, t + 0.008);
      g.gain.setValueAtTime(0.13, t + 0.3);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.33);
      o.connect(g); g.connect(sfx); o.start(t); o.stop(t + 0.36);
    };
    E.giggle = function (t, n) {
      for (var k = 0; k < 3; k++) E.pop(t + k * 0.055, (n | 0) + 3 + k, false, 0.3);
    };
    E.typing = function (t) {
      for (var k = 0; k < 6; k++) noiseHit(t + k * 0.11 + (k > 2 ? 0.2 : 0), 'bandpass', 1900, 1.6, 0.03, 0.08, sfx);
    };
    E.flatline = function (t) {
      [0.45, 0.95].forEach(function (dt) {
        var o = osc('sine', 880), g = ctx.createGain();
        perc(g, t + dt, 0.07, 0.005, 0.09);
        o.connect(g); g.connect(sfx); o.start(t + dt); o.stop(t + dt + 0.12);
      });
      var o = osc('sine', 880), g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t + 1.35);
      g.gain.exponentialRampToValueAtTime(0.06, t + 1.38);
      g.gain.setValueAtTime(0.06, t + 1.9);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 2.4);
      o.connect(g); g.connect(sfx); o.start(t + 1.35); o.stop(t + 2.45);
    };
    E.zoom = function (t) { E.whoosh(t, 1, 0.4, 5200); };
    // A felt-tip marker crossing something out.
    E.strike = function (t) {
      var s = noiseSrc(t, 0.2), bp = filt('bandpass', 2600, 1.3), g = ctx.createGain();
      bp.frequency.setValueAtTime(2000, t); bp.frequency.linearRampToValueAtTime(3400, t + 0.18);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.16, t + 0.02);
      g.gain.setValueAtTime(0.13, t + 0.14);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      s.connect(bp); bp.connect(g);
      var p = toSfx(g, -0.3, 0.1);
      if (p.pan) { p.pan.setValueAtTime(-0.4, t); p.pan.linearRampToValueAtTime(0.4, t + 0.2); }
    };
    E.run = function (t, vals, gap) {
      var max = Math.max.apply(null, vals.concat([1]));
      vals.forEach(function (v, i) { if (v > 0) E.blip(t + i * gap, Math.round(v / max * 7), (i / Math.max(1, vals.length - 1) - 0.5) * 0.8); });
    };
    E.pick = function (t, on) {
      if (on) { E.blip(t, 3); E.blip(t + 0.07, 5); } else E.blip(t, 1);
    };
    E.shutter = function (t) {
      noiseHit(t, 'highpass', 2200, 0.7, 0.03, 0.16, sfx);
      noiseHit(t + 0.06, 'highpass', 1800, 0.7, 0.05, 0.12, sfx);
      E.thump(t, 0.25);
    };

    E.music = music; E.out = out; E.comp = comp;
    return E;
  }

  // Play one slide cue ([seconds, name, options]) on an engine at audio time t.
  function playCue(e, c, t) {
    var o = c[2] || {};
    switch (c[1]) {
      case 'pop': e.pop(t, o.n == null ? 2 : o.n, o.big, o.pan); break;
      case 'blip': e.blip(t, o.n == null ? 2 : o.n, o.pan); break;
      case 'count': e.count(t, o.d || 1.4); break;
      case 'chime': e.chime(t, o.n == null ? 4 : o.n); break;
      case 'thump': e.thump(t); break;
      case 'reveal': e.reveal(t + 0.18); break;
      case 'sent': e.sent(t); break;
      case 'womp': e.womp(t); break;
      case 'bleep': e.bleep(t); break;
      case 'giggle': e.giggle(t, o.n); break;
      case 'typing': e.typing(t); break;
      case 'flatline': e.flatline(t); break;
      case 'zoom': e.zoom(t); break;
      case 'strike': e.strike(t); break;
      case 'swish': e.whoosh(t, 1, 0.35, 2600); break;
      case 'run': e.run(t, o.vals || [], o.gap || 0.05); break;
    }
  }

  // ---------- iPhone silent switch ----------
  // iOS mutes Web Audio when the ring/silent switch is on, unless the page is in
  // "playback" mode like a video. Ask for it with the Audio Session API, and on
  // iPhone/iPad also loop a silent <audio> track, which does the same on any iOS
  // version and inside in-app browsers. Released again when sound is muted.
  var IOS = typeof navigator !== 'undefined' && (/iP(hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));
  var keepAlive = null;
  function silentWav() {
    var rate = 8000, n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
    function str(o, x) { for (var i = 0; i < x.length; i++) v.setUint8(o + i, x.charCodeAt(i)); }
    str(0, 'RIFF'); v.setUint32(4, 36 + n, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, rate, true); v.setUint32(28, rate, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
    str(36, 'data'); v.setUint32(40, n, true);
    for (var i = 0; i < n; i++) v.setUint8(44 + i, 128);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
  }
  function playbackMode(on) {
    try { if (navigator.audioSession) navigator.audioSession.type = on ? 'playback' : 'auto'; } catch (e) { /* not supported */ }
    if (!IOS) return;
    if (on) {
      if (!keepAlive) {
        keepAlive = document.createElement('audio');
        keepAlive.setAttribute('x-webkit-airplay', 'deny');
        keepAlive.setAttribute('playsinline', '');
        keepAlive.loop = true; keepAlive.preload = 'auto';
        keepAlive.src = silentWav();
        try {
          if (navigator.mediaSession && root.MediaMetadata) navigator.mediaSession.metadata = new root.MediaMetadata({ title: 'Group Chat Rewind' });
        } catch (e) { /* ignore */ }
      }
      var pr = keepAlive.play();
      if (pr && pr.catch) pr.catch(function () { /* needs a tap first */ });
    } else if (keepAlive) keepAlive.pause();
  }

  // ---------- the live player ----------
  var ctx = null, eng = null, muted = false, timer = 0;
  var LEVEL = MUSIC_LEVEL;
  var seq = { on: false, playing: false, next: 0, step: 0, theme: 'intro', want: 'intro' };
  try { muted = localStorage.getItem('rewind-sound') === 'off'; } catch (e) { /* storage unavailable */ }

  function ensure() {
    if (ctx || !AC) return !!ctx;
    try {
      ctx = new AC({ latencyHint: 'interactive' });
      eng = Engine(ctx);
      eng.out.gain.value = muted ? 0 : 1;
      eng.music.gain.value = 0;
    } catch (e) { ctx = null; eng = null; }
    return !!ctx;
  }
  function now() { return ctx.currentTime + 0.01; }
  function pump() {
    if (!seq.on || !ctx) return;
    while (seq.next < ctx.currentTime + 0.2) {
      var enter = false;
      if (seq.want !== seq.theme && seq.step % 4 === 0) { enter = seq.want === 'main'; seq.theme = seq.want; }
      if (seq.theme === 'main') eng.stepMain(seq.step, seq.next, enter); else eng.stepIntro(seq.step, seq.next);
      seq.step++; seq.next += STEP;
    }
  }
  function fadeMusic(to, sec) {
    var g = eng.music.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(to, t + sec);
  }
  function startScheduler() {
    if (seq.on) return;
    seq.on = true; seq.next = ctx.currentTime + 0.06;
    clearInterval(timer); timer = setInterval(pump, 25); pump();
  }
  function stopScheduler() { seq.on = false; clearInterval(timer); timer = 0; }

  var Sound = {
    supported: !!AC,
    // Must run inside a tap/click: browsers only allow sound after a gesture.
    unlock: function () {
      if (!ensure()) return;
      if (!muted) playbackMode(true);
      if (ctx.state !== 'running') ctx.resume().catch(function () {});
      try {
        var b = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource();
        s.buffer = b; s.connect(ctx.destination); s.start(0);
      } catch (e) { /* ignore */ }
    },
    // theme: 'intro' (menus and the first slide) or 'main' (the story).
    play: function (theme) {
      if (!ensure()) return;
      theme = theme || 'intro';
      if (seq.playing) { seq.want = theme; return; }
      seq.playing = true; seq.step = 0; seq.theme = seq.want = theme;
      if (muted) return;
      fadeMusic(LEVEL, 1.2);
      stopScheduler(); startScheduler();
    },
    setTheme: function (theme) { seq.want = theme; },
    isPlaying: function () { return seq.playing; },
    pause: function () {
      if (!ctx || !seq.playing) return;
      fadeMusic(0, 0.15); stopScheduler();
    },
    resume: function () {
      if (!ctx || !seq.playing || muted) return;
      if (ctx.state !== 'running') ctx.resume().catch(function () {});
      fadeMusic(LEVEL, 0.35); startScheduler();
    },
    stopMusic: function (sec) {
      if (!ctx) return;
      seq.playing = false;
      fadeMusic(0, sec || 1.5);
      setTimeout(function () { if (!seq.playing) stopScheduler(); }, (sec || 1.5) * 1000 + 50);
    },
    isMuted: function () { return muted; },
    // Handy when debugging from the browser console: RewindSound.state()
    state: function () { return { context: ctx ? ctx.state : 'none', music: seq.playing, theme: seq.theme, muted: muted, iosKeepAlive: keepAlive ? !keepAlive.paused : null }; },
    setMuted: function (m) {
      muted = !!m;
      try { localStorage.setItem('rewind-sound', muted ? 'off' : 'on'); } catch (e) { /* ignore */ }
      playbackMode(!muted);
      if (!ctx) return;
      var g = eng.out.gain, t = ctx.currentTime;
      g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(muted ? 0 : 1, t + 0.15);
      if (muted) stopScheduler();
      else if (seq.playing) { fadeMusic(LEVEL, 0.4); startScheduler(); }
    },
    // Page hidden / shown again: let go of playback mode in the background, take it back on return.
    sleep: function () { playbackMode(false); },
    wake: function () {
      if (!ctx || muted) return;
      playbackMode(true);
      if (ctx.state !== 'running') ctx.resume().catch(function () {});
    },
    whoosh: function (dir) { if (ctx && !muted) eng.whoosh(now(), dir); },
    ui: function (name, arg) {
      if (!ctx || muted) return;
      if (name === 'pick') eng.pick(now(), arg);
      else if (name === 'shutter') eng.shutter(now());
      else if (name === 'blip') eng.blip(now(), arg || 2);
    },
    // A cue from a slide: [seconds, name, options]
    cue: function (c) { if (ctx && !muted) playCue(eng, c, now()); },
    // A second copy of the synth for recording a video: same music and effects,
    // captured into a MediaStream, and played out loud too unless muted.
    recorder: function () {
      if (!ensure() || !ctx.createMediaStreamDestination) return null;
      var mix = ctx.createGain(), dest = ctx.createMediaStreamDestination(), mon = ctx.createGain();
      mon.gain.value = muted ? 0 : 1;
      mix.connect(dest); mix.connect(mon); mon.connect(ctx.destination);
      var e = Engine(ctx, mix), r = { step: 0, next: 0, theme: 'intro', timer: 0, themeAt: null };
      e.music.gain.value = MUSIC_LEVEL;
      function run() {
        while (r.next < ctx.currentTime + 0.25) {
          var want = r.themeAt ? r.themeAt(r.next) : 'intro', enter = false;
          if (want !== r.theme && r.step % 4 === 0) { enter = want === 'main'; r.theme = want; }
          if (r.theme === 'main') e.stepMain(r.step, r.next, enter); else e.stepIntro(r.step, r.next);
          r.step++; r.next += STEP;
        }
      }
      return {
        stream: dest.stream,
        now: function () { return ctx.currentTime; },
        start: function (t0, themeAt) { r.next = t0; r.themeAt = themeAt; clearInterval(r.timer); r.timer = setInterval(run, 25); run(); },
        cue: function (c, t) { playCue(e, c, t); },
        whoosh: function (t, dir) { e.whoosh(t, dir || 1); },
        fadeOut: function (t, sec) {
          var g = e.music.gain;
          g.cancelScheduledValues(t); g.setValueAtTime(MUSIC_LEVEL, t); g.linearRampToValueAtTime(0.0001, t + sec);
        },
        stop: function () {
          clearInterval(r.timer);
          setTimeout(function () { try { mix.disconnect(); } catch (x) { /* already gone */ } }, 400);
        }
      };
    },
    // For tests: render intro, then main (with the drop), then effects over the music; report levels.
    renderTest: function (seconds) {
      var OAC = root.OfflineAudioContext || root.webkitOfflineAudioContext, rate = 44100;
      var oc = new OAC(2, Math.ceil(rate * seconds), rate), e = Engine(oc);
      var introEnd = 8, fxFrom = 16, t = 0.05, s = 0, entered = false;
      while (t < seconds - 0.5) {
        if (t < introEnd) e.stepIntro(s, t);
        else { e.stepMain(s, t, !entered && s % 4 === 0); entered = true; }
        s++; t += STEP;
      }
      var fx = ['whoosh', 'pop', 'count', 'reveal', 'sent', 'womp', 'bleep', 'giggle', 'strike', 'chime'];
      fx.forEach(function (n, i) {
        var at = fxFrom + i * 1.6;
        if (n === 'whoosh') e.whoosh(at, 1); else if (n === 'pop') e.pop(at, 3, true);
        else if (n === 'count') e.count(at, 1.4); else if (n === 'chime') e.chime(at, 4);
        else if (n === 'giggle') e.giggle(at, 1); else e[n](at);
      });
      return oc.startRendering().then(function (buf) {
        function stats(a, b) {
          var i0 = Math.floor(a * rate), i1 = Math.min(buf.length, Math.floor(b * rate)), pk = 0, sum = 0, n = 0;
          for (var ch = 0; ch < 2; ch++) {
            var d = buf.getChannelData(ch);
            for (var i = i0; i < i1; i++) { var v = Math.abs(d[i]); if (v > pk) pk = v; sum += d[i] * d[i]; n++; }
          }
          return { peakDb: +(20 * Math.log10(pk || 1e-9)).toFixed(1), rmsDb: +(10 * Math.log10(sum / n || 1e-12)).toFixed(1) };
        }
        return { intro: stats(1, introEnd), main: stats(introEnd + 1, fxFrom), withFx: stats(fxFrom, seconds), all: stats(0, seconds),
          fx: fx.map(function (n, i) { return [n, stats(fxFrom + i * 1.6, fxFrom + i * 1.6 + 0.6)]; }) };
      });
    }
  };

  root.RewindSound = Sound;
})(typeof self !== 'undefined' ? self : this);

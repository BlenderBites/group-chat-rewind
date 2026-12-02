/*! Group Chat Rewind — slides.js
 * Every slide is drawn on a canvas 1080 units wide, so the same code paints
 * the animated story on screen and the 1080×1920 image you save.
 * draw(c, f): f = { H, t (seconds into slide), g (clock for ambient motion),
 *               top, bot (safe insets), live (bool) }
 */
(function (root) {
  'use strict';

  var W = 1080, X0 = 84, CW = 912, X1 = X0 + CW, CX = W / 2;
  var EMO = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji"';
  var DS = 'Unbounded,' + EMO + ',system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  var TX = 'Rubik,' + EMO + ',system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
  var PI2 = Math.PI * 2;

  var PAL = {
    cobalt: { bg: '#2438F5', ink: '#FFFFFF', a: '#E2FF3D', b: '#FF9AD5', m: '#3448FF', d: '#1527C9' },
    tomato: { bg: '#FF4B33', ink: '#1E0A06', a: '#FFE6DC', b: '#2438F5', m: '#FF634E', d: '#D9361F' },
    sun: { bg: '#FFC21A', ink: '#1C1400', a: '#FF4B33', b: '#FFFFFF', m: '#FFCD47', d: '#E5A700' },
    lilac: { bg: '#B7A4FF', ink: '#170F3A', a: '#FF4B33', b: '#E2FF3D', m: '#C3B3FF', d: '#9C87F5' },
    sky: { bg: '#7FD0FF', ink: '#05213A', a: '#FF4B33', b: '#FFFFFF', m: '#95D9FF', d: '#58B6EC' },
    pink: { bg: '#FF77C2', ink: '#2B0418', a: '#FFF27A', b: '#2438F5', m: '#FF8BCB', d: '#E2539F' },
    tangerine: { bg: '#FF7A1A', ink: '#241000', a: '#FFF1DC', b: '#2438F5', m: '#FF8B36', d: '#DB6106' },
    wine: { bg: '#8C1030', ink: '#FFE9EF', a: '#FF77C2', b: '#FFC21A', m: '#9C1C3E', d: '#650921' },
    lime: { bg: '#D7FF3A', ink: '#141414', a: '#FF4B33', b: '#2438F5', m: '#E0FF62', d: '#B9E01A' },
    cream: { bg: '#FFF2DF', ink: '#171310', a: '#FF4B33', b: '#2438F5', m: '#FBE4C6', d: '#EBCB9F' },
    night: { bg: '#14113A', ink: '#F5F2FF', a: '#FFE45C', b: '#9C8CFF', m: '#211C55', d: '#0B0926' },
    dawn: { bg: '#FF9E45', ink: '#2A1200', a: '#FFF3C4', b: '#FF4B33', m: '#FFAE62', d: '#EC8526' },
    mint: { bg: '#6EF0C4', ink: '#05291F', a: '#FF4B33', b: '#2438F5', m: '#88F4D0', d: '#45D8A6' },
    teal: { bg: '#00A89B', ink: '#03221F', a: '#FFE45C', b: '#FF9AD5', m: '#12B6A9', d: '#00857A' },
    coral: { bg: '#FF8A7A', ink: '#2A0A05', a: '#FFF2DF', b: '#2438F5', m: '#FF9C8E', d: '#EA6B5A' },
    paper: { bg: '#FFFFFF', ink: '#15161A', a: '#FF4B33', b: '#2438F5', m: '#E3E9F6', d: '#C7D0E6' }
  };

  // How long each slide stays up before moving on by itself (1 = the base timings below).
  var PACE = 1.5;

  // Award names: rename anything here. Slides, the player and the summary card all use these.
  var TITLES = {
    intro: 'Intro', total: 'Total messages', busiest: 'Your most chaotic day', clock: 'The chat is loudest at',
    months: 'Timeline', names: 'Name changes', yapper: 'Biggest yapper', void: 'Talking to the void', swears: 'Potty mouth',
    comedian: 'The comedian', emoji: 'Emoji of the year', owl: 'Night owl', bird: 'Early bird',
    ice: 'The icebreaker', killer: 'The conversation killer', speed: 'Fastest thumbs',
    content: 'Content machines', fame: 'Hall of fame', duo: 'Inseparable', words: 'Word of the year',
    signature: 'Everyone’s signature word', summary: 'Summary'
  };

  // ---------- small helpers ----------
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  var NF = new Intl.NumberFormat('en-US');
  function num(n) { return NF.format(Math.round(n)); }
  function plural(n, one, many) { return num(n) + ' ' + (Math.round(n) === 1 ? one : (many || one + 's')); }
  function compact(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M';
    if (n >= 1e4) return Math.round(n / 1e3) + 'k';
    return num(n);
  }
  function two(x) { return (x < 10 ? '0' : '') + x; }
  function hourLabel(h, c12) { return c12 ? (h % 12 || 12) + (h < 12 ? 'am' : 'pm') : two(h) + ':00'; }
  function timeLabel(t, c12) {
    var d = new Date(t), h = d.getUTCHours(), m = d.getUTCMinutes();
    return c12 ? (h % 12 || 12) + ':' + two(m) + (h < 12 ? 'am' : 'pm') : two(h) + ':' + two(m);
  }
  function dateLabel(t) { var d = new Date(t); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]; }
  function dur(ms) {
    var s = ms / 1000;
    if (s < 60) return Math.max(1, Math.round(s)) + 's';
    var m = s / 60;
    if (m < 60) return (m < 10 ? Math.round(m * 10) / 10 : Math.round(m)) + ' min';
    var h = m / 60;
    return (h < 10 ? Math.round(h * 10) / 10 : Math.round(h)) + ' h';
  }
  function days(ms) { var d = Math.round(ms / 864e5); return d === 1 ? '1 day' : d + ' days'; }
  function censor(w) {
    return w.split(' ').map(function (x) {
      var a = Array.from(x);
      if (a.length <= 2) return a[0] + '*';
      return a[0] + new Array(a.length - 1).join('*') + a[a.length - 1];
    }).join(' ');
  }
  function rnd(seed) {
    return function () {
      seed = (seed * 16807) % 2147483647;
      return (seed - 1) / 2147483646;
    };
  }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function prog(t, s, d) { return clamp((t - s) / (d || 0.6), 0, 1); }
  var E = {
    out: function (p) { return 1 - Math.pow(1 - p, 3); },
    expo: function (p) { return p >= 1 ? 1 : 1 - Math.pow(2, -10 * p); },
    back: function (p) { var k = 1.7, q = p - 1; return 1 + (k + 1) * q * q * q + k * q * q; },
    io: function (p) { return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2; }
  };

  // ---------- text ----------
  function setF(c, w, size, fam) { c.font = w + ' ' + Math.round(size) + 'px ' + (fam || TX); }
  function tw(c, s) { return c.measureText(s).width; }
  function fitSize(c, s, maxW, max, min, w, fam) {
    setF(c, w, max, fam);
    var m = tw(c, s), size = m > maxW ? Math.max(min, Math.floor(max * maxW / m)) : max;
    setF(c, w, size, fam);
    return size;
  }
  function clip(c, s, maxW) {
    if (tw(c, s) <= maxW) return s;
    var ch = Array.from(s);
    while (ch.length > 1 && tw(c, ch.join('') + '…') > maxW) ch.pop();
    return ch.join('').trim() + '…';
  }
  function wrap(c, s, maxW) {
    var out = [];
    String(s).split('\n').forEach(function (p) {
      var words = p.split(/\s+/), ln = '';
      words.forEach(function (w) {
        var test = ln ? ln + ' ' + w : w;
        if (ln && tw(c, test) > maxW) { out.push(ln); ln = w; } else ln = test;
      });
      out.push(ln);
    });
    return out;
  }
  function lh(o) { return o.lh || o.size * (o.fam === DS ? 1.04 : 1.24); }
  // Draw one line whose box starts at y. Returns the box height.
  function txt(c, s, x, y, o) {
    setF(c, o.w || 500, o.size, o.fam);
    c.fillStyle = o.color; c.textAlign = o.align || 'left'; c.textBaseline = 'alphabetic';
    var a = c.globalAlpha;
    if (o.alpha != null) c.globalAlpha = a * o.alpha;
    c.fillText(s, x, y + o.size * (o.fam === DS ? 0.86 : 0.86));
    c.globalAlpha = a;
    return lh(o);
  }
  function paraH(c, s, maxW, o) { setF(c, o.w || 500, o.size, o.fam); return wrap(c, s, maxW).length * lh(o); }
  function para(c, s, x, y, maxW, o) {
    setF(c, o.w || 500, o.size, o.fam);
    var ls = wrap(c, s, maxW), h = lh(o);
    for (var i = 0; i < ls.length; i++) txt(c, ls[i], x, y + i * h, o);
    return ls.length * h;
  }

  // ---------- shapes ----------
  function rr(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
  }
  function rrTop(c, x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    c.beginPath();
    c.moveTo(x, y + h);
    c.lineTo(x, y + r);
    c.arcTo(x, y, x + r, y, r);
    c.arcTo(x + w, y, x + w, y + r, r);
    c.lineTo(x + w, y + h);
    c.closePath();
  }
  function bubblePath(c, x, y, w, h, r, tail) {
    r = Math.min(r, h / 2, w / 2);
    var t = Math.min(30, h * 0.32);
    c.beginPath();
    if (tail === 'l') {
      c.moveTo(x - t + 6, y);
      c.lineTo(x + w - r, y);
      c.arcTo(x + w, y, x + w, y + r, r);
      c.lineTo(x + w, y + h - r);
      c.arcTo(x + w, y + h, x + w - r, y + h, r);
      c.lineTo(x + r, y + h);
      c.arcTo(x, y + h, x, y + h - r, r);
      c.lineTo(x, y + t);
      c.quadraticCurveTo(x - t * 0.2, y + t * 0.3, x - t + 3, y + 5);
      c.quadraticCurveTo(x - t - 2, y + 1, x - t + 6, y);
    } else if (tail === 'r') {
      c.moveTo(x + w + t - 6, y);
      c.quadraticCurveTo(x + w + t + 2, y + 1, x + w + t - 3, y + 5);
      c.quadraticCurveTo(x + w + t * 0.2, y + t * 0.3, x + w, y + t);
      c.lineTo(x + w, y + h - r);
      c.arcTo(x + w, y + h, x + w - r, y + h, r);
      c.lineTo(x + r, y + h);
      c.arcTo(x, y + h, x, y + h - r, r);
      c.lineTo(x, y + r);
      c.arcTo(x, y, x + r, y, r);
      c.lineTo(x + w + t - 6, y);
    } else {
      rr(c, x, y, w, h, r);
      return;
    }
    c.closePath();
  }
  function bubble(c, x, y, w, h, o) {
    var r = o.r || 36;
    if (o.shadow) {
      c.save(); c.translate(o.sx || 0, o.sy == null ? 12 : o.sy);
      bubblePath(c, x, y, w, h, r, o.tail); c.fillStyle = o.shadow; c.fill();
      c.restore();
    }
    bubblePath(c, x, y, w, h, r, o.tail);
    c.fillStyle = o.fill; c.fill();
  }
  function skel(c, x, y, w, col, alpha) {
    c.save(); c.globalAlpha *= alpha == null ? 0.22 : alpha;
    rr(c, x, y, w, 18, 9); c.fillStyle = col; c.fill(); c.restore();
  }
  function ticks(c, x, y, s, col) {
    c.save(); c.strokeStyle = col; c.lineWidth = Math.max(3, s * 0.15); c.lineCap = 'round'; c.lineJoin = 'round';
    c.beginPath(); c.moveTo(x, y); c.lineTo(x + s * 0.3, y + s * 0.3); c.lineTo(x + s * 0.85, y - s * 0.35); c.stroke();
    c.beginPath(); c.moveTo(x + s * 0.52, y + s * 0.22); c.lineTo(x + s * 0.6, y + s * 0.3); c.lineTo(x + s * 1.15, y - s * 0.35); c.stroke();
    c.restore();
  }
  function dots3(c, x, y, g, col) {
    for (var i = 0; i < 3; i++) {
      var b = Math.sin(g * 7 - i * 0.9);
      c.beginPath(); c.arc(x + i * 36, y - Math.max(0, b) * 12, 11, 0, PI2);
      c.fillStyle = col; c.globalAlpha = 0.45 + 0.55 * Math.max(0, b); c.fill(); c.globalAlpha = 1;
    }
  }
  function burst(c, cx, cy, r1, r2, n, rot, col) {
    c.beginPath();
    for (var i = 0; i < n * 2; i++) {
      var a = rot + i * Math.PI / n, r = i % 2 ? r1 : r2;
      if (i) c.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); else c.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
    c.closePath(); c.fillStyle = col; c.fill();
  }

  // ---------- motion ----------
  function rise(c, t, s, fn, d, dist) {
    var p = E.out(prog(t, s, d || 0.6));
    if (p <= 0) return;
    c.save(); c.globalAlpha *= p; c.translate(0, (1 - p) * (dist == null ? 46 : dist)); fn(p); c.restore();
  }
  function pop(c, t, s, cx, cy, fn, d) {
    var p = prog(t, s, d || 0.55);
    if (p <= 0) return;
    var k = E.back(p);
    c.save(); c.globalAlpha *= Math.min(1, p * 3); c.translate(cx, cy); c.scale(k, k); c.translate(-cx, -cy); fn(p); c.restore();
  }
  function reveal(c, t, s, x, y, w, h, fn, d) {
    var p = E.out(prog(t, s, d || 0.75));
    if (p <= 0) return;
    c.save(); c.beginPath(); c.rect(x - 20, y - 20, w + 40, h + 30); c.clip(); c.translate(0, (1 - p) * (h + 30)); fn(p); c.restore();
  }
  function count(n, t, s, d) { return n * E.expo(prog(t, s, d || 1.5)); }
  function roll(c, s, x, y, size, t, start, col) {
    setF(c, 900, size, DS);
    var ch = Array.from(s), cx = x, h = size * 1.04;
    for (var i = 0; i < ch.length; i++) {
      var w = tw(c, ch[i]), p = E.out(prog(t, start + i * 0.12, 1.0));
      c.save();
      c.globalAlpha *= Math.min(1, p * 4);
      c.fillStyle = col; c.textAlign = 'left'; c.textBaseline = 'alphabetic';
      if (/\d/.test(ch[i])) {
        var target = +ch[i], spins = 10 + i * 4, pos = p * spins, base = Math.floor(pos);
        c.beginPath(); c.rect(cx - 6, y - 4, w + 12, h + 8); c.clip();
        for (var k = 0; k < 2; k++) {
          var j = base + k;
          if (j > spins) continue;
          var digit = (((target - spins + j) % 10) + 10) % 10;
          c.fillText(String(digit), cx, y + (j - pos) * h + size * 0.86);
        }
      } else {
        c.fillText(ch[i], cx, y + size * 0.86 + (1 - p) * 40);
      }
      c.restore();
      cx += w;
    }
  }

  // Lay blocks out top-to-bottom, centred in [top, bot]; shrink to fit if needed.
  function stack(c, blocks, top, bot, bias) {
    var total = 0;
    blocks.forEach(function (b, i) { if (b) total += b.h + (i < blocks.length - 1 ? (b.gap || 0) : 0); });
    var avail = bot - top, s = total > avail ? avail / total : 1;
    var y = top + Math.max(0, (avail - total * s) * (bias == null ? 0.5 : bias));
    c.save();
    if (s < 1) { c.translate(CX, y); c.scale(s, s); c.translate(-CX, -y); }
    blocks.forEach(function (b) { if (!b) return; b.draw(y); y += b.h + (b.gap || 0); });
    c.restore();
  }

  // ---------- backgrounds ----------
  function fill(c, f, col, y0, y1) { c.fillStyle = col; c.fillRect(0, y0 || 0, W, (y1 == null ? f.H : y1) - (y0 || 0)); }
  function driftBubbles(c, f, col, ink, seed, n, y0, y1) {
    var R = rnd(seed), top = y0 || 0, H = (y1 == null ? f.H : y1) - top, span = H + 360;
    c.save(); c.beginPath(); c.rect(0, top, W, H); c.clip();
    for (var i = 0; i < n; i++) {
      var w = 190 + R() * 280, h = 96 + R() * 64, x = -80 + R() * (W - w + 160), sp = 16 + R() * 26, y0r = R() * span;
      var y = top + ((y0r - f.g * sp) % span + span) % span - 180;
      bubble(c, x, y, w, h, { fill: col, tail: R() < 0.5 ? 'l' : 'r', r: 40 });
      skel(c, x + 34, y + 30, w * (0.4 + R() * 0.3), ink, 0.35);
      if (h > 128) skel(c, x + 34, y + 62, w * 0.28, ink, 0.35);
    }
    c.restore();
  }
  function rings(c, cx, cy, col, g, lw, n) {
    c.save(); c.strokeStyle = col; c.lineWidth = lw;
    for (var k = 0; k < (n || 9); k++) {
      var r = 90 + k * 130 + (g * 26) % 130;
      c.beginPath(); c.arc(cx, cy, r, 0, PI2); c.stroke();
    }
    c.restore();
  }
  function marquee(c, f, s, y, ang, band, col, ink, speed) {
    c.save(); c.translate(CX, y); c.rotate(ang);
    c.fillStyle = col; c.fillRect(-1000, -band / 2, 2000, band);
    setF(c, 900, band * 0.46, DS); c.fillStyle = ink; c.textBaseline = 'middle'; c.textAlign = 'left';
    var unit = s + '  •  ', uw = tw(c, unit), off = (f.g * speed) % uw;
    for (var x = -1000 - off; x < 1000; x += uw) c.fillText(unit, x, 4);
    c.restore();
  }
  function stars(c, f, y0, y1, col, seed) {
    var R = rnd(seed);
    for (var i = 0; i < 90; i++) {
      var x = R() * W, y = y0 + R() * (y1 - y0), r = 1.5 + R() * 3.5, ph = R() * 6;
      c.globalAlpha = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(f.g * 2 + ph));
      c.beginPath(); c.arc(x, y, r, 0, PI2); c.fillStyle = col; c.fill();
    }
    c.globalAlpha = 1;
  }
  function dotGrid(c, f, col, gap) {
    c.fillStyle = col;
    for (var y = 40; y < f.H; y += gap) for (var x = 40 + ((y / gap) % 2) * gap / 2; x < W; x += gap) {
      c.beginPath(); c.arc(x, y, 6, 0, PI2); c.fill();
    }
  }

  var grainCanvas = null;
  function grain(c, f) {
    if (typeof document === 'undefined') return;
    if (!grainCanvas) {
      grainCanvas = document.createElement('canvas'); grainCanvas.width = grainCanvas.height = 160;
      var g = grainCanvas.getContext('2d'), id = g.createImageData(160, 160), R = rnd(42);
      for (var i = 0; i < id.data.length; i += 4) {
        var v = R() < 0.5 ? 0 : 255;
        id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = Math.floor(R() * 34);
      }
      g.putImageData(id, 0, 0);
    }
    c.save(); c.globalAlpha = 0.55; c.fillStyle = c.createPattern(grainCanvas, 'repeat'); c.fillRect(0, 0, W, f.H); c.restore();
  }

  // ---------- shared pieces ----------
  var K = function (P) { return { w: 700, size: 50, fam: TX, color: P.ink }; };
  function heroBlock(c, t, s, name, P, o) {
    o = o || {};
    var maxW = o.maxW || CW, size = fitSize(c, name, maxW, o.max || 150, o.min || 64, 900, DS);
    var str = clip(c, name, maxW), h = size * 1.0;
    return { h: h, gap: o.gap == null ? 34 : o.gap, draw: function (y) {
      reveal(c, t, s, o.x || X0, y, maxW, h, function () {
        txt(c, str, o.x || X0, y, { w: 900, size: size, fam: DS, color: o.color || P.ink });
      });
    } };
  }
  function kickerBlock(c, t, s, str, P, o) {
    o = o || {};
    var st = { w: 700, size: o.size || 50, fam: TX, color: o.color || P.ink, alpha: o.alpha };
    var h = paraH(c, str, o.maxW || CW, st);
    return { h: h, gap: o.gap == null ? 22 : o.gap, draw: function (y) {
      rise(c, t, s, function () { para(c, str, o.x || X0, y, o.maxW || CW, st); });
    } };
  }
  function bigNumBlock(c, t, s, n, caption, P, o) {
    o = o || {};
    var maxW = o.maxW || CW, color = o.color || P.ink;
    var str = o.text || num(n), size = fitSize(c, str, maxW, o.size || 130, 60, 900, DS);
    var cs = { w: 700, size: o.capSize || 46, fam: TX, color: o.capColor || P.ink };
    var ch = caption ? paraH(c, caption, maxW, cs) : 0;
    return { h: size * 1.02 + (caption ? 10 + ch : 0), gap: o.gap == null ? 40 : o.gap, draw: function (y) {
      rise(c, t, s, function () {
        var v = o.text || num(count(n, t, s, 1.4));
        txt(c, v, o.x || X0, y, { w: 900, size: size, fam: DS, color: color });
      }, 0.4, 20);
      if (caption) rise(c, t, s + 0.35, function () { para(c, caption, o.x || X0, y + size * 1.02 + 10, maxW, cs); });
    } };
  }
  function textBlock(c, t, s, str, P, o) {
    o = o || {};
    var st = { w: o.w || 500, size: o.size || 42, fam: TX, color: o.color || P.ink, alpha: o.alpha, align: o.align };
    var h = paraH(c, str, o.maxW || CW, st);
    return { h: h, gap: o.gap == null ? 18 : o.gap, draw: function (y) {
      rise(c, t, s, function () { para(c, str, o.x || (o.align === 'right' ? X1 : X0), y, o.maxW || CW, st); });
    } };
  }
  function tapHint(c, f, y, col, s) {
    var p = prog(f.t, s, 0.5);
    if (p <= 0) return;
    c.save(); c.globalAlpha = p * (0.55 + 0.45 * Math.sin(f.g * 4));
    txt(c, 'Tap to start  →', CX, y, { w: 700, size: 40, fam: TX, color: col, align: 'center' });
    c.restore();
  }

  // Award tiles (content machines / hall of fame).
  function tiles(c, t, s0, list, colors, ink, y, gridH) {
    var n = list.length, gap = 24, cols = n >= 3 ? 2 : 1;
    var rows = Math.ceil(n / cols), th = (gridH - gap * (rows - 1)) / rows;
    list.forEach(function (it, i) {
      var r = Math.floor(i / cols), col = i % cols;
      var full = cols === 2 && n === 3 && i === 2;
      var w = full || cols === 1 ? CW : (CW - gap) / 2, x = X0 + (full ? 0 : col * ((CW - gap) / 2 + gap)), yy = y + r * (th + gap);
      pop(c, t, s0 + i * 0.22, x + w / 2, yy + th / 2, function () {
        c.fillStyle = 'rgba(0,0,0,0.16)'; rr(c, x + 8, yy + 12, w, th, 40); c.fill();
        c.fillStyle = colors[i % colors.length]; rr(c, x, yy, w, th, 40); c.fill();
        var pad = 36, inner = w - pad * 2, top = r0(yy + pad);
        txt(c, it.title, x + pad, top, { w: 700, size: 36, fam: TX, color: ink });
        var winner = it.r[0], nm = winner.m.short;
        var ns = fitSize(c, nm, inner, 64, 30, 900, DS); var shown = clip(c, nm, inner);
        txt(c, shown, x + pad, yy + th / 2 - ns * 0.62, { w: 900, size: ns, fam: DS, color: ink });
        var val = it.decimals ? (Math.round(winner.n * 10) / 10).toFixed(1) : num(winner.n);
        var vs = fitSize(c, val, inner, 56, 30, 900, DS);
        txt(c, val, x + pad, yy + th - pad - 44 - vs, { w: 900, size: vs, fam: DS, color: ink });
        setF(c, 500, 32, TX);
        txt(c, clip(c, it.unit, inner), x + pad, yy + th - pad - 40, { w: 500, size: 32, fam: TX, color: ink, alpha: 0.78 });
      });
    });
    function r0(v) { return Math.round(v); }
  }

  // ---------- the slides ----------
  function build(S) {
    var list = [], c12 = S.clock12;
    function add(id, title, pal, dur, draw, foot) { list.push({ id: id, title: title, pal: PAL[pal], dur: dur * PACE, draw: draw, foot: foot || PAL[pal].ink }); }
    var people = S.people.length;

    // 1. Intro
    add('intro', TITLES.intro, 'cobalt', 5.5, function (c, f) {
      var P = PAL.cobalt, t = f.t, top = f.top, bot = f.H - f.bot;
      fill(c, f, P.bg); driftBubbles(c, f, P.m, P.d, 11, 13);
      var gname = S.group, gs = fitSize(c, gname, 720, 58, 34, 700, TX);
      gname = clip(c, gname, 720);
      var gw = tw(c, gname), bw = gw + 104, bh = gs + 76;
      var rs = fitSize(c, 'REWIND', CW, 236, 90, 900, DS);
      var ys = fitSize(c, S.label, CW, S.label.length <= 4 ? 320 : 190, 90, 900, DS);
      stack(c, [
        { h: bh, gap: 30, draw: function (y) {
          pop(c, t, 0.15, X0 + 20 + bw / 2, y + bh / 2, function () {
            bubble(c, X0 + 26, y, bw, bh, { fill: P.ink, tail: 'l', shadow: P.d });
            txt(c, gname, X0 + 26 + 52, y + (bh - gs) / 2 - gs * 0.06, { w: 700, size: gs, fam: TX, color: P.bg });
          });
        } },
        { h: 50, gap: 90, draw: function (y) {
          rise(c, t, 0.5, function () {
            txt(c, plural(people, 'person', 'people') + '  ·  ' + plural(S.total, 'message'), X0 + 26, y, { w: 500, size: 40, fam: TX, color: P.ink, alpha: 0.88 });
          });
        } },
        { h: rs * 0.94, gap: 18, draw: function (y) {
          reveal(c, t, 0.7, X0, y, CW, rs, function () { txt(c, 'REWIND', X0 - 4, y, { w: 900, size: rs, fam: DS, color: P.ink }); });
        } },
        { h: ys * 1.0, gap: 0, draw: function (y) {
          if (/^\d+$/.test(S.label)) roll(c, S.label, X0 - 6, y, ys, t, 1.0, P.a);
          else reveal(c, t, 1.0, X0, y, CW, ys, function () { txt(c, S.label, X0, y, { w: 900, size: ys, fam: DS, color: P.a }); });
        } }
      ], top, bot - (f.live ? 90 : 0), 0.46);
      if (f.live) tapHint(c, f, bot - 60, P.ink, 2.4);
    });

    // 2. Total messages
    add('total', TITLES.total, 'tomato', 7, function (c, f) {
      var P = PAL.tomato, t = f.t, top = f.top, bot = f.H - f.bot;
      fill(c, f, P.bg); rings(c, CX, f.H * 0.5, P.m, f.g, 30, 11);
      var lead = (S.year === 'all' ? 'Since it started, ' : 'In ' + S.label + ', ') + S.group + ' sent';
      var numStr = num(S.total), ns = fitSize(c, numStr, CW - 150, 230, 90, 900, DS);
      var bh = ns + 210, every = S.minutesPer;
      var pace = every >= 120 ? 'one message every ' + Math.round(every / 60) + ' hours'
        : every >= 1 ? 'one message every ' + Math.round(every) + ' minute' + (Math.round(every) === 1 ? '' : 's')
          : Math.round(1 / every) + ' messages every minute';
      var statsRow = [[compact(S.perDay), 'a day'], [compact(S.wordTotal), 'words'], [num(S.activeDays), 'active days']];
      stack(c, [
        kickerBlock(c, t, 0.15, lead, P, { size: 52, gap: 46 }),
        { h: bh, gap: 56, draw: function (y) {
          pop(c, t, 0.45, CX, y + bh / 2, function () {
            bubble(c, X0, y, CW - 24, bh, { fill: P.a, tail: 'r', shadow: P.d, r: 48 });
            txt(c, num(count(S.total, t, 0.6, 1.6)), X0 + 60, y + 52, { w: 900, size: ns, fam: DS, color: P.ink });
            txt(c, 'messages', X0 + 64, y + 52 + ns * 1.02, { w: 700, size: 60, fam: TX, color: P.ink });
            setF(c, 500, 30, TX);
            var stamp = timeLabel(S.lastT, c12);
            txt(c, stamp, X0 + CW - 24 - 112, y + bh - 64, { w: 500, size: 30, fam: TX, color: P.ink, alpha: 0.6, align: 'right' });
            ticks(c, X0 + CW - 24 - 96, y + bh - 46, 34, P.b);
          });
        } },
        { h: 160, gap: 48, draw: function (y) {
          statsRow.forEach(function (sr, i) {
            rise(c, t, 1.6 + i * 0.15, function () {
              var x = X0 + i * (CW / 3);
              var vs = fitSize(c, sr[0], CW / 3 - 24, 84, 40, 900, DS);
              txt(c, sr[0], x, y, { w: 900, size: vs, fam: DS, color: P.ink });
              txt(c, sr[1], x, y + 100, { w: 500, size: 38, fam: TX, color: P.ink, alpha: 0.85 });
            });
          });
        } },
        textBlock(c, t, 2.2, 'That’s ' + pace + '.', P, { w: 700, size: 46, gap: 0 })
      ], top, bot);
    });

    // 3. Busiest day
    add('busiest', 'Busiest day', 'sun', 7.5, function (c, f) {
      var P = PAL.sun, t = f.t, top = f.top, bot = f.H - f.bot, b = S.busiest, d = new Date(b.t);
      fill(c, f, P.bg); dotGrid(c, f, P.m, 64);
      var cw = 520, ch = 560;
      var cap = b.top ? b.top.m.short + ' sent ' + num(b.top.n) + ' of them.' : '';
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.busiest, P, { gap: 40 }),
        { h: ch + 70, gap: 40, draw: function (y) {
          var p = prog(t, 0.35, 0.85);
          if (p <= 0) return;
          var e = E.back(p), cy = y + ch / 2 + 30;
          c.save(); c.translate(CX, cy - (1 - E.out(p)) * 420); c.rotate((-4 - (1 - e) * 16) * Math.PI / 180);
          c.save(); c.rotate(10 * Math.PI / 180); c.fillStyle = P.d; rr(c, -cw / 2, -ch / 2, cw, ch, 36); c.fill(); c.restore();
          c.save(); c.rotate(-8 * Math.PI / 180); c.fillStyle = P.a; rr(c, -cw / 2, -ch / 2, cw, ch, 36); c.fill(); c.restore();
          c.fillStyle = 'rgba(0,0,0,0.16)'; rr(c, -cw / 2 + 12, -ch / 2 + 16, cw, ch, 36); c.fill();
          c.fillStyle = '#FFFFFF'; rr(c, -cw / 2, -ch / 2, cw, ch, 36); c.fill();
          c.save(); rr(c, -cw / 2, -ch / 2, cw, ch, 36); c.clip(); c.fillStyle = P.ink; c.fillRect(-cw / 2, -ch / 2, cw, 132); c.restore();
          var mname = MONTHS[d.getUTCMonth()].toUpperCase(), ms = fitSize(c, mname, cw - 80, 60, 30, 900, DS);
          txt(c, mname, 0, -ch / 2 + (132 - ms) / 2 - 4, { w: 900, size: ms, fam: DS, color: P.bg, align: 'center' });
          var ds = fitSize(c, String(d.getUTCDate()), cw - 80, 270, 120, 900, DS);
          txt(c, String(d.getUTCDate()), 0, -ch / 2 + 168, { w: 900, size: ds, fam: DS, color: P.ink, align: 'center' });
          txt(c, DAYS[(d.getUTCDay() + 6) % 7], 0, ch / 2 - 104, { w: 700, size: 44, fam: TX, color: P.ink, alpha: 0.7, align: 'center' });
          c.restore();
        } },
        bigNumBlock(c, t, 1.0, b.n, 'messages in one day', P, { size: 120, gap: cap ? 14 : 56 }),
        cap ? textBlock(c, t, 1.5, cap, P, { size: 42, gap: 56 }) : null,
        { h: 150, gap: 0, draw: function (y) {
          [['Longest streak', days(S.streak.len * 864e5)], ['Longest silence', days(S.silence.ms)]].forEach(function (it, i) {
            rise(c, t, 1.9 + i * 0.15, function () {
              var x = X0 + i * (CW / 2);
              c.fillStyle = P.ink; c.fillRect(x, y, CW / 2 - 30, 4);
              txt(c, it[0], x, y + 22, { w: 500, size: 36, fam: TX, color: P.ink, alpha: 0.8 });
              txt(c, it[1], x, y + 76, { w: 900, size: 60, fam: DS, color: P.ink });
            });
          });
        } }
      ], top, bot);
    });

    // 4. Clock
    add('clock', 'Peak hour', 'lilac', 7.5, function (c, f) {
      var P = PAL.lilac, t = f.t, top = f.top, bot = f.H - f.bot;
      fill(c, f, P.bg);
      var R0 = 150, L = 215, max = Math.max.apply(null, S.hours), peak = S.peakHour;
      var wmax = Math.max.apply(null, S.weekdays);
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.clock, P, { gap: 30 }),
        { h: 2 * (R0 + L + 70), gap: 40, draw: function (y) {
          var cx = CX, cy = y + R0 + L + 70;
          c.save(); c.globalAlpha = prog(t, 0.3, 0.4) * 0.18; c.strokeStyle = P.ink; c.lineWidth = 4;
          c.beginPath(); c.arc(cx, cy, R0 - 22, 0, PI2); c.stroke(); c.restore();
          c.lineCap = 'round';
          for (var h = 0; h < 24; h++) {
            var a = -Math.PI / 2 + h * Math.PI / 12, p = E.out(prog(t, 0.4 + h * 0.045, 0.7));
            if (p <= 0) continue;
            var len = 4 + (L - 4) * (S.hours[h] / max) * p;
            c.beginPath();
            c.moveTo(cx + Math.cos(a) * R0, cy + Math.sin(a) * R0);
            c.lineTo(cx + Math.cos(a) * (R0 + len), cy + Math.sin(a) * (R0 + len));
            c.lineWidth = 30; c.strokeStyle = h === peak ? P.a : P.ink; c.stroke();
          }
          [0, 6, 12, 18].forEach(function (h) {
            var a = -Math.PI / 2 + h * Math.PI / 12, r = R0 + L + 50;
            c.save(); c.globalAlpha = 0.7 * prog(t, 0.5, 0.5); c.textBaseline = 'middle'; c.textAlign = 'center';
            setF(c, 700, 32, TX); c.fillStyle = P.ink;
            c.fillText(hourLabel(h, c12), cx + Math.cos(a) * r, cy + Math.sin(a) * r);
            c.restore();
          });
          pop(c, t, 1.4, cx, cy, function () {
            var lab = hourLabel(peak, c12), s = fitSize(c, lab, 2 * R0 - 50, 84, 40, 900, DS);
            txt(c, lab, cx, cy - s * 0.72, { w: 900, size: s, fam: DS, color: P.ink, align: 'center' });
            txt(c, 'peak hour', cx, cy + s * 0.32, { w: 500, size: 32, fam: TX, color: P.ink, alpha: 0.8, align: 'center' });
          });
        } },
        textBlock(c, t, 2.0, 'Busiest day of the week: ' + DAYS[S.peakDay], P, { w: 700, size: 44, gap: 26 }),
        { h: 240, gap: 0, draw: function (y) {
          var colW = CW / 7, bw = 76, mh = 170;
          for (var i = 0; i < 7; i++) {
            var p = E.out(prog(t, 2.2 + i * 0.07, 0.6)), hh = Math.max(8, mh * S.weekdays[i] / wmax * p);
            var x = X0 + i * colW + (colW - bw) / 2;
            c.fillStyle = i === S.peakDay ? P.a : P.ink; c.globalAlpha = p > 0 ? 1 : 0;
            rrTop(c, x, y + mh - hh, bw, hh, 16); c.fill(); c.globalAlpha = 1;
            txt(c, DAYS[i][0], x + bw / 2, y + mh + 16, { w: 700, size: 36, fam: TX, color: P.ink, align: 'center', alpha: 0.85 });
          }
        } }
      ], top, bot);
    });

    // 5. Timeline
    var series = S.series;
    if (series.filter(function (x) { return x.live; }).length >= 3) add('months', TITLES.months, 'sky', 7, function (c, f) {
      var P = PAL.sky, t = f.t, top = f.top, bot = f.H - f.bot, pk = S.peak, q = S.quiet;
      fill(c, f, P.bg);
      var monthMode = S.seriesMode === 'month';
      var title = monthMode ? MONTHS[pk.mo] + ' was peak chaos' : pk.y + ' was your loudest year';
      var sub = monthMode ? num(pk.n) + ' messages that month. Quietest: ' + MONTHS[q.mo] + '.' : num(pk.n) + ' messages that year.';
      var ts = { w: 900, size: 92, fam: DS, color: P.ink };
      var th = paraH(c, title, CW, ts);
      stack(c, [
        { h: th, gap: 30, draw: function (y) { rise(c, t, 0.15, function () { para(c, title, X0, y, CW, ts); }); } },
        textBlock(c, t, 0.45, sub, P, { size: 44, gap: 70 }),
        { h: 760, gap: 0, draw: function (y) {
          var N = series.length, gap = N > 14 ? 8 : 16, bw = (CW - gap * (N - 1)) / N, mh = 600, base = y + 680;
          series.forEach(function (s, i) {
            var x = X0 + i * (bw + gap), p = E.out(prog(t, 0.6 + i * 0.06, 0.7));
            if (s.live && s.n) {
              var hh = Math.max(10, mh * s.n / pk.n * p);
              c.fillStyle = s === pk ? P.a : P.ink; rrTop(c, x, base - hh, bw, hh, Math.min(18, bw / 2)); c.fill();
            } else {
              c.save(); c.globalAlpha = 0.35; c.fillStyle = P.ink; c.fillRect(x, base - 4, bw, 4); c.restore();
            }
            var lab = monthMode ? MONTHS[s.mo][0] : '’' + String(s.y).slice(2);
            txt(c, lab, x + bw / 2, base + 18, { w: 700, size: N > 14 ? 26 : 34, fam: TX, color: P.ink, align: 'center', alpha: s.live ? 0.85 : 0.35 });
          });
          var pi = series.indexOf(pk), px = X0 + pi * (bw + gap) + bw / 2;
          rise(c, t, 1.6, function () {
            var lab = num(pk.n);
            setF(c, 700, 40, TX);
            var lw = tw(c, lab), lx = clamp(px, X0 + lw / 2, X1 - lw / 2);
            txt(c, lab, lx, base - mh - 64, { w: 700, size: 40, fam: TX, color: P.ink, align: 'center' });
          });
        } }
      ], top, bot);
    });

    // 5b. Group name changes
    var nm = S.names;
    if (nm) add('names', TITLES.names, 'paper', 8, function (c, f) {
      var P = PAL.paper, t = f.t, top = f.top, bot = f.H - f.bot;
      fill(c, f, P.bg);
      c.fillStyle = P.a; c.globalAlpha = 0.35; c.fillRect(56, 0, 4, f.H); c.globalAlpha = 1;
      var shown = nm.items.slice(-6), hidden = nm.items.length - shown.length, rowH = 134, nameX = X0 + 196, nameW = X1 - nameX;
      var title = nm.changes === 1 ? 'Renamed\nonce' : nm.items.length + ' names\n' + (S.year === 'all' ? 'and counting' : 'in one year');
      var ts = { w: 900, size: 92, fam: DS, color: P.ink };
      var multiYear = S.year === 'all';
      function when(it) {
        if (it.start) return multiYear ? 'Before' : '1 Jan';
        var d = new Date(it.t);
        return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()].slice(0, 3) + (multiYear ? ' \u2019' + String(d.getUTCFullYear()).slice(2) : '');
      }
      var you = function (b) { return b === 'You' ? 'you' : b; };
      var foot = nm.top && nm.top.n >= 2 ? 'Most renames: ' + you(nm.top.by) + ' (' + nm.top.n + ')' : '';
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.names, P, { gap: 12 }),
        { h: paraH(c, title, CW, ts), gap: hidden ? 26 : 56, draw: function (y) { rise(c, t, 0.3, function () { para(c, title, X0, y, CW, ts); }); } },
        hidden ? textBlock(c, t, 0.5, '+ ' + plural(hidden, 'earlier name'), P, { size: 36, alpha: 0.7, gap: 30 }) : null,
        { h: shown.length * rowH - 24, gap: foot ? 50 : 0, draw: function (y) {
          shown.forEach(function (it, i) {
            var yy = y + i * rowH, s0 = 0.7 + i * 0.45, last = i === shown.length - 1;
            c.save(); c.globalAlpha = prog(t, s0, 0.3); c.fillStyle = P.m; c.fillRect(0, yy + rowH - 22, W, 3); c.restore();
            rise(c, t, s0, function () {
              txt(c, when(it), X0, yy + 10, { w: 700, size: 32, fam: TX, color: P.ink, alpha: 0.6 });
              var ns = fitSize(c, it.name, nameW - (last ? 70 : 0), last ? 54 : 50, 24, 700, DS);
              var str = clip(c, it.name, nameW - (last ? 70 : 0)), w = tw(c, str);
              if (last) {
                bubble(c, nameX, yy - 12, w + 64, ns + 34, { fill: P.b, tail: 'l', r: 26, shadow: P.d, sy: 7 });
                txt(c, str, nameX + 32, yy + 4, { w: 700, size: ns, fam: DS, color: '#FFFFFF' });
              } else {
                txt(c, str, nameX, yy, { w: 700, size: ns, fam: DS, color: P.ink });
                var sp = E.out(prog(t, s0 + 0.4, 0.3));
                if (sp > 0) {
                  c.save(); c.strokeStyle = P.a; c.lineWidth = 8; c.lineCap = 'round';
                  c.beginPath(); c.moveTo(nameX - 8, yy + ns * 0.52); c.lineTo(nameX - 8 + (w + 16) * sp, yy + ns * 0.48); c.stroke(); c.restore();
                }
              }
              var by = it.created ? 'created by ' + you(it.by) : it.by ? 'by ' + you(it.by) : (multiYear ? 'the first name we know' : 'the name on 1 January');
              setF(c, 500, 30, TX);
              txt(c, clip(c, by, nameW), nameX + (last ? 32 : 0), yy + ns + (last ? 32 : 14), { w: 500, size: 30, fam: TX, color: P.ink, alpha: 0.65 });
            }, 0.45, 24);
          });
        } },
        foot ? textBlock(c, t, 0.7 + shown.length * 0.45, foot, P, { w: 700, size: 42, gap: 0 }) : null
      ], top, bot);
    });

    // 6. Biggest yapper
    var yap = S.yappers;
    add('yapper', TITLES.yapper, 'pink', 8, function (c, f) {
      var P = PAL.pink, t = f.t, top = f.top, bot = f.H - f.bot, w = yap[0];
      fill(c, f, P.bg);
      var rows = yap.slice(0, 5), rest = yap.length - rows.length;
      var pct = Math.round(w.n / S.total * 100);
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.yapper, P, { gap: 24 }),
        heroBlock(c, t, 0.35, w.m.short, P, { gap: 26 }),
        textBlock(c, t, 0.8, pct + '% of every message in the chat', P, { w: 700, size: 46, gap: 64 }),
        { h: rows.length * 126 - 20, gap: rest > 0 ? 28 : 0, draw: function (y) {
          rows.forEach(function (r, i) {
            var yy = y + i * 126;
            rise(c, t, 1.2 + i * 0.16, function () {
              var x0 = X0 + 84, bwMax = CW - 84;
              txt(c, String(i + 1), X0, yy - 4, { w: 900, size: 52, fam: DS, color: P.ink });
              setF(c, 700, 42, TX);
              txt(c, clip(c, r.m.short, bwMax - 220), x0, yy - 6, { w: 700, size: 42, fam: TX, color: P.ink });
              txt(c, num(r.n), X1, yy - 6, { w: 700, size: 42, fam: TX, color: P.ink, align: 'right' });
              c.fillStyle = P.d; rr(c, x0, yy + 56, bwMax, 32, 16); c.fill();
              var p = E.out(prog(t, 1.35 + i * 0.16, 0.9));
              c.fillStyle = i === 0 ? P.a : P.ink; rr(c, x0, yy + 56, Math.max(32, bwMax * r.n / w.n * p), 32, 16); c.fill();
            });
          });
        } },
        rest > 0 ? textBlock(c, t, 2.2, '+ ' + plural(rest, 'other'), P, { size: 38, alpha: 0.85, gap: 0 }) : null,
        { h: 150, gap: 0, draw: function (y) { rise(c, t, 2.0, function () { marquee(c, f, 'YAP YAP YAP', y + 90, -0.05, 116, P.m, P.d, 60); }); } }
      ], top, bot);
    });

    // 7. Talking to the void
    var vd = S.voids;
    if (vd.length) add('void', TITLES.void, 'tangerine', 8.5, function (c, f) {
      var P = PAL.tangerine, t = f.t, top = f.top, bot = f.H - f.bot, w = vd[0];
      fill(c, f, P.bg);
      var mono = S.monologue, ru = vd.slice(1, 3);
      var bub = [[560, '21:04'], [420, '21:19'], [640, '21:47'], [380, '22:30']];
      if (c12) bub = [[560, '9:04pm'], [420, '9:19pm'], [640, '9:47pm'], [380, '10:30pm']];
      var after = 'Longest monologue: ' + plural(mono.n, 'message') + ' in a row' + (mono.m === w.m ? '.' : ', by ' + mono.m.short + '.');
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.void, P, { gap: 24 }),
        heroBlock(c, t, 0.35, w.m.short, P, { gap: 34 }),
        bigNumBlock(c, t, 0.9, w.n, 'times they texted again after nobody replied', P, { size: 120, gap: 60 }),
        { h: 4 * 96 + 3 * 22 + 70, gap: 50, draw: function (y) {
          bub.forEach(function (b, i) {
            var bw = b[0], x = X1 - bw - 26, yy = y + i * 118;
            pop(c, t, 1.5 + i * 0.42, x + bw, yy + 48, function () {
              bubble(c, x, yy, bw, 96, { fill: P.a, tail: i === 0 ? 'r' : null, shadow: P.d, sy: 8, r: 32 });
              skel(c, x + 34, yy + 26, bw * 0.55, P.ink, 0.2);
              if (bw > 500) skel(c, x + 34, yy + 56, bw * 0.3, P.ink, 0.2);
              txt(c, b[1], x + bw - 96, yy + 52, { w: 500, size: 26, fam: TX, color: P.ink, alpha: 0.55, align: 'right' });
              ticks(c, x + bw - 80, yy + 68, 30, P.b);
            });
          });
          rise(c, t, 3.3, function () {
            txt(c, 'Read by everyone. Answered by no one.', X1, y + 4 * 118 + 6, { w: 700, size: 34, fam: TX, color: P.ink, align: 'right', alpha: 0.85 });
          });
        } },
        textBlock(c, t, 3.6, after, P, { size: 40, gap: 10 }),
        ru.length ? textBlock(c, t, 3.8, 'Runners-up: ' + ru.map(function (r) { return r.m.short + ' (' + num(r.n) + ')'; }).join(', '), P, { size: 36, alpha: 0.8, gap: 0 }) : null
      ], top, bot);
    });

    // 8. Potty mouth
    var sw = S.swears;
    add('swears', TITLES.swears, 'wine', 7.5, function (c, f) {
      var P = PAL.wine, t = f.t, top = f.top, bot = f.H - f.bot;
      fill(c, f, P.bg);
      var clean = !sw.length, w = sw[0];
      var gl = '#@$%&!', bw = 640, bh = 250;
      var per = S.swearTotal ? Math.max(1, Math.round(S.total / S.swearTotal)) : 0;
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.swears, P, { gap: 40 }),
        { h: bh + 20, gap: 50, draw: function (y) {
          pop(c, t, 0.35, X0 + bw / 2, y + bh / 2, function () {
            bubble(c, X0 + 26, y, bw, bh, { fill: P.b, tail: 'l', shadow: P.d, r: 48 });
            var s = fitSize(c, gl, bw - 120, 150, 60, 900, DS), x = X0 + 26 + 60;
            var chars = Array.from(clean ? '♡♡♡' : gl);
            if (clean) { s = 130; setF(c, 900, s, DS); }
            chars.forEach(function (ch, i) {
              var cw2 = tw(c, ch), a = clean ? 0 : Math.sin(f.g * 6 + i * 1.7) * 0.12;
              c.save(); c.translate(x + cw2 / 2, y + bh / 2); c.rotate(a);
              c.fillStyle = '#3A0614'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(ch, 0, 6);
              c.restore(); x += cw2;
            });
          });
        } },
        clean ? heroBlock(c, t, 0.6, 'Squeaky clean', P, { gap: 30, max: 110 }) : heroBlock(c, t, 0.6, w.m.short, P, { gap: 34 }),
        clean ? textBlock(c, t, 1.0, 'Zero swear words found. Suspiciously wholesome.', P, { w: 700, size: 46, gap: 0 })
          : bigNumBlock(c, t, 1.0, w.n, 'swear words. Favourite: “' + censor(w.fav || '') + '”', P, { size: 120, gap: 56 }),
        clean ? null : textBlock(c, t, 1.9, 'The whole chat swore ' + plural(S.swearTotal, 'time') + ': about one in every ' + num(per) + ' messages.', P, { size: 40, gap: 0 })
      ], top, bot);
    });

    // 9. The comedian
    var com = S.comedians;
    if (com.length) add('comedian', TITLES.comedian, 'lime', 8, function (c, f) {
      var P = PAL.lime, t = f.t, top = f.top, bot = f.H - f.bot, w = com[0], lf = S.laughers[0];
      fill(c, f, P.bg);
      var laughs = [['AHAHAHAH', DS, 900, 56], ['😭😭😭', TX, 700, 58], ['ahahah no', TX, 700, 52]];
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.comedian, P, { gap: 24 }),
        heroBlock(c, t, 0.35, w.m.short, P, { gap: 34 }),
        bigNumBlock(c, t, 0.9, w.n, 'times they made the chat laugh', P, { size: 120, gap: 64 }),
        { h: 150 + 3 * 112, gap: 50, draw: function (y) {
          pop(c, t, 1.5, X0 + 300, y + 60, function () {
            bubble(c, X0 + 26, y, 600, 124, { fill: P.ink, tail: 'l', r: 34 });
            skel(c, X0 + 26 + 36, y + 34, 380, P.bg, 0.5);
            skel(c, X0 + 26 + 36, y + 70, 240, P.bg, 0.5);
          });
          laughs.forEach(function (l, i) {
            var yy = y + 154 + i * 112;
            setF(c, l[2], l[3], l[1]);
            var bw = tw(c, l[0]) + 80, x = X1 - bw - 26;
            pop(c, t, 2.0 + i * 0.35, x + bw / 2, yy + 46, function () {
              var wob = Math.sin(f.g * 9 + i) * 0.03;
              c.save(); c.translate(x + bw / 2, yy + 46); c.rotate(wob); c.translate(-(x + bw / 2), -(yy + 46));
              bubble(c, x, yy, bw, 92, { fill: '#FFFFFF', tail: i === 0 ? 'r' : null, r: 30, shadow: P.d, sy: 8 });
              txt(c, l[0], x + 40, yy + (92 - l[3]) / 2 - 2, { w: l[2], size: l[3], fam: l[1], color: P.ink });
              c.restore();
            });
          });
        } },
        lf ? textBlock(c, t, 3.2, 'Laughed the most: ' + lf.m.short + ' (' + plural(lf.n, 'laugh') + ')', P, { w: 700, size: 42, gap: 0 }) : null
      ], top, bot);
    });

    // 10. Emoji
    var em = S.emojis;
    if (em.length) add('emoji', TITLES.emoji, 'cream', 7, function (c, f) {
      var P = PAL.cream, t = f.t, top = f.top, bot = f.H - f.bot, fan = S.emojiFans[0];
      fill(c, f, P.bg);
      var rest = em.slice(1, 5);
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.emoji, P, { gap: 30 }),
        { h: 520, gap: 30, draw: function (y) {
          var cy = y + 260;
          pop(c, t, 0.3, CX, cy, function () {
            burst(c, CX, cy, 205, 255, 14, f.g * 0.25, P.a);
            c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; setF(c, 400, 230, TX);
            c.fillText(em[0].e, CX, cy + 10); c.restore();
          });
        } },
        bigNumBlock(c, t, 0.8, em[0].n, 'times this year', P, { size: 110, gap: 60, x: X0 }),
        rest.length ? { h: 210, gap: 40, draw: function (y) {
          var colW = CW / 4;
          rest.forEach(function (e, i) {
            pop(c, t, 1.5 + i * 0.15, X0 + colW * i + colW / 2, y + 60, function () {
              var x = X0 + colW * i + colW / 2;
              c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; setF(c, 400, 104, TX); c.fillText(e.e, x, y + 60); c.restore();
              txt(c, num(e.n), x, y + 134, { w: 700, size: 36, fam: TX, color: P.ink, align: 'center', alpha: 0.85 });
            });
          });
        } } : null,
        fan ? textBlock(c, t, 2.2, 'Emoji addict: ' + fan.m.short + ' (' + plural(fan.n, 'emoji') + ')', P, { w: 700, size: 42, gap: 0 }) : null
      ], top, bot);
    });

    // 11. Night owl / early bird
    var owl = S.owls[0], bird = S.birds[0];
    if (owl || bird) add('night', TITLES.owl + ' & ' + TITLES.bird.toLowerCase(), 'night', 8, function (c, f) {
      var N = PAL.night, D = PAL.dawn, t = f.t, top = f.top, bot = f.H - f.bot;
      var split = Math.round(top + (bot - top) * (bird && owl ? 0.57 : 1));
      if (!owl) split = top - 40;
      fill(c, f, N.bg, 0, split); fill(c, f, D.bg, split, f.H);
      stars(c, f, 0, split, N.ink, 7);
      if (owl) {
        var mx = X1 - 110, my = top + 130;
        c.fillStyle = N.a; c.beginPath(); c.arc(mx, my, 84, 0, PI2); c.fill();
        c.fillStyle = N.bg; c.beginPath(); c.arc(mx + 38, my - 26, 74, 0, PI2); c.fill();
        var latest = S.latestNight;
        stack(c, [
          kickerBlock(c, t, 0.15, TITLES.owl, N, { color: N.a, gap: 20, maxW: CW - 240 }),
          heroBlock(c, t, 0.35, owl.m.short, N, { gap: 28, max: 130 }),
          bigNumBlock(c, t, 0.8, owl.n, 'messages between midnight and 5am', N, { size: 100, gap: 26 }),
          latest ? textBlock(c, t, 1.4, 'Latest one: ' + timeLabel(latest.t, c12) + ' on ' + dateLabel(latest.t) + ', by ' + latest.m.short, N, { size: 36, alpha: 0.8, gap: 0 }) : null
        ], top + 10, split - 40);
      }
      if (bird) {
        var sx = X1 - 120, sy = split + (bot - split) / 2;
        c.save(); c.translate(sx, sy); c.rotate(f.g * 0.3);
        for (var i = 0; i < 12; i++) { c.rotate(PI2 / 12); c.fillStyle = D.a; rr(c, 120, -10, 70, 20, 10); c.fill(); }
        c.restore();
        c.fillStyle = D.a; c.beginPath(); c.arc(sx, sy, 96, 0, PI2); c.fill();
        stack(c, [
          kickerBlock(c, t, owl ? 1.6 : 0.15, TITLES.bird, D, { gap: 16, maxW: CW - 300 }),
          heroBlock(c, t, owl ? 1.8 : 0.35, bird.m.short, D, { gap: 22, max: 110, maxW: CW - 290 }),
          textBlock(c, t, owl ? 2.2 : 0.8, plural(bird.n, 'message') + ' between 5 and 9am', D, { w: 700, size: 42, gap: 0, maxW: CW - 290 })
        ], split + 40, bot);
      }
    }, (bird ? PAL.dawn.ink : PAL.night.ink));

    // 12. Icebreaker / conversation killer
    var ice = S.starters[0], kill = S.killers[0];
    if (ice && kill) add('startkill', TITLES.ice.replace(/^The /, '') + ' & ' + TITLES.killer.replace(/^The /, ''), 'mint', 8, function (c, f) {
      var A = PAL.mint, B = PAL.tomato, t = f.t, top = f.top, bot = f.H - f.bot;
      var split = Math.round(top + (bot - top) * 0.5);
      fill(c, f, A.bg, 0, split); fill(c, f, B.bg, split, f.H);
      pop(c, t, 0.5, X1 - 120, top + 100, function () {
        bubble(c, X1 - 230, top + 50, 210, 100, { fill: '#FFFFFF', tail: 'r', r: 34, shadow: A.d, sy: 8 });
        dots3(c, X1 - 230 + 70, top + 102, f.g, A.ink);
      });
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.ice, A, { gap: 18, maxW: CW - 280 }),
        heroBlock(c, t, 0.35, ice.m.short, A, { gap: 24, max: 130 }),
        textBlock(c, t, 0.8, 'brought the chat back to life ' + plural(ice.n, 'time') + ' after 3+ hours of silence', A, { w: 700, size: 44, gap: 0 })
      ], top + 30, split - 30);
      var same = ice.m === kill.m;
      stack(c, [
        kickerBlock(c, t, 1.5, TITLES.killer, B, { gap: 18 }),
        heroBlock(c, t, 1.7, kill.m.short, B, { gap: 24, max: 130 }),
        textBlock(c, t, 2.1, 'sent the last message before 3+ hours of silence ' + plural(kill.n, 'time') + (same ? '. Starts it, ends it.' : ''), B, { w: 700, size: 44, gap: 0 })
      ], split + 30, bot - 150);
      var p = E.io(prog(t, 2.3, 1.6));
      if (p > 0) {
        var y = bot - 70;
        c.save(); c.beginPath(); c.rect(0, y - 90, X0 + CW * p, 180); c.clip();
        c.strokeStyle = B.ink; c.lineWidth = 8; c.lineJoin = 'round'; c.lineCap = 'round';
        c.beginPath(); c.moveTo(X0, y);
        [[180, 0], [210, -70], [240, 60], [262, 0], [420, 0], [450, -90], [480, 70], [500, 0], [CW, 0]].forEach(function (q) { c.lineTo(X0 + q[0], y + q[1]); });
        c.stroke(); c.restore();
      }
    }, PAL.tomato.ink);

    // 13. Reply speed
    var sp = S.speed;
    if (sp.length >= 2) add('speed', TITLES.speed, 'coral', 7.5, function (c, f) {
      var P = PAL.coral, t = f.t, top = f.top, bot = f.H - f.bot, w = sp[0], slow = sp[sp.length - 1];
      fill(c, f, P.bg);
      var lo = Math.log(5000), hi = Math.log(2 * 3600e3);
      function xOf(v) { return X0 + CW * clamp((Math.log(Math.max(5000, v)) - lo) / (hi - lo), 0, 1); }
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.speed, P, { gap: 24 }),
        heroBlock(c, t, 0.35, w.m.short, P, { gap: 34 }),
        bigNumBlock(c, t, 0.9, 0, 'is their typical reply time', P, { text: dur(w.v), size: 130, gap: 70 }),
        { h: 330, gap: 46, draw: function (y) {
          var ay = y + 160;
          rise(c, t, 1.3, function () {
            c.fillStyle = P.ink; c.globalAlpha = 0.3; rr(c, X0, ay - 3, CW, 6, 3); c.fill(); c.globalAlpha = 1;
            [[10e3, '10s'], [60e3, '1 min'], [600e3, '10 min'], [3600e3, '1 h']].forEach(function (k) {
              var x = xOf(k[0]);
              c.fillStyle = P.ink; c.globalAlpha = 0.5; c.fillRect(x - 2, ay - 14, 4, 28); c.globalAlpha = 1;
              txt(c, k[1], x, ay + 92, { w: 500, size: 30, fam: TX, color: P.ink, alpha: 0.75, align: 'center' });
            });
          });
          sp.forEach(function (s, i) {
            var p = E.out(prog(t, 1.6 + i * 0.1, 1.1)), x = X0 + (xOf(s.v) - X0) * p;
            var first = i === 0, last = i === sp.length - 1, lane = first || last ? 0 : [-46, 46][i % 2];
            if (p <= 0) return;
            c.beginPath(); c.arc(x, ay + lane, first || last ? 30 : 20, 0, PI2);
            c.fillStyle = first ? P.b : last ? P.ink : P.ink; c.globalAlpha = first || last ? 1 : 0.35; c.fill(); c.globalAlpha = 1;
            if (first || last) {
              setF(c, 700, 34, TX);
              var lab = clip(c, s.m.short, 300), lw = tw(c, lab);
              txt(c, lab, clamp(x, X0 + lw / 2, X1 - lw / 2), first ? ay - 98 : ay - 98, { w: 700, size: 34, fam: TX, color: P.ink, align: 'center', alpha: p });
            }
          });
        } },
        slow.m !== w.m ? textBlock(c, t, 2.6, 'Slowest: ' + slow.m.short + ', usually ' + dur(slow.v) + ' to reply', P, { w: 700, size: 42, gap: 0 }) : null
      ], top, bot);
    });

    // 14. Content machines
    var ct = S.content;
    if (ct.length) add('content', TITLES.content, 'teal', 8, function (c, f) {
      var P = PAL.teal, t = f.t, top = f.top, bot = f.H - f.bot;
      fill(c, f, P.bg);
      var dom = S.topDomain;
      var ts = { w: 900, size: 92, fam: DS, color: P.ink };
      var gridH = ct.length >= 3 ? 2 * 380 + 24 : ct.length * 330 + (ct.length - 1) * 24;
      stack(c, [
        { h: paraH(c, TITLES.content, CW, ts), gap: 50, draw: function (y) { rise(c, t, 0.15, function () { para(c, TITLES.content, X0, y, CW, ts); }); } },
        { h: gridH, gap: dom ? 50 : 0, draw: function (y) { tiles(c, t, 0.5, ct, ['#FFE45C', '#FF9AD5', '#FFFFFF', '#C8F7F1'], P.ink, y, gridH); } },
        dom && dom.n >= 3 ? textBlock(c, t, 1.8, 'Most shared site: ' + dom.d + ' (' + plural(dom.n, 'link') + ')', P, { w: 700, size: 42, gap: 0 }) : null
      ], top, bot);
    });

    // 15. Hall of fame
    var fm = S.fame;
    if (fm.length) add('fame', TITLES.fame, 'lilac', 8, function (c, f) {
      var P = PAL.lilac, t = f.t, top = f.top, bot = f.H - f.bot;
      fill(c, f, P.bg);
      var ts = { w: 900, size: 92, fam: DS, color: P.ink };
      var gridH = fm.length >= 3 ? 2 * 400 + 24 : fm.length * 340 + (fm.length - 1) * 24;
      stack(c, [
        { h: paraH(c, TITLES.fame, CW, ts), gap: 50, draw: function (y) { rise(c, t, 0.15, function () { para(c, TITLES.fame, X0, y, CW, ts); }); } },
        { h: gridH, gap: 0, draw: function (y) { tiles(c, t, 0.5, fm, ['#FFFFFF', '#E2FF3D', '#FFD3EA', '#FFE9A8'], P.ink, y, gridH); } }
      ], top, bot);
    });

    // 16. Duo
    var duo = S.duos[0];
    if (duo && people >= 3) add('duo', TITLES.duo, 'pink', 7.5, function (c, f) {
      var P = PAL.pink, t = f.t, top = f.top, bot = f.H - f.bot, ru = S.duos[1];
      fill(c, f, P.bg);
      var a = duo.a.short, b = duo.b.short;
      var seq = [[a, 'l', 520], [b, 'r', 440], [a, 'l', 380], [b, 'r', 560]];
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.duo, P, { gap: 24 }),
        heroBlock(c, t, 0.35, a, P, { gap: 6, max: 130 }),
        heroBlock(c, t, 0.55, '& ' + b, P, { gap: 40, max: 130 }),
        bigNumBlock(c, t, 1.0, duo.n, 'quick back-and-forths between them', P, { size: 110, gap: 60 }),
        { h: 4 * 120, gap: 40, draw: function (y) {
          seq.forEach(function (s, i) {
            var yy = y + i * 120, bw = s[2], left = s[1] === 'l', x = left ? X0 + 26 : X1 - 26 - bw;
            pop(c, t, 1.6 + i * 0.35, left ? x : x + bw, yy + 50, function () {
              bubble(c, x, yy, bw, 100, { fill: left ? '#FFFFFF' : P.a, tail: s[1], r: 32, shadow: P.d, sy: 8 });
              setF(c, 700, 28, TX);
              txt(c, clip(c, s[0], bw - 70), x + 34, yy + 16, { w: 700, size: 28, fam: TX, color: left ? P.b : P.ink });
              skel(c, x + 34, yy + 60, bw * 0.55, P.ink, 0.2);
            });
          });
        } },
        ru ? textBlock(c, t, 3.2, 'Runner-up duo: ' + ru.a.short + ' & ' + ru.b.short + ' (' + num(ru.n) + ')', P, { size: 38, alpha: 0.85, gap: 0 }) : null
      ], top, bot);
    });

    // 17. Word of the year
    var wd = S.topWords;
    if (wd.length >= 3) add('words', TITLES.words, 'tangerine', 7.5, function (c, f) {
      var P = PAL.tangerine, t = f.t, top = f.top, bot = f.H - f.bot;
      fill(c, f, P.bg);
      var top1 = '“' + wd[0].w + '”', ws = fitSize(c, top1, CW - 160, 180, 70, 900, DS);
      var chips = wd.slice(1, 9), bh = ws + 120;
      // flow layout for chips
      var rowsY = [], x = X0, yRow = 0, chipH = 92, gap = 18, placed = [];
      chips.forEach(function (w) {
        setF(c, 700, 42, TX); var a = tw(c, w.w); setF(c, 500, 30, TX); var b = tw(c, num(w.n));
        var cw2 = a + b + 34 * 2 + 16;
        if (x + cw2 > X1 && x > X0) { x = X0; yRow += chipH + gap; }
        placed.push({ w: w, x: x, y: yRow, cw: cw2, a: a }); x += cw2 + gap;
      });
      var chipsH = placed.length ? yRow + chipH : 0;
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.words, P, { gap: 34 }),
        { h: bh, gap: 30, draw: function (y) {
          pop(c, t, 0.35, X0 + CW / 2, y + bh / 2, function () {
            bubble(c, X0 + 26, y, CW - 26, bh, { fill: P.a, tail: 'l', shadow: P.d, r: 48 });
            txt(c, top1, X0 + 26 + 60, y + (bh - ws) / 2 - ws * 0.05, { w: 900, size: ws, fam: DS, color: P.ink });
          });
        } },
        textBlock(c, t, 0.9, 'said ' + plural(wd[0].n, 'time') + ' this year', P, { w: 700, size: 46, gap: 64 }),
        textBlock(c, t, 1.3, 'Also on repeat', P, { w: 700, size: 38, alpha: 0.85, gap: 24 }),
        { h: chipsH, gap: 0, draw: function (y) {
          placed.forEach(function (pc, i) {
            pop(c, t, 1.5 + i * 0.1, pc.x + pc.cw / 2, y + pc.y + chipH / 2, function () {
              c.fillStyle = i % 3 === 0 ? '#FFFFFF' : i % 3 === 1 ? P.a : '#FFD7B8';
              rr(c, pc.x, y + pc.y, pc.cw, chipH, chipH / 2); c.fill();
              txt(c, pc.w.w, pc.x + 34, y + pc.y + 20, { w: 700, size: 42, fam: TX, color: P.ink });
              txt(c, num(pc.w.n), pc.x + 34 + pc.a + 16, y + pc.y + 28, { w: 500, size: 30, fam: TX, color: P.ink, alpha: 0.6 });
            });
          });
        } }
      ], top, bot);
    });

    // 18. Signature words
    var sg = S.signature;
    if (sg.length >= 2) add('signature', 'Signature words', 'sky', 8, function (c, f) {
      var P = PAL.sky, t = f.t, top = f.top, bot = f.H - f.bot;
      fill(c, f, P.bg);
      var rows = sg.slice(0, 7), nameW = 290;
      stack(c, [
        kickerBlock(c, t, 0.15, TITLES.signature, P, { size: 54, gap: 16 }),
        textBlock(c, t, 0.35, 'The word each of you says way more than everyone else.', P, { size: 38, alpha: 0.85, gap: 60 }),
        { h: rows.length * 132 - 30, gap: 0, draw: function (y) {
          rows.forEach(function (r, i) {
            var yy = y + i * 132;
            rise(c, t, 0.7 + i * 0.18, function () {
              setF(c, 700, 40, TX);
              txt(c, clip(c, r.m.short, nameW - 20), X0, yy + 26, { w: 700, size: 40, fam: TX, color: P.ink });
              var ws = fitSize(c, r.w, CW - nameW - 230, 48, 26, 700, DS), ww = tw(c, clip(c, r.w, CW - nameW - 230));
              setF(c, 500, 32, TX); var cnt = '×' + num(r.n), cw2 = tw(c, cnt);
              var bx = X0 + nameW + 30, bw = ww + cw2 + 34 * 2 + 18;
              bubble(c, bx, yy, bw, 102, { fill: i % 2 ? '#FFFFFF' : P.a, tail: 'l', r: 32, shadow: P.d, sy: 8 });
              setF(c, 700, ws, DS);
              txt(c, clip(c, r.w, CW - nameW - 230), bx + 34, yy + (102 - ws) / 2 - ws * 0.06, { w: 700, size: ws, fam: DS, color: i % 2 ? P.ink : '#FFFFFF' });
              txt(c, cnt, bx + 34 + ww + 18, yy + 34, { w: 500, size: 32, fam: TX, color: i % 2 ? P.ink : '#FFFFFF', alpha: 0.75 });
            }, 0.5, 30);
          });
        } }
      ], top, bot);
    });

    // 19. Summary card
    add('summary', TITLES.summary, 'cobalt', 10, function (c, f) {
      var P = PAL.cobalt, t = f.t, top = f.top, bot = f.H - f.bot;
      fill(c, f, P.bg);
      var items = [];
      function it(label, val) { if (val) items.push([label, val]); }
      it(TITLES.yapper, yap[0] && yap[0].m.short);
      it(TITLES.void, vd[0] && vd[0].m.short);
      it(TITLES.swears, sw[0] && sw[0].m.short);
      it(TITLES.comedian, com[0] && com[0].m.short);
      it(TITLES.owl, owl && owl.m.short);
      it(TITLES.speed, sp.length >= 2 && sp[0].m.short);
      it('Peak hour', hourLabel(S.peakHour, c12));
      it(TITLES.emoji, em[0] && em[0].e);
      it(TITLES.words, wd[0] && wd[0].w);
      items = items.slice(0, 8);
      var head = 'REWIND ' + (S.year === 'all' ? 'ALL TIME' : S.label), hs = fitSize(c, head, CW, 120, 50, 900, DS);
      var tot = num(S.total), tsz = fitSize(c, tot, CW, 190, 80, 900, DS);
      var rows = Math.ceil(items.length / 2);
      setF(c, 700, 46, TX); var gname = clip(c, S.group, CW);
      stack(c, [
        { h: 60, gap: 8, draw: function (y) { rise(c, t, 0.1, function () { txt(c, gname, X0, y, { w: 700, size: 46, fam: TX, color: P.a }); }); } },
        { h: hs, gap: 60, draw: function (y) { reveal(c, t, 0.25, X0, y, CW, hs, function () { txt(c, head, X0, y, { w: 900, size: hs, fam: DS, color: P.ink }); }); } },
        { h: tsz + 70, gap: 60, draw: function (y) {
          rise(c, t, 0.5, function () {
            txt(c, num(count(S.total, t, 0.5, 1.4)), X0, y, { w: 900, size: tsz, fam: DS, color: P.ink });
            txt(c, 'messages', X0, y + tsz * 1.0 + 6, { w: 700, size: 50, fam: TX, color: P.ink, alpha: 0.9 });
          });
        } },
        { h: rows * 156, gap: 0, draw: function (y) {
          var colW = (CW - 40) / 2;
          items.forEach(function (itm, i) {
            var r = Math.floor(i / 2), col = i % 2, x = X0 + col * (colW + 40), yy = y + r * 156;
            rise(c, t, 1.1 + i * 0.12, function () {
              c.fillStyle = P.ink; c.globalAlpha = 0.3; c.fillRect(x, yy, colW, 3); c.globalAlpha = 1;
              txt(c, itm[0], x, yy + 20, { w: 500, size: 32, fam: TX, color: P.ink, alpha: 0.8 });
              var vs = fitSize(c, itm[1], colW, 58, 30, 900, DS);
              txt(c, clip(c, itm[1], colW), x, yy + 70, { w: 900, size: vs, fam: DS, color: P.ink });
            });
          });
        } }
      ], top, bot);
    });

    list.forEach(function (sl) { sl.cues = cuesFor(sl.id, S); });
    return list;
  }

  // Sound cues: [seconds into the slide, sound, options]. The times match the
  // animation start times used in each slide above.
  function cuesFor(id, S) {
    var q = [], i;
    function at(t, name, o) { q.push([t, name, o || {}]); }
    switch (id) {
      case 'intro': at(0.15, 'pop', { n: 1 }); at(0.55, 'reveal'); at(1.0, 'count', { d: 1.35 }); break;
      case 'total': at(0.45, 'pop', { n: 2, big: 1 }); at(0.6, 'count', { d: 1.6 }); for (i = 0; i < 3; i++) at(1.6 + i * 0.15, 'blip', { n: 2 + i * 2 }); break;
      case 'busiest': at(0.72, 'thump'); at(1.0, 'count', { d: 1.4 }); at(1.9, 'blip', { n: 2 }); at(2.05, 'blip', { n: 4 }); break;
      case 'clock': at(0.4, 'run', { vals: S.hours, gap: 0.045 }); at(1.4, 'pop', { n: 4, big: 1 }); at(2.2, 'run', { vals: S.weekdays, gap: 0.07 }); break;
      case 'months': at(0.6, 'run', { vals: S.series.map(function (x) { return x.live ? x.n : 0; }), gap: 0.06 }); at(1.6, 'chime', { n: 4 }); break;
      case 'names':
        var shownN = Math.min(6, S.names.items.length);
        for (i = 0; i < shownN; i++) { at(0.7 + i * 0.45, 'pop', { n: 1 + i }); if (i < shownN - 1) at(1.1 + i * 0.45, 'strike'); }
        break;
      case 'yapper': at(0.2, 'reveal'); for (i = 0; i < Math.min(5, S.yappers.length); i++) at(1.2 + i * 0.16, 'pop', { n: 6 - i }); at(2.0, 'swish'); break;
      case 'void': at(0.2, 'reveal'); at(0.9, 'count', { d: 1.4 }); for (i = 0; i < 4; i++) at(1.5 + i * 0.42, 'sent'); at(3.3, 'womp'); break;
      case 'swears': at(0.35, 'bleep'); at(0.45, 'reveal'); if (S.swears.length) at(1.0, 'count', { d: 1.4 }); break;
      case 'comedian': at(0.2, 'reveal'); at(0.9, 'count', { d: 1.4 }); at(1.5, 'pop', { n: 0 }); for (i = 0; i < 3; i++) at(2.0 + i * 0.35, 'giggle', { n: i }); break;
      case 'emoji': at(0.3, 'pop', { n: 3, big: 1 }); at(0.8, 'count', { d: 1.4 }); for (i = 0; i < Math.min(4, S.emojis.length - 1); i++) at(1.5 + i * 0.15, 'pop', { n: 4 + i }); break;
      case 'night': at(0.2, 'reveal'); at(0.8, 'count', { d: 1.4 }); at(1.6, 'chime', { n: 6 }); break;
      case 'startkill': at(0.2, 'reveal'); at(0.5, 'typing'); at(1.55, 'reveal'); at(2.3, 'flatline'); break;
      case 'speed': at(0.2, 'reveal'); at(1.55, 'zoom'); break;
      case 'content': for (i = 0; i < S.content.length; i++) at(0.5 + i * 0.22, 'pop', { n: 2 + i }); break;
      case 'fame': for (i = 0; i < S.fame.length; i++) at(0.5 + i * 0.22, 'pop', { n: 2 + i }); break;
      case 'duo': at(0.2, 'reveal'); at(1.0, 'count', { d: 1.4 }); for (i = 0; i < 4; i++) at(1.6 + i * 0.35, 'pop', { n: i % 2 ? 5 : 3, pan: i % 2 ? 0.6 : -0.6 }); break;
      case 'words': at(0.35, 'pop', { n: 3, big: 1 }); for (i = 0; i < Math.min(8, S.topWords.length - 1); i++) at(1.5 + i * 0.1, 'pop', { n: 2 + (i % 6) }); break;
      case 'signature': for (i = 0; i < Math.min(7, S.signature.length); i++) at(0.7 + i * 0.18, 'pop', { n: 1 + i }); break;
      case 'summary': at(0.1, 'reveal'); at(0.5, 'count', { d: 1.4 }); for (i = 0; i < 8; i++) at(1.1 + i * 0.12, 'blip', { n: i }); at(2.4, 'chime', { n: 7 }); break;
    }
    return q.sort(function (a, b) { return a[0] - b[0]; });
  }

  function footer(c, f, S, ink) {
    c.save();
    var y = f.H - 98;
    txt(c, 'GROUP CHAT REWIND', X0, y, { w: 700, size: 26, fam: DS, color: ink, alpha: 0.8 });
    setF(c, 500, 30, TX);
    txt(c, clip(c, S.group + ' · ' + S.label, 470), X1, y - 2, { w: 500, size: 30, fam: TX, color: ink, alpha: 0.8, align: 'right' });
    c.restore();
  }

  var api = { build: build, footer: footer, grain: grain, PAL: PAL, TITLES: TITLES, W: W, fonts: { display: DS, text: TX }, ease: E };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RewindSlides = api;
})(typeof self !== 'undefined' ? self : this);

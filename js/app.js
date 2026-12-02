/*! Group Chat Rewind — app.js
 * Screens, the story player, and saving/sharing slides.
 * Works as a static site (GitHub Pages, any host, or a local server).
 */
(function () {
  'use strict';

  var $ = function (id) { return document.getElementById(id); };
  var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var state = { parsed: null, fileName: '', year: null, stats: null, slides: [], cur: 0, picks: new Set(), sel: new Set(), files: null, zip: null, urls: [] };

  // Inside claude.ai the page runs in a sandbox: saving goes through the
  // platform's downloads capability. Everywhere else, normal share/download.
  var inClaude = !!(window.claude && typeof window.claude.use === 'function');
  var DL = null;
  if (inClaude) {
    window.claude.use('downloads').then(function (ns) { DL = ns; }).catch(function () { DL = null; });
  }

  var noop = function () {};
  var Sound = window.RewindSound || { supported: false, unlock: noop, play: noop, setTheme: noop, isPlaying: function () { return false; },
    pause: noop, resume: noop, stopMusic: noop, isMuted: function () { return true; }, setMuted: noop, whoosh: noop, ui: noop, cue: noop,
    sleep: noop, wake: noop };

  var fontsReady = (document.fonts && document.fonts.load)
    ? Promise.all(['900 100px Unbounded', '700 100px Unbounded', '500 40px Rubik', '700 40px Rubik'].map(function (f) {
      return document.fonts.load(f).catch(function () {});
    })) : Promise.resolve();

  function show(id) {
    ['home', 'setup', 'player', 'outro'].forEach(function (s) { $(s).hidden = s !== id; });
    document.body.dataset.screen = id;
    if (id !== 'player') stopLoop();
    if (id === 'home') startPreview(); else stopPreview();
    window.scrollTo(0, 0);
  }
  function setStatus(msg, err) { var s = $('status'); s.textContent = msg || ''; s.classList.toggle('err', !!err); }
  var toastTimer = 0;
  function toast(msg) {
    var t = $('toast'); t.textContent = msg; t.classList.add('on');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('on'); }, 1600);
  }

  // ---------- loading a chat ----------
  function readFile(file) {
    if (!file) return;
    setStatus('Reading ' + file.name + '…');
    file.arrayBuffer().then(function (ab) {
      var buf = new Uint8Array(ab), text;
      if (buf[0] === 0x50 && buf[1] === 0x4b) {
        var files = fflate.unzipSync(buf, { filter: function (f) { return /\.txt$/i.test(f.name) && !/__MACOSX/.test(f.name); } });
        var names = Object.keys(files);
        if (!names.length) throw new Error('That zip has no chat text inside. Export the chat again and pick the .zip or .txt.');
        names.sort(function (a, b) { return (/_chat\.txt$/i.test(b) - /_chat\.txt$/i.test(a)) || files[b].length - files[a].length; });
        text = new TextDecoder('utf-8').decode(files[names[0]]);
      } else {
        text = new TextDecoder('utf-8').decode(buf);
      }
      setStatus('Crunching ' + file.name + '…');
      setTimeout(function () { loadText(text, file.name); }, 30);
    }).catch(function (e) {
      setStatus(e && e.message ? e.message : 'Couldn’t read that file.', true);
    });
  }

  function loadText(text, name) {
    var P;
    try { P = RewindParser.parse(text, { fileName: name }); } catch (e) { P = { ok: false }; }
    if (!P.ok) { setStatus('No WhatsApp messages found in that file. Export the chat with “Without media” and pick the .txt or .zip.', true); return; }
    if (P.members.length < 2) { setStatus('Only one person talks in this chat. Try a group chat or a chat with a friend.', true); return; }
    setStatus('');
    state.parsed = P; state.fileName = name;
    openSetup();
  }

  function openSetup() {
    var P = state.parsed, years = RewindStats.years(P);
    var first = P.messages[0].t, last = P.messages[P.messages.length - 1].t;
    var fmt = function (t) { var d = new Date(t); return d.toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' }); };
    $('setupTitle').textContent = P.groupName || 'Your chat';
    $('setupMeta').textContent = P.messages.length.toLocaleString('en-US') + ' messages · ' + P.members.length + ' people · ' + fmt(first) + ' to ' + fmt(last);
    $('groupName').value = P.groupName || '';
    $('groupName').placeholder = 'Our group chat';
    var latest = years[0];
    state.year = latest && latest.n >= 50 ? latest.year : 'all';
    var opts = years.map(function (y) { return { v: y.year, label: String(y.year), n: y.n }; });
    if (years.length > 1) opts.push({ v: 'all', label: 'All time', n: P.messages.length });
    if (years.length === 1 && state.year === 'all') state.year = years[0].year;
    var box = $('years'); box.textContent = '';
    opts.forEach(function (o, i) {
      var lab = document.createElement('label'); lab.className = 'chip';
      var inp = document.createElement('input'); inp.type = 'radio'; inp.name = 'year'; inp.id = 'year-' + o.v; inp.value = o.v;
      inp.checked = o.v === state.year;
      inp.addEventListener('change', function () { state.year = o.v === 'all' ? 'all' : +o.v; });
      var sp = document.createElement('span'); sp.textContent = o.label;
      var sm = document.createElement('small'); sm.textContent = o.n.toLocaleString('en-US'); sp.appendChild(sm);
      lab.appendChild(inp); lab.appendChild(sp); box.appendChild(lab);
    });
    var counts = new Map();
    P.messages.forEach(function (m) { counts.set(m.s, (counts.get(m.s) || 0) + 1); });
    var ppl = P.members.map(function (n, i) { return [n, counts.get(i) || 0]; }).sort(function (a, b) { return b[1] - a[1]; });
    $('peopleSum').textContent = 'People (' + ppl.length + ')';
    var ol = $('peopleList'); ol.textContent = '';
    ppl.forEach(function (p) {
      var li = document.createElement('li'), a = document.createElement('span'), b = document.createElement('span');
      a.textContent = p[0]; b.textContent = p[1].toLocaleString('en-US'); li.appendChild(a); li.appendChild(b); ol.appendChild(li);
    });
    show('setup');
    $('startBtn').focus();
  }

  function startRewind() {
    Sound.unlock();
    var group = $('groupName').value.trim() || state.parsed.groupName || 'Our group chat';
    var S = RewindStats.compute(state.parsed, { year: state.year, group: group });
    if (!S) { toast('No messages in that year'); return; }
    state.stats = S;
    state.slides = RewindSlides.build(S);
    state.picks = new Set();
    var names = S.people.map(function (p) { return p.name; }).join(' ') + ' ' + group;
    var extra = document.fonts && document.fonts.load ? Promise.all([
      document.fonts.load('900 100px Unbounded', names), document.fonts.load('700 40px Rubik', names)
    ]).catch(function () {}) : Promise.resolve();
    Promise.all([fontsReady, extra]).then(function () {
      show('player');
      buildBars();
      layout();
      go(0, 1, true);
      startLoop();
      Sound.play('intro');
    });
  }

  // ---------- story player ----------
  var canvas = $('story'), ctx = canvas.getContext('2d');
  var view = { cssW: 0, cssH: 0, H: 1920, scale: 1, top: 200, bot: 260 };
  var clock = { t: 0, last: 0, paused: false, hold: false, raf: 0 };
  var trans = null, snap = document.createElement('canvas');

  function layout() {
    var vw = window.innerWidth, vh = window.innerHeight, cssW, cssH, H;
    if (vh / vw >= 16 / 9) { cssW = vw; H = Math.min(2400, Math.round(1080 * vh / vw)); cssH = cssW * H / 1080; }
    else { cssH = vh; cssW = Math.round(vh * 9 / 16); H = 1920; }
    var frame = $('frame');
    frame.style.width = cssW + 'px'; frame.style.height = cssH + 'px';
    var dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(cssW * dpr); canvas.height = Math.round(cssH * dpr);
    view.cssW = cssW; view.cssH = cssH; view.H = H; view.scale = canvas.width / 1080;
    var k = 1080 / cssW;
    view.top = Math.round($('topbar').getBoundingClientRect().height * k + 36);
    view.bot = Math.round($('botbar').getBoundingClientRect().height * k + 36);
  }

  function buildBars() {
    var b = $('bars'); b.textContent = '';
    state.slides.forEach(function () { var i = document.createElement('i'); i.appendChild(document.createElement('b')); b.appendChild(i); });
  }
  function paintBars(p) {
    var bs = $('bars').children;
    for (var i = 0; i < bs.length; i++) bs[i].firstChild.style.transform = 'scaleX(' + (i < state.cur ? 1 : i === state.cur ? p : 0) + ')';
  }

  function chrome() {
    var sl = state.slides[state.cur];
    $('pTitle').textContent = state.stats.group + ' · ' + sl.title;
    var picked = state.picks.has(sl.id);
    $('pickBtn').setAttribute('aria-pressed', picked ? 'true' : 'false');
    $('pickBtn').querySelector('span').textContent = picked ? 'Picked' : 'Pick';
    $('stage').style.backgroundColor = sl.pal.bg;
    $('pauseBtn').classList.toggle('paused', clock.paused);
    $('pauseBtn').setAttribute('aria-label', clock.paused ? 'Play' : 'Pause');
    soundIcon();
  }
  function soundIcon() {
    var m = Sound.isMuted();
    ['soundBtn', 'menuSound'].forEach(function (id) {
      var b = $(id);
      b.hidden = !Sound.supported;
      b.classList.toggle('muted', m);
      b.setAttribute('aria-pressed', m ? 'true' : 'false');
      b.setAttribute('aria-label', m ? 'Turn sound on' : 'Mute sound');
    });
  }

  function go(i, dir, first) {
    if (i < 0) i = 0;
    if (i >= state.slides.length) { finish(); return; }
    if (!first && !reduced && canvas.width) {
      snap.width = canvas.width; snap.height = canvas.height;
      snap.getContext('2d').drawImage(canvas, 0, 0);
      trans = { start: performance.now(), x: dir < 0 ? 0 : canvas.width, y: canvas.height * 0.55 };
    }
    state.cur = i; clock.t = 0; state.cueI = 0;
    Sound.setTheme(i === 0 ? 'intro' : 'main');
    if (!first) Sound.whoosh(dir < 0 ? -1 : 1);
    paintBars(0); chrome();
  }
  function next() { go(state.cur + 1, 1); }
  function prev() { if (clock.t > 1.2 || state.cur === 0) go(state.cur, -1); else go(state.cur - 1, -1); }

  function frameDraw(now) {
    var sl = state.slides[state.cur];
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    var f = { H: view.H, t: reduced ? 99 : clock.t, g: reduced ? 0 : now / 1000, top: view.top, bot: view.bot, live: true };
    sl.draw(ctx, f);
    RewindSlides.grain(ctx, f);
    if (trans) {
      var p = Math.max(0, (now - trans.start) / 520);
      if (p >= 1) trans = null;
      else {
        var r = Math.hypot(canvas.width, canvas.height) * RewindSlides.ease.io(p);
        ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.beginPath(); ctx.rect(0, 0, canvas.width, canvas.height); ctx.arc(trans.x, trans.y, r, 0, Math.PI * 2, true); ctx.clip();
        ctx.drawImage(snap, 0, 0); ctx.restore();
      }
    }
  }

  function loop(now) {
    clock.raf = requestAnimationFrame(loop);
    var dt = clock.last ? Math.min(0.1, (now - clock.last) / 1000) : 0;
    clock.last = now;
    var running = !clock.paused && !clock.hold && !document.hidden && $('modal').hidden;
    if (running) clock.t += dt;
    var sl = state.slides[state.cur];
    if (running && sl.cues) {
      while (state.cueI < sl.cues.length && sl.cues[state.cueI][0] <= clock.t) Sound.cue(sl.cues[state.cueI++]);
    }
    frameDraw(now);
    var b = $('bars').children[state.cur];
    if (b) b.firstChild.style.transform = 'scaleX(' + Math.min(1, clock.t / sl.dur) + ')';
    if (running && clock.t >= sl.dur) next();
  }
  function startLoop() { stopLoop(); clock.last = 0; clock.paused = false; clock.raf = requestAnimationFrame(loop); }
  function stopLoop() { if (clock.raf) cancelAnimationFrame(clock.raf); clock.raf = 0; }
  function togglePause() {
    clock.paused = !clock.paused;
    if (clock.paused) Sound.pause(); else Sound.resume();
    chrome();
  }

  var press = null;
  $('frame').addEventListener('pointerdown', function (e) {
    if (e.target.closest('button')) return;
    press = { x: e.clientX, held: false };
    press.timer = setTimeout(function () { if (press) { press.held = true; clock.hold = true; Sound.pause(); } }, 230);
  });
  window.addEventListener('pointerup', function () {
    if (!press) return;
    clearTimeout(press.timer);
    var p = press; press = null;
    if (p.held) { clock.hold = false; if (!clock.paused) Sound.resume(); return; }
    var r = $('frame').getBoundingClientRect();
    if ((p.x - r.left) / r.width < 0.3) prev(); else next();
  });
  window.addEventListener('pointercancel', function () {
    if (press) clearTimeout(press.timer);
    if (press && press.held && !clock.paused) Sound.resume();
    press = null; clock.hold = false;
  });
  $('frame').addEventListener('contextmenu', function (e) { e.preventDefault(); });

  document.addEventListener('keydown', function (e) {
    if (document.body.dataset.screen !== 'player' || !$('modal').hidden) {
      if (e.key === 'Escape' && !$('modal').hidden) closeModal();
      return;
    }
    if (e.target.closest && e.target.closest('button') && (e.key === ' ' || e.key === 'Enter')) return;
    if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); next(); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
    else if (e.key === 'Escape') finish();
    else if (e.key === 'p' || e.key === 'k') togglePause();
  });

  $('pauseBtn').addEventListener('click', togglePause);
  function toggleSound() {
    var m = !Sound.isMuted(), inPlayer = document.body.dataset.screen === 'player';
    if (!m) Sound.unlock();
    Sound.setMuted(m);
    if (!m) {
      if (!Sound.isPlaying()) Sound.play(inPlayer && state.cur > 0 ? 'main' : 'intro');
      if (inPlayer && (clock.paused || !$('modal').hidden)) Sound.pause();
    }
    autoStarted = true;
    soundIcon();
  }
  $('soundBtn').addEventListener('click', toggleSound);
  $('menuSound').addEventListener('click', toggleSound);
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) { Sound.pause(); Sound.sleep(); return; }
    Sound.wake();
    if (document.body.dataset.screen === 'player' && (clock.paused || !$('modal').hidden)) return;
    Sound.resume();
  });
  // Every tap re-asserts playback mode (iOS only grants it during a tap).
  document.addEventListener('click', function () { Sound.wake(); }, true);
  // Menu music starts with the first tap anywhere (browsers block sound before that).
  var autoStarted = false;
  function firstTap(e) {
    if (autoStarted || Sound.isMuted() || (e.target && e.target.closest && e.target.closest('#menuSound'))) return;
    autoStarted = true;
    Sound.unlock();
    Sound.play(document.body.dataset.screen === 'player' && state.cur > 0 ? 'main' : 'intro');
  }
  document.addEventListener('click', firstTap, true);
  document.addEventListener('keydown', firstTap, true);
  $('closeBtn').addEventListener('click', finish);
  $('pickBtn').addEventListener('click', function () {
    var id = state.slides[state.cur].id;
    if (state.picks.has(id)) { state.picks.delete(id); Sound.ui('pick', false); }
    else { state.picks.add(id); toast('Added to your picks'); Sound.ui('pick', true); }
    chrome();
  });
  $('saveBtn').addEventListener('click', function () { openSave([state.cur]); });
  window.addEventListener('resize', function () { if (document.body.dataset.screen === 'player') layout(); });

  // ---------- rendering images ----------
  function renderSlide(i, w) {
    var h = Math.round(w * 1920 / 1080), cv = document.createElement('canvas');
    cv.width = w; cv.height = h;
    var c = cv.getContext('2d'), sl = state.slides[i];
    c.setTransform(w / 1080, 0, 0, w / 1080, 0, 0);
    var f = { H: 1920, t: 99, g: 1.7, top: 110, bot: 180, live: false };
    sl.draw(c, f);
    RewindSlides.footer(c, f, state.stats, sl.foot);
    if (w >= 540) RewindSlides.grain(c, f);
    return cv;
  }
  // toDataURL encodes right away; Chrome's toBlob waits for idle time and can
  // stall for seconds once nothing is animating. Yield between images.
  function toBlob(cv) {
    return new Promise(function (res) {
      setTimeout(function () {
        var url = cv.toDataURL('image/png'), bin = atob(url.slice(url.indexOf(',') + 1));
        var u8 = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
        res(new Blob([u8], { type: 'image/png' }));
      }, 0);
    });
  }
  function slug(s) { return String(s).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'chat'; }
  function fileName(i) {
    var S = state.stats, sl = state.slides[i];
    return 'rewind-' + slug(S.label) + '-' + slug(S.group) + '-' + String(i + 1).padStart(2, '0') + '-' + sl.id + '.png';
  }

  // ---------- save / share ----------
  var IS_IOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  var IS_TOUCH = !!(window.matchMedia && window.matchMedia('(pointer: coarse)').matches);

  function resetModal(title) {
    revokeUrls();
    $('modalTitle').textContent = title;
    $('shots').textContent = ''; $('shots').className = 'shots';
    ['shareBtn', 'dlBtn', 'goBtn'].forEach(function (id) { $(id).hidden = true; $(id).disabled = false; });
    $('modalHint').hidden = true; $('modalStatus').textContent = '';
    $('modalClose').textContent = 'Close';
    state.files = null; state.zip = null; state.step = 0;
    $('modal').hidden = false;
  }

  function openSave(idx) {
    Sound.ui('shutter');
    if (document.body.dataset.screen === 'player') setTimeout(function () { Sound.pause(); }, 260);
    clock.paused = true; chrome();
    resetModal(idx.length === 1 ? 'Save this slide' : 'Save ' + idx.length + ' slides');
    $('shots').className = 'shots' + (idx.length === 1 ? ' one' : '');
    $('modalStatus').textContent = 'Making ' + (idx.length === 1 ? 'the image' : idx.length + ' images') + '…';
    $('modalClose').focus();
    fontsReady.then(function () {
      var out = [];
      return idx.reduce(function (pr, i) {
        return pr.then(function () {
          return toBlob(renderSlide(i, 1080)).then(function (blob) { out.push({ name: fileName(i), blob: blob, title: state.slides[i].title }); });
        });
      }, Promise.resolve()).then(function () { return out; });
    }).then(function (files) {
      files.forEach(function (fl) {
        var url = URL.createObjectURL(fl.blob); state.urls.push(url);
        var img = document.createElement('img'); img.src = url; img.alt = fl.title + ' slide'; $('shots').appendChild(img);
      });
      return (files.length > 1 ? makeZip(files) : Promise.resolve(null)).then(function (zip) {
        state.zip = zip;
        offer(files, 'image');
        $('modalStatus').textContent = '';
      });
    }).catch(function () { $('modalStatus').textContent = 'Couldn’t make the image on this device.'; });
  }

  // Set up the save buttons. On iPhone the main button opens the share sheet,
  // whose "Save Image" / "Save Video" puts the file straight into Photos.
  function offer(files, kind) {
    state.files = files; state.step = 0;
    var many = files.length > 1, share = $('shareBtn'), dl = $('dlBtn'), hint = $('modalHint');
    var objs = files.map(function (fl) { return new File([fl.blob], fl.name, { type: fl.blob.type }); });
    var canShare = !inClaude && !!(navigator.canShare && navigator.canShare({ files: objs }));
    var action = kind === 'video' ? 'Save Video' : many ? 'Save ' + files.length + ' Images' : 'Save Image';
    share.onclick = function () {
      navigator.share({ files: objs }).then(function () { $('modalStatus').textContent = ''; }).catch(function (e) {
        if (e && e.name !== 'AbortError') $('modalStatus').textContent = 'That didn’t work here. Try again, or use Download.';
      });
    };
    dl.disabled = false;
    if (inClaude) {
      share.hidden = true;
      dl.hidden = !DL; dl.className = 'btn primary';
      if (IS_IOS) {
        dl.textContent = many ? 'Save image 1 of ' + files.length : 'Save to Photos';
        hint.textContent = 'A menu opens: tap “' + (kind === 'video' ? 'Save Video' : 'Save Image') + '”.';
      } else {
        dl.textContent = many ? 'Download all (.zip)' : 'Download';
        hint.textContent = '';
      }
    } else if (canShare && (IS_IOS || IS_TOUCH)) {
      share.hidden = false; share.className = 'btn primary';
      share.textContent = IS_IOS ? 'Save to Photos' : 'Save or share';
      dl.hidden = IS_IOS; dl.className = 'btn ghost dark';
      dl.textContent = many ? 'Download .zip' : 'Download';
      hint.textContent = IS_IOS ? 'In the menu that opens, tap “' + action + '”.' : 'Pick your gallery, or a chat to send it to.';
    } else {
      share.hidden = !canShare; share.className = 'btn ghost dark'; share.textContent = 'Share';
      dl.hidden = false; dl.className = 'btn primary';
      dl.textContent = many ? 'Download all (.zip)' : 'Download';
      hint.textContent = kind === 'image' && (IS_IOS || IS_TOUCH) ? 'You can also press and hold an image to save it.' : '';
    }
    hint.hidden = !hint.textContent;
  }

  function makeZip(files) {
    return Promise.all(files.map(function (fl) { return fl.blob.arrayBuffer(); })).then(function (bufs) {
      var entries = {};
      bufs.forEach(function (b, i) { entries[files[i].name] = [new Uint8Array(b), { level: 0 }]; });
      return new Blob([fflate.zipSync(entries)], { type: 'application/zip' });
    });
  }
  function zipName() { return 'rewind-' + slug(state.stats.label) + '-' + slug(state.stats.group) + '.zip'; }

  $('dlBtn').addEventListener('click', function () {
    var files = state.files;
    if (!files) return;
    var many = files.length > 1, btn = $('dlBtn');
    if (inClaude) {
      if (!DL) return;
      var stepping = many && IS_IOS, item = stepping ? files[state.step] : many ? { name: zipName(), blob: state.zip } : files[0];
      if (!item || !item.blob) return;
      DL.save({ filename: item.name, data: item.blob }).then(function () {
        if (stepping) {
          state.step++;
          if (state.step < files.length) btn.textContent = 'Save image ' + (state.step + 1) + ' of ' + files.length;
          else { btn.textContent = 'All saved'; btn.disabled = true; }
        } else $('modalStatus').textContent = 'Saved.';
      }).catch(function (e) {
        var code = e && e.code;
        $('modalStatus').textContent = code === 'declined' ? '' : code === 'rate_limited' ? 'One moment, then tap again.'
          : code === 'host_unavailable' ? 'This app can’t save files. Open the page in Safari or on a computer.'
            : 'Saving didn’t work here. Open the page in Safari or on a computer.';
      });
      return;
    }
    var name = many ? zipName() : files[0].name, blob = many ? state.zip : files[0].blob;
    if (!blob) return;
    var url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  });

  // ---------- video ----------
  var vid = { job: null, wake: null, list: null };
  function fmtTime(sec) { sec = Math.round(sec); return Math.floor(sec / 60) + ':' + String(sec % 60).padStart(2, '0'); }
  function picksList() { return state.slides.filter(function (sl) { return state.sel.has(sl.id); }); }
  function openVideo() {
    if (!window.RewindVideo || !RewindVideo.supported()) { toast('This browser can’t record video. Try Safari or Chrome.'); return; }
    Sound.unlock();
    resetModal('Make a video');
    var all = state.slides, picks = picksList(), box = $('shots');
    box.className = 'shots vpanel';
    var cv = document.createElement('canvas'); cv.id = 'vCanvas'; cv.width = 720; cv.height = 1280;
    var side = document.createElement('div'); side.className = 'vside';
    var info = document.createElement('p');
    info.textContent = 'Every slide with the music and sound, ready to send in a chat. It records in real time, so keep this screen open until it’s done.';
    side.appendChild(info);
    var opts = [{ id: 'vAll', label: 'Everything', list: all }];
    if (picks.length && picks.length < all.length) opts.push({ id: 'vPicks', label: 'Only the slides you picked', list: picks });
    var fs = document.createElement('fieldset'); fs.className = 'field vopts';
    opts.forEach(function (o, i) {
      var lab = document.createElement('label'); lab.className = 'vopt';
      var inp = document.createElement('input'); inp.type = 'radio'; inp.name = 'vlist'; inp.id = o.id; inp.checked = i === 0;
      inp.addEventListener('change', function () { vid.list = o.list; });
      var sp = document.createElement('span');
      sp.textContent = o.label + ' · ' + o.list.length + ' slide' + (o.list.length === 1 ? '' : 's') + ' · ' + fmtTime(RewindVideo.length(o.list));
      lab.appendChild(inp); lab.appendChild(sp); fs.appendChild(lab);
    });
    if (opts.length > 1) side.appendChild(fs);
    var bar = document.createElement('div'); bar.className = 'vbar'; bar.hidden = true;
    var fill = document.createElement('i'); bar.appendChild(fill); side.appendChild(bar);
    box.appendChild(cv); box.appendChild(side);
    vid.list = all; vid.bar = bar; vid.fill = fill; vid.info = info; vid.fs = fs; vid.canvas = cv;
    // A still of the first slide as a preview.
    var c = cv.getContext('2d'), sl = all[0], f = { H: 1920, t: 99, g: 1.7, top: 110, bot: 180, live: false };
    c.setTransform(720 / 1080, 0, 0, 720 / 1080, 0, 0); sl.draw(c, f); RewindSlides.footer(c, f, state.stats, sl.foot);
    $('goBtn').hidden = false; $('goBtn').textContent = 'Record video'; $('goBtn').focus();
    $('modalClose').textContent = 'Cancel';
  }
  function lockScreen() {
    try {
      if (navigator.wakeLock) navigator.wakeLock.request('screen').then(function (l) { vid.wake = l; }).catch(function () {});
    } catch (e) { /* not available */ }
  }
  function unlockScreen() { try { if (vid.wake) vid.wake.release(); } catch (e) { /* ignore */ } vid.wake = null; }
  $('goBtn').addEventListener('click', function () {
    var list = vid.list || state.slides;
    Sound.unlock();
    Sound.pause();
    lockScreen();
    $('goBtn').hidden = true; vid.fs.hidden = true; vid.bar.hidden = false;
    vid.info.textContent = 'Recording… keep this screen open.';
    $('modalClose').textContent = 'Stop';
    $('modalStatus').textContent = '0:00 / ' + fmtTime(RewindVideo.length(list));
    var audio = Sound.recorder ? Sound.recorder() : null;
    try {
      vid.job = RewindVideo.record({ slides: list, stats: state.stats, canvas: vid.canvas, audio: audio,
        onProgress: function (p, el, total) {
          vid.fill.style.width = (p * 100).toFixed(1) + '%';
          $('modalStatus').textContent = fmtTime(Math.max(0, el)) + ' / ' + fmtTime(total);
        } });
    } catch (e) {
      unlockScreen(); Sound.resume();
      $('modalStatus').textContent = 'Recording isn’t supported in this browser.';
      return;
    }
    vid.job.done.then(function (r) {
      vid.job = null; unlockScreen(); Sound.resume();
      var url = URL.createObjectURL(r.blob); state.urls.push(url);
      var v = document.createElement('video');
      v.src = url + '#t=0.1'; v.preload = 'metadata'; v.controls = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.className = 'vout';
      vid.canvas.replaceWith(v);
      vid.bar.hidden = true;
      vid.info.textContent = 'Your video is ready (' + fmtTime(r.seconds) + ', ' + (r.blob.size / 1048576).toFixed(1) + ' MB).';
      $('modalStatus').textContent = '';
      $('modalClose').textContent = 'Close';
      var name = 'rewind-' + slug(state.stats.label) + '-' + slug(state.stats.group) + '.' + r.ext;
      offer([{ name: name, blob: r.blob, title: 'Video' }], 'video');
    }).catch(function (e) {
      vid.job = null; unlockScreen(); Sound.resume();
      if (e && e.message === 'cancelled') return;
      $('modalStatus').textContent = 'The recording stopped. Try again and keep this screen open.';
      $('modalClose').textContent = 'Close';
    });
  });

  function revokeUrls() { state.urls.forEach(function (u) { URL.revokeObjectURL(u); }); state.urls = []; }
  function closeModal() {
    if (vid.job) { vid.job.cancel(); vid.job = null; unlockScreen(); }
    $('modal').hidden = true; revokeUrls();
    if (document.body.dataset.screen === 'player') { clock.paused = false; Sound.resume(); chrome(); $('saveBtn').focus(); }
  }
  $('modalClose').addEventListener('click', closeModal);
  $('modal').addEventListener('click', function (e) { if (e.target === $('modal') && !vid.job) closeModal(); });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && vid.job) {
      vid.job.cancel(); vid.job = null; unlockScreen();
      $('modalStatus').textContent = 'Recording stopped because the screen changed. Tap Record again and keep this screen open.';
      $('goBtn').hidden = false; $('goBtn').textContent = 'Record again';
      vid.fs.hidden = false; vid.bar.hidden = true; $('modalClose').textContent = 'Close';
    }
  });

  // ---------- the end: pick slides ----------
  function finish() {
    Sound.setTheme('intro');
    show('outro');
    state.sel = new Set(state.picks.size ? state.picks : ['summary']);
    var g = $('grid'); g.textContent = '';
    state.slides.forEach(function (sl, i) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'thumb'; b.setAttribute('aria-pressed', state.sel.has(sl.id) ? 'true' : 'false');
      var cv = renderSlide(i, 270); cv.setAttribute('aria-hidden', 'true');
      var cap = document.createElement('span'); cap.textContent = sl.title;
      b.appendChild(cv); b.appendChild(cap);
      b.addEventListener('click', function () {
        if (state.sel.has(sl.id)) { state.sel.delete(sl.id); Sound.ui('blip', 1); } else { state.sel.add(sl.id); Sound.ui('blip', 4); }
        b.setAttribute('aria-pressed', state.sel.has(sl.id) ? 'true' : 'false');
        selLabel();
      });
      g.appendChild(b);
    });
    selLabel();
  }
  function selLabel() {
    var n = state.sel.size;
    $('saveSel').textContent = n ? 'Save ' + n + ' slide' + (n === 1 ? '' : 's') : 'Pick slides to save';
    $('saveSel').disabled = !n;
  }
  $('saveSel').addEventListener('click', function () {
    var idx = [];
    state.slides.forEach(function (sl, i) { if (state.sel.has(sl.id)) idx.push(i); });
    if (idx.length) openSave(idx);
  });
  $('videoBtn').addEventListener('click', openVideo);
  $('replayBtn').addEventListener('click', function () {
    Sound.unlock(); show('player'); layout(); go(0, 1, true); startLoop(); Sound.play('intro');
  });
  $('newBtn').addEventListener('click', function () { show('home'); });

  // ---------- home ----------
  $('file').addEventListener('change', function (e) { readFile(e.target.files[0]); e.target.value = ''; });
  var demoCache = null;
  function demoChat() { if (!demoCache) demoCache = RewindDemo.build(); return demoCache; }
  $('demoBtn').addEventListener('click', function () { var d = demoChat(); loadText(d.text, d.fileName); });
  $('startBtn').addEventListener('click', startRewind);
  $('backBtn').addEventListener('click', function () { show('home'); });

  var dragDepth = 0;
  window.addEventListener('dragenter', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types, 'Files') >= 0) { dragDepth++; $('drop').hidden = false; } });
  window.addEventListener('dragleave', function () { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) $('drop').hidden = true; });
  window.addEventListener('dragover', function (e) { e.preventDefault(); });
  window.addEventListener('drop', function (e) {
    e.preventDefault(); dragDepth = 0; $('drop').hidden = true;
    var f = e.dataTransfer && e.dataTransfer.files[0];
    if (f) { if (document.body.dataset.screen !== 'home') show('home'); readFile(f); }
  });

  // Live preview on the home screen: real slides from the demo chat.
  var pv = { raf: 0, slides: null, stats: null, i: 0, t0: 0 };
  function startPreview() {
    if (pv.raf) return;
    fontsReady.then(function () {
      if (document.body.dataset.screen !== 'home' || pv.raf) return;
      if (!pv.slides) {
        var d = demoChat(), P = RewindParser.parse(d.text, { fileName: d.fileName });
        pv.stats = RewindStats.compute(P, { year: 2026 });
        var all = RewindSlides.build(pv.stats);
        pv.slides = ['intro', 'void', 'comedian', 'night', 'summary'].map(function (id) {
          return all.filter(function (s) { return s.id === id; })[0];
        }).filter(Boolean);
      }
      var cv = $('preview'), c = cv.getContext('2d');
      pv.t0 = performance.now(); pv.i = 0;
      var tick = function (now) {
        pv.raf = requestAnimationFrame(tick);
        if (document.hidden) return;
        var w = cv.clientWidth, h = cv.clientHeight;
        if (!w || !h) return;
        var dpr = Math.min(window.devicePixelRatio || 1, 2);
        if (cv.width !== Math.round(w * dpr)) { cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); }
        var t = (now - pv.t0) / 1000;
        if (t > 4.6) { pv.i = (pv.i + 1) % pv.slides.length; pv.t0 = now; t = 0; }
        var k = cv.width / 1080, H = cv.height / k, sl = pv.slides[pv.i];
        c.setTransform(k, 0, 0, k, 0, 0);
        var f = { H: H, t: reduced ? 99 : t, g: reduced ? 0 : now / 1000, top: 70, bot: 150, live: false };
        sl.draw(c, f);
        RewindSlides.footer(c, f, pv.stats, sl.foot);
      };
      pv.raf = requestAnimationFrame(tick);
    });
  }
  function stopPreview() { if (pv.raf) cancelAnimationFrame(pv.raf); pv.raf = 0; }

  soundIcon();
  show('home');
})();

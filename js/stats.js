/*! Group Chat Rewind — stats.js
 * Crunches parsed messages into the numbers the slides show.
 * Every award is defined in one place (CFG + the comments below) so the
 * README and the page can explain exactly what is counted.
 */
(function (root) {
  'use strict';

  var MIN = 60e3, HOUR = 3600e3, DAY = 86400e3;
  var CFG = {
    voidGap: 5 * MIN,      // "talking to the void": you text again 5 min-3 h after your own unanswered message
    silence: 3 * HOUR,     // icebreaker / conversation killer threshold
    replyMax: 6 * HOUR,    // replies slower than this don't count towards reply speed
    duoGap: 5 * MIN,       // a back-and-forth between two people within 5 min
    laughWin: 3 * MIN,     // a laugh within 3 min credits the message it laughed at
    nightEnd: 5,           // night owl: 00:00-04:59
    morningEnd: 9          // early bird: 05:00-08:59
  };

  var URL_RE = /(?:https?:\/\/|www\.)[^\s<>"']+/gi;
  var EMOJI_RE = /\p{Regional_Indicator}{2}|[#*0-9]️?⃣|\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?(?:‍\p{Extended_Pictographic}(?:️|\p{Emoji_Modifier})?)*/gu;
  var WORD_RE = /[\p{L}\p{N}]+/gu;
  var NON_LETTER = /[^\p{L}]/gu;
  var LAUGH_EMOJI = /[\u{1F602}\u{1F923}\u{1F480}\u{1F62D}\u{1F639}]/u;

  // Swear words, English + Italian (incl. a few regional ones). Prefixes
  // catch every ending ("cazz" -> cazzo, cazzata, cazzate...). Slurs are
  // deliberately not on the list.
  var SW_PREFIX = ['motherfuck', 'fuck', 'bullshit', 'horseshit', 'dipshit', 'shit', 'bitch', 'asshol', 'bastard',
    'cunt', 'wanker', 'bollock', 'dickhead', 'cazz', 'incazz', 'merd', 'stronz', 'coglion', 'minchi', 'puttan',
    'vaffancul', 'fancul', 'porcodi', 'dioporc', 'diocan', 'porcamadonn', 'cagat'];
  var SW_EXACT = ['ass', 'arse', 'dick', 'dicks', 'crap', 'crappy', 'damn', 'damned', 'dammit', 'goddamn',
    'goddammit', 'piss', 'pissed', 'prick', 'twat', 'cock', 'wtf', 'stfu', 'omfg', 'fml', 'mona', 'culo', 'culi',
    'troia', 'troie', 'suca', 'sticazzi', 'mortacci', 'porco dio', 'porca madonna', 'porca troia', 'porca puttana',
    'porca vacca', 'porca miseria', 'porca eva', 'porco cane', 'dio cane', 'dio can', 'porco can', 'orco can',
    'va in mona'];
  var SWEAR_RE = (function () {
    var parts = SW_PREFIX.map(function (p) { return p + '\\p{L}*'; })
      .concat(SW_EXACT.map(function (w) { return w.replace(/ /g, '\\s+'); }));
    parts.sort(function (a, b) { return b.length - a.length; });
    return new RegExp('(^|[^\\p{L}\\p{N}])(' + parts.join('|') + ')(?=$|[^\\p{L}\\p{N}])', 'giu');
  })();

  var STOP = new Set(('the and but for not you your yours are was were been being have has had does did doing done '
    + 'this that these those there here what which who whom whose when where why how all any both each few more most '
    + 'other some such nor only own same than too very can will just dont don didn doesn isn wasn aren won wont cant '
    + 'should now its ive thats also get got gonna wanna like one would could yeah yes yea okay know think going '
    + 'see say said really well still even back want need make much many way let lets him his her hers she they them '
    + 'their our ours out into over from with about then than off too one two its it\'s you\'re i\'m im '
    + 'della delle dello degli dei del dal dalla dalle dagli dai nel nella nelle negli nei sul sulla sulle sugli sui '
    + 'alla alle allo agli col coi una uno che chi cui non per tra fra con sono sei siamo siete era ero eri erano sia '
    + 'sto stai sta stiamo state stanno stato stata abbiamo avete hanno avevo aveva fare fatto faccio fai facciamo fanno '
    + 'essere avere anche ancora già gia più piu poi però pero perché perche perchè xke cmq comunque quindi quando dove '
    + 'come cosa cose questo questa questi queste quello quella quelli quelle quel tutto tutti tutta tutte molto tanto '
    + 'troppo poco così cosi vai vado andiamo dai ora adesso oggi ieri domani qui qua sempre mai solo proprio mio mia '
    + 'miei mie tuo tua tuoi tue suo sua suoi sue nostro nostra vostro vostra devo deve devi posso puoi può puo voglio '
    + 'vuoi vuole sai detto dire dice dico ehm uhm mah beh ahh ehh ohh okk okay ciao gli hai lui lei noi voi loro '
    + 'allora aver avrei sarà sarebbe fosse stavo stava nei sui dei qual sti ciò uno due tre '
    + 'omitted omessa omesso omessi omesse '
    + 'del les des une est pas que qui los las por para con una del que'
  ).split(/\s+/));

  function isLaughTok(w) {
    if (w.length >= 4 && /^[ah]+$/.test(w)) {
      var a = 0, h = 0;
      for (var i = 0; i < w.length; i++) { if (w[i] === 'a') a++; else h++; }
      return a >= 2 && h >= 2;
    }
    if (w.length >= 4 && /^(?:ja|aj)+j?a?$/.test(w)) return true;
    return /^(?:lo+l+|lmf?a+o+|rofl|x+d+|kek|sksk\w*|asdf\w*)$/.test(w);
  }

  function domainOf(u) {
    try {
      var h = new URL(/^https?:/i.test(u) ? u : 'https://' + u).hostname.toLowerCase();
      h = h.replace(/^(?:www|m|mobile|vm|vt|l)\./, '');
      if (h === 'youtu.be') h = 'youtube.com';
      if (h === 'instagr.am') h = 'instagram.com';
      if (h === 'twitter.com') h = 'x.com';
      if (h === 'open.spotify.com') h = 'spotify.com';
      return h;
    } catch (e) { return ''; }
  }

  function median(arr) {
    if (!arr.length) return 0;
    var a = arr.slice().sort(function (x, y) { return x - y; });
    var mid = a.length >> 1;
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  }

  function bump(map, k, n) { map.set(k, (map.get(k) || 0) + (n || 1)); }

  function topOf(map, k) {
    var best = null, bestN = 0;
    map.forEach(function (n, key) { if (n > bestN) { best = key; bestN = n; } });
    return best;
  }

  function firstName(name) {
    if (/^\+?[\d\s\-().]+$/.test(name)) return name;
    var f = name.split(' ')[0];
    return f.length >= 2 ? f : name;
  }

  function newMember(name, i) {
    return {
      i: i, name: name, short: name, msgs: 0, texts: 0, words: 0, emojis: 0, emo: new Map(),
      swears: 0, sw: new Map(), laughs: 0, laughsGot: 0, questions: 0, caps: 0,
      media: 0, mt: { photo: 0, video: 0, audio: 0, sticker: 0, gif: 0, doc: 0, contact: 0, media: 0 },
      links: 0, deleted: 0, edited: 0, polls: 0, locations: 0, night: 0, morning: 0,
      voids: 0, maxRun: 0, maxRunT: 0, starts: 0, kills: 0, replies: [],
      longest: 0, longestT: 0, wmap: new Map()
    };
  }

  function compute(P, opts) {
    opts = opts || {};
    var year = opts.year == null ? 'all' : opts.year;
    var msgs = year === 'all' ? P.messages : P.messages.filter(function (m) {
      return new Date(m.t).getUTCFullYear() === year;
    });
    var n = msgs.length;
    if (!n) return null;

    var M = P.members.map(newMember);
    var hours = new Array(24).fill(0), wdays = new Array(7).fill(0);
    var monthMap = new Map(), dayMap = new Map();
    var gEmo = new Map(), gWords = new Map(), gSw = new Map(), domains = new Map(), pairs = new Map();
    var totalWords = 0, totalSwears = 0, totalEmojis = 0, totalLinks = 0;
    var isLaugh = new Uint8Array(n);
    var latestNight = null, runS = -1, runLen = 0, runT = 0;
    var j, k, m, p, d, toks, tok;

    for (j = 0; j < n; j++) {
      m = msgs[j]; p = M[m.s]; d = new Date(m.t);
      var h = d.getUTCHours();
      p.msgs++; hours[h]++; wdays[(d.getUTCDay() + 6) % 7]++;
      bump(monthMap, d.getUTCFullYear() * 12 + d.getUTCMonth());
      bump(dayMap, Math.floor(m.t / DAY));
      if (h < CFG.nightEnd) {
        p.night++;
        var mod = h * 60 + d.getUTCMinutes();
        if (!latestNight || mod > latestNight.mod) latestNight = { mod: mod, m: p, t: m.t };
      } else if (h < CFG.morningEnd) p.morning++;
      if (m.edited) p.edited++;

      if (m.type === 'media') { p.media++; p.mt[m.sub || 'media']++; }
      else if (m.type === 'deleted') p.deleted++;
      else if (m.type === 'poll') p.polls++;
      else if (m.type === 'location') p.locations++;
      else if (m.type === 'text') {
        var text = m.text || '';
        p.texts++;
        var urls = text.match(URL_RE);
        if (urls) {
          p.links += urls.length; totalLinks += urls.length;
          for (k = 0; k < urls.length; k++) { var dm = domainOf(urls[k]); if (dm) bump(domains, dm); }
        }
        var plain = urls ? text.replace(URL_RE, ' ') : text;
        var lower = plain.toLowerCase();
        toks = lower.match(WORD_RE) || [];
        p.words += toks.length; totalWords += toks.length;
        if (toks.length > p.longest) { p.longest = toks.length; p.longestT = m.t; }

        var em = plain.match(EMOJI_RE);
        if (em) {
          p.emojis += em.length; totalEmojis += em.length;
          for (k = 0; k < em.length; k++) {
            var key = em[k].replace(/️/g, '');
            var rec = gEmo.get(key);
            if (!rec) { rec = { n: 0, forms: new Map() }; gEmo.set(key, rec); }
            rec.n++; bump(rec.forms, em[k]); bump(p.emo, key);
          }
        }

        var laughToks = 0;
        for (k = 0; k < toks.length; k++) if (isLaughTok(toks[k])) laughToks++;
        if (laughToks || LAUGH_EMOJI.test(plain)) { isLaugh[j] = 1; p.laughs++; }
        if (plain.indexOf('?') >= 0) p.questions++;
        var letters = plain.replace(NON_LETTER, '');
        if (letters.length >= 5 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()
          && !(toks.length && laughToks === toks.length)) p.caps++;

        SWEAR_RE.lastIndex = 0;
        var sm;
        while ((sm = SWEAR_RE.exec(lower))) {
          var sw = sm[2].replace(/\s+/g, ' ');
          p.swears++; totalSwears++; bump(p.sw, sw); bump(gSw, sw);
        }

        for (k = 0; k < toks.length; k++) {
          tok = toks[k];
          if (tok.length < 3 || STOP.has(tok) || /^\d+$/.test(tok) || isLaughTok(tok)) continue;
          bump(gWords, tok); bump(p.wmap, tok);
        }
      }

      if (j > 0) {
        var prev = msgs[j - 1], gap = m.t - prev.t;
        if (prev.s === m.s) {
          if (gap >= CFG.voidGap && gap < CFG.silence) p.voids++;
        } else {
          if (gap <= CFG.replyMax) p.replies.push(gap);
          if (gap <= CFG.duoGap) bump(pairs, Math.min(prev.s, m.s) * 4096 + Math.max(prev.s, m.s));
        }
        if (gap >= CFG.silence) { p.starts++; M[prev.s].kills++; }
      }
      if (m.s === runS) runLen++; else { runS = m.s; runLen = 1; runT = m.t; }
      if (runLen > p.maxRun) { p.maxRun = runLen; p.maxRunT = runT; }
    }

    // The comedian: each laugh is credited to the most recent non-laugh
    // message by someone else, sent at most 3 minutes earlier.
    var credited = new Set();
    for (j = 0; j < n; j++) {
      if (!isLaugh[j]) continue;
      var laugher = msgs[j].s;
      for (k = j - 1; k >= 0 && k >= j - 8; k--) {
        if (msgs[j].t - msgs[k].t > CFG.laughWin) break;
        if (msgs[k].s === laugher || isLaugh[k]) continue;
        var ck = k * 4096 + laugher;
        if (!credited.has(ck)) { credited.add(ck); M[msgs[k].s].laughsGot++; }
        break;
      }
    }

    var people = M.filter(function (x) { return x.msgs > 0; });
    var firsts = {};
    people.forEach(function (x) { var f = firstName(x.name); firsts[f] = (firsts[f] || 0) + 1; });
    people.forEach(function (x) { var f = firstName(x.name); x.short = firsts[f] > 1 ? x.name : f; });

    function rank(fn, min) {
      return people.map(function (x) { return { m: x, n: fn(x) }; })
        .filter(function (r) { return r.n >= (min || 1); })
        .sort(function (a, b) { return b.n - a.n; });
    }

    // Days, streaks and silences.
    var dayNums = Array.from(dayMap.keys()).sort(function (a, b) { return a - b; });
    var busiest = null;
    dayMap.forEach(function (c, dn) { if (!busiest || c > busiest.n) busiest = { day: dn, n: c }; });
    var onDay = new Map();
    msgs.forEach(function (x) { if (Math.floor(x.t / DAY) === busiest.day) bump(onDay, x.s); });
    var bTop = topOf(onDay);
    busiest.t = busiest.day * DAY;
    busiest.top = bTop == null ? null : { m: M[bTop], n: onDay.get(bTop) };

    var streak = { len: 0 }, cur = 0, from = 0;
    for (j = 0; j < dayNums.length; j++) {
      if (j && dayNums[j] === dayNums[j - 1] + 1) cur++; else { cur = 1; from = dayNums[j]; }
      if (cur > streak.len) streak = { len: cur, from: from * DAY, to: dayNums[j] * DAY };
    }
    var silence = { ms: 0 };
    for (j = 1; j < n; j++) {
      var g2 = msgs[j].t - msgs[j - 1].t;
      if (g2 > silence.ms) silence = { ms: g2, from: msgs[j - 1].t, to: msgs[j].t };
    }

    var firstT = msgs[0].t, lastT = msgs[n - 1].t;
    var spanDays = Math.floor(lastT / DAY) - Math.floor(firstT / DAY) + 1;

    // Month / year series for the timeline slide.
    var fm = new Date(firstT).getUTCFullYear() * 12 + new Date(firstT).getUTCMonth();
    var lm = new Date(lastT).getUTCFullYear() * 12 + new Date(lastT).getUTCMonth();
    var series = [], mode;
    if (year !== 'all' || lm - fm <= 17) {
      mode = 'month';
      var s0 = year !== 'all' ? year * 12 : fm, s1 = year !== 'all' ? year * 12 + 11 : lm;
      for (k = s0; k <= s1; k++) series.push({ key: k, y: Math.floor(k / 12), mo: k % 12, n: monthMap.get(k) || 0, live: k >= fm && k <= lm });
    } else {
      mode = 'year';
      var y0 = Math.floor(fm / 12), y1 = Math.floor(lm / 12);
      for (k = y0; k <= y1; k++) {
        var sum = 0;
        for (var mo = 0; mo < 12; mo++) sum += monthMap.get(k * 12 + mo) || 0;
        series.push({ key: k, y: k, n: sum, live: true });
      }
    }
    var liveSeries = series.filter(function (x) { return x.live; });
    var peak = liveSeries.reduce(function (a, b) { return b.n > a.n ? b : a; }, liveSeries[0]);
    var inner = liveSeries.length >= 5 ? liveSeries.slice(1, -1) : liveSeries;
    var quiet = inner.reduce(function (a, b) { return b.n < a.n ? b : a; }, inner[0]);

    var peakHour = hours.indexOf(Math.max.apply(null, hours));
    var peakDay = wdays.indexOf(Math.max.apply(null, wdays));

    // Talking to the void + the record monologue.
    var voids = rank(function (x) { return x.voids; });
    var mono = people.reduce(function (a, b) { return b.maxRun > a.maxRun ? b : a; }, people[0]);

    // Swears.
    var swears = rank(function (x) { return x.swears; }).map(function (r) {
      r.fav = topOf(r.m.sw); return r;
    });

    // Emojis.
    var emojis = Array.from(gEmo.entries()).sort(function (a, b) { return b[1].n - a[1].n; }).slice(0, 5)
      .map(function (e) { return { e: topOf(e[1].forms), n: e[1].n }; });

    // Reply speed (median, people with at least 12 replies).
    var speed = people.filter(function (x) { return x.replies.length >= 12; })
      .map(function (x) { return { m: x, v: median(x.replies) }; })
      .sort(function (a, b) { return a.v - b.v; });

    // Duos.
    var duos = Array.from(pairs.entries()).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 3)
      .map(function (e) { return { a: M[Math.floor(e[0] / 4096)], b: M[e[0] % 4096], n: e[1] }; });

    // Words of the year + each person's signature word.
    var words = Array.from(gWords.entries()).filter(function (e) { return e[1] >= 3; })
      .sort(function (a, b) { return b[1] - a[1]; }).slice(0, 10)
      .map(function (e) { return { w: e[0], n: e[1] }; });
    var taken = new Set(), signature = [];
    people.slice().sort(function (a, b) { return b.msgs - a.msgs; }).slice(0, 8).forEach(function (x) {
      if (x.words < 40) return;
      var base = x.words / Math.max(1, totalWords), best = null;
      x.wmap.forEach(function (c, w) {
        if (c < 3 || taken.has(w)) return;
        var share = c / (gWords.get(w) || c);
        if (share < 0.4) return;
        var lift = share / base;
        if (lift < 1.3) return;
        var score = lift * Math.log(1 + c) * share;
        if (!best || score > best.score) best = { w: w, n: c, score: score };
      });
      if (best) { taken.add(best.w); signature.push({ m: x, w: best.w, n: best.n }); }
    });

    // Media and link awards (iPhone exports name the media type; Android
    // "without media" exports only say "<Media omitted>").
    function tile(kind, title, unit, fn) {
      var r = rank(fn);
      if (r.length && r[0].n >= 2) return { kind: kind, title: title, unit: unit, r: r };
      return null;
    }
    var content = [
      tile('photo', 'Photo dump', 'photos', function (x) { return x.mt.photo; }),
      tile('sticker', 'Sticker spammer', 'stickers', function (x) { return x.mt.sticker; }),
      tile('audio', 'Podcaster', 'voice notes', function (x) { return x.mt.audio; }),
      tile('link', 'Link dealer', 'links', function (x) { return x.links; }),
      tile('media', 'Meme dealer', 'photos & videos', function (x) { return x.mt.media; }),
      tile('video', 'Director', 'videos', function (x) { return x.mt.video; }),
      tile('gif', 'GIF lord', 'GIFs', function (x) { return x.mt.gif; }),
      tile('poll', 'Poll master', 'polls', function (x) { return x.polls; })
    ].filter(Boolean).slice(0, 4);

    var essay = people.filter(function (x) { return x.texts >= 30; })
      .map(function (x) { return { m: x, n: x.words / x.texts }; })
      .sort(function (a, b) { return b.n - a.n; });
    var fame = [
      tile('deleted', 'Most suspicious', 'deleted messages', function (x) { return x.deleted; }),
      tile('caps', 'CAPS LOCK champion', 'shouty messages', function (x) { return x.caps; }),
      tile('questions', 'Most curious', 'questions asked', function (x) { return x.questions; }),
      essay.length ? { kind: 'essay', title: 'Essay writer', unit: 'words per message', r: essay, decimals: 1 } : null,
      tile('edited', 'Second thoughts', 'edited messages', function (x) { return x.edited; })
    ].filter(Boolean).slice(0, 4);

    var topDomain = null;
    domains.forEach(function (c, dmn) { if (!topDomain || c > topDomain.n) topDomain = { d: dmn, n: c }; });

    // Group name changes: the name at the start of the period, then every rename in it.
    var names = null;
    (function () {
      var y0 = year === 'all' ? -Infinity : Date.UTC(year, 0, 1), y1 = year === 'all' ? Infinity : Date.UTC(year + 1, 0, 1);
      var before = null, inside = [];
      (P.events || []).forEach(function (e) { if (e.t < y0) before = e; else if (e.t < y1) inside.push(e); });
      var renames = inside.filter(function (e) { return e.type === 'rename'; });
      if (!renames.length) return;
      var byName = {};
      M.forEach(function (x) { byName[x.name] = x.short; });
      function who(b) { return byName[b] || b; }
      var items = [], startName = before ? before.to : inside[0].type === 'rename' ? inside[0].from : '';
      if (startName) items.push({ name: startName, start: true });
      inside.forEach(function (e) {
        if (items.length && items[items.length - 1].name === e.to) return;
        items.push({ name: e.to, t: e.t, by: who(e.by), created: e.type === 'created' });
      });
      var count = new Map();
      renames.forEach(function (e) { bump(count, who(e.by)); });
      var top = topOf(count);
      names = { items: items, changes: renames.length, top: top ? { by: top, n: count.get(top) } : null };
    })();

    var hasClock12 = !!P.clock12;

    return {
      cfg: CFG,
      year: year,
      label: year === 'all' ? 'All time' : String(year),
      group: opts.group || P.groupName || 'Our group chat',
      clock12: hasClock12,
      total: n, wordTotal: totalWords, emojiTotal: totalEmojis, swearTotal: totalSwears, linkTotal: totalLinks,
      firstT: firstT, lastT: lastT, spanDays: spanDays, activeDays: dayMap.size,
      perDay: n / spanDays, minutesPer: spanDays * 1440 / n,
      people: people.slice().sort(function (a, b) { return b.msgs - a.msgs; }),
      yappers: rank(function (x) { return x.msgs; }),
      hours: hours, weekdays: wdays, peakHour: peakHour, peakDay: peakDay,
      series: series, seriesMode: mode, peak: peak, quiet: quiet,
      busiest: busiest, streak: streak, silence: silence,
      voids: voids, monologue: { m: mono, n: mono.maxRun, t: mono.maxRunT },
      swears: swears, topSwear: topOf(gSw),
      comedians: rank(function (x) { return x.laughsGot; }),
      laughers: rank(function (x) { return x.laughs; }),
      emojis: emojis, emojiFans: rank(function (x) { return x.emojis; }),
      owls: rank(function (x) { return x.night; }), latestNight: latestNight,
      birds: rank(function (x) { return x.morning; }),
      starters: rank(function (x) { return x.starts; }),
      killers: rank(function (x) { return x.kills; }),
      speed: speed, duos: duos, topWords: words, signature: signature,
      content: content, fame: fame, topDomain: topDomain, names: names,
      longest: people.reduce(function (a, b) { return b.longest > a.longest ? b : a; }, people[0])
    };
  }

  function years(P) {
    var map = new Map();
    P.messages.forEach(function (m) { bump(map, new Date(m.t).getUTCFullYear()); });
    return Array.from(map.entries()).sort(function (a, b) { return b[0] - a[0]; })
      .map(function (e) { return { year: e[0], n: e[1] }; });
  }

  var api = { compute: compute, years: years, isLaughTok: isLaughTok, CFG: CFG, swearRe: SWEAR_RE };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RewindStats = api;
})(typeof self !== 'undefined' ? self : this);

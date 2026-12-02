/*! Group Chat Rewind — demo.js
 * Generates a made-up iPhone-style export for "The Crew 🛶" so anyone can try
 * the rewind without their own chat. Every person and message is fictional.
 */
(function (root) {
  'use strict';

  var MIN = 60e3, DAY = 86400e3, LRM = '‎';

  function mulberry(seed) {
    return function () {
      seed |= 0; seed = seed + 0x6D2B79F5 | 0;
      var t = Math.imul(seed ^ seed >>> 15, 1 | seed);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  var CREW = [
    { name: 'Marco', w: 30, run: 0.42, reply: 22, emo: ['😂', '💀', '🔥'], emoP: 0.16, night: 3,
      lines: ['raga stasera che si fa', 'bro sei serio', 'raga chi c\'è domani', 'no vabbè', 'bro ho fame',
        'raga vi giuro', 'chi viene in centro?', 'bro', 'ma raga', 'sto arrivando', '5 minuti', 'raga calcetto domani?',
        'ci sta', 'top', 'sono morto', 'bro che ore sono', 'raga ho finito i compiti finalmente', 'andiamo da Ale?',
        'raga ma avete visto', 'bro fidati', 'raga pizza?', 'easy', 'bro ma perché', 'raga io ci sono'],
      swears: ['wtf', 'wtf bro'], swearP: 0.04, gif: 0.03 },
    { name: 'Giulia 🌸', w: 21, run: 0.3, reply: 35, emo: ['😭', '💅', '✨'], emoP: 0.3, joke: 0.55, edit: 0.03,
      lines: ['literally the best day of my life', 'amo', 'I\'m literally crying', 'ok but hear me out',
        'plot twist: nessuno ha studiato', 'amo questa chat', 'ragazzi ho fatto una cosa stupidissima',
        'breaking news: Tommi ha risposto', 'vi amo ma siete scemi', 'sono letteralmente un genio', 'storytime',
        'not me inciampando davanti a tutta la classe', 'the audacity', 'chi ha mangiato la mia merenda',
        'literally nessuno:\nMarco: raga', 'amo amo amo', 'la prof oggi era literally on fire',
        'raga ho un\'idea geniale', 'it\'s giving drama', 'immaginate'] },
    { name: 'Luca', w: 11, run: 0.25, reply: 70, emo: ['👀'], emoP: 0.05,
      lines: ['guys', 'boh', 'qualcuno?', 'ok', 'boh io vado', 'vabbè', 'guys domani c\'è verifica?', 'boh ragazzi',
        'ci sono io comunque', 'guys che si fa', 'boh decidete voi', 'ok guys'],
      voidLines: ['guys??', 'hello?', 'qualcuno?', 'ok nessuno', 'va bene ciao', 'anyone up?', 'ok cool',
        'guys sono serio', 'vabbè chiedo a mia madre', 'raga?? 🙃', 'ok parlo da solo'] },
    { name: 'Sofia', w: 16, run: 0.3, reply: 40, emo: ['✨', '❤️', '🥹'], emoP: 0.35, morning: 3, photo: 0.14, video: 0.03,
      lines: ['a che ora domani?', 'chi ha gli appunti di storia?', 'buongiorno ✨', 'amore ma dove sei?',
        'che si fa sabato?', 'qualcuno ha visto il mio caricatore?', 'ok ma che outfit?', 'vi mando le foto',
        'siete pronti?', 'che bello oggi', 'ma davvero?', 'dove ci vediamo?', 'quando parte il treno?', 'amore',
        'chi porta le casse?', 'raga ma avete fatto gli esercizi?', 'ci siete stasera?'] },
    { name: 'Tommi', w: 8, run: 0.35, reply: 380, emo: ['🗿'], emoP: 0.08, sticker: 0.22, deleted: 0.03,
      lines: ['ZIO', 'NOOOO', 'RAGA', 'ok', 'si', 'COSA', 'zio scusate ero a calcio', 'ARRIVO', 'ma che', 'BASTA',
        'zio non ci credo', 'ok zio', 'ZIO MA SIETE SCEMI', 'scusate ho visto ora', 'CHE COSA'] },
    { name: 'Ale', w: 14, run: 0.32, reply: 45, emo: ['🤡', '😂'], emoP: 0.12, link: 0.13, audio: 0.07, video: 0.03,
      lines: ['guardate questo', 'che palle la scuola', 'domani sciopero?', 'chi gioca stasera', 'raga il bus',
        'ok ma il weekend?', 'io porto le patatine', 'ma che ore sono', 'mio fratello mi ha rubato le cuffie',
        'chi ha netflix'],
      swears: ['porca miseria', 'damn', 'wtf', 'merda il bus', 'porca miseria raga', 'shit ho dimenticato tutto',
        'damn ok', 'che cazzata'], swearP: 0.2 }
  ];
  var LAUGHS = ['AHAHAHAH', 'ahahahah', 'ahahaha', '😭😭😭', '💀💀', 'AHAHAHAHAHAH', 'LMAO', 'ahahah ti odio',
    'sto piangendo 😭', 'ahahahahah no', 'HAHAHAHA', 'ahahah basta'];
  var MARCO_2AM = ['raga', 'ma secondo voi', 'tipo', 'se un pesce', 'vive in acqua', 'sa di essere bagnato?',
    'no aspettate', 'ci ho pensato', 'tipo noi', 'siamo nell\'aria', 'quindi', 'siamo pesci', 'dell\'aria',
    'raga', 'raga rispondete', 'sto avendo un\'illuminazione', 'tipo', 'il cielo', 'è il nostro mare',
    'e gli aerei', 'sono tipo', 'balene', 'oddio', 'devo scriverlo', 'ok', 'raga', 'domani ve lo rispiego',
    'non dormo', 'ok basta', 'buonanotte', 'anzi no', 'un\'ultima cosa', 'i pinguini', 'sono uccelli', 'che nuotano',
    'tutto torna', 'notte'];

  function build() {
    var R = mulberry(20261202);
    var out = [];
    var GROUP = 'The Crew 🛶';
    function pad(x) { return x < 10 ? '0' + x : '' + x; }
    function stamp(t) {
      var d = new Date(t);
      return '[' + pad(d.getUTCDate()) + '/' + pad(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear() + ', '
        + pad(d.getUTCHours()) + ':' + pad(d.getUTCMinutes()) + ':' + pad(d.getUTCSeconds()) + ']';
    }
    function emit(t, who, text) { out.push(stamp(t) + ' ' + who + ': ' + text); }
    function pick(a) { return a[Math.floor(R() * a.length)]; }
    function gauss() { return Math.sqrt(-2 * Math.log(R() + 1e-9)) * Math.cos(2 * Math.PI * R()); }

    var t0 = Date.UTC(2025, 10, 3, 18, 2, 11);
    emit(t0, GROUP, LRM + 'Messages and calls are end-to-end encrypted. Only people in this chat can read, listen to, or share them.');
    emit(t0, GROUP, LRM + 'Marco created group “Compiti 4B 📚”');
    emit(t0 + 1000, GROUP, LRM + 'Marco added Giulia 🌸, Luca, Sofia, Tommi and Ale');

    function weightFor(p, hour) {
      var w = p.w;
      if (hour < 5) w *= p.night || 0.25;
      if (hour >= 6 && hour < 9) w *= p.morning || 0.5;
      return w;
    }
    function pickSpeaker(not, hour) {
      var tot = 0, i;
      for (i = 0; i < CREW.length; i++) if (CREW[i] !== not) tot += weightFor(CREW[i], hour);
      var r = R() * tot;
      for (i = 0; i < CREW.length; i++) {
        if (CREW[i] === not) continue;
        r -= weightFor(CREW[i], hour);
        if (r <= 0) return CREW[i];
      }
      return CREW[0];
    }
    function line(p) {
      var r = R();
      if (p.photo && r < p.photo) return LRM + 'image omitted';
      r = R();
      if (p.sticker && r < p.sticker) return LRM + 'sticker omitted';
      r = R();
      if (p.audio && r < p.audio) return LRM + 'audio omitted';
      r = R();
      if (p.video && r < p.video) return LRM + 'video omitted';
      if (p.gif && R() < p.gif) return LRM + 'GIF omitted';
      if (R() < (p.deleted || 0.003)) return LRM + 'This message was deleted.';
      if (p.link && R() < p.link) {
        var k = R(), id = Math.floor(R() * 1e7) % 100;   // made-up links that point nowhere real
        var url = k < 0.7 ? 'https://vm.tiktok.com/demo-' + id + '/'
          : k < 0.9 ? 'https://www.instagram.com/reel/demo-' + id + '/'
            : 'https://youtu.be/demo-' + id;
        return R() < 0.5 ? url : pick(['guardate ', 'raga ', 'AHAHAH ']) + url;
      }
      var s = (p.swears && R() < p.swearP) ? pick(p.swears) : pick(p.lines);
      if (R() < 0.02) s += '\n' + pick(p.lines);
      if (R() < p.emoP) s += ' ' + pick(p.emo) + (R() < 0.3 ? pick(p.emo) : '');
      if (p.edit && R() < p.edit) s += ' ' + LRM + '<This message was edited>';
      return s;
    }
    function hourWeights(h) {
      return [0.5, 0.3, 0.15, 0.05, 0.02, 0.02, 0.06, 0.3, 0.35, 0.2, 0.2, 0.3, 0.5, 0.9, 1, 0.8, 0.9, 1, 1.1, 1,
        1.25, 1.6, 1.8, 1.2][h];
    }
    function sessionStart(day) {
      var tot = 0, h;
      for (h = 0; h < 24; h++) tot += hourWeights(h);
      var r = R() * tot;
      for (h = 0; h < 24; h++) { r -= hourWeights(h); if (r <= 0) break; }
      return day + Math.min(h, 23) * 3600e3 + Math.floor(R() * 3600e3);
    }

    function session(t, len) {
      var hour = new Date(t).getUTCHours();
      var who = pickSpeaker(null, hour), joke = false;
      for (var i = 0; i < len; i++) {
        var text;
        if (joke && who !== CREW[1] && R() < 0.75) text = pick(LAUGHS);
        else if (R() < 0.04) text = pick(LAUGHS);
        else text = line(who);
        joke = who === CREW[1] && R() < who.joke;
        emit(t, who.name, text);
        var next = R() < who.run ? who : pickSpeaker(who, hour);
        if (joke && next === CREW[1]) next = pickSpeaker(CREW[1], hour);
        var gap = next === who ? 3 + R() * 22 : next.reply * Math.exp(gauss() * 0.8);
        if (joke) gap = 4 + R() * 40;
        t += Math.round(gap * 1000);
        who = next;
      }
      return t;
    }

    function voidEpisode(t) {
      var luca = CREW[2], k = 2 + Math.floor(R() * 4);
      for (var i = 0; i < k; i++) {
        emit(t, luca.name, pick(luca.voidLines));
        t += Math.round((6 + R() * 38) * MIN);
      }
      return t;
    }

    var season = [0.8, 0.55, 0.75, 0.85, 0.95, 1.15, 1.5, 1.1, 1.0, 0.95, 0.9, 1.0];
    var start = Date.UTC(2025, 10, 3), end = Date.UTC(2026, 10, 30);
    var SPIKE = Date.UTC(2026, 6, 18), QUIET_A = Date.UTC(2026, 7, 9), QUIET_B = Date.UTC(2026, 7, 18);
    var RAMBLE = Date.UTC(2026, 2, 14, 2, 3, 0);
    var RENAMES = [[Date.UTC(2026, 0, 12, 9, 41), 'Giulia 🌸', 'Ex compiti 4B'],
      [Date.UTC(2026, 2, 14, 11, 20), 'Ale', 'Pesci dell\u2019aria 🐟'],
      [Date.UTC(2026, 4, 2, 9, 15), 'Tommi', 'CALCETTO GIOVEDÌ'],
      [Date.UTC(2026, 6, 18, 6, 50), 'Sofia', 'Interrail 2026 🚂'],
      [Date.UTC(2026, 8, 9, 10, 5), 'Marco', 'Crew 🛶'],
      [Date.UTC(2026, 10, 1, 9, 30), 'Marco', GROUP]];

    for (var day = start; day <= end; day += DAY) {
      if (day >= QUIET_A && day < QUIET_B) continue;
      var dd = new Date(day), wd = dd.getUTCDay();
      var lam = 1.5 * season[dd.getUTCMonth()] * (wd === 0 || wd === 6 ? 1.35 : 1);
      var k = 0, L = Math.exp(-lam), pr = 1;
      do { k++; pr *= R(); } while (pr > L);
      k -= 1;
      if (day === SPIKE) k = 16;
      var starts = [];
      for (var s = 0; s < k; s++) starts.push(sessionStart(day));
      starts.sort(function (a, b) { return a - b; });
      var busyUntil = day;
      var events = [];
      if (R() < 0.17) events.push({ t: sessionStart(day), v: true });
      starts.forEach(function (st) { events.push({ t: st, v: false }); });
      if (day === Date.UTC(2026, 2, 14)) events.push({ t: RAMBLE, ramble: true });
      RENAMES.forEach(function (r) { if (r[0] >= day && r[0] < day + DAY) events.push({ t: r[0], rename: r }); });
      events.sort(function (a, b) { return a.t - b.t; });
      events.forEach(function (ev) {
        var st = Math.max(ev.t, busyUntil + 40 * MIN + Math.floor(R() * 90 * MIN));
        if (st >= day + DAY) return;
        if (ev.rename) {
          if (ev.t > busyUntil) { emit(ev.t, GROUP, LRM + ev.rename[1] + ' changed the group name to “' + ev.rename[2] + '”'); busyUntil = ev.t + 60e3; }
          else emit(busyUntil + 30e3, GROUP, LRM + ev.rename[1] + ' changed the group name to “' + ev.rename[2] + '”');
          return;
        }
        if (ev.ramble) {
          for (var q = 0; q < MARCO_2AM.length; q++) { emit(st, 'Marco', MARCO_2AM[q]); st += 4000 + Math.floor(R() * 20000); }
          busyUntil = st;
        } else if (ev.v) busyUntil = voidEpisode(st);
        else busyUntil = session(st, 4 + Math.floor(-Math.log(R() + 1e-9) * (day === SPIKE ? 45 : 16)));
      });
    }

    return { text: out.join('\n'), fileName: 'WhatsApp Chat - ' + GROUP + '.zip' };
  }

  var api = { build: build };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RewindDemo = api;
})(typeof self !== 'undefined' ? self : this);

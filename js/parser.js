/*! Group Chat Rewind — parser.js
 * Turns a WhatsApp "Export chat" text file into clean message records.
 * Handles iPhone and Android exports, day-first / month-first / ISO dates,
 * 12 h and 24 h clocks, multi-line messages, media, deleted and edited
 * messages, and system notices in English and Italian (plus common others).
 * Runs in the browser (window.RewindParser) and in Node (for tests).
 */
(function (root) {
  'use strict';

  // Invisible direction marks WhatsApp sprinkles into exports.
  var INVIS = /[​‎‏‪-‮⁦-⁩﻿]/g;
  var LEAD_MARK = /^[‎‏]/;

  // [31/12/23, 23:59:59] Name: text      (iPhone)
  var HEAD_IOS = /^[‎‏﻿]*\[(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp]\.?\s*[Mm]\.?)?\]\s?(.*)$/;
  // 31/12/23, 23:59 - Name: text          (Android)
  var HEAD_AND = /^[‎‏﻿]*(\d{1,4})[\/.\-](\d{1,2})[\/.\-](\d{1,4}),?\s+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?\s*([AaPp]\.?\s*[Mm]\.?)?\s*[-–—]\s(.*)$/;

  var EDITED = /\s*<(?:this message was edited|questo messaggio è stato modificato|messaggio modificato|se editó este mensaje|diese nachricht wurde bearbeitet|ce message a été modifié|edited|modificato)>\s*$/i;
  var DELETED = /^(?:this message was deleted|you deleted this message|questo messaggio è stato eliminato|hai eliminato questo messaggio|messaggio eliminato|se eliminó este mensaje|eliminaste este mensaje|diese nachricht wurde gelöscht|ce message a été supprimé|this message was deleted by admin.*|.*eliminato da un amministratore)\.?$/i;

  var MEDIA_RULES = [
    [/^<(?:media\s+omitted|media\s+omessi|multimedia\s+omitido|medien\s+ausgeschlossen|médias\s+omis|mídia\s+oculta|media\s+weggelaten)>$/i, 'media'],
    [/^(?:image|photo|immagine|foto|imagen|bild|imagem)\s+(?:omitted|omess[ao]|omitid[ao]|weggelassen|omise|ocultad[ao])$/i, 'photo'],
    [/^(?:video|vídeo)\s+(?:omitted|omess[oa]|omitido|weggelassen|omise|ocultado)$/i, 'video'],
    [/^(?:audio|áudio|voice\s+message|messaggio\s+vocale)\s+(?:omitted|omess[oa]|omitido|weggelassen|omis|ocultado)$/i, 'audio'],
    [/^sticker\s+(?:omitted|omess[oa]|omitido|weggelassen|omis|ocultado)$/i, 'sticker'],
    [/^gif\s+(?:omitted|omess[ao]|omitido|weggelassen|omis|ocultado)$/i, 'gif'],
    [/(?:document|documento|dokument)\s+(?:omitted|omess[oa]|omitido|weggelassen|omis|ocultado)$/i, 'doc'],
    [/^(?:contact\s+card|scheda\s+(?:del\s+)?contatto|contatto|tarjeta\s+de\s+contacto|vcard)\s+(?:omitted|omess[ao]|omitida)$/i, 'contact'],
    [/view\s+once.*omitted$|visualizzazione\s+singola.*omess[oa]$|una\s+sola\s+vez.*omitid[oa]$/i, 'photo'],
    [/^null$/i, 'media']
  ];
  // Catch-all for any other short placeholder ending in "omitted" / "omesso"...
  // (video notes, view-once, events and whatever WhatsApp adds next).
  var OMITTED = /^<?[^<>\n]{0,48}?\s(?:omitted|omess[aoie]|weggelassen|omitid[oa]s?|omis(?:es)?|omise|ocultad[oa]|oculto)>?\.?$/i;
  function guessKind(s) {
    s = s.toLowerCase();
    if (/sticker/.test(s)) return 'sticker';
    if (/\bgif\b/.test(s)) return 'gif';
    if (/audio|voice|vocale|sprach/.test(s)) return 'audio';
    if (/video/.test(s)) return 'video';
    if (/image|photo|immagin|foto|imagen|bild|imagem/.test(s)) return 'photo';
    if (/document|dokument|\.pdf/.test(s)) return 'doc';
    if (/contact|contatto|contacto|kontakt/.test(s)) return 'contact';
    return 'media';
  }
  var ATTACHED = /^<(?:attached|allegato|adjunto|anexo|angehängt|pièce jointe): (.+)>$|^(.+?) \((?:file attached|file allegato|archivo adjunto|arquivo anexado|datei angehängt|fichier joint)\)$/i;
  var POLL = /^(?:poll|sondaggio|encuesta|enquete|umfrage|sondage):/i;
  var LOCATION = /^(?:location|posizione|ubicación|localização|standort|position|live location shared|posizione in tempo reale condivisa)\b/i;
  var CALL = /^(?:missed (?:group )?(?:voice|video) call|(?:group )?(?:voice|video) call|chiamata (?:vocale|video)(?: di gruppo)? persa|chiamata persa|chiamata (?:vocale|video)|videochiamata persa|llamada perdida)/i;
  var SYSTEM = /end-to-end|crittografat|cifrad|verschlüssel|chiffr|created (?:group|this group)|creato il gruppo|ha creato|\badded\b|ha aggiunto|\bleft$|è uscit|ha abbandonato|\bremoved\b|ha rimosso|changed (?:the |this )?(?:subject|group|settings)|ha cambiato|ha modificato|joined using|si è unit|security code|codice di sicurezza|disappearing messages|messaggi effimeri|changed (?:their|his|her) phone number|pinned a message|ha fissato|you were added|sei stat[oa] aggiunt|now an admin|amministratore|waiting for this message|in attesa di questo messaggio/i;
  // Group renames and creation, e.g. 'Marco changed the group name from "A" to "B"',
  // 'Marco ha cambiato l'oggetto da "A" a "B"', 'Hai cambiato il nome del gruppo in "B"'.
  var RENAME = /^(?:(.+?)\s+)?(?:changed (?:the |this group's )?(?:group )?(?:subject|name)|(?:ha|hai) (?:cambiato|modificato) (?:l['’]oggetto|il nome(?: del gruppo)?))(?:\s+(?:from|da)\s+[“"«](.*?)[”"»])?\s+(?:to|in|a|con)\s+[“"«](.+)[”"»]\s*\.?$/i;
  var CREATED = /^(?:(.+?)\s+)?(?:created (?:the )?group|(?:ha|hai) creato (?:il )?gruppo)\s+[“"«](.+)[”"»]\s*\.?$/i;
  var WAITING = /^(?:waiting for this message|in attesa di questo messaggio|esperando el mensaje)/i;

  function fileKind(name) {
    var n = name.toLowerCase();
    if (/ptt-|-audio-|\.(opus|m4a|aac|mp3|ogg|amr|wav)$/.test(n)) return 'audio';
    if (/stk-|-sticker-|\.webp$/.test(n)) return 'sticker';
    if (/-gif-|\.gif$/.test(n)) return 'gif';
    if (/vid-|-video-|\.(mp4|mov|3gp|mkv|avi)$/.test(n)) return 'video';
    if (/img-|-photo-|\.(jpe?g|png|heic|heif)$/.test(n)) return 'photo';
    if (/\.vcf$/.test(n)) return 'contact';
    return 'doc';
  }

  function classify(text) {
    var edited = false;
    if (EDITED.test(text)) { edited = true; text = text.replace(EDITED, ''); }
    var first = text.split('\n')[0].trim();
    if (DELETED.test(first)) return { type: 'deleted', edited: edited };
    for (var i = 0; i < MEDIA_RULES.length; i++) {
      if (MEDIA_RULES[i][0].test(first)) return { type: 'media', sub: MEDIA_RULES[i][1], edited: edited };
    }
    if (first.length <= 80 && OMITTED.test(first)) return { type: 'media', sub: guessKind(first), edited: edited };
    var a = ATTACHED.exec(first);
    if (a) return { type: 'media', sub: fileKind(a[1] || a[2] || ''), edited: edited };
    if (POLL.test(first)) return { type: 'poll', edited: edited };
    if (LOCATION.test(first) && /https?:|maps|tempo reale|live/i.test(text)) return { type: 'location', edited: edited };
    if (CALL.test(first)) return { type: 'call', edited: edited };
    return { type: 'text', text: text, edited: edited };
  }

  function cleanName(s) {
    return s.replace(INVIS, '').replace(/^~\s*/, '').replace(/\s+/g, ' ').trim();
  }

  function actor(a) {
    a = a ? cleanName(a) : '';
    return !a || /^(?:you|hai|tu)$/i.test(a) ? 'You' : a;
  }
  function nameEvent(line) {
    var m = RENAME.exec(line);
    if (m) return { type: 'rename', by: actor(m[1]), from: m[2] || '', to: m[3].trim() };
    m = CREATED.exec(line);
    if (m) return { type: 'created', by: actor(m[1]), to: m[2].trim() };
    return null;
  }

  function stamp(r, order) {
    var y, mo, d;
    if (order === 'ymd') { y = r.a; mo = r.b; d = r.c; }
    else if (order === 'dmy') { d = r.a; mo = r.b; y = r.c; }
    else { mo = r.a; d = r.b; y = r.c; }
    if (y < 100) y += 2000;
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 2000 || y > 2100) return NaN;
    var h = r.h;
    if (r.ap) {
      var pm = /p/i.test(r.ap);
      if (h === 12) h = pm ? 12 : 0; else if (pm) h += 12;
    }
    if (h > 23 || r.mi > 59) return NaN;
    // "Wall clock" time stored as if it were UTC: no DST surprises.
    return Date.UTC(y, mo - 1, d, h, r.mi, r.s);
  }

  function pickOrder(recs) {
    var ymd = 0, dayFirst = 0, monthFirst = 0, i, r;
    for (i = 0; i < recs.length; i++) {
      r = recs[i];
      if (r.al === 4 || r.a > 31) ymd++;
      else if (r.a > 12) dayFirst++;
      else if (r.b > 12) monthFirst++;
    }
    if (ymd > recs.length / 2) return 'ymd';
    if (dayFirst && !monthFirst) return 'dmy';
    if (monthFirst && !dayFirst) return 'mdy';
    if (dayFirst || monthFirst) return dayFirst >= monthFirst ? 'dmy' : 'mdy';
    // Every date is ambiguous (e.g. only days 1-12): pick the reading
    // that keeps the chat in chronological order.
    function backJumps(order) {
      var prev = -Infinity, n = 0;
      for (var k = 0; k < recs.length; k++) {
        var t = stamp(recs[k], order);
        if (isNaN(t)) { n += 2; continue; }
        if (t < prev - 3600e3) n++;
        prev = t;
      }
      return n;
    }
    return backJumps('dmy') <= backJumps('mdy') ? 'dmy' : 'mdy';
  }

  function groupFromFileName(fn) {
    if (!fn) return '';
    var s = String(fn).replace(/^.*[\\\/]/, '').replace(/\.(txt|zip)$/i, '').replace(/\s*\(\d+\)$/, '');
    var m = /^(?:whatsapp chat (?:with|-|–)|chat (?:di |de )?whatsapp (?:con|with|-|–)|conversa do whatsapp com|whatsapp-chat mit|discussion whatsapp avec)\s*(.+)$/i.exec(s);
    return m ? m[1].trim() : '';
  }

  function parse(text, opts) {
    opts = opts || {};
    var lines = String(text).split(/\r\n|\n|\r/);
    var recs = [], cur = null, fmt = null, i, m;

    for (i = 0; i < lines.length; i++) {
      var line = lines[i];
      m = null;
      if (fmt !== 'android') { m = HEAD_IOS.exec(line); if (m && !fmt) fmt = 'ios'; }
      if (!m && fmt !== 'ios') { m = HEAD_AND.exec(line); if (m && !fmt) fmt = 'android'; }
      if (m) {
        cur = {
          a: +m[1], b: +m[2], c: +m[3], al: m[1].length,
          h: +m[4], mi: +m[5], s: m[6] ? +m[6] : 0, ap: m[7] || '', body: m[8]
        };
        recs.push(cur);
      } else if (cur) {
        cur.body += '\n' + line;
      }
    }
    if (!recs.length) return { ok: false, error: 'no-messages', messages: [], members: [] };

    var order = pickOrder(recs);
    var clock12 = recs.some(function (x) { return !!x.ap; });
    var raw = [], subject = '', sysSenders = {}, events = [];
    for (i = 0; i < recs.length; i++) {
      var r = recs[i];
      var t = stamp(r, order);
      if (isNaN(t)) continue;
      var body = r.body, sender = null, rest = body;
      var nameCut = /^([^\n]{1,90}?):(?: |\n|$)/.exec(body);
      if (nameCut) {
        var nm = cleanName(nameCut[1]);
        if (nm && nm.length <= 70 && !/["“”]/.test(nm)) { sender = nm; rest = body.slice(nameCut[0].length); }
      }
      var lrm = LEAD_MARK.test(rest);
      var clean = rest.replace(INVIS, '').trim();
      if (!sender || lrm) {
        var ev = nameEvent(clean.split('\n')[0]);
        if (ev) { ev.t = t; events.push(ev); subject = ev.to; }
      }
      if (!sender) continue; // Android system line
      if (WAITING.test(clean)) continue;
      var c = classify(clean);
      if (c.type === 'text' && lrm && SYSTEM.test(clean)) { sysSenders[sender] = (sysSenders[sender] || 0) + 1; continue; }
      c.t = t; c.name = sender; c.lrm = lrm;
      raw.push(c);
    }

    // iPhone exports attribute notices to the group itself: a "sender" whose
    // lines are nearly all invisible-mark notices is the group, not a person.
    var per = {}, k;
    for (i = 0; i < raw.length; i++) {
      k = raw[i].name;
      per[k] = per[k] || { n: 0, mark: 0 };
      per[k].n++;
      if (raw[i].lrm && raw[i].type === 'text') per[k].mark++;
    }
    var fromFile = groupFromFileName(opts.fileName);
    var pseudo = {};
    for (k in per) {
      if (per[k].mark >= 1 && per[k].mark / per[k].n >= 0.8) pseudo[k] = true;
    }
    // In a group the notices come from the group's name; in a one-to-one
    // chat they come from the other person, who must stay a member.
    var topSys = '', topSysN = 0;
    for (k in sysSenders) if (sysSenders[k] > topSysN) { topSys = k; topSysN = sysSenders[k]; }
    if (!topSys) for (k in pseudo) { topSys = k; break; }

    var members = [], index = {}, messages = [], dropped = 0;
    for (i = 0; i < raw.length; i++) {
      var x = raw[i];
      if (pseudo[x.name] || x.type === 'call') { dropped++; continue; }
      if (!(x.name in index)) { index[x.name] = members.length; members.push(x.name); }
      var msg = { t: x.t, s: index[x.name], type: x.type };
      if (x.sub) msg.sub = x.sub;
      if (x.type === 'text') msg.text = x.text;
      if (x.edited) msg.edited = true;
      messages.push(msg);
    }
    // Exports are chronological, but a stray out-of-order line shouldn't break streak maths.
    messages.sort(function (p, q) { return p.t - q.t; });

    return {
      ok: messages.length > 0,
      error: messages.length ? null : 'no-messages',
      format: fmt,
      dateOrder: order,
      clock12: clock12,
      groupName: fromFile || subject || topSys || '',
      members: members,
      messages: messages,
      events: events.sort(function (p, q) { return p.t - q.t; }),
      skipped: dropped
    };
  }

  var api = { parse: parse, groupFromFileName: groupFromFileName, classify: classify };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.RewindParser = api;
})(typeof self !== 'undefined' ? self : this);

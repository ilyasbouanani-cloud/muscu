(function () {
'use strict';

/* =====================================================================
   Suivi de musculation — tout est stocké dans le localStorage de l'iPhone.
   Aucun compte, aucun serveur.
   ===================================================================== */

var KEY = 'suivi-muscu-v1';
var START_DATE = '2026-11-28';
var TYPES = {
  halt: { label: 'Haltères', unit: 'au total' },
  cote: { label: 'Barre ou machine', unit: 'au total' },
  corps: { label: 'Poids du corps', unit: '' },
  cardio: { label: 'Vitesse et temps (cardio)', unit: '' }
};

/* ---------- Utilitaires ---------- */
function $(s) { return document.querySelector(s); }
function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 8); }
function pad(n) { return String(n).padStart(2, '0'); }
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}
function fmtN(n) { return (Math.round(n * 100) / 100).toString().replace('.', ','); }
function parseN(v) {
  var t = String(v == null ? '' : v).trim().replace(',', '.');
  if (t === '') return null;
  var n = parseFloat(t);
  return isFinite(n) ? n : null;
}
function todayISO() {
  var d = new Date();
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function fmtDate(iso) { return iso ? iso.split('-').reverse().join('/') : ''; }

/* ---------- Données de départ (valeurs au 28/11/2026, toutes modifiables) ---------- */
function seed() {
  var parts = [], exs = [];
  function P(name, note) {
    var p = { id: uid(), name: name, note: note || '', order: parts.length };
    parts.push(p);
    return p.id;
  }
  function E(pid, name, type, weight, o) {
    o = o || {};
    exs.push({
      id: uid(), partId: pid, name: name, type: type,
      weight: weight == null ? null : weight,
      values: o.values || [], startText: o.startText || '',
      note: o.note || '', group: o.group || '',
      sets: 4, reps: 10, weightDate: START_DATE,
      order: exs.filter(function (x) { return x.partId === pid; }).length
    });
  }
  var p, g;

  p = P('Pectoraux');
  g = 'Pectoraux avec haltères et pompes';
  E(p, 'Développé couché avec haltères', 'halt', 32, { group: g });
  E(p, 'Butterfly sur banc avec haltères', 'halt', 16, { group: g });
  E(p, 'Pull-over avec haltère', 'halt', 26, { group: g });
  E(p, 'Pompes', 'corps', null, { group: g });
  E(p, 'Iso latéral horizontal bench press', 'cote', 40);
  E(p, 'Standing chest press', 'cote', 50);
  E(p, 'Wide chest press', 'cote', 40);
  E(p, 'Butterfly pectoral', 'cote', 25);

  p = P('Triceps');
  E(p, 'Cable tower, position haute, face à la machine', 'cote', 27.5);
  E(p, 'Seated dip, position assise', 'cote', 60);
  g = 'Triceps';
  E(p, 'Barre', 'cote', 5, { group: g });
  E(p, 'Triceps couché avec haltères', 'halt', 8, { group: g });
  E(p, 'Cable tower, dos à la machine', 'cote', 15, { group: g });
  E(p, 'Dips', 'corps', null, { group: g });

  p = P('Épaules');
  g = 'Échauffement';
  for (var w = 1; w <= 3; w++) E(p, 'Échauffement ' + w, 'halt', 2.5, { group: g, note: 'Note d\u2019origine : « 3 exos × 3 »' });
  g = 'Épaules avec haltères';
  E(p, 'Développé militaire avec haltères', 'halt', 26, { group: g });
  E(p, 'Développé militaire avec retour au milieu', 'halt', 12, { group: g });
  E(p, 'Oiseau', 'halt', 6, { group: g });
  E(p, 'Oiseau gainé 10 secondes', 'halt', 6, { group: g });
  E(p, 'Shoulder press', 'cote', 40);
  E(p, 'Squat lunge', 'cote', 25);
  E(p, 'Reverse fly', 'cote', 25);

  p = P('Dos');
  E(p, 'Tractions', 'corps', null, { note: '10 répétitions au poids du corps' });
  E(p, 'Upper back', 'cote', 55, { note: 'Réglages : siège position 6, appui poitrine position 8' });
  E(p, 'Lat machine prise large', 'cote', null, { values: [60, 45], startText: '60 kg puis 45 kg par côté' });
  E(p, 'Lat machine prise courte', 'cote', 50);
  E(p, 'Tirage', 'cote', null, { values: [40, 55], startText: '40 kg à 55 kg par côté' });

  p = P('Biceps et avant-bras');
  g = 'Biceps avec haltères';
  E(p, 'Curl avec haltères, lent jusqu\u2019à la moitié', 'halt', 8, { group: g });
  E(p, 'Curl avec haltères, mouvement complet', 'halt', 8, { group: g });
  E(p, 'Curl marteau', 'halt', 12, { group: g });
  g = 'Biceps avec barre';
  E(p, 'Curl barre, mouvement haut', 'cote', 5, { group: g });
  E(p, 'Curl barre, mouvement à moitié', 'cote', 5, { group: g });
  E(p, 'Curl barre, mouvement complet', 'cote', 5, { group: g });
  E(p, 'Cable tower, position basse', 'cote', 25);
  E(p, 'Biceps devant la salle de massage', 'cote', 35);
  E(p, 'Avant-bras', 'cote', 15);

  return normalize({ version: 4, created: todayISO(), lastExport: null, parts: parts, exercises: exs, logs: [], weights: [] });
}

/* ---------- Stockage ---------- */
var S;
var sync = null;
function migrateV2(o) {
  // « Cable tower, dos à la machine » appartient au parcours Triceps (pas « face à la machine »).
  var dos = o.exercises.find(function (e) { return e.name === 'Cable tower, dos à la machine' && !e.group; });
  var face = o.exercises.find(function (e) { return e.name === 'Cable tower, position haute, face à la machine' && e.group === 'Triceps'; });
  if (!dos || !face || dos.partId !== face.partId) return;
  dos.group = 'Triceps'; face.group = '';
  var names = ['Cable tower, position haute, face à la machine', 'Seated dip, position assise', 'Barre', 'Triceps couché avec haltères', 'Cable tower, dos à la machine', 'Dips'];
  var found = names.map(function (n) { return o.exercises.find(function (e) { return e.partId === dos.partId && e.name === n; }); }).filter(Boolean);
  var slots = found.map(function (e) { return e.order; }).sort(function (a, b) { return a - b; });
  found.forEach(function (e, i) { e.order = slots[i]; });
}
function migrateV3(o) {
  // Échauffement des épaules : du bandeau vers un parcours de 3 lignes (noms à personnaliser).
  var ep = o.parts.find(function (p) { return p.name === 'Épaules'; });
  if (!ep) return;
  if (ep.note === 'Échauffement : haltères de 2,5 kg ; note d\u2019origine : « 3 exos × 3 »') ep.note = '';
  if (o.exercises.some(function (e) { return e.partId === ep.id && e.group === 'Échauffement'; })) return;
  o.exercises.forEach(function (e) { if (e.partId === ep.id) e.order += 3; });
  for (var i = 1; i <= 3; i++) {
    o.exercises.push({ id: uid(), partId: ep.id, name: 'Échauffement ' + i, type: 'halt', weight: 2.5, values: [], startText: '',
      note: 'Note d\u2019origine : « 3 exos × 3 »', group: 'Échauffement', sets: 4, reps: 10, weightDate: START_DATE, order: i - 1 });
  }
}
function dbl(x) { return Math.round(x * 200) / 100; }
function migrateV5(o) {
  // V5 : tous les poids deviennent des poids TOTAUX (haltères et côtés additionnés, × 2).
  var ids = {};
  o.exercises.forEach(function (e) {
    if (e.type !== 'halt' && e.type !== 'cote') return;
    ids[e.id] = true;
    if (e.weight != null) e.weight = dbl(e.weight);
    e.values = (e.values || []).map(dbl);
    if (e.startText) {
      e.startText = e.startText.replace(/(\d+(?:[.,]\d+)?)(\s*kg)/g, function (m, n, k) { return fmtN(dbl(parseFloat(n.replace(',', '.')))) + k; })
        .replace(/par côté|par haltère/g, 'au total');
    }
  });
  o.logs.forEach(function (l) {
    if (ids[l.exId]) l.sets.forEach(function (st) { if (st.w != null) st.w = dbl(st.w); });
  });
}
function normalize(o) {
  o.parts = o.parts || []; o.exercises = o.exercises || []; o.logs = o.logs || []; o.weights = o.weights || [];
  o.exercises.forEach(function (e) {
    if (!e.values) e.values = [];
    if (!e.group) e.group = '';
    if (!e.note) e.note = '';
    if (!e.startText) e.startText = '';
    if (!e.sets) e.sets = 4;
    if (!e.reps) e.reps = 10;
    if (!e.weightDate) e.weightDate = START_DATE;
  });
  if ((o.version || 1) < 2) { migrateV2(o); o.version = 2; }
  if (o.version < 3) { migrateV3(o); o.version = 3; }
  if (o.version < 4) { o.version = 4; }
  if (o.version < 5) { migrateV5(o); o.version = 5; }
  return o;
}
function load() {
  var raw = null;
  try { raw = localStorage.getItem(KEY); } catch (e) { raw = null; }
  if (raw) {
    try {
      var o = JSON.parse(raw);
      if (!o || !Array.isArray(o.parts) || !Array.isArray(o.exercises)) throw new Error('format');
      S = normalize(o);
      return;
    } catch (e) {
      // Données illisibles : on les met de côté au lieu de les écraser.
      try { localStorage.setItem(KEY + '-illisible-' + Date.now(), raw); } catch (_) {}
    }
  }
  S = seed();
  save();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Enregistrement impossible (stockage plein ou bloqué)'); }
  scheduleSync();
}

/* ---------- Accès aux données ---------- */
function parts() { return S.parts.slice().sort(function (a, b) { return a.order - b.order; }); }
function exsOf(pid) { return S.exercises.filter(function (e) { return e.partId === pid; }).sort(function (a, b) { return a.order - b.order; }); }
function exById(id) { return S.exercises.find(function (e) { return e.id === id; }); }
function partById(id) { return S.parts.find(function (p) { return p.id === id; }); }
function logsOf(id) { return S.logs.filter(function (l) { return l.exId === id; }).sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; }); }
function logFor(exId, date) { return S.logs.find(function (l) { return l.exId === exId && l.date === date; }); }
function uniqDates() {
  var m = {};
  S.logs.forEach(function (l) { m[l.date] = 1; });
  return Object.keys(m).sort().reverse();
}
function unitOf(e) { return TYPES[e.type] ? TYPES[e.type].unit : ''; }

function wLabel(e, w) {
  if (e.type === 'corps') return 'poids du corps';
  if (w == null) return '—';
  return fmtN(w) + ' kg ' + unitOf(e);
}
function startInfo(e) {
  if (e.type === 'corps') return 'poids du corps';
  if (e.type === 'cardio') return 'vitesse et temps (cardio)';
  if (e.weight != null) return fmtN(e.weight) + ' kg ' + unitOf(e);
  if (e.startText) return 'valeurs notées : ' + e.startText;
  return 'poids non défini';
}
function parseDur(str, plain) {
  var t = String(str == null ? '' : str).trim().toLowerCase().replace(',', '.');
  if (t === '') return null;
  var m;
  if ((m = t.match(/^(\d+(?:\.\d+)?)$/))) return Math.round(parseFloat(m[1]) * plain);
  if ((m = t.match(/^(\d+):(\d{1,2})$/))) return +m[1] * 60 + +m[2];
  if ((m = t.match(/^(\d+(?:\.\d+)?)\s*(?:min|mn|m)\s*(?:(\d+)\s*(?:s|sec)?)?$/))) return Math.round(parseFloat(m[1]) * 60) + (m[2] ? +m[2] : 0);
  if ((m = t.match(/^(\d+(?:\.\d+)?)\s*(?:s|sec)$/))) return Math.round(parseFloat(m[1]));
  return null;
}
function fmtDur(sec) {
  var m = Math.floor(sec / 60), r = sec % 60;
  if (m && r) return m + ' min ' + r + ' s';
  if (m) return m + ' min';
  return r + ' s';
}
function fmtDurInput(sec, plain) {
  if (sec == null) return '';
  if (plain === 60) return sec % 60 === 0 ? String(sec / 60) : Math.floor(sec / 60) + ':' + pad(sec % 60);
  return sec < 60 ? String(sec) : Math.floor(sec / 60) + ':' + pad(sec % 60);
}
function cardioKind(e) {
  return logsOf(e.id).some(function (l) { return l.sets.some(function (s) { return s.v != null; }); }) ? 'speed' : 'time';
}
function metric(e, l) {
  if (e.type === 'cardio') {
    if (cardioKind(e) === 'speed') {
      var sv = l.sets.map(function (s) { return s.v; }).filter(function (v) { return v != null; });
      return sv.length ? Math.max.apply(null, sv) : null;
    }
    var tot = 0, any = false;
    l.sets.forEach(function (s) { if (s.d != null) { tot += s.d; any = true; } });
    return any ? Math.round(tot / 6) / 10 : null;
  }
  var vals = l.sets.map(function (s) { return e.type === 'corps' ? s.r : s.w; }).filter(function (v) { return v != null; });
  return vals.length ? Math.max.apply(null, vals) : null;
}
function metricLabel(e, v) {
  if (v == null) return '—';
  if (e.type === 'cardio') return fmtN(v) + (cardioKind(e) === 'speed' ? ' km/h' : ' min');
  return e.type === 'corps' ? v + ' rép.' : fmtN(v) + ' kg ' + unitOf(e);
}
function metricNote(e) {
  if (e.type === 'corps') return 'Meilleure série de chaque séance, en répétitions.';
  if (e.type === 'cardio') return cardioKind(e) === 'speed' ? 'Vitesse la plus élevée de chaque séance, en km/h.' : 'Durée totale de chaque séance, en minutes.';
  return 'Poids le plus lourd de chaque séance, en kg ' + unitOf(e) + '.';
}
function totalHint(e) { return e.type === 'halt' ? 'les deux haltères additionnés' : 'les deux côtés additionnés'; }
function typeLabel(e) {
  if (e.type === 'corps') return 'poids du corps';
  if (e.type === 'cardio') return 'vitesse et temps';
  return 'poids ' + unitOf(e);
}
function typeBadge(e) {
  if (e.type === 'corps') return 'Poids du corps (répétitions seulement)';
  if (e.type === 'cardio') return 'Vitesse et temps (cardio)';
  return 'Poids <b>' + esc(unitOf(e)) + '</b>';
}
function setLabel(e) { return e.type === 'cardio' ? 'Intervalle ' : 'Série '; }
function countLabel(e, n) {
  var w = e.type === 'cardio' ? 'intervalle' : 'série';
  return n + ' ' + w + (n > 1 ? 's' : '');
}
function stats(e) {
  var ls = logsOf(e.id), pts = [], best = null;
  ls.forEach(function (l) {
    var v = metric(e, l);
    if (v != null) {
      pts.push({ date: l.date, v: v });
      if (!best || v > best.v) best = { v: v, date: l.date };
    }
  });
  var last = ls.length ? ls[ls.length - 1] : null;
  return { logs: ls, pts: pts, best: best, last: last, lastV: last ? metric(e, last) : null };
}
function setText(e, s) {
  if (e.type === 'cardio') {
    var bits = [];
    if (s.v != null) bits.push(fmtN(s.v) + ' km/h');
    if (s.d != null) bits.push('pendant ' + fmtDur(s.d));
    if (s.rest != null) bits.push('repos ' + fmtDur(s.rest));
    if (bits.length) return bits.join(', ');
    if (s.w == null && s.r == null) return 'non renseigné';
  }
  var r = s.r != null ? s.r + ' répétitions' : 'répétitions non renseignées';
  if (e.type === 'corps') return r + ' (poids du corps)';
  var w = s.w != null ? fmtN(s.w) + ' kg ' + unitOf(e) : 'poids non renseigné';
  return w + ' × ' + r;
}
function setLines(e, l) {
  var sets = l.sets;
  if (e.type !== 'cardio' && sets.length > 1) {
    var f = sets[0];
    if (sets.every(function (x) { return x.w === f.w && x.r === f.r; })) return [sets.length + ' séries · ' + setText(e, f)];
  }
  return sets.map(function (x, i) { return setLabel(e) + (i + 1) + ' · ' + setText(e, x); });
}

/* ---------- Poids de corps ---------- */
function weightOn(date) { return S.weights.find(function (w) { return w.date === date; }); }
function setWeight(date, kg) {
  S.weights = S.weights.filter(function (w) { return w.date !== date; });
  if (kg != null) S.weights.push({ date: date, kg: kg });
  S.weights.sort(function (a, b) { return a.date < b.date ? -1 : a.date > b.date ? 1 : 0; });
  save();
}
function weightPts() { return S.weights.map(function (w) { return { date: w.date, v: w.kg }; }); }
function weightOK(v) { return v != null && v >= 20 && v <= 400; }

/* =====================================================================
   LE COACH — Marcel. Il ne parle que de ce qui est enregistré :
   chaque phrase ci-dessous est calculée à partir des séances et des pesées.
   Il ne devine jamais si une séance est en cours.
   ===================================================================== */
var COACH = 'Marcel';
var GOALS = { prise: 'Prendre du poids', seche: 'Perdre du poids', stable: 'Rester stable' };

function dayDiff(a, b) { return Math.round((Date.parse(b + 'T12:00:00') - Date.parse(a + 'T12:00:00')) / 86400000); }
function addDays(iso, n) {
  var d = new Date(iso + 'T12:00:00'); d.setDate(d.getDate() + n);
  return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
}
function monday(iso) { var d = new Date(iso + 'T12:00:00'); return addDays(iso, -((d.getDay() + 6) % 7)); }
function plur(n, one, many) { return n + ' ' + (n > 1 ? (many || one + 's') : one); }
function q(e) { return '« ' + esc(e.name) + ' »'; }
function b(t) { return '<b>' + t + '</b>'; }
function signed(d, unit) { return (d > 0 ? '+' : d < 0 ? '−' : '') + fmtN(Math.abs(d)) + unit; }
function mUnit(e) { return e.type === 'corps' ? ' rép.' : e.type === 'cardio' ? (cardioKind(e) === 'speed' ? ' km/h' : ' min') : ' kg'; }
function mShort(e, v) { return v == null ? '—' : fmtN(v) + mUnit(e); }

function totalReps(l) { var t = 0, any = false; l.sets.forEach(function (s) { if (s.r != null) { t += s.r; any = true; } }); return any ? t : null; }
function volume(l) { var t = 0; l.sets.forEach(function (s) { if (s.w != null && s.r != null) t += s.w * s.r; }); return t; }
function prevLog(e, date) {
  var r = null; logsOf(e.id).forEach(function (l) { if (l.date < date) r = l; }); return r;
}
/* Compare deux enregistrements du même exercice : charge d'abord, répétitions ensuite. */
function compareLogs(e, l, p) {
  if (!p) return null;
  var a = metric(e, p), c = metric(e, l);
  if (a == null || c == null) return null;
  var d = Math.round((c - a) * 100) / 100;
  if (d !== 0) return { dir: d > 0 ? 1 : -1, txt: signed(d, mUnit(e)), kind: 'metric', d: d };
  if (e.type !== 'cardio') {
    var ra = totalReps(p), rc = totalReps(l);
    if (ra != null && rc != null && ra !== rc) return { dir: rc > ra ? 1 : -1, txt: signed(rc - ra, ' rép. en tout'), kind: 'reps', d: rc - ra };
  }
  return { dir: 0, txt: 'identique', kind: 'same', d: 0 };
}
/* Un record = une séance qui dépasse strictement tout ce qui la précède. La toute première séance n'en est pas un. */
function recordsOf(e) {
  var best = null, out = [];
  stats(e).pts.forEach(function (p) {
    if (best != null && p.v > best) out.push({ e: e, date: p.date, from: best, to: p.v });
    if (best == null || p.v > best) best = p.v;
  });
  return out;
}
function allRecords() {
  var out = [];
  S.exercises.forEach(function (e) { out = out.concat(recordsOf(e)); });
  return out.sort(function (a, c) { return a.date < c.date ? 1 : a.date > c.date ? -1 : 0; });
}
function sessionCompare(date) {
  var r = { up: [], down: [], same: [], first: [], rec: [] };
  S.exercises.forEach(function (e) {
    var l = logFor(e.id, date); if (!l) return;
    var c = compareLogs(e, l, prevLog(e, date));
    if (!c) r.first.push({ e: e, l: l });
    else (c.dir > 0 ? r.up : c.dir < 0 ? r.down : r.same).push({ e: e, l: l, c: c });
    recordsOf(e).forEach(function (x) { if (x.date === date) r.rec.push(x); });
  });
  return r;
}
/* Nombre de séances d'affilée au même poids maximum, en partant de la dernière. */
function plateau(e) {
  if (e.type !== 'halt' && e.type !== 'cote') return null;
  var ls = logsOf(e.id), n = 0, w = null;
  for (var i = ls.length - 1; i >= 0; i--) {
    var v = metric(e, ls[i]); if (v == null) break;
    if (w == null) w = v; else if (v !== w) break;
    n++;
  }
  if (n < 3) return null;
  var target = e.reps || 10, last = ls[ls.length - 1];
  var reps = last.sets.filter(function (s) { return s.w === w; }).map(function (s) { return s.r; });
  var known = reps.length && reps.every(function (r) { return r != null; });
  return { e: e, n: n, w: w, target: target, ok: known && Math.min.apply(null, reps) >= target, known: known, next: w + stepOf(e), last: last.date };
}
function stepOf(e) { return e.type === 'halt' ? 2 : 2.5; }
function weekStreak() {
  var weeks = {}; uniqDates().forEach(function (d) { weeks[monday(d)] = 1; });
  var w = monday(todayISO()), n = 0;
  if (!weeks[w]) w = addDays(w, -7);
  while (weeks[w]) { n++; w = addDays(w, -7); }
  return n;
}
function sessionsSince(days) { var from = addDays(todayISO(), -days + 1), t = todayISO(); return uniqDates().filter(function (d) { return d >= from && d <= t; }).length; }

/* ----- Poids de corps ----- */
function weightTrend() {
  var p = weightPts(); if (p.length < 2) return null;
  var last = p[p.length - 1], ref = null;
  for (var i = p.length - 2; i >= 0; i--) { if (dayDiff(p[i].date, last.date) >= 14) { ref = p[i]; break; } }
  if (!ref) ref = p[0];
  var days = dayDiff(ref.date, last.date), d = Math.round((last.v - ref.v) * 10) / 10;
  return { last: last, ref: ref, days: days, d: d, pct: days ? (last.v - ref.v) / ref.v * 100 / days * 7 : 0 };
}
function weightTalk() {
  var p = weightPts();
  if (!p.length) return { pose: 'balance', txt: 'Je n’ai aucune pesée. Donne-m’en une, puis une autre dans une semaine, et je pourrai te dire où tu vas.' };
  var last = p[p.length - 1], old = dayDiff(last.date, todayISO());
  if (p.length === 1) return { pose: 'balance', txt: 'Point de départ noté : ' + b(fmtN(last.v) + ' kg') + '. Une deuxième pesée et je commence à comparer.' };
  if (old > 21) return { pose: 'neutre', txt: 'Ta dernière pesée date du ' + fmtDate(last.date) + ', ' + daysAgo(last.date) + '. Je ne commente pas du vieux. Repasse sur la balance.' };
  var t = weightTrend(), g = S.goal, base = (t.d === 0 ? b('Stable') : b(signed(t.d, ' kg'))) + ' en ' + plur(t.days, 'jour') + '. ';
  if (t.days < 7) return { pose: 'pensif', txt: base + 'C’est trop court pour conclure : le poids bouge tout seul d’un jour à l’autre. Attends au moins une semaine.' };
  var r = t.pct, flat = Math.abs(r) < .1;
  var rate = 'environ ' + fmtN(Math.round(Math.abs(r) * 10) / 10) + ' % par semaine';
  var doc = r < -1 ? ' Si ce n’est pas voulu, parles-en à un médecin.' : '';
  if (g === 'prise') {
    if (flat) return { pose: 'pensif', txt: base + 'Tu veux monter et l’aiguille ne bouge pas. Ajoute un peu à manger chaque jour et on recompare dans deux semaines.' };
    if (r < 0) return { pose: 'conseil', txt: base + 'Tu voulais prendre, tu descends. L’assiette passe avant la barre : mange plus.' + doc };
    if (r > .6) return { pose: 'conseil', txt: base + 'Ça monte vite, ' + rate + '. Ralentis un peu si tu veux surtout du muscle.' };
    return { pose: 'pouce', txt: base + 'Ça monte à un rythme propre, ' + rate + '. Continue comme ça.' };
  }
  if (g === 'seche') {
    if (flat) return { pose: 'pensif', txt: base + 'Rien ne descend pour l’instant. Regarde les petits à-côtés avant de toucher aux repas.' };
    if (r > 0) return { pose: 'conseil', txt: base + 'Tu voulais descendre, ça remonte. Pas de drame : on reprend et on recompare dans deux semaines.' };
    if (r < -1) return { pose: 'conseil', txt: base + 'Trop vite, ' + rate + '. À ce rythme tu risques de perdre du muscle. Mange davantage.' + doc };
    return { pose: 'pouce', txt: base + 'Ça descend sans se presser, ' + rate + '. C’est le bon tempo.' };
  }
  if (g === 'stable') {
    if (Math.abs(r) < .25) return { pose: 'fier', txt: base + 'Tu voulais rester stable, tu l’es. Rien à redire.' };
    return { pose: 'pensif', txt: base + 'Ça s’écarte un peu de ta ligne, ' + rate + '. Surveille la prochaine pesée.' + doc };
  }
  if (r < -1) return { pose: 'conseil', txt: base + 'C’est rapide, ' + rate + '.' + doc };
  return { pose: 'balance', txt: base + 'Dis-moi ton objectif et je te dirai si ça part du bon côté.' };
}

/* ----- Ce qu'il dit d'un exercice ----- */
function exoTalk(e) {
  var st = stats(e);
  if (!st.logs.length) return { pose: 'hanches', txt: 'Jamais enregistré. Je commenterai après ta première séance.' };
  if (st.pts.length < 2) return { pose: 'hanches', txt: 'Une séance notée, c’est ta base. À la prochaine, je compare.' };
  var last = st.last, prev = prevLog(e, last.date), c = prev && compareLogs(e, last, prev);
  var rec = recordsOf(e), lr = rec[rec.length - 1], pl = plateau(e);
  if (lr && lr.date === last.date) return { pose: 'record', txt: 'Record à ta dernière séance : ' + b(mShort(e, lr.to)) + ' contre ' + mShort(e, lr.from) + ' avant. Ça, c’est du travail.' };
  if (pl && pl.ok) return { pose: 'conseil', txt: pl.n + ' séances à ' + b(fmtN(pl.w) + ' kg') + ' et tes ' + pl.target + ' répétitions y sont. Tente ' + b(fmtN(pl.next) + ' kg') + ' la prochaine fois.' };
  if (pl && pl.known) return { pose: 'conseil', txt: pl.n + ' séances à ' + b(fmtN(pl.w) + ' kg') + '. Garde cette charge, vise ' + pl.target + ' répétitions sur chaque série, et après on monte.' };
  if (c && c.dir > 0) return { pose: 'pouce', txt: 'Mieux que la fois d’avant : ' + b(c.txt) + '. Dans le bon sens.' };
  if (c && c.dir < 0) return { pose: 'neutre', txt: 'Un peu en dessous de la fois d’avant (' + c.txt + '). Une séance ne fait pas une tendance.' };
  return { pose: 'neutre', txt: 'Pareil que la fois d’avant. Régulier. Une répétition de plus et ça repart.' };
}

/* ----- Ce qu'il dit à l'accueil : du plus important au moins important ----- */
function coachLines() {
  var L = [], dates = uniqDates().filter(function (d) { return d <= todayISO(); });
  function say(pose, txt, act) { L.push({ pose: pose, txt: txt, act: act || null }); }
  if (!dates.length) {
    say('hanches', 'Moi c’est ' + b(COACH) + '. Enregistre une première séance et je garde un œil sur tes charges, tes records et ton poids.', { t: 'Saisir une séance', a: 'tab', id: 'saisie' });
    if (S.weights.length) { var w0 = weightTalk(); say(w0.pose, w0.txt, { t: 'Voir mon poids', a: 'prog-weight' }); }
    else say('balance', 'Tu peux aussi me donner ton poids du jour. Avec deux pesées, je peux déjà comparer.', { t: 'Ajouter mon poids', a: 'open-weight' });
    return L;
  }
  var d = dates[0], ago = dayDiff(d, todayISO()), c = sessionCompare(d), total = c.up.length + c.down.length + c.same.length;
  if (ago >= 8) say('neutre', 'Ta dernière séance enregistrée date du ' + b(fmtDate(d)) + ', ' + daysAgo(d) + '. Pas de discours. La prochaine compte plus que celles que tu as ratées.', { t: 'Saisir une séance', a: 'tab', id: 'saisie' });
  if (c.rec.length === 1) {
    var x = c.rec[0]; say('record', 'Record sur ' + q(x.e) + ' le ' + fmtDate(d) + ' : ' + b(mShort(x.e, x.to)) + ', contre ' + mShort(x.e, x.from) + ' avant. Bien joué.', { t: 'Voir mes records', a: 'prog-records' });
  } else if (c.rec.length > 1) {
    say('record', b(plur(c.rec.length, 'record')) + ' à ta dernière séance : ' + c.rec.slice(0, 3).map(function (r) { return esc(r.e.name) + ' (' + mShort(r.e, r.to) + ')'; }).join(', ') + (c.rec.length > 3 ? '…' : '.') + ' Je suis fier de toi.', { t: 'Voir mes records', a: 'prog-records' });
  }
  if (total) {
    var bits = [];
    if (c.up.length) bits.push(b(c.up.length + ' en hausse'));
    if (c.same.length) bits.push(plur(c.same.length, 'stable'));
    if (c.down.length) bits.push(c.down.length + ' en baisse');
    var good = c.up.length > c.down.length;
    say(good ? 'fier' : c.down.length > c.up.length ? 'neutre' : 'analyse',
      'Séance du ' + fmtDate(d) + ', comparée à la fois d’avant : ' + bits.join(', ') + '. ' +
      (good ? 'Tu avances.' : c.down.length > c.up.length ? 'Jour sans. Ça arrive, on ne change rien.' : 'Tu tiens le niveau.'), { t: 'Voir la séance', a: 'see-session', id: d });
  }
  var pls = S.exercises.map(plateau).filter(function (p) { return p && dayDiff(p.last, todayISO()) <= 30; }).sort(function (a, z) { return (z.ok - a.ok) || z.n - a.n; });
  if (pls.length) { var t0 = exoTalk(pls[0].e); say('conseil', q(pls[0].e) + ' : ' + t0.txt, { t: 'Voir l’exercice', a: 'open-detail', id: pls[0].e.id }); }
  var g = bestGain();
  if (g) say('flex', 'Ta plus belle progression : ' + q(g.e) + ', de ' + fmtN(g.from) + ' à ' + b(fmtN(g.to) + ' kg') + ' depuis le ' + fmtDate(g.since) + '. ' + b('+' + Math.round(g.pct) + ' %') + '.', { t: 'Voir l’exercice', a: 'open-detail', id: g.e.id });
  if (S.weights.length) {
    var w = weightTalk(), tr = weightTrend();
    if (tr && g && tr.days >= 14 && Math.abs(tr.pct) < .15) say('fier', 'Ton poids ne bouge pas (' + b(fmtN(tr.last.v) + ' kg') + ') et tes charges montent. Tu soulèves plus lourd à poids égal, c’est ça la force.', { t: 'Voir mon poids', a: 'prog-weight' });
    else say(w.pose, w.txt, { t: 'Voir mon poids', a: 'prog-weight' });
  } else say('balance', 'Aucune pesée notée. Ajoute ton poids de temps en temps, je m’occupe de la courbe.', { t: 'Ajouter mon poids', a: 'open-weight' });
  var late = suggestParts()[0];
  if (late && late.last && dayDiff(late.last, todayISO()) >= 10) say('pensif', b(esc(late.p.name)) + ' : dernière fois ' + daysAgo(late.last) + '. Les autres sont passés devant.', { t: 'Saisir ' + esc(late.p.name), a: 'go-part', id: late.p.id });
  else if (late && !late.last && dates.length >= 3) say('pensif', b(esc(late.p.name)) + ' : rien d’enregistré depuis le début. Je dis ça, je dis rien.', { t: 'Saisir ' + esc(late.p.name), a: 'go-part', id: late.p.id });
  var n30 = sessionsSince(30), sk = weekStreak();
  if (sk >= 2) say('motive', b(sk + ' semaines d’affilée') + ' avec au moins une séance, dont ' + plur(n30, 'séance') + ' sur les 30 derniers jours. La régularité bat le talent.', { t: 'Voir mes séances', a: 'prog-sessions' });
  var vol = 0; S.logs.forEach(function (l) { vol += volume(l); });
  if (vol >= 5000) say('barre', 'J’ai fait l’addition de tout ce que tu as noté : ' + b(Math.round(vol).toLocaleString('fr-FR') + ' kg') + ' soulevés. Un éléphant pèse environ 5 tonnes : tu en es à ' + b(fmtN(Math.floor(vol / 500) / 10)) + '.');
  if (!L.length) say('hanches', 'Première séance notée le ' + fmtDate(d) + '. À la prochaine, je pourrai comparer.', { t: 'Voir la séance', a: 'see-session', id: d });
  return L;
}

/* ----- Une phrase en tête de chaque écran ----- */
function headTalk() {
  var dates = uniqDates();
  if (ui.tab === 'exos') return 'Ton programme : ' + plur(S.exercises.length, 'exercice') + ', ' + plur(S.parts.length, 'partie') + ' du corps.';
  if (ui.tab === 'saisie') {
    var p = partById(ui.partId) || parts()[0]; if (!p) return 'Ajoute d’abord une partie du corps.';
    var l = null; exsOf(p.id).forEach(function (e) { logsOf(e.id).forEach(function (x) { if (x.date < ui.date && (!l || x.date > l)) l = x.date; }); });
    return l ? esc(p.name) + ' avant ce jour : ' + fmtDate(l) + '.' : esc(p.name) + ' : rien de noté avant ce jour.';
  }
  if (ui.tab === 'data') return sync ? (sync.error ? 'La sauvegarde automatique coince.' : 'Tes données ont une copie à l’abri.') : S.lastExport ? 'Dernière copie : ' + fmtDate(S.lastExport.slice(0, 10)) + '.' : 'Aucune copie de tes données pour l’instant.';
  if (ui.progView === 'weight') return S.weights.length ? plur(S.weights.length, 'pesée') + ' enregistrée' + (S.weights.length > 1 ? 's' : '') + '.' : 'Monte sur la balance quand tu veux.';
  if (ui.progView === 'records') { var n = allRecords().length; return n ? b(plur(n, 'record')) + ' battu' + (n > 1 ? 's' : '') + ' depuis le début.' : 'Le premier trophée attend.'; }
  if (ui.progView === 'sessions') return plur(dates.length, 'séance') + ' au compteur.';
  if (ui.progView === 'progression') return 'Du premier jour à aujourd’hui, partie par partie.';
  return dates.length ? 'Voilà ce que disent tes chiffres.' : 'On remplit ça ensemble, séance après séance.';
}

/* ---------- Interface : état ---------- */
var ui = { tab: 'home', progView: null, openSess: {}, openSessPart: {}, progOpen: {}, date: todayISO(), partId: null, open: {}, back: null, logEx: null, logDate: null, lastW: null, line: 0, sort: false, wRange: 90 };
var calm = false;
try { calm = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches); } catch (e) {}

function toast(msg) {
  var t = $('#toast');
  t.textContent = msg; t.hidden = false;
  t.classList.remove('pop'); void t.offsetWidth; t.classList.add('pop');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { t.hidden = true; }, 2600);
}

/* ---------- Icônes ---------- */
var ICONS = {
  plus: 'M12 5v14M5 12h14', x: 'M6 6l12 12M18 6L6 18', right: 'M9 5l7 7-7 7', left: 'M15 5l-7 7 7 7', down: 'M5 9l7 7 7-7', up: 'M5 15l7-7 7 7',
  edit: 'M4 20h4L19 9l-4-4L4 16v4M13 7l4 4', chart: 'M4 19h16M6 15l4-5 4 3 5-7', check: 'M5 13l4 4L19 7', sort: 'M8 4v16M8 4L4 8M8 4l4 4M16 20V4M16 20l-4-4M16 20l4-4',
  file: 'M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h6', copy: 'M9 9h11v11H9zM5 15H4V4h11v1', save: 'M12 4v11M7 11l5 5 5-5M5 20h14', load: 'M12 16V5M7 9l5-5 5 5M5 20h14',
  sync: 'M20 11a8 8 0 0 0-14-4L4 9M4 4v5h5M4 13a8 8 0 0 0 14 4l2-2M20 20v-5h-5', key: 'M14 10a4 4 0 1 0-3.5 4L13 16.500h2V19h3v-3l-4.500-4.500', trash: 'M5 7h14M9 7V4h6v3M7 7l1 13h8l1-13', sliders: 'M4 8h9M17 8h3M4 16h3M11 16h9M15 5.500v5M9 13.500v5',
  note: 'M5 5h14v10l-4 4H5zM9 10h6', alert: 'M12 4l9 16H3zM12 10v4M12 17v.5', minus: 'M5 12h14', eq: 'M6 9.500h12M6 14.500h12', wait: 'M12 4a8 8 0 1 0 0 16 8 8 0 0 0 0-16M12 8v4l3 2', star: 'M12 3l2.700 5.800 6.300.800-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.800z'
};
function ic(n) { return '<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="' + ICONS[n] + '"/></svg>'; }
function img3(n, cls) { return '<img class="i3 ' + (cls || '') + '" src="img/i-' + n + '.webp" alt="" width="170" height="170" decoding="async">'; }
/* Illustration du muscle travaillé, d'après le nom de la partie du corps. */
function partImg(p) {
  var n = String(p ? p.name : '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  var M = [[/pec|poitrine|chest/, 'm_pectoraux'], [/tricep/, 'm_triceps'], [/epaule|delto|shoulder/, 'm_epaules'], [/bicep|avant|bras/, 'm_biceps'], [/jamb|cuiss|quad|fess|mollet|ischio|squat|leg/, 'm_jambes'], [/abdo|gainage|ventre|oblique/, 'm_abdos'], [/cardio|cours|velo|rameur|tapis/, 'chrono'], [/\bdos\b|dorsa|lomb|trap|back/, 'm_dos']];
  for (var i = 0; i < M.length; i++) if (M[i][0].test(n)) return M[i][1];
  return 'haltere';
}
function typeImg(e) { return e.type === 'halt' ? 'haltere' : e.type === 'cote' ? 'barre' : e.type === 'cardio' ? 'chrono' : 'm_abdos'; }

/* ---------- Le coach à l'écran ---------- */
// Position des paupières sur chaque pose : gauche %, haut %, largeur %
var BLINK = {"neutre": [28.021, 33.917, 32.917], "hanches": [30.104, 32.25, 33.333], "fier": [30.417, 31.25, 32.5], "motive": [32.685, 32.167, 30.463], "pensif": [32.292, 30.083, 34.271], "analyse": [32.292, 37.0, 34.583], "flex": [32.25, 31.417, 26.667], "conseil": [29.792, 32.25, 34.062], "barre": [35.159, 33.917, 26.032], "balance": [29.271, 35.5, 32.604]};
function figure(pose, cls) {
  var k = BLINK[pose];
  return '<div class="fig ' + (cls || '') + '"><div class="fig-in"><img src="img/c-' + pose + '.webp" alt="" decoding="async">' +
    (k ? '<img class="blink" src="img/b-' + pose + '.webp" alt="" style="left:' + k[0] + '%;top:' + k[1] + '%;width:' + k[2] + '%">' : '') + '</div></div>';
}
function face(pose) { return '<img class="face" src="img/f-' + pose + '.webp" alt="" width="64" height="64" decoding="async">'; }
function says(o, cls) { return '<div class="says ' + (cls || '') + '">' + face(o.pose) + '<p><span class="who">' + COACH + '</span>' + o.txt + '</p></div>'; }

/* ---------- Graphiques SVG ---------- */
function shortDate(iso) { var p = iso.split('-'); return p[2] + '/' + p[1] + '/' + p[0].slice(2); }
function niceTicks(lo, hi) {
  var raw = (hi - lo) / 3, p = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), s = [1, 2, 2.5, 5, 10].map(function (k) { return k * p; }).filter(function (k) { return k >= raw; })[0] || raw;
  var t = [], v = Math.floor(lo / s) * s;
  for (; v < hi + s * .999; v += s) t.push(Math.round(v * 1000) / 1000);
  return t;
}
var chartN = 0;
function chartSVG(pts, big, o) {
  if (!pts.length) return '';
  o = o || {};
  var W = big ? 340 : 96, H = big ? 190 : 34;
  var pl = big ? 36 : 6, pr = big ? 14 : 6, pt = big ? 16 : 7, pb = big ? 26 : 7;
  var ts = pts.map(function (p) { return Date.parse(p.date + 'T12:00:00'); });
  var tmin = Math.min.apply(null, ts), tmax = Math.max.apply(null, ts);
  var vs = pts.map(function (p) { return p.v; });
  var vmin = Math.min.apply(null, vs), vmax = Math.max.apply(null, vs);
  var equal = vmin === vmax, lo = equal ? vmin - 1 : vmin, hi = equal ? vmax + 1 : vmax, ticks = [];
  if (big) { ticks = niceTicks(lo, hi); lo = ticks[0]; hi = ticks[ticks.length - 1]; }
  function X(t) { return tmax === tmin ? pl + (W - pl - pr) / 2 : pl + (t - tmin) / (tmax - tmin) * (W - pl - pr); }
  function Y(v) { return pt + (1 - (v - lo) / (hi - lo)) * (H - pt - pb); }
  var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + X(ts[i]).toFixed(1) + ' ' + Y(p.v).toFixed(1); }).join(' ');
  var s = '<svg class="' + (big ? 'chart' : 'spark') + ' ' + (o.cls || '') + '" viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="' + esc(o.label || 'Graphique de progression') + ', de ' + fmtN(pts[0].v) + ' à ' + fmtN(pts[pts.length - 1].v) + '">';
  if (big) {
    var gid = 'g' + (++chartN);
    s += '<defs><linearGradient id="' + gid + '" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="var(--serie)" stop-opacity=".42"/><stop offset="1" stop-color="var(--serie)" stop-opacity="0"/></linearGradient></defs>';
    ticks.forEach(function (v) {
      var y = Y(v).toFixed(1);
      s += '<line class="grid" x1="' + pl + '" x2="' + (W - pr) + '" y1="' + y + '" y2="' + y + '"/><text x="' + (pl - 7) + '" y="' + (+y + 3.5) + '" text-anchor="end">' + fmtN(v) + '</text>';
    });
    s += '<text x="' + (pts.length > 1 ? pl : W / 2) + '" y="' + (H - 7) + '" text-anchor="' + (pts.length > 1 ? 'start' : 'middle') + '">' + shortDate(pts[0].date) + '</text>';
    if (pts.length > 1 && tmax !== tmin) s += '<text x="' + (W - pr) + '" y="' + (H - 7) + '" text-anchor="end">' + shortDate(pts[pts.length - 1].date) + '</text>';
    if (pts.length > 1) s += '<path class="area" fill="url(#' + gid + ')" d="' + d + ' L' + X(ts[ts.length - 1]).toFixed(1) + ' ' + (H - pb) + ' L' + X(ts[0]).toFixed(1) + ' ' + (H - pb) + ' Z"/>';
  }
  if (pts.length > 1) s += '<path class="line" pathLength="1" d="' + d + '"/>';
  var recs = o.recs || {}, dense = pts.length > 24;
  pts.forEach(function (p, i) {
    var end = i === pts.length - 1, rec = recs[p.date];
    if (big ? (!dense || end || rec) : end) s += '<circle class="dot' + (rec ? ' rec' : '') + '" cx="' + X(ts[i]).toFixed(1) + '" cy="' + Y(p.v).toFixed(1) + '" r="' + (big ? (end || rec ? 5 : 4) : 3.5) + '"/>';
  });
  if (!big) return s + '</svg>';
  s += '<g class="cur" visibility="hidden"><line y1="' + pt + '" y2="' + (H - pb) + '"/><circle r="6.5"/></g></svg>';
  var data = pts.map(function (p, i) { return [+(X(ts[i])).toFixed(1), +(Y(p.v)).toFixed(1), fmtDate(p.date), fmtN(p.v) + (o.unit || ''), recs[p.date] ? 1 : 0]; });
  return '<div class="chartbox" data-w="' + W + '" data-h="' + H + '" data-pts="' + esc(JSON.stringify(data)) + '">' + s + '<div class="tip" hidden></div></div>';
}
function recMap(e) { var m = {}; recordsOf(e).forEach(function (r) { m[r.date] = 1; }); return m; }

/* ---------- Rendu principal ---------- */
function groupedExs(pid) {
  var out = [];
  exsOf(pid).forEach(function (e) {
    var last = out[out.length - 1];
    if (e.group && last && last.group === e.group) last.items.push(e);
    else out.push({ group: e.group, items: [e] });
  });
  return out;
}
function renderGroups(pid, rowFn, manage) {
  var h = '';
  var blocks = groupedExs(pid);
  var plain = '';
  blocks.forEach(function (b) {
    if (b.group) {
      if (plain) { h += '<div class="list">' + plain + '</div>'; plain = ''; }
      h += '<div class="parcours"><div class="parcours-h"><span><small>Parcours</small>' + esc(b.group) + '</span>' +
        (manage ? '<button class="icon" data-action="rename-group" data-id="' + pid + '" data-group="' + esc(b.group) + '" aria-label="Renommer le parcours">' + ic('edit') + '</button>' : '') +
        '</div>' + b.items.map(rowFn).join('') + '</div>';
    } else {
      plain += b.items.map(rowFn).join('');
    }
  });
  if (plain) h += '<div class="list">' + plain + '</div>';
  return h;
}

function backupDue() {
  if (sync) return !!sync.error || (!!sync.dirty && Date.now() - (sync.lastOk || 0) > 3 * 86400000);
  if (S.logs.length < 3) return false;
  if (!S.lastExport) return true;
  return (Date.now() - Date.parse(S.lastExport)) > 14 * 86400000;
}
function backupWarn() {
  if (sync) return '<div class="warn">' + ic('alert') + '<span>La sauvegarde automatique ne fonctionne pas pour l’instant. Ouvre « Données » pour voir pourquoi.</span></div>';
  return '<div class="warn">' + ic('save') + '<span>Pas de sauvegarde récente. Une touche suffit.<button class="btn small" data-action="export-json">Sauvegarder maintenant</button></span></div>';
}
function daysAgo(iso) {
  var n = Math.round((Date.parse(todayISO() + 'T12:00:00') - Date.parse(iso + 'T12:00:00')) / 86400000);
  if (n <= 0) return 'aujourd’hui';
  if (n === 1) return 'hier';
  return 'il y a ' + n + ' jours';
}
function partsDone(date) {
  return parts().filter(function (p) { return exsOf(p.id).some(function (e) { return logFor(e.id, date); }); });
}
function lastDateOfPart(pid) {
  var best = null;
  exsOf(pid).forEach(function (e) { logsOf(e.id).forEach(function (l) { if (!best || l.date > best) best = l.date; }); });
  return best;
}
function topLow() {
  var all = S.exercises.map(function (e) {
    var ls = logsOf(e.id);
    return { e: e, n: ls.length, last: ls.length ? ls[ls.length - 1].date : '' };
  }).filter(function (x) { return x.n > 0; });
  all.sort(function (a, b) { return b.n - a.n || (a.last < b.last ? 1 : a.last > b.last ? -1 : 0); });
  var top = all.slice(0, 3);
  var low = all.slice(3).sort(function (a, b) { return a.n - b.n || (a.last < b.last ? -1 : a.last > b.last ? 1 : 0); }).slice(0, 3);
  return { top: top, low: low };
}
function vExoStats() {
  var t = topLow();
  if (!t.top.length) return '';
  var max = t.top[0].n;
  function row(x) {
    var p = partById(x.e.partId);
    return '<button class="rank" data-action="open-detail" data-id="' + x.e.id + '">' + img3(partImg(p)) + '<span class="grow"><b>' + esc(x.e.name) + '</b><span class="bar"><i style="width:' + Math.max(4, x.n / max * 100).toFixed(0) + '%"></i></span></span><span class="cnt">' + x.n + '<small>' + (x.n > 1 ? 'séances' : 'séance') + '</small></span></button>';
  }
  var h = '<section class="plate"><h3>Mes exercices</h3><h4>Les plus faits</h4>' + t.top.map(row).join('');
  if (t.low.length) h += '<h4>Les moins faits</h4>' + t.low.map(row).join('');
  return h + '</section>';
}
function bestGain() {
  var best = null;
  S.exercises.forEach(function (e) {
    if (e.type !== 'halt' && e.type !== 'cote') return;
    var st = stats(e);
    if (st.pts.length < 2) return;
    var f = st.pts[0].v, l = st.pts[st.pts.length - 1].v;
    if (!(f > 0) || l <= f) return;
    var pct = (l - f) / f * 100;
    if (!best || pct > best.pct) best = { e: e, from: f, to: l, pct: pct, since: st.pts[0].date };
  });
  return best;
}
function bravoHTML() {
  var b = bestGain();
  if (!b) return '';
  return '<section class="bravo"><div class="bravo-t"><span>Meilleure progression</span><strong data-count="' + Math.round(b.pct) + '" data-pre="+" data-suf=" %">+' + Math.round(b.pct) + ' %</strong>' +
    '<p><b>' + esc(b.e.name) + '</b><br>' + fmtN(b.from) + ' kg le ' + fmtDate(b.since) + ', ' + fmtN(b.to) + ' kg maintenant</p></div>' + figure('flex') + '</section>';
}
function suggestParts() {
  return parts().filter(function (p) { return exsOf(p.id).length; })
    .map(function (p) { return { p: p, last: lastDateOfPart(p.id) }; })
    .sort(function (a, b) {
      if (!a.last && !b.last) return a.p.order - b.p.order;
      if (!a.last) return -1;
      if (!b.last) return 1;
      return a.last < b.last ? -1 : a.last > b.last ? 1 : a.p.order - b.p.order;
    }).slice(0, 2);
}
function weightHead(pts) {
  var last = pts[pts.length - 1], first = pts[0], h = '<div class="bigval"><strong>' + fmtN(last.v) + '<small>kg</small></strong><span>le ' + fmtDate(last.date);
  if (pts.length > 1) {
    var d = Math.round((last.v - first.v) * 10) / 10;
    h += '<br>' + (d === 0 ? 'Stable' : (d > 0 ? '+' : '−') + fmtN(Math.abs(d)) + ' kg') + ' depuis le ' + fmtDate(first.date);
  }
  return h + '</span></div>';
}
function vWeightCard() {
  var pts = weightPts();
  var h = '<section class="plate ice"><div class="plate-h"><h3>Mon poids</h3>' + (pts.length ? '<button class="link" data-action="prog-weight">Détail' + ic('right') + '</button>' : '') + '</div>';
  if (pts.length) h += weightHead(pts) + chartSVG(pts, true, { cls: 'c-ice', unit: ' kg', label: 'Courbe de poids' });
  else h += '<div class="empty">' + img3('pesee') + '<p>Aucune pesée enregistrée. Ajoute ton poids pour voir sa courbe ici.</p></div>';
  return h + '<button class="btn" data-action="open-weight">' + ic('plus') + 'Ajouter ou modifier mon poids</button></section>';
}
function deltaChip(c) {
  if (!c) return '<span class="chipd new">première</span>';
  return '<span class="chipd ' + (c.dir > 0 ? 'up' : c.dir < 0 ? 'down' : 'flat') + '">' + ic(c.dir > 0 ? 'up' : c.dir < 0 ? 'down' : 'eq') + c.txt + '</span>';
}
function bubbleHTML() {
  var L = coachLines(), i = ui.line % L.length, x = L[i];
  return '<div class="who">' + COACH + '<span>ton coach</span></div><p>' + x.txt + '</p><div class="bubble-f">' +
    (x.act ? '<button class="link" data-action="' + x.act.a + '" data-id="' + (x.act.id || '') + '">' + x.act.t + ic('right') + '</button>' : '<span></span>') +
    (L.length > 1 ? '<button class="next" data-action="coach-next" aria-label="Écouter la suite, ' + (i + 1) + ' sur ' + L.length + '">' + L.map(function (_, k) { return '<i class="' + (k === i ? 'on' : '') + '"></i>'; }).join('') + ic('right') + '</button>' : '') + '</div>';
}
function curLine() { var L = coachLines(); return L[ui.line % L.length]; }
function vHome() {
  var dates = uniqDates(), month = todayISO().slice(0, 7);
  var nm = dates.filter(function (d) { return d.slice(0, 7) === month; }).length, sk = weekStreak(), nr = allRecords().length;
  var h = '<section class="stage"><div class="neon" aria-hidden="true"></div><h2 class="hello">Salut Ilyas</h2>' +
    '<button class="coach" id="coach" data-action="coach-next" aria-label="Faire parler ' + COACH + '">' + figure(curLine().pose) + '</button><div class="dust" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i></div></section>';
  h += '<section class="bubble" id="bubble" aria-live="polite">' + bubbleHTML() + '</section>';
  h += '<button class="btn primary big" data-action="tab" data-id="saisie">' + ic('plus') + 'Saisir une séance</button>';
  h += '<div class="kpis"><button data-action="prog-sessions">' + img3('calendrier') + '<strong data-count="' + nm + '">' + nm + '</strong><span>' + (nm > 1 ? 'séances' : 'séance') + ' ce mois‑ci</span></button>' +
    '<button data-action="tab" data-id="prog">' + img3('flamme') + '<strong data-count="' + sk + '">' + sk + '</strong><span>' + (sk > 1 ? 'semaines d’affilée' : 'semaine d’affilée') + '</span></button>' +
    '<button data-action="prog-records">' + img3('trophee') + '<strong data-count="' + nr + '">' + nr + '</strong><span>' + (nr > 1 ? 'records battus' : 'record battu') + '</span></button></div>';
  if (backupDue()) h += backupWarn();
  var sg = suggestParts();
  if (sg.length) {
    h += '<section><h3 class="sec">À faire aujourd’hui</h3><p class="muted sec-p">Les 2 parties du corps que tu as faites il y a le plus longtemps.</p><div class="duo">' +
      sg.map(function (x) {
        return '<button class="muscle" data-action="go-part" data-id="' + x.p.id + '">' + img3(partImg(x.p)) + '<b>' + esc(x.p.name) + '</b><small>' + (x.last ? fmtDate(x.last) + '<br>' + daysAgo(x.last) : 'Jamais faite') + '</small></button>';
      }).join('') + '</div></section>';
  }
  if (dates.length) {
    var d = dates[0], ps = partsDone(d), c = sessionCompare(d);
    h += '<section class="plate"><div class="plate-h"><h3>Dernière séance</h3><button class="link" data-action="see-session" data-id="' + d + '">Ouvrir' + ic('right') + '</button></div><p><b>' + fmtDate(d) + '</b> (' + daysAgo(d) + ')</p>' +
      '<div class="tags">' + ps.map(function (p) { return '<span class="tag">' + img3(partImg(p)) + esc(p.name) + '</span>'; }).join('') + '</div>' + scoreHTML(c) + '</section>';
  }
  h += vWeightCard();
  h += vExoStats();
  return h;
}
function scoreHTML(c) {
  function one(n, cls, i, t) { return '<div class="' + cls + '">' + ic(i) + '<b>' + n + '</b><span>' + t + '</span></div>'; }
  if (!(c.up.length + c.same.length + c.down.length)) return '';
  return '<div class="score">' + one(c.up.length, 'up', 'up', 'en hausse') + one(c.same.length, 'flat', 'eq', c.same.length > 1 ? 'stables' : 'stable') + one(c.down.length, 'down', 'down', 'en baisse') + '</div>';
}

function weightField() {
  var w = weightOn(ui.date);
  return '<label class="field"><span>Mon poids (kg)</span>' +
    '<input type="text" inputmode="decimal" id="dayWeight" placeholder="ex. 78,5" value="' + (w ? fmtN(w.kg) : '') + '"></label>';
}
function vSaisie() {
  var ps = parts();
  if (!ps.length) return '<div class="plate"><p>Aucune partie du corps. Va dans « Exercices » pour en ajouter.</p></div>';
  if (!ui.partId || !partById(ui.partId)) ui.partId = ps[0].id;
  var day = S.logs.filter(function (l) { return l.date === ui.date; });
  var h = '';
  if (backupDue()) h += backupWarn();
  h += '<section class="plate"><div class="two"><label class="field"><span>Date de la séance</span><input type="date" id="dayDate" value="' + esc(ui.date) + '"></label>' + weightField() + '</div>' +
    '<p class="daycount ' + (day.length ? 'ok' : '') + '">' + (day.length ? ic('check') + day.length + ' exercice' + (day.length > 1 ? 's' : '') + ' enregistré' + (day.length > 1 ? 's' : '') + ' ce jour-là' : 'Aucun exercice enregistré à cette date') + '</p></section>';
  h += '<div class="rail" id="rail">' + ps.map(function (p) {
    var n = exsOf(p.id).filter(function (e) { return logFor(e.id, ui.date); }).length;
    return '<button class="mus ' + (p.id === ui.partId ? 'on' : '') + '" data-action="pick-part" data-id="' + p.id + '" aria-pressed="' + (p.id === ui.partId) + '">' + img3(partImg(p)) + '<span>' + esc(p.name) + '</span>' + (n ? '<em class="badge">' + n + '</em>' : '') + '</button>';
  }).join('') + '</div>';
  var p = partById(ui.partId);
  if (p.note) h += '<div class="note">' + esc(p.note) + '</div>';
  h += renderGroups(p.id, function (e) {
    var l = logFor(e.id, ui.date), st = stats(e);
    var sub = st.last ? 'Dernier : ' + metricLabel(e, st.lastV) + ' (' + fmtDate(st.last.date) + ')' : 'Départ : ' + startInfo(e);
    return '<div class="row' + (l ? ' isdone' : '') + '"><button class="row-main" data-action="open-log" data-id="' + e.id + '">' +
      '<span class="mark">' + ic(l ? 'check' : 'plus') + '</span><span class="grow"><span class="row-title">' + esc(e.name) + '</span><span class="row-sub">' + esc(sub) + '</span>' +
      (l ? '<span class="row-done">' + countLabel(e, l.sets.length) + ' ' + deltaChip(compareLogs(e, l, prevLog(e, l.date))) + '</span>' : '') +
      (e.note ? '<span class="row-note">' + esc(e.note) + '</span>' : '') + '</span></button>' +
      '<button class="icon" data-action="open-detail" data-id="' + e.id + '" aria-label="Historique et progression de ' + esc(e.name) + '">' + ic('chart') + '</button></div>';
  }, false);
  if (!exsOf(p.id).length) h += '<div class="plate"><p class="muted">Aucun exercice dans cette partie du corps. Ajoutes-en dans « Exercices ».</p></div>';
  return h;
}

function vExos() {
  var ps = parts();
  var h = '<div class="tools"><button class="btn primary" data-action="new-part">' + ic('plus') + 'Partie du corps</button>' +
    '<button class="btn ' + (ui.sort ? 'on' : '') + '" data-action="sort-mode" aria-pressed="' + ui.sort + '">' + ic(ui.sort ? 'check' : 'sort') + (ui.sort ? 'Terminé' : 'Réorganiser') + '</button></div>';
  function arrows(act, id, up, dn) {
    return '<button class="icon" data-action="' + act + '" data-id="' + id + '" data-dir="-1" ' + (up ? '' : 'disabled') + ' aria-label="Monter">' + ic('up') + '</button>' +
      '<button class="icon" data-action="' + act + '" data-id="' + id + '" data-dir="1" ' + (dn ? '' : 'disabled') + ' aria-label="Descendre">' + ic('down') + '</button>';
  }
  ps.forEach(function (p, i) {
    var list = exsOf(p.id), open = !!ui.open[p.id];
    h += '<section class="part ' + (open ? 'open' : '') + '"><div class="part-head">' +
      '<button class="part-toggle" data-action="toggle-part" data-id="' + p.id + '" aria-expanded="' + open + '">' + img3(partImg(p)) + '<span class="grow"><b>' + esc(p.name) + '</b><small>' + list.length + ' exercice' + (list.length > 1 ? 's' : '') + '</small></span>' + (ui.sort ? '' : '<span class="chev">' + ic('down') + '</span>') + '</button>' +
      '<span class="mini">' + (ui.sort ? arrows('move-part', p.id, i > 0, i < ps.length - 1) :
        '<button class="icon" data-action="edit-part" data-id="' + p.id + '" aria-label="Modifier la partie du corps">' + ic('edit') + '</button>') + '</span></div>';
    if (open) {
      h += '<div class="part-body">';
      if (p.note) h += '<div class="note">' + esc(p.note) + '</div>';
      h += renderGroups(p.id, function (e) {
        var idx = list.indexOf(e);
        return '<div class="row"><button class="row-main" data-action="open-detail" data-id="' + e.id + '">' + img3(typeImg(e), 'ty') +
          '<span class="grow"><span class="row-title">' + esc(e.name) + '</span><span class="row-sub">' + esc(startInfo(e)) + '</span>' +
          (e.note ? '<span class="row-note">' + esc(e.note) + '</span>' : '') + '</span></button>' +
          '<span class="mini">' + (ui.sort ? arrows('move-ex', e.id, idx > 0, idx < list.length - 1) :
            '<button class="icon" data-action="edit-ex" data-id="' + e.id + '" aria-label="Modifier l’exercice">' + ic('edit') + '</button>') + '</span></div>';
      }, true);
      h += '<button class="btn" data-action="new-ex" data-id="' + p.id + '">' + ic('plus') + 'Ajouter un exercice</button></div>';
    }
    h += '</section>';
  });
  if (!ps.length) h += '<div class="plate"><p>Aucune partie du corps pour l’instant.</p></div>';
  return h;
}

function evoHTML(e, st) {
  if (st.pts.length < 2) return '<small>' + st.logs.length + ' séance enregistrée</small>';
  var first = st.pts[0], last = st.pts[st.pts.length - 1];
  var d = Math.round((last.v - first.v) * 100) / 100;
  var cls = d > 0 ? 'up' : d < 0 ? 'down' : 'flat';
  var sign = d > 0 ? '+' : d < 0 ? '−' : '';
  var txt = e.type === 'corps' ? sign + Math.abs(d) + ' rép.' : e.type === 'cardio' ? sign + fmtN(Math.abs(d)) + (cardioKind(e) === 'speed' ? ' km/h' : ' min') : sign + fmtN(Math.abs(d)) + ' kg ' + unitOf(e);
  return '<small class="evo ' + cls + '">' + ic(d > 0 ? 'up' : d < 0 ? 'down' : 'eq') + (d === 0 ? 'Stable' : txt) + ' <span>depuis le ' + fmtDate(first.date) + '</span></small>';
}
function backBtn() { return '<button class="btn small back" data-action="prog-back">' + ic('left') + 'Progrès</button>'; }

function vSessions() {
  var dates = uniqDates();
  var h = backBtn();
  if (!dates.length) return h + '<div class="plate empty">' + img3('calendrier') + '<p>Aucune séance enregistrée pour l’instant.</p></div>';
  dates.forEach(function (d) {
    var ps = partsDone(d), open = !!ui.openSess[d], w = weightOn(d), c = sessionCompare(d);
    var dt = new Date(d + 'T12:00:00');
    h += '<section class="part ' + (open ? 'open' : '') + '"><button class="part-toggle" data-action="toggle-sess" data-id="' + d + '" aria-expanded="' + open + '">' +
      '<span class="daybox"><b>' + dt.getDate() + '</b><small>' + dt.toLocaleDateString('fr-FR', { month: 'short' }) + '</small></span>' +
      '<span class="grow"><b>' + fmtDate(d) + '</b><small>' + daysAgo(d) + '<br>' + esc(ps.map(function (p) { return p.name; }).join(', ')) + '</small></span>' + (c.rec.length ? '<span class="recs">' + img3('medaille') + c.rec.length + '</span>' : '') + '<span class="chev">' + ic('down') + '</span></button>';
    if (open) {
      h += '<div class="part-body">' + scoreHTML(c);
      if (w) h += '<p class="muted">Poids ce jour-là : <b>' + fmtN(w.kg) + ' kg</b></p>';
      ps.forEach(function (p) {
        var key = d + '|' + p.id, po = !!ui.openSessPart[key];
        var items = exsOf(p.id).filter(function (e) { return logFor(e.id, d); });
        h += '<div class="subpart ' + (po ? 'open' : '') + '"><button class="part-toggle" data-action="toggle-sesspart" data-id="' + key + '" aria-expanded="' + po + '">' + img3(partImg(p)) +
          '<span class="grow"><b>' + esc(p.name) + '</b><small>' + items.length + ' exercice' + (items.length > 1 ? 's' : '') + '</small></span><span class="chev">' + ic('down') + '</span></button>';
        if (po) {
          items.forEach(function (e) {
            var l = logFor(e.id, d);
            h += '<button class="exlog" data-action="open-log" data-id="' + e.id + '" data-date="' + d + '"><b>' + esc(e.name) + '</b>' + deltaChip(compareLogs(e, l, prevLog(e, d))) +
              (e.group ? '<small>Parcours « ' + esc(e.group) + ' »</small>' : '') +
              setLines(e, l).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') +
              (l.note ? '<span class="rem">' + ic('note') + esc(l.note) + '</span>' : '') + '</button>';
          });
        }
        h += '</div>';
      });
      h += '<button class="btn small" data-action="goto-day" data-id="' + d + '">' + ic('edit') + 'Ouvrir dans Saisir</button></div>';
    }
    h += '</section>';
  });
  return h;
}
function vProgression() {
  var h = backBtn() + bravoHTML();
  parts().forEach(function (p) {
    var last = lastDateOfPart(p.id);
    var open = !!last && !!ui.progOpen[p.id];
    h += '<section class="part ' + (open ? 'open' : '') + (last ? '' : ' off') + '"><button class="part-toggle" data-action="toggle-prog" data-id="' + p.id + '"' + (last ? '' : ' disabled') + ' aria-expanded="' + open + '">' + img3(partImg(p)) +
      '<span class="grow"><b>' + esc(p.name) + '</b>' +
      '<small>' + (last ? 'Dernière fois : ' + fmtDate(last) + ' (' + daysAgo(last) + ')' : 'Pas encore fait') + '</small></span>' + (last ? '<span class="chev">' + ic('down') + '</span>' : '') + '</button>';
    if (open) {
      h += '<div class="part-body">';
      exsOf(p.id).map(function (e) { return { e: e, st: stats(e) }; }).filter(function (x) { return x.st.logs.length; }).forEach(function (x) {
        var e = x.e, st = x.st;
        h += '<button class="prow" data-action="open-detail" data-id="' + e.id + '"><span class="grow"><b>' + esc(e.name) + '</b>' +
          '<small>Dernier : ' + esc(metricLabel(e, st.lastV)) + '<br>Meilleur : ' + esc(st.best ? metricLabel(e, st.best.v) : '—') + '</small>' +
          evoHTML(e, st) + '</span>' + chartSVG(st.pts, false) + '</button>';
      });
      h += '</div>';
    }
    h += '</section>';
  });
  return h;
}
function vRecords() {
  var rs = allRecords(), h = backBtn();
  if (!rs.length) h += '<div class="plate empty">' + img3('trophee') + '<p>Aucun record battu pour l’instant. Il faut au moins deux séances du même exercice, et que la deuxième dépasse la première.</p></div>';
  else h += '<section class="plate gold"><h3>Records battus</h3><ol class="trophies">' + rs.slice(0, 40).map(function (r, i) {
      return '<li><button data-action="open-detail" data-id="' + r.e.id + '">' + img3(i === 0 ? 'trophee' : 'medaille') + '<span class="grow"><b>' + esc(r.e.name) + '</b><small>' + fmtDate(r.date) + ', ' + daysAgo(r.date) + '</small></span><span class="jump"><s>' + mShort(r.e, r.from) + '</s><strong>' + mShort(r.e, r.to) + '</strong></span></button></li>';
    }).join('') + '</ol></section>';
  var by = '';
  parts().forEach(function (p) {
    var rows = exsOf(p.id).map(function (e) { return { e: e, st: stats(e) }; }).filter(function (x) { return x.st.best; });
    if (!rows.length) return;
    by += '<h4>' + esc(p.name) + '</h4>' + rows.map(function (x) { return '<button class="statrow" data-action="open-detail" data-id="' + x.e.id + '"><span>' + esc(x.e.name) + '<small>le ' + fmtDate(x.st.best.date) + '</small></span><b>' + mShort(x.e, x.st.best.v) + '</b></button>'; }).join('');
  });
  if (by) h += '<section class="plate"><h3>Mes meilleures marques</h3>' + by + '</section>';
  return h;
}
function vWeight() {
  var all = weightPts(), h = backBtn();
  h += says(weightTalk(), 'lg');
  if (all.length) {
    var pts = all, from = ui.wRange ? addDays(todayISO(), -ui.wRange) : '';
    if (from) pts = all.filter(function (p) { return p.date >= from; });
    h += '<section class="plate ice"><h3>Ma courbe</h3>' + weightHead(all) +
      '<div class="seg" role="group" aria-label="Période">' + [[30, '30 jours'], [90, '3 mois'], [0, 'Tout']].map(function (r) { return '<button data-action="w-range" data-id="' + r[0] + '" class="' + (ui.wRange === r[0] ? 'on' : '') + '" aria-pressed="' + (ui.wRange === r[0]) + '">' + r[1] + '</button>'; }).join('') + '</div>' +
      (pts.length ? chartSVG(pts, true, { cls: 'c-ice', unit: ' kg', label: 'Courbe de poids' }) : '<p class="muted">Aucune pesée sur cette période.</p>');
    if (pts.length > 1) {
      var vs = pts.map(function (p) { return p.v; }), d = Math.round((vs[vs.length - 1] - vs[0]) * 10) / 10;
      h += '<div class="stats3"><div class="stat">Plus bas<b>' + fmtN(Math.min.apply(null, vs)) + ' kg</b></div><div class="stat">Plus haut<b>' + fmtN(Math.max.apply(null, vs)) + ' kg</b></div><div class="stat">Écart<b>' + (d === 0 ? 'stable' : signed(d, ' kg')) + '</b></div></div>';
    }
    h += '</section>';
  }
  h += '<button class="btn primary big" data-action="open-weight">' + ic('plus') + 'Ajouter une pesée</button>';
  h += '<section class="plate"><h3>Mon objectif</h3><p class="muted">' + COACH + ' s’en sert pour juger la courbe. Sans objectif, il se contente de constater.</p><div class="goals">' + Object.keys(GOALS).map(function (k) {
    return '<button data-action="set-goal" data-id="' + k + '" class="' + (S.goal === k ? 'on' : '') + '" aria-pressed="' + (S.goal === k) + '">' + ic(k === 'prise' ? 'up' : k === 'seche' ? 'down' : 'eq') + GOALS[k] + '</button>';
  }).join('') + '</div></section>';
  if (all.length) h += '<section class="plate"><h3>Toutes mes pesées</h3>' + all.slice().reverse().map(function (p, i, a) {
    var pr = a[i + 1], d = pr ? Math.round((p.v - pr.v) * 10) / 10 : null;
    return '<button class="statrow" data-action="open-weight" data-date="' + p.date + '"><span>' + fmtDate(p.date) + '<small>' + daysAgo(p.date) + '</small></span><span class="wd">' + (d == null ? '' : d === 0 ? '=' : signed(d, ' kg')) + '</span><b>' + fmtN(p.v) + ' kg</b></button>';
  }).join('') + '</section>';
  return h;
}
/* Calendrier des 16 dernières semaines : une colonne = une semaine, une case = un jour. */
function vCalendar() {
  var t = todayISO(), start = addDays(monday(t), -15 * 7), cnt = {}, cells = '', months = '', prev = '';
  S.logs.forEach(function (l) { cnt[l.date] = (cnt[l.date] || 0) + 1; });
  for (var w = 0; w < 16; w++) {
    var m0 = addDays(start, w * 7), mm = new Date(m0 + 'T12:00:00').toLocaleDateString('fr-FR', { month: 'short' });
    months += '<span>' + (mm !== prev && w < 15 ? mm : '') + '</span>'; prev = mm;
    for (var d = 0; d < 7; d++) {
      var iso = addDays(m0, d), n = cnt[iso] || 0;
      if (iso > t) { cells += '<i class="fut"></i>'; continue; }
      cells += n ? '<button class="l' + (n < 4 ? 1 : n < 8 ? 2 : 3) + (iso === t ? ' now' : '') + '" data-action="see-session" data-id="' + iso + '" aria-label="' + fmtDate(iso) + ' : ' + plur(n, 'exercice') + '"></button>' : '<i class="' + (iso === t ? 'now' : '') + '"></i>';
    }
  }
  return '<section class="plate"><h3>Mes 16 dernières semaines</h3><div class="cal-m">' + months + '</div><div class="cal">' + cells + '</div>' +
    '<div class="cal-l">Exercices par jour <i class="l1"></i>1 à 3 <i class="l2"></i>4 à 7 <i class="l3"></i>8 et plus</div></section>';
}
function vBalance() {
  var from = addDays(todayISO(), -29), rows = parts().map(function (p) {
    var ds = {}; exsOf(p.id).forEach(function (e) { logsOf(e.id).forEach(function (l) { if (l.date >= from) ds[l.date] = 1; }); });
    return { p: p, n: Object.keys(ds).length };
  }), max = Math.max.apply(null, rows.map(function (r) { return r.n; }).concat([0]));
  if (!max) return '';
  return '<section class="plate"><h3>Équilibre du corps</h3><p class="muted">Nombre de séances par partie du corps, sur 30 jours.</p>' + rows.sort(function (a, z) { return z.n - a.n || a.p.order - z.p.order; }).map(function (r) {
    return '<div class="rank">' + img3(partImg(r.p)) + '<span class="grow"><b>' + esc(r.p.name) + '</b><span class="bar"><i style="width:' + (r.n / max * 100).toFixed(0) + '%"></i></span></span><span class="cnt">' + r.n + '</span></div>';
  }).join('') + '</section>';
}
function vProg() {
  if (ui.progView === 'sessions') return vSessions();
  if (ui.progView === 'progression') return vProgression();
  if (ui.progView === 'records') return vRecords();
  if (ui.progView === 'weight') return vWeight();
  var dates = uniqDates();
  function go(a, i, t, s) { return '<button class="door" data-action="' + a + '">' + img3(i) + '<b>' + t + '</b><small>' + s + '</small></button>'; }
  return bravoHTML() + '<div class="doors">' +
    go('prog-sessions', 'calendrier', 'Séances', dates.length ? dates.length + ' en tout, dernière le ' + fmtDate(dates[0]).slice(0, 5) : 'Aucune pour l’instant') +
    go('prog-progression', 'courbe', 'Progression', 'Charges et graphiques') +
    go('prog-records', 'trophee', 'Records', allRecords().length ? plur(allRecords().length, 'battu') : 'À décrocher') +
    go('prog-weight', 'pesee', 'Mon poids', S.weights.length ? fmtN(S.weights[S.weights.length - 1].kg) + ' kg' : 'Première pesée') + '</div>' + vCalendar() + vBalance();
}

function vData() {
  var h = '<section class="plate"><h3>Où sont mes données ?</h3>' +
    (sync ? '<p>Elles restent sur cet iPhone et sont copiées automatiquement dans ton dépôt GitHub privé.</p>' : '<p>Elles restent sur cet iPhone, dans l’application. Aucun compte, rien n’est envoyé sur Internet.</p>') +
    '<div class="warn">' + ic('alert') + '<span>Utilise toujours l’icône <b>Muscu</b> de ton écran d’accueil. Les données saisies dans Safari ne sont pas partagées avec l’icône de l’écran d’accueil.</span></div>' +
    '<p class="muted">' + S.logs.length + ' exercice' + (S.logs.length > 1 ? 's' : '') + ' enregistré' + (S.logs.length > 1 ? 's' : '') + ' sur ' + uniqDates().length + ' séance' + (uniqDates().length > 1 ? 's' : '') + '.</p></section>';
  h += syncCard();
  h += '<section class="plate"><h3>Exporter</h3>' +
    '<button class="btn primary" data-action="export-txt">' + ic('file') + 'Exporter en fichier texte (.txt)</button>' +
    '<button class="btn" data-action="copy-txt">' + ic('copy') + 'Copier le texte</button>' +
    '<button class="btn" data-action="export-json">' + ic('save') + 'Sauvegarde complète (.json)</button>' +
    '<p class="muted">Le .txt se lit facilement (par date, partie du corps, exercice). Le .json sert à tout restaurer.</p>' +
    '<p class="muted">' + (S.lastExport ? 'Dernière sauvegarde : ' + fmtDate(S.lastExport.slice(0, 10)) : 'Aucune sauvegarde faite pour l’instant.') + '</p></section>';
  h += '<section class="plate"><h3>Restaurer</h3><p class="muted">Remplace toutes les données actuelles par celles d’un fichier .json de sauvegarde.</p>' +
    '<button class="btn" data-action="import-json">' + ic('load') + 'Restaurer depuis un fichier .json</button></section>';
  h += '<section class="plate"><h3>Zone sensible</h3><p class="muted">Efface toutes tes séances et remet la liste d’exercices de départ.</p>' +
    '<button class="btn danger" data-action="reset">' + ic('trash') + 'Tout effacer et recommencer</button></section>';
  return h;
}

var TITLES = { home: 'Accueil', saisie: 'Saisir une séance', exos: 'Mes exercices', prog: 'Ma progression', data: 'Mes données' };
var PV = { sessions: 'Dernières séances', progression: 'Progression', records: 'Mes records', weight: 'Mon poids' };
var POSE = { saisie: 'analyse', exos: 'barre', prog: 'fier', data: 'neutre', sessions: 'analyse', progression: 'motive', records: 'record', weight: 'balance' };
function render(keepScroll) {
  var y = window.scrollY || 0, sub = ui.tab === 'prog' && ui.progView, enter = keepScroll === false;
  var rail = $('#rail'), rx = rail ? rail.scrollLeft : 0;
  var f = { home: vHome, saisie: vSaisie, exos: vExos, prog: vProg, data: vData }[ui.tab] || vSaisie, html = f();
  document.body.dataset.view = sub || ui.tab;
  $('#title').textContent = sub ? PV[sub] : (TITLES[ui.tab] || 'Muscu');
  $('#talk').innerHTML = ui.tab === 'home' ? '' : headTalk();
  var hp = POSE[sub || ui.tab], hf = $('#hfig');
  if (hf.dataset.p !== (hp || '')) { hf.dataset.p = hp || ''; hf.innerHTML = hp ? figure(hp) : ''; }
  var v = $('#view');
  v.innerHTML = html;
  v.classList.remove('enter');
  if (enter) { void v.offsetWidth; v.classList.add('enter'); countUp(v); }
  Array.prototype.forEach.call(document.querySelectorAll('#tabs button'), function (b) {
    var on = b.dataset.id === ui.tab; b.classList.toggle('on', on);
    if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  rail = $('#rail');
  if (rail) {
    rail.scrollLeft = rx;
    var on = rail.querySelector('.on');
    if (on && (on.offsetLeft < rail.scrollLeft || on.offsetLeft + on.offsetWidth > rail.scrollLeft + rail.clientWidth)) rail.scrollLeft = on.offsetLeft - 16;
  }
  window.scrollTo(0, enter ? 0 : y);
}
function countUp(root) {
  if (calm) return;
  Array.prototype.forEach.call(root.querySelectorAll('[data-count]'), function (el) {
    var n = +el.dataset.count; if (!(n > 1)) return;
    var t0 = null, pre = el.dataset.pre || '', suf = el.dataset.suf || '';
    function tick(t) {
      if (!el.isConnected) return;
      if (t0 == null) t0 = t;
      var k = Math.min(1, (t - t0) / 700); el.textContent = pre + Math.round(n * (1 - Math.pow(1 - k, 3))) + suf;
      if (k < 1) requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  });
}
function coachNext() {
  ui.line++;
  var x = curLine(), c = $('#coach'), bu = $('#bubble'); if (!c || !bu) return;
  bu.innerHTML = bubbleHTML(); c.innerHTML = figure(x.pose);
  [c, bu].forEach(function (n) { n.classList.remove('hop'); void n.offsetWidth; n.classList.add('hop'); });
}

/* ---------- Fenêtres : feuille du bas, question, message du coach ---------- */
function openSheet(html) {
  var s = $('#sheet'), was = !s.hidden;
  s.innerHTML = '<div class="backdrop" data-action="close"></div><div class="panel" role="dialog" aria-modal="true">' + html + '</div>';
  s.classList.toggle('again', was);
  s.hidden = false;
  document.body.classList.add('noscroll');
}
function closeSheet() {
  var s = $('#sheet');
  s.hidden = true; s.innerHTML = '';
  document.body.classList.remove('noscroll');
}
function closeOrBack() {
  var b = ui.back; ui.back = null;
  if (b) b(); else closeSheet();
}
function sheetHead(title, sub, im) {
  return '<div class="sheet-head">' + (im ? img3(im) : '') + '<div class="grow"><h2>' + esc(title) + '</h2>' + (sub ? '<p class="muted">' + esc(sub) + '</p>' : '') + '</div>' +
    '<button class="x" data-action="close" aria-label="Fermer">' + ic('x') + '</button></div>';
}
/* Question avec réponse : remplace les boîtes grises du téléphone. o = { title, text, ok, no, danger, input, pose } */
var askState = null;
function ask(o, yes, no) {
  askState = { yes: yes, no: no, input: o.input != null, from: document.activeElement };
  var d = $('#dialog');
  d.innerHTML = '<div class="ask" role="alertdialog" aria-modal="true" aria-labelledby="askT">' + face(o.pose || (o.danger ? 'neutre' : 'pensif')) + '<h2 id="askT">' + esc(o.title) + '</h2>' +
    (o.text ? '<p>' + esc(o.text) + '</p>' : '') + (o.input != null ? '<input type="text" id="askI" aria-labelledby="askT" value="' + esc(o.input) + '">' : '') +
    '<button class="btn ' + (o.danger ? 'danger full' : 'primary') + '" data-action="ask-ok">' + esc(o.ok) + '</button><button class="btn" data-action="ask-no">' + esc(o.no || 'Annuler') + '</button></div>';
  d.hidden = false;
  var f = o.input != null ? $('#askI') : d.querySelector('[data-action="ask-no"]'); try { f.focus(); if (f.select) f.select(); } catch (e) {}
}
function answer(ok) {
  var a = askState, v = a && a.input ? $('#askI').value : null;
  askState = null; $('#dialog').hidden = true; $('#dialog').innerHTML = '';
  if (!a) return;
  try { if (a.from && a.from.isConnected) a.from.focus({ preventScroll: true }); } catch (e) {}
  if (ok) a.yes(v); else if (a.no) a.no();
}
function coachPop(o) {
  var c = $('#pop');
  c.className = o.gold ? 'gold' : ''; c.innerHTML = face(o.pose) + '<div><b>' + o.title + '</b><p>' + o.txt + '</p></div>'; c.hidden = false;
  void c.offsetWidth; c.classList.add('in');
  clearTimeout(coachPop._t); coachPop._t = setTimeout(function () { c.classList.remove('in'); setTimeout(function () { if (!c.classList.contains('in')) c.hidden = true; }, 350); }, o.gold ? 5200 : 3400);
  if (o.gold && !calm) confetti();
}
function confetti() {
  var f = document.createElement('div'), h = '', C = ['#ffc247', '#f01c34', '#ff7a2f', '#fff1e6', '#35d9a0']; f.className = 'confetti'; f.setAttribute('aria-hidden', 'true');
  for (var i = 0; i < 34; i++) h += '<i style="left:' + (Math.random() * 100).toFixed(1) + '%;background:' + C[i % 5] + ';--x:' + (Math.random() * 120 - 60).toFixed(0) + 'px;--r:' + (Math.random() * 1000 - 500).toFixed(0) + 'deg;animation-delay:' + (Math.random() * .45).toFixed(2) + 's;animation-duration:' + (1.6 + Math.random() * 1.2).toFixed(2) + 's"></i>';
  f.innerHTML = h; document.body.appendChild(f); setTimeout(function () { f.remove(); }, 3600);
}
/* ---------- Saisie d'un exercice ---------- */
function stepper(input, step, unit) {
  return '<div class="stepper"><button type="button" data-action="step" data-for="' + (/id="(\w+)"/.exec(input) || [])[1] + '" data-d="-' + step + '" aria-label="Enlever ' + fmtN(step) + unit + '">' + ic('minus') + '</button>' + input +
    '<button type="button" data-action="step" data-for="' + (/id="(\w+)"/.exec(input) || [])[1] + '" data-d="' + step + '" aria-label="Ajouter ' + fmtN(step) + unit + '">' + ic('plus') + '</button></div>';
}
function setsHTML(e, sets) {
  if (e.type === 'cardio') {
    var hc = '<div class="setshead cardio"><span>#</span><span>km/h</span><span>Durée</span><span>Repos (s)</span><span></span></div>';
    sets.forEach(function (s, i) {
      hc += '<div class="setrow cardio" data-i="' + i + '"><span class="n">' + (i + 1) + '</span>' +
        '<input class="cv" type="text" inputmode="decimal" placeholder="km/h" aria-label="Vitesse de l\u2019intervalle ' + (i + 1) + ' en km/h" value="' + (s.v != null ? fmtN(s.v) : '') + '">' +
        '<input class="cd" type="text" inputmode="text" placeholder="2:30" aria-label="Durée de l\u2019intervalle ' + (i + 1) + '" value="' + fmtDurInput(s.d, 60) + '">' +
        '<input class="cr" type="text" inputmode="numeric" placeholder="30" aria-label="Repos après l\u2019intervalle ' + (i + 1) + ', en secondes" value="' + fmtDurInput(s.rest, 1) + '">' +
        '<button class="icon" data-action="del-set" data-i="' + i + '" aria-label="Retirer l\u2019intervalle">' + ic('x') + '</button></div>';
    });
    return hc;
  }
  var nowt = e.type === 'corps';
  var h = '<div class="setshead ' + (nowt ? 'nowt' : '') + '"><span>Série</span>' +
    (nowt ? '' : '<span>Poids (kg ' + esc(unitOf(e)) + ')</span>') + '<span>Répétitions</span><span></span></div>';
  sets.forEach(function (s, i) {
    h += '<div class="setrow ' + (nowt ? 'nowt' : '') + '" data-i="' + i + '"><span class="n">' + (i + 1) + '</span>' +
      (nowt ? '' : '<input class="w" type="text" inputmode="decimal" placeholder="kg" aria-label="Poids de la série ' + (i + 1) + ' (' + esc(unitOf(e)) + ')" value="' + (s.w != null ? fmtN(s.w) : '') + '">') +
      '<input class="r" type="text" inputmode="numeric" placeholder="rép." aria-label="Répétitions de la série ' + (i + 1) + '" value="' + (s.r != null ? s.r : '') + '">' +
      '<button class="icon" data-action="del-set" data-i="' + i + '" aria-label="Retirer la série">' + ic('x') + '</button></div>';
  });
  return h;
}
function readSets() {
  var rows = document.querySelectorAll('#sets .setrow'), out = [];
  Array.prototype.forEach.call(rows, function (row) {
    if (row.classList.contains('cardio')) {
      out.push({ v: parseN(row.querySelector('.cv').value), d: parseDur(row.querySelector('.cd').value, 60), rest: parseDur(row.querySelector('.cr').value, 1) });
      return;
    }
    var w = row.querySelector('.w'), r = row.querySelector('.r');
    var rv = parseN(r ? r.value : null);
    out.push({ w: w ? parseN(w.value) : null, r: rv == null ? null : Math.round(rv) });
  });
  return out;
}
function copySet(s) { return { w: s.w, r: s.r, v: s.v, d: s.d, rest: s.rest }; }
function uniform(sets) {
  if (!sets.length) return null;
  var f = sets[0];
  for (var i = 1; i < sets.length; i++) if (sets[i].w !== f.w || sets[i].r !== f.r) return null;
  return { w: f.w, r: f.r, n: sets.length };
}
function dateNoteFields(date, note) {
  return '<label class="field"><span>Date</span><input type="date" id="logDate" value="' + esc(date) + '"></label>' +
    '<label class="field"><span>Remarque (facultatif)</span><input type="text" id="logNote" value="' + esc(note) + '" placeholder="ex. dernière série difficile"></label>';
}
function simpleBody(e, st, date, note) {
  var corps = e.type === 'corps', h = '';
  if (corps) {
    h += '<div class="field big"><label for="sr">Répétitions par série</label>' + stepper('<input id="sr" type="text" inputmode="numeric" value="' + (st.r != null ? st.r : '') + '">', 1, ' répétition') + '</div>';
  } else {
    h += '<div class="field big"><label for="sw">Poids (kg ' + esc(unitOf(e)) + ')</label>' + stepper('<input id="sw" type="text" inputmode="decimal" placeholder="kg" value="' + (st.w != null ? fmtN(st.w) : '') + '">', stepOf(e), ' kg') + '</div>';
  }
  h += '<p class="muted center" id="sumline"></p>';
  h += '<details><summary>' + ic('sliders') + 'Plus d’options</summary><div class="two"><label class="field"><span>Nombre de séries</span><input id="sn" type="text" inputmode="numeric" value="' + st.n + '"></label>';
  if (!corps) h += '<label class="field"><span>Répétitions par série</span><input id="sr" type="text" inputmode="numeric" value="' + (st.r != null ? st.r : '') + '"></label>';
  h += '</div>' + dateNoteFields(date, note) +
    '<button class="btn" data-action="detail-mode">' + ic('note') + 'Séries différentes (poids ou répétitions)</button></details>';
  return h;
}
function detailBody(e, sets, date, note) {
  var cardio = e.type === 'cardio';
  return '<p class="muted">' + (cardio ? 'Une ligne par intervalle. Tout est facultatif.' : 'Une ligne par série.') + '</p><div id="sets">' + setsHTML(e, sets) + '</div>' +
    '<button class="btn" data-action="add-set">' + ic('plus') + 'Ajouter ' + (cardio ? 'un intervalle' : 'une série') + '</button>' + dateNoteFields(date, note);
}
function updateSum() {
  var s = $('#sumline'), n = $('#sn'), r = $('#sr');
  if (!s || !n || !r) return;
  s.textContent = (parseN(n.value) || 0) + ' séries × ' + (parseN(r.value) || 0) + ' répétitions';
}
function toDetailMode() {
  var e = exById(ui.logEx); if (!e) return;
  var w = $('#sw') ? parseN($('#sw').value) : null;
  var r = $('#sr') ? parseN($('#sr').value) : null;
  var n = $('#sn') ? Math.min(30, Math.max(1, Math.round(parseN($('#sn').value) || 1))) : 4;
  var date = $('#logDate').value || ui.logDate, note = $('#logNote').value;
  var sets = [];
  for (var i = 0; i < n; i++) sets.push({ w: e.type === 'corps' ? null : w, r: r == null ? null : Math.round(r) });
  $('#logbody').innerHTML = detailBody(e, sets, date, note);
}
function openLog(exId, date, back) {
  var e = exById(exId); if (!e) return;
  ui.back = back || null; ui.logEx = exId; ui.logDate = date || ui.date; ui.lastW = null;
  var existing = logFor(exId, ui.logDate), st = null, detailSets = null;
  if (e.type === 'cardio') {
    if (existing) detailSets = existing.sets.map(copySet);
    else {
      var pls = logsOf(exId), pv = pls.length ? pls[pls.length - 1] : null;
      detailSets = pv && pv.sets.length ? pv.sets.map(copySet) : [{ v: null, d: null, rest: null }];
    }
  }
  if (existing) {
    var sets = existing.sets.map(copySet);
    st = uniform(sets);
    if (!st) detailSets = sets;
  } else {
    var ls = logsOf(exId), prev = ls.length ? ls[ls.length - 1] : null, w = null;
    if (e.type !== 'corps') {
      if (prev) w = metric(e, prev);
      else if (e.weight != null) w = e.weight;
    }
    st = { w: w, r: e.reps || 10, n: e.sets || 4 };
  }
  var note = existing ? existing.note : '';
  var p = partById(e.partId);
  var h = sheetHead(e.name, (p ? p.name : '') + (e.group ? ', ' + e.group : '') + ', le ' + fmtDate(ui.logDate), partImg(p));
  h += '<div class="unitbar">' + (e.type === 'corps' ? '<b>Poids du corps</b> : note seulement les répétitions.' :
    e.type === 'cardio' ? '<b>Vitesse (km/h)</b>, <b>durée</b> (2 = 2 min, 2:30 = 2 min 30 s) et <b>repos</b> en secondes, par intervalle.' :
    'Poids <b>au total</b> : ' + totalHint(e) + '.') + '</div>';
  var before = prevLog(e, ui.logDate);
  if (before) h += '<div class="lastime"><span>La fois d’avant, le ' + fmtDate(before.date) + '</span><b>' + setLines(e, before).map(esc).join('<br>') + '</b></div>';
  if (e.note) h += '<div class="note">' + esc(e.note) + '</div>';
  if (e.type !== 'corps' && e.values && e.values.length) {
    h += '<div class="chips"><span class="muted">Valeurs notées (touche pour remplir) :</span>' + e.values.map(function (v) {
      return '<button class="chip" data-action="chip" data-v="' + v + '">' + fmtN(v) + ' kg</button>';
    }).join('') + '</div>';
  }
  h += '<div id="logbody">' + (detailSets ? detailBody(e, detailSets, ui.logDate, note) : simpleBody(e, st, ui.logDate, note)) + '</div>';
  h += '<button class="btn primary big" data-action="save-log">' + ic('check') + 'Enregistrer</button>';
  if (existing) h += '<button class="btn danger" data-action="del-log">' + ic('trash') + 'Supprimer cet enregistrement</button>';
  openSheet(h);
  updateSum();
  var f = $('#sw') || $('#sr');
  if (f && !detailSets) { try { f.focus(); f.select(); } catch (err) {} }
}
function saveLog() {
  var e = exById(ui.logEx); if (!e) return;
  var sets = [];
  if ($('#sets')) {
    sets = readSets().filter(function (s) { return s.w != null || s.r != null || s.v != null || s.d != null || s.rest != null; });
    if (!sets.length) { toast(e.type === 'cardio' ? 'Ajoute au moins un intervalle' : 'Ajoute au moins une série'); return; }
  } else {
    var n = Math.min(30, Math.max(1, Math.round(parseN($('#sn').value) || 0)));
    if (!parseN($('#sn').value)) { toast('Indique le nombre de séries'); return; }
    var rv = parseN($('#sr').value), r = rv == null ? null : Math.round(rv), w = null;
    if (e.type !== 'corps') {
      w = parseN($('#sw').value);
      if (w == null) { toast('Indique le poids'); return; }
    } else if (r == null) { toast('Indique les répétitions'); return; }
    for (var i = 0; i < n; i++) sets.push({ w: w, r: r });
  }
  var date = $('#logDate').value || ui.logDate;
  var note = $('#logNote').value.trim();
  var cur = logFor(e.id, ui.logDate), clash = logFor(e.id, date);
  function commit() {
    if (clash && clash !== cur) S.logs = S.logs.filter(function (l) { return l !== clash; });
    var was = cur ? metric(e, cur) : null;
    if (cur) { cur.date = date; cur.sets = sets; cur.note = note; }
    else S.logs.push({ id: uid(), exId: e.id, date: date, sets: sets, note: note });
    if (ui.tab === 'saisie') ui.date = date;
    save(); ui.line = 0;
    render();
    closeOrBack();
    react(e, date, was);
  }
  if (clash && clash !== cur) {
    ask({ title: 'Remplacer l’enregistrement ?', text: 'Il existe déjà un enregistrement de cet exercice le ' + fmtDate(date) + '.', ok: 'Remplacer' }, commit);
    return;
  }
  commit();
}
/* Réaction du coach, calculée après l'enregistrement. Elle passe en haut de l'écran et ne bloque rien. */
function react(e, date, was) {
  var l = logFor(e.id, date), c = l && compareLogs(e, l, prevLog(e, date)), v = l && metric(e, l);
  var rec = recordsOf(e).filter(function (r) { return r.date === date; })[0];
  if (rec && v !== was) coachPop({ gold: true, pose: 'record', title: 'Nouveau record !', txt: esc(e.name) + ' : ' + b(mShort(e, rec.to)) + ', contre ' + mShort(e, rec.from) + ' avant.' });
  else if (c && c.dir > 0) coachPop({ pose: 'pouce', title: 'Enregistré', txt: b(c.txt) + ' par rapport à la fois d’avant.' });
  else if (c && c.dir < 0) coachPop({ pose: 'neutre', title: 'Enregistré', txt: c.txt + ' par rapport à la fois d’avant. C’est noté, on continue.' });
  else if (c) coachPop({ pose: 'hanches', title: 'Enregistré', txt: 'Pareil que la fois d’avant. Régulier.' });
  else toast('Enregistré');
}
function deleteLog() {
  var cur = logFor(ui.logEx, ui.logDate); if (!cur) return;
  ask({ title: 'Supprimer cet enregistrement ?', ok: 'Supprimer', danger: true }, function () {
    S.logs = S.logs.filter(function (l) { return l !== cur; });
    save(); render(); closeOrBack();
  });
}

/* ---------- Fiche d'un exercice : historique + graphique ---------- */
function openDetail(id) {
  var e = exById(id); if (!e) return;
  ui.back = null;
  var st = stats(e), p = partById(e.partId);
  var h = sheetHead(e.name, (p ? p.name : '') + (e.group ? ', parcours « ' + e.group + ' »' : ''), partImg(p));
  h += '<div class="unitbar pic">' + img3(typeImg(e)) + '<span>' + typeBadge(e) + '</span></div>' + says(exoTalk(e));
  if (e.note) h += '<div class="note">' + esc(e.note) + '</div>';
  h += '<div class="stats3">' +
    '<div class="stat">Départ<br><b>' + esc(startInfo(e)) + '</b>' + fmtDate(e.weightDate) + '</div>' +
    '<div class="stat">Dernier<br><b>' + esc(st.last ? metricLabel(e, st.lastV) : '—') + '</b>' + (st.last ? fmtDate(st.last.date) : '') + '</div>' +
    '<div class="stat">Meilleur<br><b>' + esc(st.best ? metricLabel(e, st.best.v) : '—') + '</b>' + (st.best ? fmtDate(st.best.date) : '') + '</div></div>';
  if (st.pts.length) {
    h += compareTable(e, st) + chartSVG(st.pts, true, { recs: recMap(e), unit: mUnit(e) });
    h += '<p class="muted">' + esc(metricNote(e)) + '</p>';
  } else {
    h += '<p class="muted">Pas encore de séance enregistrée : le graphique apparaîtra après ta première saisie.</p>';
  }
  h += '<button class="btn primary" data-action="open-log" data-id="' + e.id + '" data-from="detail" data-date="' + esc(todayISO()) + '">' + ic('plus') + 'Saisir une séance</button>';
  if (ui.tab !== 'saisie') h += '<button class="btn" data-action="edit-ex" data-id="' + e.id + '" data-from="detail">' + ic('edit') + 'Modifier l\u2019exercice</button>';
  if (st.logs.length) {
    h += '<h3 style="margin-top:14px">Historique</h3>';
    st.logs.slice().reverse().forEach(function (l) {
      h += '<button class="hist" data-action="open-log" data-id="' + e.id + '" data-date="' + l.date + '" data-from="detail"><b>' + fmtDate(l.date) + '</b>' + deltaChip(compareLogs(e, l, prevLog(e, l.date))) +
        l.sets.map(function (s, i) { return '<span>' + setLabel(e) + (i + 1) + ' : ' + esc(setText(e, s)) + '</span>'; }).join('') +
        (l.note ? '<span class="rem">' + ic('note') + esc(l.note) + '</span>' : '') + '</button>';
    });
  }
  openSheet(h);
}

/* Les deux dernières séances face à face : uniquement des sommes de ce qui est noté. */
function compareTable(e, st) {
  if (st.logs.length < 2) return '';
  var l = st.logs[st.logs.length - 1], p = st.logs[st.logs.length - 2], rows = [];
  function add(t, a, c, u) { if (a != null && c != null) rows.push([t, a, c, u]); }
  add(e.type === 'corps' ? 'Meilleure série' : e.type === 'cardio' ? (cardioKind(e) === 'speed' ? 'Vitesse max' : 'Durée') : 'Charge max', metric(e, p), metric(e, l), mUnit(e));
  if (e.type !== 'cardio') add('Répétitions en tout', totalReps(p), totalReps(l), '');
  if (e.type === 'halt' || e.type === 'cote') { var vp = volume(p), vl = volume(l); if (vp && vl) add('Poids soulevé en tout', vp, vl, ' kg'); }
  if (!rows.length) return '';
  function num(v, u) { return (v >= 1000 ? Math.round(v).toLocaleString('fr-FR') : fmtN(v)) + u; }
  return '<table class="versus"><thead><tr><th></th><th>' + shortDate(p.date) + '</th><th>' + shortDate(l.date) + '</th></tr></thead><tbody>' + rows.map(function (r) {
    var k = r[2] > r[1] ? 'up' : r[2] < r[1] ? 'down' : 'flat';
    return '<tr><th>' + r[0] + '</th><td>' + num(r[1], r[3]) + '</td><td class="' + k + '">' + ic(k === 'flat' ? 'eq' : k) + num(r[2], r[3]) + '</td></tr>';
  }).join('') + '</tbody></table>';
}

/* ---------- Formulaires : exercice, partie du corps ---------- */
function openExForm(id, partId, back) {
  var e = id ? exById(id) : { name: '', type: 'halt', weight: null, values: [], startText: '', note: '', group: '', sets: 4, reps: 10, partId: partId };
  ui.back = back || null; ui.exEdit = id || null;
  var groups = {};
  exsOf(e.partId).forEach(function (x) { if (x.group) groups[x.group] = 1; });
  var h = sheetHead(id ? 'Modifier l\u2019exercice' : 'Nouvel exercice');
  h += '<label class="field"><span>Nom</span><input type="text" id="f_name" value="' + esc(e.name) + '"></label>';
  h += '<label class="field"><span>Partie du corps</span><select id="f_part">' + parts().map(function (p) {
    return '<option value="' + p.id + '"' + (p.id === e.partId ? ' selected' : '') + '>' + esc(p.name) + '</option>';
  }).join('') + '</select></label>';
  h += '<label class="field"><span>Matériel</span><select id="f_type">' + Object.keys(TYPES).map(function (k) {
    var t = TYPES[k];
    return '<option value="' + k + '"' + (k === e.type ? ' selected' : '') + '>' + t.label + (k === 'cardio' ? ' (vitesse, durée, repos)' : t.unit ? ' (poids ' + t.unit + ')' : ' (répétitions seulement)') + '</option>';
  }).join('') + '</select></label>';
  h += '<div id="f_wbox"><label class="field"><span>Poids de départ (kg, <span id="f_unit"></span>)</span><input type="text" inputmode="decimal" id="f_weight" value="' + (e.weight != null ? fmtN(e.weight) : '') + '" placeholder="laisser vide si plusieurs poids"></label>';
  h += '<details' + ((e.values && e.values.length) || e.startText ? ' open' : '') + '><summary>Plusieurs poids notés (facultatif)</summary>' +
    '<label class="field"><span>Valeurs rapides (séparées par des virgules)</span><input type="text" id="f_values" value="' + esc((e.values || []).map(fmtN).join(', ')) + '" placeholder="ex. 60, 45"></label>' +
    '<label class="field"><span>Texte libre</span><input type="text" id="f_text" value="' + esc(e.startText || '') + '" placeholder="ex. 120 kg puis 90 kg au total"></label></details></div>';
  h += '<label class="field"><span>Parcours (facultatif)</span><input type="text" id="f_group" list="f_groups" value="' + esc(e.group) + '" placeholder="ex. Biceps avec haltères">' +
    '<datalist id="f_groups">' + Object.keys(groups).map(function (g) { return '<option value="' + esc(g) + '">'; }).join('') + '</datalist></label>';
  h += '<label class="field"><span>Note / réglages (facultatif)</span><input type="text" id="f_note" value="' + esc(e.note) + '"></label>';
  h += '<div id="f_defaults"><div class="setshead" style="grid-template-columns:1fr 1fr"><span>Séries par défaut</span><span>Répétitions par défaut</span></div>' +
    '<div class="setshead" style="grid-template-columns:1fr 1fr;margin-top:4px"><input type="text" inputmode="numeric" id="f_sets" value="' + (e.sets || 4) + '"><input type="text" inputmode="numeric" id="f_reps" value="' + (e.reps || 10) + '"></div></div>';
  h += '<button class="btn primary" data-action="save-ex">' + ic('check') + 'Enregistrer</button>';
  if (id) h += '<button class="btn danger" data-action="del-ex">Supprimer l\u2019exercice</button>';
  openSheet(h);
  updateTypeUI();
}
function updateTypeUI() {
  var t = $('#f_type'); if (!t) return;
  var type = TYPES[t.value] ? t.value : 'halt';
  $('#f_wbox').hidden = type === 'corps' || type === 'cardio';
  $('#f_defaults').hidden = type === 'cardio';
  $('#f_unit').textContent = TYPES[type].unit;
}
function saveEx(sure) {
  var name = $('#f_name').value.trim();
  if (!name) { toast('Donne un nom à l\u2019exercice'); return; }
  var type = $('#f_type').value;
  var noW = type === 'corps' || type === 'cardio';
  if (ui.exEdit && !sure) {
    var e0 = exById(ui.exEdit);
    if (e0 && e0.type !== type && (e0.type === 'cardio' || type === 'cardio') && S.logs.some(function (l) { return l.exId === e0.id; })) {
      ask({ title: 'Changer le matériel ?', text: 'Cet exercice a déjà des enregistrements. Ils seront conservés mais affichés dans l’ancien format.', ok: 'Continuer' }, function () { saveEx(true); });
      return;
    }
  }
  var weight = noW ? null : parseN($('#f_weight').value);
  var values = noW ? [] : $('#f_values').value.split(/[;,]\s*|\s{2,}/).map(parseN).filter(function (v) { return v != null; });
  var text = noW ? '' : $('#f_text').value.trim();
  var sets = Math.max(1, Math.round(parseN($('#f_sets').value) || 4));
  var reps = Math.max(1, Math.round(parseN($('#f_reps').value) || 10));
  var partId = $('#f_part').value;
  var data = { name: name, type: type, weight: weight, values: values, startText: text, note: $('#f_note').value.trim(), group: $('#f_group').value.trim(), sets: sets, reps: reps };
  if (ui.exEdit) {
    var e = exById(ui.exEdit);
    var changed = e.weight !== weight || e.startText !== text || e.values.join(',') !== values.join(',');
    if (e.partId !== partId) { e.partId = partId; e.order = exsOf(partId).length; }
    Object.keys(data).forEach(function (k) { e[k] = data[k]; });
    if (changed) e.weightDate = todayISO();
  } else {
    data.id = uid(); data.partId = partId; data.order = exsOf(partId).length; data.weightDate = todayISO();
    S.exercises.push(data);
    ui.exEdit = data.id;
  }
  ui.open[partId] = true;
  save(); toast('Enregistré'); render();
  closeOrBack();
}
function deleteEx() {
  var e = exById(ui.exEdit); if (!e) return;
  var n = S.logs.filter(function (l) { return l.exId === e.id; }).length;
  ask({ title: 'Supprimer « ' + e.name + ' » ?', text: n ? 'Ses ' + n + ' enregistrement' + (n > 1 ? 's' : '') + ' seront aussi supprimés.' : '', ok: 'Supprimer', danger: true }, function () {
    S.logs = S.logs.filter(function (l) { return l.exId !== e.id; });
    S.exercises = S.exercises.filter(function (x) { return x.id !== e.id; });
    save(); ui.back = null; closeSheet(); render();
  });
}
function openPartForm(id) {
  var p = id ? partById(id) : { name: '', note: '' };
  ui.back = null; ui.partEdit = id || null;
  var h = sheetHead(id ? 'Modifier la partie du corps' : 'Nouvelle partie du corps');
  h += '<label class="field"><span>Nom</span><input type="text" id="p_name" value="' + esc(p.name) + '"></label>';
  h += '<label class="field"><span>Note (facultatif, ex. échauffement)</span><textarea id="p_note">' + esc(p.note) + '</textarea></label>';
  h += '<button class="btn primary" data-action="save-part">' + ic('check') + 'Enregistrer</button>';
  if (id) h += '<button class="btn danger" data-action="del-part">Supprimer cette partie du corps</button>';
  openSheet(h);
}
function savePart() {
  var name = $('#p_name').value.trim();
  if (!name) { toast('Donne un nom'); return; }
  var note = $('#p_note').value.trim();
  if (ui.partEdit) { var p = partById(ui.partEdit); p.name = name; p.note = note; }
  else { var np = { id: uid(), name: name, note: note, order: S.parts.length }; S.parts.push(np); ui.open[np.id] = true; }
  save(); toast('Enregistré'); closeSheet(); render();
}
function deletePart() {
  var p = partById(ui.partEdit); if (!p) return;
  var ids = exsOf(p.id).map(function (e) { return e.id; });
  var n = S.logs.filter(function (l) { return ids.indexOf(l.exId) >= 0; }).length;
  ask({ title: 'Supprimer « ' + p.name + ' » ?', text: 'Ses ' + ids.length + ' exercice' + (ids.length > 1 ? 's' : '') + ' seront supprimés' + (n ? ', avec ' + n + ' enregistrement' + (n > 1 ? 's' : '') : '') + '.', ok: 'Supprimer', danger: true }, function () {
    S.logs = S.logs.filter(function (l) { return ids.indexOf(l.exId) < 0; });
    S.exercises = S.exercises.filter(function (e) { return e.partId !== p.id; });
    S.parts = S.parts.filter(function (x) { return x.id !== p.id; });
    if (ui.partId === p.id) ui.partId = null;
    save(); closeSheet(); render();
  });
}
function move(list, id, dir) {
  var i = list.findIndex(function (x) { return x.id === id; }), j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  list.forEach(function (x, k) { x.order = k; });
  var t = list[i].order; list[i].order = list[j].order; list[j].order = t;
  save(); render();
}

/* ---------- Feuille « Mon poids » ---------- */
function openWeight(day) {
  ui.back = null;
  var date = day || todayISO(), w = weightOn(date);
  var h = sheetHead('Mon poids', '', 'pesee');
  h += '<label class="field"><span>Date</span><input type="date" id="wDate" value="' + esc(date) + '"></label>';
  h += '<div class="field big ice"><label for="wKg">Poids (kg)</label>' + stepper('<input id="wKg" type="text" inputmode="decimal" placeholder="' + (S.weights.length ? fmtN(S.weights[S.weights.length - 1].kg) : 'kg') + '" value="' + (w ? fmtN(w.kg) : '') + '">', 0.1, ' kg') + '</div>';
  h += '<button class="btn primary" data-action="save-weight">' + ic('check') + 'Enregistrer</button>';
  if (S.weights.length) h += '<button class="btn danger" data-action="del-weight">' + ic('trash') + 'Supprimer la pesée de cette date</button>';
  openSheet(h);
  try { $('#wKg').focus(); } catch (err) {}
}
/* ---------- Export / import ---------- */
function buildTxt() {
  var L = [], now = new Date();
  L.push('SUIVI DE MUSCULATION');
  L.push('Export du ' + fmtDate(todayISO()) + ' à ' + pad(now.getHours()) + ':' + pad(now.getMinutes()));
  L.push('Poids : poids total (les deux haltères additionnés, ou les deux côtés additionnés pour les barres et machines).');
  L.push('Séances classées de la plus récente à la plus ancienne.');
  L.push('');
  var dates = uniqDates();
  if (!dates.length) { L.push('Aucune séance enregistrée pour le moment.'); L.push(''); }
  dates.forEach(function (d) {
    L.push('==================================================');
    L.push('SÉANCE DU ' + fmtDate(d));
    L.push('==================================================');
    var wd = weightOn(d);
    if (wd) L.push('Poids de corps : ' + fmtN(wd.kg) + ' kg');
    parts().forEach(function (p) {
      var items = exsOf(p.id).map(function (e) { return { e: e, l: logFor(e.id, d) }; }).filter(function (x) { return x.l; });
      if (!items.length) return;
      L.push(''); L.push('# ' + p.name.toUpperCase());
      items.forEach(function (x) {
        var e = x.e;
        L.push('');
        L.push('  ' + e.name + (e.group ? '  [parcours : ' + e.group + ']' : '') + '  (' + typeLabel(e) + ')');
        x.l.sets.forEach(function (s, i) { L.push('    ' + setLabel(e) + (i + 1) + ' : ' + setText(e, s)); });
        if (x.l.note) L.push('    Remarque : ' + x.l.note);
      });
    });
    L.push('');
  });
  if (S.weights.length) {
    L.push('--------------------------------------------------');
    L.push('POIDS DE CORPS');
    L.push('--------------------------------------------------');
    S.weights.slice().reverse().forEach(function (w) { L.push('  ' + fmtDate(w.date) + ' : ' + fmtN(w.kg) + ' kg'); });
    L.push('');
  }
  L.push('--------------------------------------------------');
  L.push('LISTE DES EXERCICES ET VALEURS DE DÉPART');
  L.push('--------------------------------------------------');
  parts().forEach(function (p) {
    L.push(''); L.push('# ' + p.name.toUpperCase());
    if (p.note) L.push('  Note : ' + p.note);
    exsOf(p.id).forEach(function (e) {
      L.push('  - ' + e.name + (e.group ? ' [parcours : ' + e.group + ']' : '') + ' : ' + startInfo(e) + ' (départ du ' + fmtDate(e.weightDate) + ')' + (e.note ? ' — ' + e.note : ''));
    });
  });
  L.push('');
  return L.join('\n');
}
function download(blob, name) {
  var a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(function () { URL.revokeObjectURL(a.href); }, 5000);
}
function shareOrDownload(text, name, mime) {
  var blob = new Blob([text], { type: mime });
  try {
    var file = new File([blob], name, { type: mime });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      return navigator.share({ files: [file], title: name }).catch(function (err) {
        if (!err || err.name !== 'AbortError') download(blob, name);
      });
    }
  } catch (err) { /* on retombe sur le téléchargement */ }
  download(blob, name);
  return Promise.resolve();
}
function markExport() { S.lastExport = new Date().toISOString(); save(); }
function importJSON(file) {
  if (!file) return;
  var r = new FileReader();
  r.onload = function () {
    try {
      var o = JSON.parse(r.result);
      if (!o || !Array.isArray(o.parts) || !Array.isArray(o.exercises) || !Array.isArray(o.logs)) throw new Error('format');
      ask({ title: 'Restaurer cette sauvegarde ?', text: 'Toutes les données actuelles seront remplacées par ce fichier (' + o.logs.length + ' enregistrements).', ok: 'Restaurer' }, function () {
        S = normalize(o); ui.partId = null; ui.line = 0; save(); render(); toast('Données restaurées');
      });
    } catch (e) { toast('Fichier non valide'); }
  };
  r.readAsText(file);
  $('#importFile').value = '';
}

/* ---------- Sauvegarde automatique vers un dépôt GitHub PRIVÉ ---------- */
var SYNC_KEY = 'suivi-muscu-sync-v1';   // stocké à part : le jeton n\u2019est JAMAIS dans les exports
var syncing = false, syncRev = 0, syncTimer = null;
function loadSync() { try { sync = JSON.parse(localStorage.getItem(SYNC_KEY) || 'null'); } catch (e) { sync = null; } }
function saveSync() { try { if (sync) localStorage.setItem(SYNC_KEY, JSON.stringify(sync)); else localStorage.removeItem(SYNC_KEY); } catch (e) {} }
function b64(str) {
  var bytes = new TextEncoder().encode(str), bin = '';
  for (var i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}
function gh(cfg, path, opts) {
  opts = opts || {};
  var headers = { 'Accept': 'application/vnd.github+json', 'Authorization': 'Bearer ' + cfg.token };
  Object.keys(opts.headers || {}).forEach(function (k) { headers[k] = opts.headers[k]; });
  return fetch('https://api.github.com' + path, { method: opts.method || 'GET', headers: headers, body: opts.body });
}
function ghError(r, j) {
  if (r.status === 401) return 'Jeton refusé ou expiré : crée-en un nouveau';
  if (r.status === 403 || r.status === 404) return 'Accès refusé : vérifie le nom du dépôt et les droits du jeton';
  return (j && j.message) || ('Erreur ' + r.status);
}
function getSha(path) {
  return gh(sync, '/repos/' + sync.repo + '/contents/' + path).then(function (r) {
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(ghError(r));
    return r.json().then(function (j) { return j.sha; });
  });
}
function putFile(path, text, shaKey) {
  function attempt(retry) {
    var body = { message: 'Sauvegarde auto ' + new Date().toISOString(), content: b64(text) };
    if (sync[shaKey]) body.sha = sync[shaKey];
    return gh(sync, '/repos/' + sync.repo + '/contents/' + path, { method: 'PUT', body: JSON.stringify(body) }).then(function (r) {
      if (r.ok) return r.json().then(function (j) { sync[shaKey] = j.content && j.content.sha; });
      if ((r.status === 409 || r.status === 422) && !retry) {
        return getSha(path).then(function (sha) { sync[shaKey] = sha; return attempt(true); });
      }
      return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(ghError(r, j)); });
    });
  }
  return attempt(false);
}
function scheduleSync(delay) {
  if (!sync) return;
  syncRev++; sync.dirty = true; saveSync();
  clearTimeout(syncTimer);
  syncTimer = setTimeout(doSync, delay == null ? 4000 : delay);
}
function doSync() {
  if (!sync) return Promise.resolve();
  if (syncing) return Promise.resolve();
  clearTimeout(syncTimer);
  // Garde-fou : des données vides (réinstallation, fichier illisible) n'écrasent jamais une sauvegarde déjà envoyée.
  if (sync.lastOk && !S.logs.length && !S.weights.length) { sync.dirty = false; saveSync(); return Promise.resolve(); }
  syncing = true;
  var rev = syncRev, json = JSON.stringify(S, null, 2), txt = buildTxt();
  return putFile('sauvegarde-musculation.json', json, 'shaJson')
    .then(function () { return putFile('suivi-musculation-lisible.txt', txt, 'shaTxt').catch(function () {}); })
    .then(function () { sync.lastOk = Date.now(); sync.error = ''; sync.dirty = rev !== syncRev; })
    .catch(function (e) { sync.error = navigator.onLine === false ? 'Pas de connexion : nouvel essai dès le retour du réseau' : ((e && e.message) || 'Échec de l\u2019envoi'); })
    .then(function () {
      syncing = false; saveSync();
      if (sync.dirty && !sync.error) scheduleSync(800);
      var ae = document.activeElement;
      var typing = ae && /^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) && $('#view').contains(ae);
      if ((ui.tab === 'data' || ui.tab === 'home') && !typing) render();
    });
}
function fmtDateTime(ms) {
  var d = new Date(ms);
  return pad(d.getDate()) + '/' + pad(d.getMonth() + 1) + '/' + d.getFullYear() + ' à ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}
function syncCard() {
  var h = '<section class="plate"><h3>Sauvegarde automatique</h3>';
  if (!sync) {
    return h + '<p>Chaque saisie est envoyée toute seule dans un dépôt <b>privé</b> de ton compte GitHub. Tu ne fais rien après la configuration.</p>' +
      '<button class="btn primary" data-action="sync-setup">Configurer (une seule fois)</button></section>';
  }
  h += '<p>Dépôt : <b>' + esc(sync.repo) + '</b></p>';
  if (sync.error) h += '<div class="warn">' + ic('alert') + '<span>' + esc(sync.error) + '</span></div>';
  else if (sync.dirty) h += '<p class="muted">En attente d\u2019envoi…</p>';
  else h += '<p class="okline">' + ic('check') + 'Tout est sauvegardé</p>';
  h += '<p class="muted">' + (sync.lastOk ? 'Dernier envoi : ' + fmtDateTime(sync.lastOk) : 'Aucun envoi réussi pour l\u2019instant') + '</p>' +
    '<button class="btn" data-action="sync-now">' + ic('sync') + 'Sauvegarder maintenant</button>' +
    '<button class="btn" data-action="sync-restore">' + ic('load') + 'Restaurer depuis GitHub</button>' +
    '<button class="btn" data-action="sync-setup">' + ic('key') + 'Changer le dépôt ou le jeton</button>' +
    '<button class="btn danger" data-action="sync-off">Arrêter la sauvegarde automatique</button></section>';
  return h;
}
function openSyncSetup() {
  ui.back = null;
  var h = sheetHead('Sauvegarde automatique');
  h += '<ol class="steps">' +
    '<li>Sur <b>github.com</b>, crée un nouveau dépôt <b>privé</b> (Private), par exemple « muscu-donnees ».</li>' +
    '<li>Va dans ta photo de profil → <b>Settings</b> → tout en bas <b>Developer settings</b> → <b>Personal access tokens</b> → <b>Fine-grained tokens</b> → <b>Generate new token</b>.</li>' +
    '<li>Nom : « muscu ». Expiration : <b>1 an</b>. <b>Repository access</b> : « Only select repositories », puis choisis ton dépôt.</li>' +
    '<li><b>Permissions</b> → Repository permissions → <b>Contents</b> : « Read and write ». Puis <b>Generate token</b>.</li>' +
    '<li>Copie le jeton (il commence par <code>github_pat_</code>) et colle-le ci-dessous.</li></ol>';
  h += '<label class="field"><span>Dépôt (pseudo/nom)</span><input type="text" id="sy_repo" autocapitalize="off" autocorrect="off" placeholder="ton-pseudo/muscu-donnees" value="' + esc(sync ? sync.repo : '') + '"></label>';
  h += '<label class="field"><span>Jeton</span><input type="password" id="sy_token" autocomplete="off" autocapitalize="off" placeholder="github_pat_…"></label>';
  h += '<p class="muted">Le jeton reste uniquement sur cet iPhone. Il n\u2019est jamais inclus dans tes exports.</p>';
  h += '<button class="btn primary" data-action="sync-connect">Connecter et tester</button>';
  openSheet(h);
}
function connectSync(repo, token) {
  repo = String(repo || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/\.git$/, '').replace(/\/+$/, '');
  token = String(token || '').trim();
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { toast('Écris le dépôt ainsi : pseudo/nom-du-depot'); return Promise.resolve(); }
  if (!token) { toast('Colle ton jeton'); return Promise.resolve(); }
  var cfg = { repo: repo, token: token };
  toast('Test de la connexion…');
  return gh(cfg, '/repos/' + repo).then(function (r) {
    if (!r.ok) return r.json().catch(function () { return {}; }).then(function (j) { throw new Error(ghError(r, j)); });
    return r.json();
  }).then(function (j) {
    if (!j.private) throw new Error('Ce dépôt est PUBLIC : crée un dépôt privé pour protéger tes données');
    if (j.permissions && !j.permissions.push) throw new Error('Le jeton doit avoir le droit « Contents : Read and write »');
    return gh(cfg, '/repos/' + repo + '/contents/sauvegarde-musculation.json').then(function (r) {
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(ghError(r));
      return r.json();
    });
  }).then(function (remote) {
    closeSheet();
    // Rien n'est branché tant que la question n'a pas de réponse : aucun envoi ne peut écraser la sauvegarde existante.
    function plug() { sync = { repo: repo, token: token, shaJson: remote ? remote.sha : null, shaTxt: null, lastOk: 0, error: '', dirty: true }; saveSync(); }
    function send() { plug(); toast('Connecté, premier envoi…'); scheduleSync(300); render(); }
    if (!remote) { send(); return; }
    ask({ title: 'Une sauvegarde existe déjà', text: 'Ce dépôt contient déjà tes données. Tu peux les ramener dans l’app (elles remplacent celles de l’app), ou garder celles de l’app (elles remplacent la sauvegarde).', ok: 'Ramener la sauvegarde', no: 'Garder les données de l’app' },
      function () { plug(); restoreFromRemote(true); }, send);
  }).catch(function (e) { toast((e && e.message) || 'Connexion impossible'); });
}
function restoreFromRemote(skipConfirm) {
  if (!sync) return Promise.resolve();
  toast('Récupération…');
  return gh(sync, '/repos/' + sync.repo + '/contents/sauvegarde-musculation.json', { headers: { Accept: 'application/vnd.github.raw+json' } }).then(function (r) {
    if (r.status === 404) throw new Error('Aucune sauvegarde trouvée dans le dépôt');
    if (!r.ok) throw new Error(ghError(r));
    return r.text();
  }).then(function (t) {
    var o = JSON.parse(t);
    if (!o || !Array.isArray(o.parts) || !Array.isArray(o.exercises) || !Array.isArray(o.logs)) throw new Error('Sauvegarde illisible');
    function apply() { S = normalize(o); ui.partId = null; ui.line = 0; save(); render(); toast('Données restaurées'); }
    if (skipConfirm) apply();
    else ask({ title: 'Restaurer depuis GitHub ?', text: 'Toutes les données de l’app seront remplacées par la sauvegarde (' + o.logs.length + ' enregistrements).', ok: 'Restaurer' }, apply);
  }).catch(function (e) { toast((e && e.message) || 'Restauration impossible'); });
}
document.addEventListener('visibilitychange', function () {
  if (!sync || !sync.dirty) return;
  if (document.visibilityState === 'hidden') { clearTimeout(syncTimer); doSync(); }
  else scheduleSync(500);
});
window.addEventListener('online', function () { if (sync && sync.dirty) scheduleSync(500); });
/* ---------- Événements ---------- */
document.addEventListener('click', function (ev) {
  var el = ev.target.closest ? ev.target.closest('[data-action]') : null;
  if (!el) return;
  var a = el.dataset.action, id = el.dataset.id;
  switch (a) {
    case 'tab': ui.tab = id; if (id === 'prog') ui.progView = null; if (id === 'home') ui.line = 0; ui.sort = false; ui.back = null; closeSheet(); render(false); break;
    case 'prog-sessions': ui.tab = 'prog'; ui.progView = 'sessions'; render(false); break;
    case 'prog-progression': ui.tab = 'prog'; ui.progView = 'progression'; render(false); break;
    case 'prog-records': ui.tab = 'prog'; ui.progView = 'records'; render(false); break;
    case 'prog-weight': ui.tab = 'prog'; ui.progView = 'weight'; render(false); break;
    case 'see-session': ui.tab = 'prog'; ui.progView = 'sessions'; ui.openSess = {}; ui.openSess[id] = true; render(false); revealSession(id); break;
    case 'coach-next': coachNext(); break;
    case 'sort-mode': ui.sort = !ui.sort; render(); break;
    case 'w-range': ui.wRange = +id; render(); break;
    case 'set-goal': if (S.goal === id) delete S.goal; else S.goal = id; save(); render(); break;
    case 'ask-ok': answer(true); break;
    case 'ask-no': answer(false); break;
    case 'step': {
      var si = $('#' + el.dataset.for), sd = +el.dataset.d, base = parseN(si.value);
      if (base == null) base = parseN(si.placeholder);
      si.value = fmtN(Math.max(0, Math.round(((base || 0) + sd) * 100) / 100)); updateSum();
      si.classList.remove('tick'); void si.offsetWidth; si.classList.add('tick'); break;
    }
    case 'prog-back': ui.progView = null; render(false); break;
    case 'toggle-sess': ui.openSess[id] = !ui.openSess[id]; render(); break;
    case 'toggle-sesspart': ui.openSessPart[id] = !ui.openSessPart[id]; render(); break;
    case 'go-part': ui.partId = id; ui.date = todayISO(); ui.tab = 'saisie'; render(false); break;
    case 'open-weight': openWeight(el.dataset.date); break;
    case 'sync-setup': openSyncSetup(); break;
    case 'sync-connect': connectSync($('#sy_repo').value, $('#sy_token').value); break;
    case 'sync-now': toast('Envoi en cours…'); doSync(true); break;
    case 'sync-restore': restoreFromRemote(false); break;
    case 'sync-off':
      ask({ title: 'Arrêter la sauvegarde automatique ?', text: 'Les fichiers déjà présents sur GitHub ne sont pas supprimés.', ok: 'Arrêter', danger: true }, function () { sync = null; saveSync(); render(); toast('Sauvegarde automatique désactivée'); });
      break;
    case 'save-weight': {
      var wd = $('#wDate').value, wv = parseN($('#wKg').value);
      if (!wd) { toast('Choisis une date'); break; }
      if (!weightOK(wv)) { toast('Indique un poids valide (en kg)'); break; }
      setWeight(wd, wv); closeSheet(); ui.line = 0; render();
      if (S.weights.length > 1) coachPop({ pose: weightTalk().pose, title: 'Pesée enregistrée', txt: weightTalk().txt }); else toast('Poids enregistré');
      break;
    }
    case 'del-weight': {
      var wd2 = $('#wDate').value;
      if (!weightOn(wd2)) { toast('Aucune pesée à cette date'); break; }
      ask({ title: 'Supprimer la pesée du ' + fmtDate(wd2) + ' ?', ok: 'Supprimer', danger: true }, function () { setWeight(wd2, null); closeSheet(); render(); });
      break;
    }
    case 'close': closeOrBack(); break;
    case 'pick-part': ui.partId = id; render(); break;
    case 'toggle-part': ui.open[id] = !ui.open[id]; render(); break;
    case 'toggle-prog': ui.progOpen[id] = !ui.progOpen[id]; render(); break;
    case 'goto-day': ui.date = id; ui.tab = 'saisie'; render(false); break;
    case 'open-detail': openDetail(id); break;
    case 'open-log':
      openLog(id, el.dataset.date, el.dataset.from === 'detail' ? function () { openDetail(id); } : null); break;
    case 'add-set': {
      var e = exById(ui.logEx), s = readSets(), last = s[s.length - 1];
      s.push(e.type === 'cardio' ? (last ? { v: last.v, d: last.d, rest: last.rest } : { v: null, d: null, rest: null }) : { w: last ? last.w : null, r: last ? last.r : (e.reps || 10) });
      $('#sets').innerHTML = setsHTML(e, s); break;
    }
    case 'del-set': {
      var e2 = exById(ui.logEx), s2 = readSets(); s2.splice(+el.dataset.i, 1);
      $('#sets').innerHTML = setsHTML(e2, s2); break;
    }
    case 'chip': {
      var sw = $('#sw');
      if (sw) { sw.value = fmtN(+el.dataset.v); break; }
      var inputs = document.querySelectorAll('#sets .w'), target = ui.lastW && document.body.contains(ui.lastW) ? ui.lastW : null;
      if (!target) Array.prototype.some.call(inputs, function (i) { if (!i.value.trim()) { target = i; return true; } return false; });
      if (!target) target = inputs[0];
      if (target) { target.value = fmtN(+el.dataset.v); }
      break;
    }
    case 'save-log': saveLog(); break;
    case 'detail-mode': toDetailMode(); break;
    case 'del-log': deleteLog(); break;
    case 'new-ex': openExForm(null, id, null); break;
    case 'edit-ex': {
      var from = el.dataset.from === 'detail';
      openExForm(id, null, from ? function () { openDetail(id); } : null); break;
    }
    case 'save-ex': saveEx(); break;
    case 'del-ex': deleteEx(); break;
    case 'new-part': openPartForm(null); break;
    case 'edit-part': openPartForm(id); break;
    case 'save-part': savePart(); break;
    case 'del-part': deletePart(); break;
    case 'move-part': move(parts(), id, +el.dataset.dir); break;
    case 'move-ex': { var ex = exById(id); move(exsOf(ex.partId), id, +el.dataset.dir); break; }
    case 'rename-group': {
      var old = el.dataset.group;
      ask({ title: 'Renommer le parcours', input: old, ok: 'Renommer' }, function (nv) {
        if (nv && nv.trim() && nv.trim() !== old) {
          exsOf(id).forEach(function (x) { if (x.group === old) x.group = nv.trim(); });
          save(); render();
        }
      });
      break;
    }
    case 'export-txt':
      markExport();
      shareOrDownload(buildTxt(), 'suivi-musculation-' + todayISO() + '.txt', 'text/plain');
      render(); break;
    case 'copy-txt': {
      var txt = buildTxt();
      var done = function () { markExport(); toast('Texte copié'); render(); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function () { toast('Copie impossible'); });
      else { var ta = document.createElement('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); try { document.execCommand('copy'); done(); } catch (e3) { toast('Copie impossible'); } ta.remove(); }
      break;
    }
    case 'export-json':
      markExport();
      shareOrDownload(JSON.stringify(S, null, 2), 'sauvegarde-musculation-' + todayISO() + '.json', 'application/json');
      render(); break;
    case 'import-json': $('#importFile').click(); break;
    case 'reset':
      ask({ title: 'Effacer toutes tes séances ?', text: 'Tes séances et tes pesées seront supprimées, et la liste d’exercices de départ sera remise.', ok: 'Continuer', danger: true }, function () {
        ask({ title: 'Dernière confirmation', text: 'Cette action est définitive.' + (sync ? ' La sauvegarde GitHub existante ne sera remplacée qu’à ta prochaine saisie.' : ''), ok: 'Tout effacer', danger: true }, function () {
          S = seed(); ui.partId = null; ui.open = {}; save(); render(); toast('Données réinitialisées');
        });
      });
      break;
  }
});
document.addEventListener('change', function (ev) {
  var t = ev.target;
  if (t.id === 'dayDate') { if (t.value) { ui.date = t.value; render(); } }
  else if (t.id === 'f_type') updateTypeUI();
  else if (t.id === 'dayWeight') {
    var v = parseN(t.value);
    if (t.value.trim() === '') { setWeight(ui.date, null); toast('Poids retiré'); }
    else if (!weightOK(v)) toast('Poids non valide (en kg)');
    else { setWeight(ui.date, v); toast('Poids enregistré'); }
  }
  else if (t.id === 'wDate') { var ww = weightOn(t.value); $('#wKg').value = ww ? fmtN(ww.kg) : ''; }
  else if (t.id === 'importFile') importJSON(t.files && t.files[0]);
});
document.addEventListener('focusin', function (ev) {
  var t = ev.target;
  if (t.classList && t.classList.contains('w')) ui.lastW = t;
});

document.addEventListener('input', function (ev) {
  var id = ev.target && ev.target.id;
  if (id === 'sn' || id === 'sr') updateSum();
});

document.addEventListener('keydown', function (ev) {
  if (ev.key === 'Escape') { if (!$('#dialog').hidden) answer(false); else if (!$('#sheet').hidden) closeOrBack(); }
  if (ev.key === 'Enter' && ev.target.id === 'askI') answer(true);
});
/* Graphiques : on glisse le doigt pour lire chaque point. */
function readChart(ev) {
  var box = ev.target.closest && ev.target.closest('.chartbox'); if (!box) return;
  var svg = box.querySelector('svg'), r = svg.getBoundingClientRect(), W = +box.dataset.w, H = +box.dataset.h, P = JSON.parse(box.dataset.pts);
  var x = (ev.clientX - r.left) / r.width * W, k = 0;
  P.forEach(function (p, i) { if (Math.abs(p[0] - x) < Math.abs(P[k][0] - x)) k = i; });
  var p = P[k], c = svg.querySelector('.cur'), t = box.querySelector('.tip');
  c.setAttribute('visibility', 'visible');
  c.firstChild.setAttribute('x1', p[0]); c.firstChild.setAttribute('x2', p[0]); c.lastChild.setAttribute('cx', p[0]); c.lastChild.setAttribute('cy', p[1]);
  t.hidden = false; t.innerHTML = '<b>' + p[3] + '</b>' + p[2] + (p[4] ? '<em>record</em>' : '');
  var half = t.offsetWidth / 2, px = p[0] / W * r.width, py = p[1] / H * r.height;
  t.style.left = Math.max(half, Math.min(r.width - half, px)) + 'px';
  t.style.top = (py > t.offsetHeight + 14 ? py - t.offsetHeight - 12 : py + 14) + 'px';
}
document.addEventListener('pointerdown', readChart);
document.addEventListener('pointermove', readChart);
function revealSession(id) {
  var el = document.querySelector('[data-action="toggle-sess"][data-id="' + id + '"]');
  if (el) window.scrollTo(0, Math.max(0, el.getBoundingClientRect().top + window.scrollY - 90));
}

/* ---------- Ouverture : Marcel monte sur scène ---------- */
function splash() {
  if (calm) return;
  var d = document.createElement('div');
  d.id = 'splash';
  d.innerHTML = '<div class="ring" aria-hidden="true"></div>' + figure('hanches') + '<div class="splash-t">Muscu</div>';
  document.body.appendChild(d);
  function end() {
    if (!d.parentNode) return;
    d.classList.add('out');
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 350);
  }
  d.addEventListener('click', end);
  setTimeout(end, 1700);
}

/* ---------- Démarrage ---------- */
(function buildNav() {
  var items = [['exos', 'haltere', 'Exercices'], ['prog', 'courbe', 'Progrès'], ['home', '', 'Accueil'], ['saisie', 'saisie', 'Saisir'], ['data', 'coffre', 'Données']];
  $('#tabs').innerHTML = items.map(function (t) {
    return '<button data-action="tab" data-id="' + t[0] + '"><span class="ico">' + (t[1] ? img3(t[1]) : face('hanches')) + '</span>' + t[2] + '</button>';
  }).join('');
})();
loadSync();
load();
render(false);
splash();
if (sync && sync.dirty) scheduleSync(1500);
try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist(); } catch (e) {}
if ('serviceWorker' in navigator && location.protocol.indexOf('http') === 0) {
  window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () {}); });
}

if (window.__TEST__) {
  window.__TEST__.api = {
    get S() { return S; }, buildTxt: buildTxt, vSaisie: vSaisie, vExos: vExos, vProg: vProg, vData: vData,
    stats: stats, exsOf: exsOf, parts: parts, openLog: openLog, openDetail: openDetail, openExForm: openExForm,
    coachLines: coachLines, weightTalk: weightTalk, exoTalk: exoTalk, recordsOf: recordsOf, sessionCompare: sessionCompare, compareLogs: compareLogs, plateau: plateau, weekStreak: weekStreak, saveLog: saveLog, render: render,
    vHome: vHome, vSessions: vSessions, topLow: topLow, bestGain: bestGain, bravoHTML: bravoHTML, doSync: doSync, connectSync: connectSync, getSync: function () { return sync; }, vProgression: vProgression, setWeight: setWeight, suggestParts: suggestParts, parseDur: parseDur, setText: setText, readSets: readSets, setLines: setLines, chartSVG: chartSVG, setsHTML: setsHTML, normalize: normalize, toDetailMode: toDetailMode, ui: ui, uid: uid
  };
}
})();

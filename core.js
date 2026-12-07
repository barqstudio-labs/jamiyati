/* Jamiyati core: schedule and balance logic. Original code, no dependencies. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.JamiyatiCore = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var MAX_MEMBERS = 60;

  function parseISO(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || ''));
    if (!m) return null;
    var y = +m[1], mo = +m[2], d = +m[3];
    var dt = new Date(Date.UTC(y, mo - 1, d));
    if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) return null;
    return { y: y, m: mo, d: d };
  }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function toISO(dt) { return dt.getUTCFullYear() + '-' + pad(dt.getUTCMonth() + 1) + '-' + pad(dt.getUTCDate()); }
  function daysInMonth(y, m) { return new Date(Date.UTC(y, m, 0)).getUTCDate(); }

  /* Date of round n (0-based). unit: 'month' | 'week'. Month math keeps the start day, clamped to month end. */
  function roundDate(startISO, unit, n) {
    var p = parseISO(startISO);
    if (!p) return null;
    if (unit === 'week') {
      return toISO(new Date(Date.UTC(p.y, p.m - 1, p.d + 7 * n)));
    }
    var total = (p.m - 1) + n;
    var y = p.y + Math.floor(total / 12);
    var m = (total % 12) + 1;
    var d = Math.min(p.d, daysInMonth(y, m));
    return y + '-' + pad(m) + '-' + pad(d);
  }

  function parseAmount(v) {
    var s = String(v == null ? '' : v).replace(/[\u0660-\u0669]/g, function (d) { return d.charCodeAt(0) - 0x0660; })
      .replace(/[\u06F0-\u06F9]/g, function (d) { return d.charCodeAt(0) - 0x06F0; })
      .replace(/[\u066B\u060C,]/g, '.').replace(/\s/g, '');
    if (!/^\d+(\.\d{1,2})?$/.test(s)) return NaN;
    var n = parseFloat(s);
    return n > 0 && n <= 100000000 ? n : NaN;
  }

  function parseMembers(text) {
    var seen = {};
    return String(text || '').split(/\r?\n/).map(function (l) { return l.replace(/\s+/g, ' ').trim(); })
      .filter(Boolean).map(function (name) {
        var base = name, k = 1;
        while (seen[name]) { k++; name = base + ' (' + k + ')'; }
        seen[name] = true;
        return name;
      });
  }

  function validate(g) {
    var errors = [];
    if (!String(g.name || '').trim()) errors.push('اكتب اسم الجمعية.');
    if (!(g.amount > 0)) errors.push('اكتب قيمة القسط بالجنيه.');
    if (!g.members || g.members.length < 2) errors.push('أضف عضوين على الأقل.');
    if (g.members && g.members.length > MAX_MEMBERS) errors.push('الحد الأقصى ٦٠ عضوًا.');
    if (!parseISO(g.start)) errors.push('اختر تاريخ أول دور.');
    if (g.unit !== 'month' && g.unit !== 'week') errors.push('اختر دورية الجمعية.');
    return errors;
  }

  function key(memberId, round) { return memberId + ':' + round; }

  function schedule(g) {
    return g.members.map(function (m, i) {
      return { index: i, date: roundDate(g.start, g.unit, i), collector: m, expected: round2(g.amount * g.members.length) };
    });
  }
  function round2(x) { return Math.round(x * 100) / 100; }

  function roundSummary(g, i) {
    var paid = [], missing = [];
    g.members.forEach(function (m) { (g.paid[key(m.id, i)] ? paid : missing).push(m); });
    return { paid: paid, missing: missing, paidTotal: round2(paid.length * g.amount), expected: round2(g.amount * g.members.length), complete: missing.length === 0 };
  }

  /* Index of the round to focus on: the latest round whose date is today or earlier, else 0. */
  function currentRound(g, todayISO) {
    var idx = 0;
    for (var i = 0; i < g.members.length; i++) {
      if (roundDate(g.start, g.unit, i) <= todayISO) idx = i;
    }
    return idx;
  }

  /* Totals per member for rounds whose date has arrived (due) versus ticked as paid (all rounds). */
  function memberSummary(g, todayISO) {
    return g.members.map(function (m) {
      var paidCount = 0, dueCount = 0, overdue = [];
      for (var i = 0; i < g.members.length; i++) {
        var isPaid = !!g.paid[key(m.id, i)];
        if (isPaid) paidCount++;
        if (roundDate(g.start, g.unit, i) <= todayISO) {
          dueCount++;
          if (!isPaid) overdue.push(i);
        }
      }
      return { member: m, paidCount: paidCount, dueCount: dueCount, overdue: overdue, owed: round2(overdue.length * g.amount) };
    });
  }

  function progress(g) {
    var total = g.members.length * g.members.length, done = 0;
    Object.keys(g.paid).forEach(function (k) {
      var p = k.split(':'), r = +p[1];
      if (g.paid[k] && r >= 0 && r < g.members.length && g.members.some(function (m) { return m.id === p[0]; })) done++;
    });
    return { done: done, total: total };
  }

  /* Accepts parsed JSON from a backup file; returns {groups} or {error}. */
  function sanitizeBackup(data) {
    if (!data || !Array.isArray(data.groups)) return { error: 'الملف ليس نسخة احتياطية صالحة.' };
    var out = [];
    for (var gi = 0; gi < data.groups.length; gi++) {
      var g = data.groups[gi];
      if (!g || typeof g !== 'object' || !Array.isArray(g.members)) return { error: 'بيانات إحدى الجمعيات تالفة.' };
      var members = g.members.slice(0, MAX_MEMBERS).map(function (m, i) {
        return { id: 'm' + i, name: String(m && m.name != null ? m.name : '').slice(0, 60) || ('عضو ' + (i + 1)) };
      });
      var idMap = {};
      g.members.slice(0, MAX_MEMBERS).forEach(function (m, i) { if (m && m.id != null) idMap[String(m.id)] = 'm' + i; });
      var paid = {};
      if (g.paid && typeof g.paid === 'object') {
        Object.keys(g.paid).forEach(function (k) {
          var p = k.split(':');
          if (g.paid[k] === true && idMap[p[0]] && /^\d+$/.test(p[1] || '') && +p[1] < members.length) paid[idMap[p[0]] + ':' + p[1]] = true;
        });
      }
      var ng = {
        id: 'g' + Date.now().toString(36) + gi,
        name: String(g.name || '').slice(0, 80),
        amount: parseAmount(g.amount),
        unit: g.unit === 'week' ? 'week' : 'month',
        start: String(g.start || ''),
        members: members,
        paid: paid
      };
      if (validate(ng).length) return { error: 'بيانات إحدى الجمعيات غير صالحة.' };
      out.push(ng);
    }
    return { groups: out };
  }

  /* Arabic count phrase. w = {zero, one, two, few, many}; fmt formats the digits. */
  function countPhrase(n, w, fmt) {
    var f = fmt || String;
    if (n === 0) return w.zero;
    if (n === 1) return w.one;
    if (n === 2) return w.two;
    return f(n) + ' ' + (n >= 3 && n <= 10 ? w.few : w.many);
  }
  var WORDS = {
    installments: { zero: 'لا أقساط', one: 'قسط واحد', two: 'قسطان', few: 'أقساط', many: 'قسطًا' },
    members: { zero: 'لا أعضاء', one: 'عضو واحد', two: 'عضوان', few: 'أعضاء', many: 'عضوًا' }
  };

  return { countPhrase: countPhrase, WORDS: WORDS, parseISO: parseISO, roundDate: roundDate, parseAmount: parseAmount, parseMembers: parseMembers, validate: validate,
    key: key, schedule: schedule, roundSummary: roundSummary, currentRound: currentRound, memberSummary: memberSummary,
    progress: progress, sanitizeBackup: sanitizeBackup, MAX_MEMBERS: MAX_MEMBERS };
});

(function () {
  'use strict';
  var C = window.JamiyatiCore;
  var STORE = 'jamiyati-v1';
  var app = document.getElementById('app');
  var groups = load();
  var view = { page: 'home', id: null, form: null, msg: '' };

  function load() {
    try {
      var raw = localStorage.getItem(STORE);
      if (!raw) return [];
      var res = C.sanitizeBackup({ groups: JSON.parse(raw) });
      return res.groups || [];
    } catch (e) { return []; }
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(groups)); } catch (e) { view.msg = 'تعذّر الحفظ على هذا المتصفح.'; }
  }

  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) Object.keys(attrs).forEach(function (k) {
      var v = attrs[k];
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else if (v === true) el.setAttribute(k, '');
      else if (v !== false && v != null) el.setAttribute(k, v);
    });
    (kids || []).forEach(function (c) { if (c != null) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }

  var nf = new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 2 });
  var df = new Intl.DateTimeFormat('ar-EG', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  function money(n) { return nf.format(n) + ' ج.م'; }
  function num(n) { return nf.format(n); }
  function dateAr(iso) { var p = C.parseISO(iso); return p ? df.format(new Date(Date.UTC(p.y, p.m - 1, p.d))) : iso; }
  function todayISO() {
    var d = new Date();
    return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
  }
  function cp(n, kind) { return C.countPhrase(n, C.WORDS[kind], num); }
  function paidText(done, total) {
    return (done === 0 ? 'لم يُدفع أي قسط' : 'تم دفع ' + cp(done, 'installments')) + ' من ' + num(total);
  }
  function unitName(u) { return u === 'week' ? 'أسبوعيًا' : 'شهريًا'; }
  function find(id) { return groups.filter(function (g) { return g.id === id; })[0]; }

  function go(page, id) { view.page = page; view.id = id || null; view.msg = ''; render(); window.scrollTo(0, 0); }

  /* ---------- home ---------- */
  function renderHome() {
    var frag = document.createDocumentFragment();
    frag.appendChild(h('section', { class: 'card' }, [
      h('div', { class: 'row-between' }, [
        h('h2', { text: 'جمعياتي' }),
        h('button', { class: 'primary small', type: 'button', id: 'btnNew', text: 'جمعية جديدة', onclick: function () { view.form = view.form || { name: '', amount: '', unit: 'month', start: todayISO(), members: '' }; go('new'); } })
      ]),
      groups.length ? h('div', { class: 'list' }, groups.map(function (g) {
        var p = C.progress(g);
        return h('button', { class: 'item', type: 'button', onclick: function () { go('group', g.id); } }, [
          h('b', { text: g.name }),
          h('span', { class: 'muted', text: cp(g.members.length, 'members') + '، ' + money(g.amount) + ' ' + unitName(g.unit) }),
          h('span', { class: 'bar' }, [h('i', { style: 'width:' + Math.round(100 * p.done / p.total) + '%' })]),
          h('span', { class: 'muted small-t', text: paidText(p.done, p.total) })
        ]);
      })) : h('p', { class: 'empty', text: 'لا توجد جمعيات بعد. اضغط «جمعية جديدة» وأدخل الأسماء بترتيب القبض.' })
    ]));
    frag.appendChild(h('section', { class: 'card' }, [
      h('h2', { text: 'نسخة احتياطية' }),
      h('p', { class: 'hint', text: 'احفظ ملفًا بكل جمعياتك أو استرجعه على جهاز آخر.' }),
      h('div', { class: 'acts' }, [
        h('button', { class: 'ghost small', type: 'button', id: 'btnExport', text: 'تنزيل نسخة', disabled: !groups.length, onclick: exportBackup }),
        h('label', { class: 'ghost small filebtn' }, [
          'استرجاع من ملف',
          h('input', { type: 'file', accept: 'application/json,.json', id: 'fileImport', onchange: importBackup })
        ])
      ]),
      view.msg ? h('p', { class: 'msg', role: 'status', text: view.msg }) : null
    ]));
    return frag;
  }

  function exportBackup() {
    var blob = new Blob([JSON.stringify({ app: 'jamiyati', version: 1, groups: groups }, null, 1)], { type: 'application/json' });
    var a = h('a', { href: URL.createObjectURL(blob), download: 'jamiyati-backup.json' });
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 500);
  }
  function importBackup(e) {
    var f = e.target.files && e.target.files[0];
    if (!f) return;
    if (f.size > 2000000) { view.msg = 'الملف كبير جدًا.'; render(); return; }
    var r = new FileReader();
    r.onload = function () {
      var data;
      try { data = JSON.parse(r.result); } catch (x) { view.msg = 'الملف ليس نسخة احتياطية صالحة.'; render(); return; }
      var res = C.sanitizeBackup(data);
      if (res.error) { view.msg = res.error; render(); return; }
      if (groups.length && !window.confirm('سيُضاف ' + num(res.groups.length) + ' جمعية إلى جمعياتك الحالية. المتابعة؟')) return;
      groups = groups.concat(res.groups); save();
      view.msg = 'تم استرجاع ' + num(res.groups.length) + ' جمعية.'; render();
    };
    r.readAsText(f);
  }

  /* ---------- new group form ---------- */
  function renderNew() {
    var f = view.form || (view.form = { name: '', amount: '', unit: 'month', start: todayISO(), members: '' });
    var errBox = h('div', { class: 'err', role: 'alert', id: 'formErr' });
    var name = h('input', { type: 'text', id: 'fName', value: f.name, maxlength: '80', placeholder: 'مثال: جمعية العيلة', oninput: function (e) { f.name = e.target.value; } });
    var amount = h('input', { type: 'text', id: 'fAmount', inputmode: 'decimal', value: f.amount, placeholder: 'مثال: ١٠٠٠', oninput: function (e) { f.amount = e.target.value; } });
    var unit = h('select', { id: 'fUnit', onchange: function (e) { f.unit = e.target.value; } }, [
      h('option', { value: 'month', text: 'شهرية', selected: f.unit === 'month' }),
      h('option', { value: 'week', text: 'أسبوعية', selected: f.unit === 'week' })
    ]);
    var start = h('input', { type: 'date', id: 'fStart', value: f.start, onchange: function (e) { f.start = e.target.value; } });
    var members = h('textarea', { id: 'fMembers', rows: '8', placeholder: 'اسم في كل سطر\nبترتيب القبض', oninput: function (e) { f.members = e.target.value; update(); } }, []);
    members.value = f.members;
    var count = h('p', { class: 'hint', id: 'fCount' });
    function update() { var n = C.parseMembers(members.value).length; count.textContent = 'عدد الأعضاء: ' + num(n) + (n ? '، إجمالي كل دور: ' + (C.parseAmount(amount.value) ? money(C.parseAmount(amount.value) * n) : '—') : ''); }
    amount.addEventListener('input', update);
    update();
    var shuffle = h('button', { class: 'ghost small', type: 'button', id: 'btnShuffle', text: 'ترتيب عشوائي للأسماء', onclick: function () {
      var list = C.parseMembers(members.value);
      for (var i = list.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)); var t = list[i]; list[i] = list[j]; list[j] = t; }
      members.value = list.join('\n'); f.members = members.value; update();
    } });
    var form = h('form', { class: 'card', novalidate: true, onsubmit: function (e) {
      e.preventDefault();
      var g = { id: 'g' + Date.now().toString(36), name: f.name.trim(), amount: C.parseAmount(f.amount), unit: f.unit, start: f.start,
        members: C.parseMembers(f.members).map(function (n, i) { return { id: 'm' + i, name: n.slice(0, 60) }; }), paid: {} };
      var errs = C.validate(g);
      if (errs.length) { errBox.textContent = errs.join(' '); return; }
      groups.unshift(g); save(); view.form = null; go('group', g.id);
    } }, [
      h('h2', { text: 'جمعية جديدة' }),
      h('label', { class: 'lbl', for: 'fName', text: 'اسم الجمعية' }), name,
      h('div', { class: 'grid2' }, [
        h('div', {}, [h('label', { class: 'lbl', for: 'fAmount', text: 'القسط لكل عضو (جنيه)' }), amount]),
        h('div', {}, [h('label', { class: 'lbl', for: 'fUnit', text: 'الدورية' }), unit])
      ]),
      h('label', { class: 'lbl', for: 'fStart', text: 'تاريخ أول دور (يوم القبض الأول)' }), start,
      h('label', { class: 'lbl', for: 'fMembers', text: 'الأعضاء بترتيب القبض (اسم في كل سطر)' }), members, count,
      h('div', { class: 'acts start' }, [shuffle]),
      errBox,
      h('div', { class: 'acts' }, [
        h('button', { class: 'primary', type: 'submit', id: 'btnCreate', text: 'إنشاء الجمعية' }),
        h('button', { class: 'ghost', type: 'button', text: 'رجوع', onclick: function () { go('home'); } })
      ]),
      h('p', { class: 'hint', text: 'كل عضو يدفع القسط في كل دور، وصاحب الدور يقبض المجموع. اكتب الاسم مرة لكل «إيد»؛ من له إيدان يكتب اسمه سطرين.' })
    ]);
    return form;
  }

  /* ---------- group view ---------- */
  function names(list) { return list.map(function (m) { return m.name; }).join('، '); }

  function summaryText(g, i) {
    var s = C.schedule(g)[i], rs = C.roundSummary(g, i), t = [];
    t.push('جمعية ' + g.name);
    t.push('الدور ' + num(i + 1) + ' من ' + num(g.members.length) + ' (' + dateAr(s.date) + ')');
    t.push('يقبض: ' + s.collector.name + ' (' + money(s.expected) + ')');
    if (!rs.paid.length) t.push('لم يدفع أحد بعد');
    else if (!rs.missing.length) t.push('الجميع دفع ✔');
    else {
      t.push('دفعوا (' + num(rs.paid.length) + '): ' + names(rs.paid));
      t.push('لم يدفعوا (' + num(rs.missing.length) + '): ' + names(rs.missing));
    }
    return t.join('\n');
  }

  function renderGroup() {
    var g = find(view.id);
    if (!g) { go('home'); return document.createDocumentFragment(); }
    var today = todayISO();
    var sched = C.schedule(g);
    var cur = C.currentRound(g, today);
    var prog = C.progress(g);
    var curSum = C.roundSummary(g, cur);
    var frag = document.createDocumentFragment();

    var copyBtn = h('button', { class: 'primary small', type: 'button', id: 'btnShare', text: 'نسخ ملخص الدور للواتساب', onclick: function () {
      var txt = summaryText(g, cur);
      function done(ok) { copyBtn.textContent = ok ? 'تم النسخ' : 'تعذّر النسخ'; setTimeout(function () { copyBtn.textContent = 'نسخ ملخص الدور للواتساب'; }, 1500); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(function () { done(true); }, function () { done(false); });
      else { var ta = h('textarea'); ta.value = txt; document.body.appendChild(ta); ta.select(); var ok = false; try { ok = document.execCommand('copy'); } catch (e) {} ta.remove(); done(ok); }
    } });

    frag.appendChild(h('section', { class: 'card' }, [
      h('div', { class: 'row-between' }, [
        h('h2', { text: g.name }),
        h('button', { class: 'ghost small', type: 'button', text: 'رجوع', onclick: function () { go('home'); } })
      ]),
      h('p', { class: 'muted', text: cp(g.members.length, 'members') + '، ' + money(g.amount) + ' ' + unitName(g.unit) + '، يقبض صاحب الدور ' + money(g.amount * g.members.length) }),
      h('span', { class: 'bar big' }, [h('i', { style: 'width:' + Math.round(100 * prog.done / prog.total) + '%' })]),
      h('p', { class: 'muted small-t', text: paidText(prog.done, prog.total) + ' في كل الأدوار' })
    ]));

    var curCard = h('section', { class: 'card cur', id: 'curCard' }, [
      h('h2', { text: 'الدور الحالي: ' + num(cur + 1) + ' من ' + num(g.members.length) }),
      h('p', { class: 'big-line' }, ['يقبض: ', h('b', { text: sched[cur].collector.name })]),
      h('p', { class: 'muted', text: 'الموعد: ' + dateAr(sched[cur].date) + '، المطلوب ' + money(sched[cur].expected) }),
      h('p', { class: curSum.complete ? 'ok' : 'due', id: 'curStatus', text: curSum.complete ? 'الجميع دفع في هذا الدور.' : 'لم يدفع (' + num(curSum.missing.length) + '): ' + names(curSum.missing) }),
      h('div', { class: 'acts start' }, [copyBtn])
    ]);
    frag.appendChild(curCard);

    var roundsCard = h('section', { class: 'card' }, [h('h2', { text: 'الأدوار' })]);
    sched.forEach(function (s, i) {
      var rs = C.roundSummary(g, i);
      var det = h('details', { class: 'round' + (i === cur ? ' is-cur' : ''), open: i === cur, 'data-round': String(i) });
      var sum = h('summary', {}, [
        h('span', { class: 'r-main' }, [h('b', { text: 'الدور ' + num(i + 1) })]),
        h('span', { class: 'r-sub', text: dateAr(s.date) + ' — يقبض: ' + s.collector.name }),
        h('span', { class: 'r-count' + (rs.complete ? ' full' : ''), text: num(rs.paid.length) + '/' + num(g.members.length) })
      ]);
      var box = h('div', { class: 'checks' });
      g.members.forEach(function (m) {
        var k = C.key(m.id, i);
        box.appendChild(h('label', { class: 'chk' }, [
          h('input', { type: 'checkbox', checked: !!g.paid[k], 'data-k': k, onchange: function (e) {
            if (e.target.checked) g.paid[k] = true; else delete g.paid[k];
            save(); var open = captureOpen(); render(); restoreOpen(open);
          } }),
          h('span', { text: m.name })
        ]));
      });
      var all = h('button', { class: 'ghost small', type: 'button', text: rs.complete ? 'إلغاء تحديد الكل' : 'تحديد الكل كمدفوع', onclick: function () {
        g.members.forEach(function (m) { if (rs.complete) delete g.paid[C.key(m.id, i)]; else g.paid[C.key(m.id, i)] = true; });
        save(); var open = captureOpen(); render(); restoreOpen(open);
      } });
      det.appendChild(sum); det.appendChild(box); det.appendChild(h('div', { class: 'acts start' }, [all]));
      roundsCard.appendChild(det);
    });
    frag.appendChild(roundsCard);

    var ms = C.memberSummary(g, today);
    var tbl = h('table', { class: 'tbl' }, [
      h('thead', {}, [h('tr', {}, [h('th', { text: 'العضو' }), h('th', { text: 'دفع' }), h('th', { text: 'متأخر' })])]),
      h('tbody', {}, ms.map(function (r) {
        return h('tr', {}, [h('td', { text: r.member.name }), h('td', { text: num(r.paidCount) + ' من ' + num(g.members.length) }),
          h('td', { class: r.owed ? 'due' : 'ok', text: r.owed ? money(r.owed) + ' (' + cp(r.overdue.length, 'installments') + ')' : '—' })]);
      }))
    ]);
    frag.appendChild(h('section', { class: 'card' }, [h('h2', { text: 'حساب كل عضو حتى اليوم' }), h('div', { class: 'tbl-wrap' }, [tbl]),
      h('p', { class: 'hint', text: 'المتأخر = أدوار حان موعدها ولم تُحدَّد كمدفوعة.' })]));

    frag.appendChild(h('section', { class: 'card' }, [
      h('div', { class: 'acts' }, [
        h('button', { class: 'ghost small', type: 'button', text: 'طباعة', onclick: function () { document.querySelectorAll('details.round').forEach(function (d) { d.open = true; }); window.print(); } }),
        h('button', { class: 'danger small', type: 'button', id: 'btnDelete', text: 'حذف الجمعية', onclick: function () {
          if (window.confirm('حذف «' + g.name + '» وكل بياناتها؟ لا يمكن التراجع.')) { groups = groups.filter(function (x) { return x.id !== g.id; }); save(); go('home'); }
        } })
      ])
    ]));
    return frag;
  }

  function captureOpen() {
    var o = {}; document.querySelectorAll('details.round').forEach(function (d) { o[d.dataset.round] = d.open; }); return o;
  }
  function restoreOpen(o) {
    document.querySelectorAll('details.round').forEach(function (d) { if (d.dataset.round in o) d.open = o[d.dataset.round]; });
  }

  function render() {
    app.textContent = '';
    app.appendChild(view.page === 'new' ? renderNew() : view.page === 'group' ? renderGroup() : renderHome());
  }

  window.__jamiyati = { go: go, groups: function () { return groups; } };
  render();
  if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(function () {});
})();

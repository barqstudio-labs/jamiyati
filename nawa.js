/* نَوى — small runtime shared by the app family: theme, toasts, icons. */
(function () {
  'use strict';
  var KEY = 'nawa-theme';

  function stored() {
    try { return localStorage.getItem(KEY); } catch (e) { return null; }
  }
  function apply(mode) {
    if (mode === 'light' || mode === 'dark') {
      document.documentElement.setAttribute('data-theme', mode);
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
    var btn = document.querySelector('[data-theme-toggle]');
    if (btn) {
      var dark = mode ? mode === 'dark'
        : window.matchMedia('(prefers-color-scheme: dark)').matches;
      btn.setAttribute('aria-pressed', dark ? 'true' : 'false');
      btn.setAttribute('aria-label', dark ? 'الوضع النهاري' : 'الوضع الليلي');
      var use = btn.querySelector('use');
      if (use) use.setAttribute('href', dark ? '#i-sun' : '#i-moon');
    }
  }
  function toggle() {
    var now = document.documentElement.getAttribute('data-theme');
    var isDark = now ? now === 'dark'
      : window.matchMedia('(prefers-color-scheme: dark)').matches;
    var next = isDark ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch (e) { /* private mode */ }
    apply(next);
  }

  var stack = null;
  function toast(msg, kind) {
    if (!stack) {
      stack = document.createElement('div');
      stack.className = 'toast-stack';
      stack.setAttribute('role', 'status');
      stack.setAttribute('aria-live', 'polite');
      document.body.appendChild(stack);
    }
    var el = document.createElement('div');
    el.className = 'toast' + (kind ? ' ' + kind : '');
    el.textContent = msg;
    stack.appendChild(el);
    setTimeout(function () {
      el.style.transition = 'opacity 200ms ease';
      el.style.opacity = '0';
      setTimeout(function () { el.remove(); }, 220);
    }, 2600);
  }

  function init() {
    apply(stored());
    var btn = document.querySelector('[data-theme-toggle]');
    if (btn) btn.addEventListener('click', toggle);
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
      if (!stored()) apply(null);
    });
  }

  /* جمع وتمييز عربي موحّد: ٠ -> zero · ١ -> one · ٢ -> two · ٣-١٠ -> few · ١١+ -> many
     الاستخدام: Nawa.arCount(3, { zero:'لا وثائق', one:'وثيقة واحدة', two:'وثيقتان', few:'وثائق', many:'وثيقة' }) */
  function arDigits(n) {
    return String(n).replace(/[0-9]/g, function (d) { return '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'[+d]; });
  }
  function arCount(n, forms) {
    n = Math.abs(Math.trunc(Number(n) || 0));
    forms = forms || {};
    var last2 = n % 100;
    if (n === 0) return forms.zero || ('\u0644\u0627 ' + (forms.few || ''));
    if (n === 1) return forms.one || (arDigits(1) + ' ' + (forms.few || ''));
    if (n === 2) return forms.two || (arDigits(2) + ' ' + (forms.few || ''));
    if (last2 >= 3 && last2 <= 10) return arDigits(n) + ' ' + (forms.few || '');
    return arDigits(n) + ' ' + (forms.many || forms.few || '');
  }

  window.Nawa = { toast: toast, applyTheme: apply, toggleTheme: toggle, arCount: arCount, arDigits: arDigits };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();

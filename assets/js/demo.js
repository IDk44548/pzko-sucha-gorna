/* Tylko w kopii pokazowej: pasek informacyjny i blokada wysyłania formularzy. */
(function () {
  var cs = function () { return document.documentElement.lang === 'cs'; };
  var bar = document.createElement('div');
  bar.className = 'demo-bar';
  bar.setAttribute('role', 'note');
  var fill = function () {
    bar.textContent = cs()
      ? 'Ukázková verze nové stránky – formuláře nic neodesílají. Aktuální stránka: pzkosuchagorna.cz'
      : 'Wersja pokazowa nowej strony – formularze niczego nie wysyłają. Aktualna strona: pzkosuchagorna.cz';
  };
  fill();
  bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;padding:.45rem 1rem;font:600 13px/1.3 system-ui,sans-serif;'
    + 'text-align:center;background:#1d2a44;color:#fff;box-shadow:0 -2px 8px rgba(0,0,0,.25)';
  document.body.appendChild(bar);
  document.body.style.paddingBottom = '2.4rem';
  new MutationObserver(fill).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  window.addEventListener('submit', function (e) {
    var f = e.target;
    if (f && f.closest && f.closest('.lang, [role=search]')) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    alert(cs() ? 'To je ukázková verze – formulář nic neodeslal.' : 'To jest wersja pokazowa – formularz niczego nie wysłał.');
  }, true);
})();

/* Tylko w kopii pokazowej: pasek informacyjny i blokada wysyłania formularzy. */
(function () {
  var cs = function () { return document.documentElement.lang === 'cs'; };
  var bar = document.createElement('div');
  bar.className = 'demo-bar';
  bar.setAttribute('role', 'note');
  var adm = /admin/.test(location.pathname);
  var fill = function () {
    var c = cs();
    bar.textContent = adm
      ? (c ? 'Ukázková verze panelu – heslo 1234. Změny vidíte jen vy v tomto prohlížeči.' : 'Wersja pokazowa panelu – hasło 1234. Zmiany widzisz tylko Ty, w tej przeglądarce.')
      : (c ? 'Ukázková verze nové stránky – formuláře nic neodesílají. Aktuální stránka: pzkosuchagorna.cz'
           : 'Wersja pokazowa nowej strony – formularze niczego nie wysyłają. Aktualna strona: pzkosuchagorna.cz');
    if (window.PZKODemo && window.PZKODemo.changed) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = c ? 'Obnovit originál' : 'Przywróć oryginał';
      b.style.cssText = 'margin-left:.75rem;padding:.2rem .7rem;border-radius:999px;border:1px solid #fff;background:none;color:#fff;font:inherit;cursor:pointer';
      b.addEventListener('click', function () { if (confirm(c ? 'Smazat všechny ukázkové změny z tohoto prohlížeče?' : 'Usunąć wszystkie zmiany pokazowe z tej przeglądarki?')) window.PZKODemo.reset(); });
      bar.appendChild(b);
    }
  };
  fill();
  bar.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:9999;padding:.45rem 1rem;font:600 13px/1.3 system-ui,sans-serif;'
    + 'text-align:center;background:#1d2a44;color:#fff;box-shadow:0 -2px 8px rgba(0,0,0,.25)';
  if (adm) { // w panelu pasek stoi na samej górze strony i niczego nie zasłania
    bar.style.position = 'relative'; bar.style.boxShadow = 'none';
    document.body.insertBefore(bar, document.body.firstChild);
  } else {
    document.body.appendChild(bar);
    var pad = function () { document.body.style.paddingBottom = (bar.offsetHeight + 8) + 'px'; };
    pad(); window.addEventListener('resize', pad);
  }

  new MutationObserver(fill).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  window.addEventListener('submit', function (e) {
    var f = e.target;
    if (adm || (f && f.closest && f.closest('.lang, [role=search]'))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    alert(cs() ? 'To je ukázková verze – formulář nic neodeslal.' : 'To jest wersja pokazowa – formularz niczego nie wysłał.');
  }, true);
})();

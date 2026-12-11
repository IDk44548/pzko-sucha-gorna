/* TYLKO W KOPII POKAZOWEJ (GitHub Pages) – wstawiane przez narzedzia/zbuduj_demo.py.
   Udaje zaplecze admin/api.php w przeglądarce: logowanie hasłem 1234 (bez kodu z e-maila),
   a wszystko, co się „opublikuje” w panelu, zapisuje się w pamięci tej przeglądarki (localStorage)
   i od razu pokazuje na stronie – tylko u tej osoby. Nic nie trafia na serwer. */
(function () {
  'use strict';
  var KEY = 'pzko-demo-panel';
  var HASLO = '1234';
  var load = function () { try { return JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { return {}; } };
  var db = load();
  db.files = db.files || {}; db.imgs = db.imgs || {}; db.gone = db.gone || {};
  var saveDb = function () {
    try { localStorage.setItem(KEY, JSON.stringify(db)); return true; } catch (e) { return false; }
  };
  var clone = function (v) { return v == null ? v : JSON.parse(JSON.stringify(v)); };

  /* ---------- 1. dane strony: zmiany z panelu zastępują pliki dane/*.js ---------- */
  var orig = {};
  var forced = {};
  var hook = function (name, keyOf) {
    var set = false;
    Object.defineProperty(window, name, {
      configurable: true,
      get: function () {
        if (Object.prototype.hasOwnProperty.call(forced, name)) return forced[name];
        var k = keyOf();
        if (k && db.gone[k]) return undefined;
        if (k && Object.prototype.hasOwnProperty.call(db.files, k)) return db.files[k];
        return orig[name];
      },
      set: function (v) {
        if (!set) { orig[name] = v; set = true; } else { forced[name] = v; } // np. podgląd szkicu (?podglad=1)
      },
    });
  };
  var attr = function (a, p) {
    var v = document.body && document.body.getAttribute(a);
    if (!v || v === '?') v = (location.search.match(new RegExp('[?&]' + p + '=([a-z0-9-]+)')) || [])[1] || '';
    return v;
  };
  hook('MENU', function () { return 'menu'; });
  hook('STRONY', function () { return 'strony'; });
  hook('WPISY', function () { return 'wpisy'; });
  hook('WYDARZENIA', function () { return 'wydarzenia'; });
  hook('SALE', function () { return 'sale'; });
  hook('STRONA', function () { var s = attr('data-strona', 's'); return s ? 'strony/' + s : ''; });
  hook('WPIS', function () { var w = attr('data-wpis', 'w'); return w ? 'wpisy/' + w : ''; });

  /* ---------- 2. obrazki wgrane w panelu (trzymane w pamięci przeglądarki) ---------- */
  var IMG = 'dane/obrazy/pokaz/';
  var fixImg = function (el) {
    var s = el.getAttribute('src') || '';
    var i = s.indexOf(IMG);
    if (i >= 0) { var id = s.slice(i + IMG.length); if (db.imgs[id]) el.src = db.imgs[id]; }
  };
  var fixAll = function (root) {
    if (root.tagName === 'IMG') fixImg(root);
    if (root.querySelectorAll) root.querySelectorAll('img[src*="' + IMG + '"]').forEach(fixImg);
  };
  new MutationObserver(function (ms) {
    ms.forEach(function (m) {
      if (m.type === 'attributes') fixImg(m.target);
      m.addedNodes && m.addedNodes.forEach(function (n) { if (n.nodeType === 1) fixAll(n); });
    });
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['src'] });
  var shrink = function (dataUrl) {
    return new Promise(function (res) {
      var im = new Image();
      im.onload = function () {
        var k = Math.min(1, 1200 / Math.max(im.width, im.height));
        var c = document.createElement('canvas');
        c.width = Math.round(im.width * k); c.height = Math.round(im.height * k);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        res(c.toDataURL('image/jpeg', 0.8));
      };
      im.onerror = function () { res(''); };
      im.src = dataUrl;
    });
  };

  /* ---------- 3. udawane admin/api.php ---------- */
  var realFetch = window.fetch.bind(window);
  var reply = function (code, body) {
    return new Response(JSON.stringify(body), { status: code, headers: { 'Content-Type': 'application/json' } });
  };
  var readFile = function (path) { // oryginalny plik dane/X.js → obiekt
    return realFetch(path + '?t=' + Date.now(), { cache: 'no-store' }).then(function (r) {
      if (!r.ok) return null;
      return r.text().then(function (t) { return JSON.parse(t.slice(t.indexOf('=') + 1).trim().replace(/;\s*$/, '')); });
    });
  };
  var getIndex = function (name) {
    if (db.files[name]) return Promise.resolve(clone(db.files[name]));
    return readFile('dane/' + name + '.js').then(function (v) { return v || []; });
  };
  var putIndex = function (name, key, slug, entry) {
    return getIndex(name).then(function (lst) {
      lst = lst.filter(function (e) { return e[key] !== slug; });
      if (entry) lst.push(entry);
      lst.sort(name === 'wpisy'
        ? function (a, b) { return String(b.d || '').localeCompare(String(a.d || '')); }
        : function (a, b) { return String(a[key] || '').localeCompare(String(b[key] || '')); });
      db.files[name] = lst;
    });
  };
  var full = function () { return reply(507, { ok: false, blad: 'Brak miejsca w pamięci przeglądarki (wersja pokazowa). Użyj „Przywróć oryginał”.' }); };
  var api = function (req) {
    var a = req.akcja;
    var who = sessionStorage.getItem('pzko-demo-login') || 'pokaz';
    if (a === 'login') {
      if (String(req.haslo || '') !== HASLO) return Promise.resolve(reply(403, { ok: false, blad: 'Złe hasło. W wersji pokazowej hasło to 1234.' }));
      sessionStorage.setItem('pzko-demo-login', req.login || 'pokaz');
      return Promise.resolve(reply(200, { ok: true, token: 'pokaz', login: req.login || 'pokaz' }));
    }
    if (req.token !== 'pokaz') return Promise.resolve(reply(401, { ok: false, blad: 'Zaloguj się ponownie.' }));
    if (a === 'sprawdz') return Promise.resolve(reply(200, { ok: true, login: who }));
    if (a === 'wyloguj') return Promise.resolve(reply(200, { ok: true }));
    if (a === 'dodaj_konto') return Promise.resolve(reply(400, { ok: false, blad: 'W wersji pokazowej nie dodaje się kont.' }));
    if (a === 'wgraj') {
      var d = String(req.dane || '');
      if (/^data:application\/pdf/.test(d)) return Promise.resolve(reply(400, { ok: false, blad: 'W wersji pokazowej można wgrywać tylko zdjęcia.' }));
      if (!/^data:image\//.test(d)) return Promise.resolve(reply(400, { ok: false, blad: 'Można wgrać tylko zdjęcie.' }));
      return shrink(d).then(function (small) {
        if (!small) return reply(400, { ok: false, blad: 'Nie udało się odczytać zdjęcia.' });
        var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6) + '.jpg';
        db.imgs[id] = small;
        if (!saveDb()) { delete db.imgs[id]; return full(); }
        return reply(200, { ok: true, url: IMG + id, rozmiar: small.length });
      });
    }
    if (a === 'usun') {
      var k = (req.plik === 'wpis' ? 'wpisy/' : 'strony/') + req.slug;
      delete db.files[k]; db.gone[k] = true;
      return putIndex(req.plik === 'wpis' ? 'wpisy' : 'strony', req.plik === 'wpis' ? 's' : 'slug', req.slug, null)
        .then(function () { saveDb(); return reply(200, { ok: true }); });
    }
    if (a !== 'zapisz') return Promise.resolve(reply(400, { ok: false, blad: 'Nieznana akcja.' }));
    var p = req.plik, dane = clone(req.dane);
    if (!dane || typeof dane !== 'object') return Promise.resolve(reply(400, { ok: false, blad: 'Brak danych.' }));
    if (p === 'menu' || p === 'wydarzenia' || p === 'sale') {
      db.files[p] = dane;
      return Promise.resolve(saveDb() ? reply(200, { ok: true, kopia: '' }) : full());
    }
    if (p === 'strona' || p === 'wpis') {
      var slug = String(req.slug || '');
      if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug)) return Promise.resolve(reply(400, { ok: false, blad: 'Adres strony: małe litery, cyfry i myślniki.' }));
      if (!dane.tytul || !String(dane.tytul.pl || '').trim()) return Promise.resolve(reply(400, { ok: false, blad: 'Podaj tytuł (PL).' }));
      var idx = p === 'strona' ? 'strony' : 'wpisy', key = p === 'strona' ? 'slug' : 's';
      return getIndex(idx).then(function (lst) {
        var old = lst.filter(function (e) { return e[key] === slug; })[0] || {};
        dane.slug = slug; dane.plik = old.plik || '';
        db.files[idx + '/' + slug] = dane; delete db.gone[idx + '/' + slug];
        var entry;
        if (p === 'strona') {
          var w = (dane.sekcje || []).filter(function (s) { return s.typ === 'wpisy' && s.kategoria && s.kategoria !== '*'; })[0];
          entry = { slug: slug, plik: dane.plik, tytul: dane.tytul, lista: w ? w.kategoria : '' };
        } else {
          var m = req.meta || {};
          entry = { s: slug, plik: dane.plik, t: dane.tytul, d: dane.data, img: m.img || '', x: m.x || { pl: '', cs: '' }, kat: dane.kat || [], akt: !!dane.akt };
        }
        return putIndex(idx, key, slug, entry).then(function () {
          return saveDb() ? reply(200, { ok: true, kopia: '', plik: dane.plik }) : full();
        });
      });
    }
    return Promise.resolve(reply(400, { ok: false, blad: 'Nieznany plik.' }));
  };
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : (input && input.url) || '';
    var path = url.replace(location.origin, '').replace(/^.*?(admin\/api\.php|dane\/)/, '$1');
    if (/^admin\/api\.php/.test(path)) {
      if (!init || (init.method || 'GET').toUpperCase() === 'GET') return Promise.resolve(reply(200, { ok: true, konta: true }));
      var req = {}; try { req = JSON.parse(init.body || '{}'); } catch (e) { /* puste */ }
      return api(req);
    }
    var m = path.match(/^dane\/((?:strony|wpisy)\/[a-z0-9-]+|menu|strony|wpisy|wydarzenia|sale)\.js/);
    if (m) {
      var k = m[1];
      if (db.gone[k]) return Promise.resolve(new Response('', { status: 404 }));
      if (Object.prototype.hasOwnProperty.call(db.files, k)) {
        return Promise.resolve(new Response('window.X = ' + JSON.stringify(db.files[k]) + ';', { status: 200, headers: { 'Content-Type': 'application/javascript' } }));
      }
    }
    return realFetch(input, init);
  };

  /* ---------- 4. okienko logowania: tylko hasło + informacja ---------- */
  var tuneLogin = function () {
    var login = document.getElementById('pub-login');
    if (login && !login.dataset.pokaz) {
      login.dataset.pokaz = '1';
      login.value = 'admin';
      login.closest('.field').style.display = 'none';
      var pw = document.getElementById('pub-pw');
      if (pw) pw.placeholder = '1234';
      var box = login.closest('.pub');
      var add = box && box.querySelector('.pub__add');
      if (add) add.style.display = 'none';
      var hint = box && box.querySelector('.pub__hint');
      if (hint) hint.style.display = 'none';
      var note = document.createElement('p');
      note.className = 'small';
      note.innerHTML = '<b>Wersja pokazowa:</b> hasło <b>1234</b>. Zmiany widzisz tylko Ty, w tej przeglądarce – na prawdziwej stronie nic się nie zmienia.';
      box.insertBefore(note, box.querySelector('form'));
    }
  };
  new MutationObserver(tuneLogin).observe(document.documentElement, { childList: true, subtree: true });

  /* ---------- 5. przycisk „Przywróć oryginał”, gdy są zmiany pokazowe ---------- */
  var hasChanges = Object.keys(db.files).length || Object.keys(db.gone).length || Object.keys(db.imgs).length;
  window.PZKODemo = {
    changed: !!hasChanges,
    reset: function () { localStorage.removeItem(KEY); location.reload(); },
  };
})();

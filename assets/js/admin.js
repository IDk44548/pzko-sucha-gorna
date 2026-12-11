/* Panel: edycja wydarzeń i banera. Wynik to plik dane/wydarzenia.js do wgrania na serwer. */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'pzko-admin-szkic';
  // szablony sal: szkic z projektanta (jeszcze niewgrany) ma pierwszeństwo
  try { const sd = JSON.parse(localStorage.getItem('pzko-sale-szkic') || 'null'); if (sd && Array.isArray(sd.szablony)) window.SALE = sd; } catch (e) { /* brak pamięci */ }
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    // szkic pamięta, z jakiej wersji serwera powstał (_baza = lista id), żeby nie gubić wydarzeń dodanych gdzie indziej (np. z wpisu)
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(Object.assign({}, v, { _baza: ((window.WYDARZENIA || {}).wydarzenia || []).map((e) => e.id) }))); return true; } catch (e) { return false; } },
    del() { try { localStorage.removeItem(KEY); } catch (e) { /* nic */ } },
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const fmt = (s) => new Intl.DateTimeFormat('pl-PL', { weekday: 'short', day: 'numeric', month: 'long', year: 'numeric' }).format(parse(s));

  let original = clone(window.WYDARZENIA || { baner: { tryb: 'auto', przypiete: '', dopisek: { pl: '', cs: '' } }, wydarzenia: [] });
  let data = store.get() || clone(original);
  if (data._baza) { // wydarzenia dodane na serwerze po utworzeniu szkicu dokładamy do szkicu
    const known = new Set(data._baza), have = new Set(data.wydarzenia.map((e) => e.id));
    original.wydarzenia.forEach((e) => { if (!known.has(e.id) && !have.has(e.id)) data.wydarzenia.push(clone(e)); });
    data.wydarzenia.sort((a, b) => String(a.data).localeCompare(String(b.data)));
  } else if (store.get()) { // stary szkic bez _baza: dołóż brakujące wydarzenia z serwera
    const have = new Set(data.wydarzenia.map((e) => e.id));
    original.wydarzenia.forEach((e) => { if (!have.has(e.id)) data.wydarzenia.push(clone(e)); });
    data.wydarzenia.sort((a, b) => String(a.data).localeCompare(String(b.data)));
  }
  delete data._baza;
  data.baner = Object.assign({ tryb: 'auto', przypiete: '', dopisek: { pl: '', cs: '' } }, data.baner);
  let editing = null; // id edytowanego wydarzenia albo '' dla nowego

  const status = (msg) => { $('#adm-status').textContent = msg; };
  const save = (msg) => { if (store.set(data)) status(msg || 'Szkic zapisany w tej przeglądarce. Pamiętaj, aby pobrać plik.'); else status('Nie udało się zapisać szkicu – pobierz plik, aby nie stracić zmian.'); renderAll(); };
  const sorted = () => [...data.wydarzenia].sort((a, b) => a.data.localeCompare(b.data));
  const upcoming = () => sorted().filter((e) => parse(e.data) >= today);

  /* ---- baner ---- */
  function bannerEvent() {
    const up = upcoming();
    if (data.baner.tryb === 'przypiete') return up.find((e) => e.id === data.baner.przypiete) || up[0];
    return up[0];
  }
  function renderBanner() {
    $('#tryb-auto').checked = data.baner.tryb !== 'przypiete';
    $('#tryb-pin').checked = data.baner.tryb === 'przypiete';
    $('#pin-field').hidden = data.baner.tryb !== 'przypiete';
    $('#pin-select').innerHTML = upcoming().map((e) => `<option value="${esc(e.id)}"${e.id === data.baner.przypiete ? ' selected' : ''}>${esc(fmt(e.data))} – ${esc(e.tytul.pl)}</option>`).join('');
    $('#note-pl').value = data.baner.dopisek.pl || '';
    $('#note-cs').value = data.baner.dopisek.cs || '';
    const ev = bannerEvent();
    $('#ban-preview').innerHTML = ev ? `
      <div class="cover__card">
        <p class="eyebrow">Najbliższe wydarzenie</p>
        <div class="hero-ev">
          <p class="datebox" aria-hidden="true"><span class="datebox__d">${parse(ev.data).getDate()}</span><span class="datebox__m">${esc(new Intl.DateTimeFormat('pl-PL', { month: 'short' }).format(parse(ev.data)))}</span></p>
          <div class="hero-ev__txt">
            <p class="hero-ev__title">${esc(ev.tytul.pl)}</p>
            <p class="hero-ev__meta">${esc(fmt(ev.data))}, godz. ${esc(ev.godzina)}</p>
            <p class="hero-ev__meta">${esc(ev.miejsce.pl)}</p>
            ${data.baner.dopisek.pl ? `<p class="hero-ev__note">${esc(data.baner.dopisek.pl)}</p>` : ''}
          </div>
          ${ev.plakat ? `<img class="hero-ev__poster" src="${esc(ev.plakat.includes('/') ? ev.plakat : 'assets/img/plakaty/' + ev.plakat)}" alt="">` : ''}
        </div>
      </div>` : '<p>Brak nadchodzących wydarzeń – baner pokaże tylko link do kalendarium.</p>';
  }

  /* ---- lista ---- */
  function renderList() {
    $('#ev-list').innerHTML = sorted().map((e) => {
      const past = parse(e.data) < today;
      const onBanner = bannerEvent() && bannerEvent().id === e.id;
      return `<li class="adm__item${past ? ' is-past' : ''}">
        <div>
          <p class="adm__date">${esc(fmt(e.data))}, ${esc(e.godzina)}${past ? ' · <b>minione</b> (nie pokazuje się na stronie)' : ''}${onBanner ? ' · <b class="adm__flag">na banerze</b>' : ''}</p>
          <p class="adm__title">${esc(e.tytul.pl)}${e.tytul.cs ? ` <span lang="cs">/ ${esc(e.tytul.cs)}</span>` : ''}</p>
          <p class="small">${esc(e.miejsce.pl)}${e.sala ? ' · <b>miejscówki (szablon sali)</b>' : e.miejscowki ? ' · <b>miejscówki</b>' : ''}${e.zapisy ? ' · <b>' + ({ osoby: 'zgłoszenia osób', druzyny: 'zgłoszenia drużyn', link: 'formularz zewnętrzny' }[e.zapisy.typ]) + '</b>' : ''}${e.plakat ? ' · plakat: ' + esc(e.plakat) : ''}</p>
        </div>
        <div class="adm__actions">
          <button type="button" class="btn btn--ghost" data-edit="${esc(e.id)}">Edytuj<span class="sr"> – ${esc(e.tytul.pl)}</span></button>
          <button type="button" class="btn btn--ghost" data-del="${esc(e.id)}">Usuń<span class="sr"> – ${esc(e.tytul.pl)}</span></button>
        </div>
      </li>`;
    }).join('') || '<li><p>Brak wydarzeń.</p></li>';
  }

  /* ---- formularz ---- */
  function fillSelects() {
    const posters = [...new Set(Object.values(window.POSTERS || {}))];
    $('#plakaty').innerHTML = posters.map((p) => `<option value="${esc(p)}">`).join('');
    $('#f-msc').innerHTML = ((window.SALE && window.SALE.szablony) || []).map((x) => `<option value="szablon:${esc(x.id)}">Szablon: ${esc(x.nazwa)}</option>`).join('') + (window.SEAT_EVENTS || []).filter((s) => !s.prices).filter((s) => !s.archive)
      .map((s) => `<option value="${esc(s.id)}">${esc(s.title.pl)}</option>`).join('');
  }
  /* ---------- wydarzenie z wpisu ---------- */
  const WP = (window.WPISY && (window.WPISY.wpisy || window.WPISY)) || [];
  const wpHref = (w) => w.plik || ('wpis.html?w=' + encodeURIComponent(w.s));
  const MIES = ['stycz', 'lut', 'mar', 'kwie', 'maj', 'czerw', 'lip', 'sierp', 'wrze', 'paźdz', 'listop', 'grud'];
  function guessWhen(txt) {
    const pad = (n) => String(n).padStart(2, '0');
    let date = '', m = txt.match(/\b(\d{1,2})\.\s?(\d{1,2})\.\s?(20\d\d)\b/);
    if (m) date = `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
    else {
      m = txt.toLowerCase().match(/\b(\d{1,2})\s+([a-ząćęłńóśźż]+)\s+(20\d\d)\b/);
      const i = m ? MIES.findIndex((x) => m[2].startsWith(x)) : -1;
      if (i >= 0) date = `${m[3]}-${pad(i + 1)}-${pad(m[1])}`;
    }
    const t = txt.match(/\b([01]?\d|2[0-3])[:.](\d{2})\b(?!\.\d)/);
    return { date, time: t ? `${pad(t[1])}:${t[2]}` : '' };
  }
  function fillWpisy() {
    const sel = $('#f-wpis'); if (!sel) return;
    sel.closest('.field').hidden = !Array.isArray(WP) || !WP.length;
    sel.innerHTML = '<option value="">– wybierz wpis –</option>' + (Array.isArray(WP) ? WP : []).slice().sort((a, b) => String(b.d).localeCompare(String(a.d)))
      .map((w) => `<option value="${esc(w.s)}">${esc((w.d || '').split('-').reverse().join('.'))} – ${esc((w.t && w.t.pl) || w.s)}</option>`).join('');
    sel.value = '';
  }
  $('#f-wpis') && $('#f-wpis').addEventListener('change', (e) => {
    const w = WP.find((x) => x.s === e.target.value); if (!w) return;
    const f = $('#ev-form'), g = guessWhen([(w.t && w.t.pl) || '', (w.x && w.x.pl) || ''].join(' '));
    f.tytul_pl.value = (w.t && w.t.pl) || ''; f.tytul_cs.value = (w.t && w.t.cs) || '';
    f.link.value = wpHref(w);
    if (w.img) f.plakat.value = w.img.replace(/^assets\/img\/plakaty\//, '');
    if (g.date && !f.data.value) f.data.value = g.date;
    if (g.time && !f.godzina.value) f.godzina.value = g.time;
    if (!f.miejsce_pl.value) { f.miejsce_pl.value = 'Dom PZKO'; f.miejsce_cs.value = f.miejsce_cs.value || 'Dům PZKO'; }
    status('Uzupełniono z wpisu „' + ((w.t && w.t.pl) || w.s) + '”. Sprawdź datę i godzinę.');
    (f.data.value ? f.godzina : f.data).focus();
  });

  // wgrywanie plakatu prosto z formularza (zmniejszamy do 1600 px)
  $('#f-plakat-up') && $('#f-plakat-up').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = ''; if (!file) return;
    status('Wgrywam plakat…');
    try {
      const bmp = await createImageBitmap(file), sc = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
      const c = document.createElement('canvas'); c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
      const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height);
      const r = await window.PZKOPublish.api('wgraj', { nazwa: file.name, dane: c.toDataURL('image/jpeg', 0.86) });
      $('#ev-form').plakat.value = r.url; status('Wgrano plakat.');
    } catch (err) { status('Nie wgrano plakatu: ' + err.message); }
  });

  function openForm(id) {
    fillWpisy();
    editing = id;
    const e = data.wydarzenia.find((x) => x.id === id) || { data: '', godzina: '', tytul: {}, miejsce: {}, link: '', plakat: '', miejscowki: '' };
    const f = $('#ev-form');
    f.data.value = e.data; f.godzina.value = e.godzina.padStart(5, '0');
    f.tytul_pl.value = e.tytul.pl || ''; f.tytul_cs.value = e.tytul.cs || '';
    f.miejsce_pl.value = e.miejsce.pl || ''; f.miejsce_cs.value = e.miejsce.cs || '';
    f.link.value = e.link || ''; f.plakat.value = e.plakat || '';
    f.miejscowki.value = e.sala ? 'szablon:' + e.sala.szablon : (e.miejscowki || (f.miejscowki.options[0] ? f.miejscowki.options[0].value : ''));
    const sl = e.sala || {};
    f.cena.value = sl.cena ?? ''; f.kolacja.value = sl.kolacja || ''; f.kolacjaDo.value = sl.kolacjaDo || ''; f.memail.value = sl.email || '';
    f.mopis_pl.value = (sl.opis && sl.opis.pl) || ''; f.mopis_cs.value = (sl.opis && sl.opis.cs) || '';
    const z = e.zapisy || {};
    const typ = e.miejscowki ? 'miejscowki' : (z.typ || '');
    f.querySelector(`input[name="typ"][value="${typ}"]`).checked = true;
    f.min.value = z.min || ''; f.max.value = z.max || ''; f.maxOsob.value = z.maxOsob || '';
    f.zlink.value = z.link || ''; f.termin.value = z.termin || ''; f.zemail.value = z.email || '';
    f.opis_pl.value = (z.opis && z.opis.pl) || ''; f.opis_cs.value = (z.opis && z.opis.cs) || '';
    showOpts();
    $('#form-h').textContent = id ? 'Edycja wydarzenia' : 'Nowe wydarzenie';
    $('#ev-errors').hidden = true;
    $('#ev-form-wrap').hidden = false;
    $('#ev-form-wrap').scrollIntoView({ block: 'start' });
    f.data.focus();
  }
  const slug = (s) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ł/g, 'l').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40);

  $('#ev-form').addEventListener('submit', (ev) => {
    ev.preventDefault();
    const f = ev.target;
    const errs = [];
    [['data', 'f-data', 'Data'], ['godzina', 'f-godzina', 'Godzina'], ['tytul_pl', 'f-tytul-pl', 'Nazwa (PL)'], ['miejsce_pl', 'f-miejsce-pl', 'Miejsce (PL)']].forEach(([n, id, label]) => {
      const bad = !f[n].value.trim();
      f[n].toggleAttribute('aria-invalid', bad);
      if (bad) errs.push(`<li><a href="#${id}">Uzupełnij pole: ${label}</a></li>`);
    });
    if (f.link.value && !/^(https?:\/\/|[a-z0-9][\w\-./?=&]*$)/i.test(f.link.value.trim())) errs.push('<li><a href="#f-link">Link: adres https://… albo strona z tej witryny (np. wpisy/…html)</a></li>');
    const typ = f.querySelector('input[name="typ"]:checked').value;
    if (typ === 'link' && !/^https?:\/\//.test(f.zlink.value.trim())) errs.push('<li><a href="#f-zlink">Podaj adres formularza (https://…)</a></li>');
    if (typ === 'druzyny' && f.min.value && f.max.value && +f.min.value > +f.max.value) errs.push('<li><a href="#f-min">Najmniejsza liczba osób nie może być większa od największej</a></li>');
    const box = $('#ev-errors');
    if (errs.length) { box.innerHTML = `<h4>Formularz zawiera błędy:</h4><ul>${errs.join('')}</ul>`; box.hidden = false; box.focus(); return; }
    const godz = f.godzina.value.replace(/^0(\d):/, '$1:');
    const item = {
      id: editing || `${slug(f.tytul_pl.value)}-${f.data.value.slice(0, 4)}`,
      data: f.data.value, godzina: godz,
      tytul: { pl: f.tytul_pl.value.trim(), cs: f.tytul_cs.value.trim() || f.tytul_pl.value.trim() },
      miejsce: { pl: f.miejsce_pl.value.trim(), cs: f.miejsce_cs.value.trim() },
      link: f.link.value.trim(), plakat: f.plakat.value.trim(), miejscowki: typ === 'miejscowki' ? f.miejscowki.value : '',
    };
    if (typ === 'miejscowki' && f.miejscowki.value.startsWith('szablon:')) {
      item.sala = { szablon: f.miejscowki.value.slice(8), cena: +f.cena.value || 0, kolacja: +f.kolacja.value || 0, kolacjaDo: f.kolacjaDo.value || '',
        email: f.memail.value.trim(), opis: { pl: f.mopis_pl.value.trim(), cs: f.mopis_cs.value.trim() } };
      item.miejscowki = item.id;
    }
    if (['osoby', 'druzyny', 'link'].includes(typ)) {
      item.zapisy = { typ, termin: f.termin.value || '', email: typ === 'link' ? '' : f.zemail.value.trim(),
        opis: { pl: f.opis_pl.value.trim(), cs: f.opis_cs.value.trim() } };
      if (typ === 'druzyny') { item.zapisy.min = +f.min.value || 1; item.zapisy.max = +f.max.value || item.zapisy.min; }
      if (typ === 'osoby' && f.maxOsob.value) item.zapisy.maxOsob = +f.maxOsob.value;
      if (typ === 'link') item.zapisy.link = f.zlink.value.trim();
    }
    if (!editing) while (data.wydarzenia.some((x) => x.id === item.id)) item.id += '-x';
    if (item.sala) item.miejscowki = item.id;
    const i = data.wydarzenia.findIndex((x) => x.id === editing);
    if (i >= 0) data.wydarzenia[i] = item; else data.wydarzenia.push(item);
    $('#ev-form-wrap').hidden = true;
    save(`Zapisano „${item.tytul.pl}”.`);
    const b = document.querySelector(`[data-edit="${CSS.escape(item.id)}"]`); if (b) b.focus();
    publishNow(`Opublikowano „${item.tytul.pl}” – jest już na stronie.`);
  });
  // zapis wydarzenia od razu publikuje cały plik (z tłumaczeniem na czeski)
  async function publishNow(msg) {
    if (!window.PZKOPublish || document.body.classList.contains('adm-locked')) { status('Zaloguj się, żeby opublikować.'); return; }
    status('Publikuję…');
    try {
      const r = await window.PZKOPublish.api('zapisz', { plik: 'wydarzenia', dane: { baner: data.baner, wydarzenia: sorted() } });
      original = clone(data); store.del(); renderAll(); status(msg + (r.kopia ? ` Poprzednia wersja: dane/${r.kopia}` : ''));
    } catch (err) { status('Zapisano tylko w tej przeglądarce – nie opublikowano: ' + err.message); }
  }
  function showOpts() {
    const sel = document.querySelector('#ev-form input[name="typ"]:checked');
    const typ = sel ? sel.value : '';
    document.querySelectorAll('.adm__opts').forEach((d) => { d.hidden = !d.dataset.for.split(' ').includes(typ); });
    document.querySelectorAll('[data-hide-for]').forEach((d) => { d.hidden = d.dataset.hideFor === typ; });
    const isTpl = ($('#f-msc').value || '').startsWith('szablon:');
    document.querySelectorAll('[data-tplonly]').forEach((d) => { d.hidden = !isTpl; });
  }
  document.querySelectorAll('#ev-form input[name="typ"]').forEach((r) => r.addEventListener('change', showOpts));
  $('#f-msc').addEventListener('change', showOpts);
  $('#ev-cancel').addEventListener('click', () => { $('#ev-form-wrap').hidden = true; $('#ev-add').focus(); });
  $('#ev-add').addEventListener('click', () => openForm(''));
  $('#ev-list').addEventListener('click', (e) => {
    const ed = e.target.closest('[data-edit]'); if (ed) { openForm(ed.dataset.edit); return; }
    const del = e.target.closest('[data-del]');
    if (del) {
      const ev = data.wydarzenia.find((x) => x.id === del.dataset.del);
      if (!confirm(`Usunąć wydarzenie „${ev.tytul.pl}”?`)) return;
      data.wydarzenia = data.wydarzenia.filter((x) => x !== ev);
      if (data.baner.przypiete === ev.id) data.baner.przypiete = '';
      save(`Usunięto „${ev.tytul.pl}”.`); $('#ev-add').focus();
      publishNow(`Usunięto „${ev.tytul.pl}” ze strony.`);
    }
  });

  /* ---- baner: zdarzenia ---- */
  document.querySelectorAll('input[name="tryb"]').forEach((r) => r.addEventListener('change', () => {
    data.baner.tryb = r.value;
    if (r.value === 'przypiete' && !data.baner.przypiete && upcoming()[0]) data.baner.przypiete = upcoming()[0].id;
    save();
  }));
  $('#pin-select').addEventListener('change', (e) => { data.baner.przypiete = e.target.value; save(); });
  ['pl', 'cs'].forEach((l) => $(`#note-${l}`).addEventListener('change', (e) => { data.baner.dopisek[l] = e.target.value.trim(); save(); }));

  /* ---- plik ---- */
  const fileText = () => `/* Wydarzenia i baner strony głównej.
   Ten plik najwygodniej zmieniać w panelu admin.html (przycisk „Pobierz plik”),
   a potem wgrać go na serwer w miejsce starego (folder dane/). */
window.WYDARZENIA = ${JSON.stringify({ baner: data.baner, wydarzenia: sorted() }, null, 2)};
`;
  $('#adm-download') && $('#adm-download').addEventListener('click', () => {
    const blob = new Blob([fileText()], { type: 'text/javascript;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'wydarzenia.js';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    status('Pobrano wydarzenia.js. Wgraj go na serwer do folderu dane/ (zastąp stary plik).');
  });
  $('#adm-import') && $('#adm-import').addEventListener('change', async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const txt = await file.text();
      const json = JSON.parse(txt.slice(txt.indexOf('{'), txt.lastIndexOf('}') + 1));
      if (!Array.isArray(json.wydarzenia)) throw new Error('brak listy wydarzeń');
      data = json; data.baner = Object.assign({ tryb: 'auto', przypiete: '', dopisek: { pl: '', cs: '' } }, data.baner);
      save(`Wczytano plik ${file.name}.`);
    } catch (err) { status(`Nie udało się wczytać pliku: ${err.message}`); }
    e.target.value = '';
  });
  $('#adm-reset') && $('#adm-reset').addEventListener('click', () => {
    if (!confirm('Odrzucić szkic i wrócić do wersji z serwera?')) return;
    store.del(); data = clone(original); save('Przywrócono wersję z serwera.'); store.del();
  });
  $('#adm-preview') && $('#adm-preview').addEventListener('click', () => { store.set(data); });

  function renderAll() { renderBanner(); renderList(); }
  if (window.PZKOPublish) window.PZKOPublish.init({
    plik: 'wydarzenia', anchor: document.querySelector('.adm__help'), status,
    getData: () => ({ baner: data.baner, wydarzenia: sorted() }),
    onDone: (k) => { original = clone(data); store.del(); status('Opublikowano – zmiany są już na stronie.' + (k ? ` Poprzednia wersja: dane/${k}` : '')); },
  });
  fillSelects();
  renderAll();
  if (store.get()) status('Wczytano niezapisany szkic z tej przeglądarki.');
})();

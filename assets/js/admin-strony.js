/* Panel: strony, sekcje, menu (kluby) i wpisy. Zapis prosto na serwer przez admin/api.php. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const CMS = window.PZKOCMS;
  const api = (a, b) => window.PZKOPublish.api(a, b);
  const ed = $('#ed');
  const status = (msg) => { $('#ed-status').textContent = msg; };

  const PL = { ą: 'a', ć: 'c', ę: 'e', ł: 'l', ń: 'n', ó: 'o', ś: 's', ź: 'z', ż: 'z', á: 'a', č: 'c', ď: 'd', é: 'e', ě: 'e', í: 'i', ň: 'n', ř: 'r', š: 's', ť: 't', ú: 'u', ů: 'u', ý: 'y', ž: 'z' };
  const slugify = (t) => String(t || '').toLowerCase().replace(/[^\x00-\x7f]/g, (c) => PL[c] || '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60);
  const today = () => new Date().toISOString().slice(0, 10);

  let strony = clone(window.STRONY || []);
  let menu = clone(window.MENU || window.NAV || []);
  let wpisy = clone(window.WPISY || []);
  const st = { tab: 'strony', lang: 'pl', cur: null, q: '', dirty: false, slugTouched: false };
  // cur = { kind: 'strona'|'wpis'|'menu', slug, data, nowy }

  /* ---------- ścieżki w obiekcie: "sekcje.2.html.pl" ---------- */
  const get = (o, p) => p.split('.').reduce((a, k) => (a == null ? a : a[k]), o);
  const set = (o, p, v) => {
    const ks = p.split('.'); const last = ks.pop();
    const t = ks.reduce((a, k, i) => { if (a[k] == null) a[k] = /^\d+$/.test(ks[i + 1] || last) ? [] : {}; return a[k]; }, o);
    t[last] = v;
  };
  const markDirty = () => { st.dirty = true; };
  window.addEventListener('beforeunload', (e) => { if (st.dirty) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- odczyt pliku danych (window.X = {...};) ---------- */
  async function loadJs(path) {
    const r = await fetch(`${path}?t=${Date.now()}`, { cache: 'no-store' });
    if (!r.ok) throw new Error('Nie udało się wczytać ' + path);
    const t = await r.text();
    return JSON.parse(t.slice(t.indexOf('=') + 1).trim().replace(/;\s*$/, ''));
  }

  /* ---------- wgrywanie plików ---------- */
  const pick = (accept, multiple) => new Promise((res) => {
    const i = document.createElement('input');
    i.type = 'file'; i.accept = accept; i.multiple = !!multiple;
    i.addEventListener('change', () => res([...i.files]));
    i.click();
  });
  const readData = (blob) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
  async function shrink(file) {
    // zdjęcia z telefonu bywają ogromne – zmniejszamy do 1920 px po dłuższym boku
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return file;
    let bmp;
    try { bmp = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { return file; }
    const max = 1920, sc = Math.min(1, max / Math.max(bmp.width, bmp.height));
    if (sc === 1 && file.size < 1.5e6) return file;
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * sc); c.height = Math.round(bmp.height * sc);
    const g = c.getContext('2d');
    const keepPng = file.type === 'image/png' && file.size < 1.5e6;
    if (!keepPng) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
    g.drawImage(bmp, 0, 0, c.width, c.height);
    return new Promise((res) => c.toBlob((b) => res(b || file), keepPng ? 'image/png' : 'image/jpeg', 0.86));
  }
  async function upload(files) {
    const urls = [];
    for (const [n, f] of files.entries()) {
      status(`Wgrywam ${files.length > 1 ? `${n + 1} z ${files.length}: ` : ''}${f.name}…`);
      const blob = await shrink(f);
      // serwery zwykle przyjmują do 8 MB na raz, a plik w przesyłce rośnie o 1/3
      if (blob.size > 5.5 * 1048576) { status(`Plik ${f.name} jest za duży (najwyżej 5 MB). Zdjęcia zmniejszają się same – duży PDF trzeba najpierw zmniejszyć.`); continue; }
      try { const r = await api('wgraj', { nazwa: f.name, dane: await readData(blob) }); urls.push({ url: r.url, size: r.rozmiar, name: f.name }); } catch (err) { status(`Nie wgrano ${f.name}: ${err.message}`); return urls; }
    }
    if (urls.length) status(urls.length > 1 ? `Wgrano ${urls.length} pliki.` : 'Wgrano plik.');
    return urls;
  }
  const sizeTxt = (b) => (b > 1048576 ? `${(b / 1048576).toFixed(1).replace('.', ',')} MB` : `${Math.round(b / 1024)} KB`);

  /* ---------- pola formularza ---------- */
  let uid = 0;
  const L = () => st.lang.toUpperCase();
  function fld(label, path, o = {}) {
    if (o.bi) { // zawsze dwa pola: polskie i czeskie obok siebie
      const one = (lng) => {
        const id = `f${++uid}`, v = get(st.cur.data, `${path}.${lng}`);
        const attrs = `id="${id}" data-k="${esc(path)}" data-lng="${lng}" lang="${lng}"${o.list ? ` list="${o.list}"` : ''}${o.req && lng === 'pl' ? ' required' : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}`;
        const lab = `<label for="${id}">${esc(label)} <span class="ed-lng">${lng.toUpperCase()}</span>${o.req && lng === 'pl' ? ' *' : ''}</label>`;
        const inp = o.area ? `<textarea ${attrs} rows="${o.rows || 3}">${esc(v || '')}</textarea>` : `<input ${attrs} type="text" value="${esc(v ?? '')}">`;
        return `<div class="field">${lab}${inp}</div>`;
      };
      return `<div class="bi2${o.cls ? ' ' + o.cls : ''}">${one('pl')}${one('cs')}${o.hint ? `<p class="small bi2__hint">${o.hint}</p>` : ''}</div>`;
    }
    const id = `f${++uid}`;
    const v = get(st.cur.data, path);
    const attrs = `id="${id}" data-k="${esc(path)}"${o.num ? ' data-num' : ''}${o.ph ? ` placeholder="${esc(o.ph)}"` : ''}${o.list ? ` list="${o.list}"` : ''}${o.req ? ' required' : ''}`;
    const lab = `<label for="${id}">${esc(label)}${o.req ? ' *' : ''}</label>`;
    const inp = o.area ? `<textarea ${attrs} rows="${o.rows || 3}">${esc(v || '')}</textarea>`
      : o.select ? `<select ${attrs}>${o.select.map(([val, t]) => `<option value="${esc(val)}"${String(v ?? '') === String(val) ? ' selected' : ''}>${esc(t)}</option>`).join('')}</select>`
        : `<input ${attrs} type="${o.type || 'text'}" value="${esc(v ?? '')}"${o.type === 'number' ? ' inputmode="numeric" min="0"' : ''}>`;
    return `<div class="field${o.cls ? ' ' + o.cls : ''}">${lab}${inp}${o.hint ? `<p class="small">${o.hint}</p>` : ''}</div>`;
  }
  const chk = (label, path) => { const id = `f${++uid}`; return `<div class="check"><input type="checkbox" id="${id}" data-k="${esc(path)}" data-bool${get(st.cur.data, path) ? ' checked' : ''}><label for="${id}">${label}</label></div>`; };
  const btn = (txt, act, data = {}, cls = 'btn btn--ghost btn--sm') => `<button type="button" class="${cls}" data-act="${act}"${Object.entries(data).map(([k, v]) => ` data-${k}="${esc(v)}"`).join('')}>${txt}</button>`;
  const moveBtns = (list, i, n, what) => `<span class="ed-move">${btn('<span aria-hidden="true">↑</span><span class="sr">Przesuń w górę: ' + esc(what) + '</span>', 'up', { list, i }, 'ed-ico')}${btn('<span aria-hidden="true">↓</span><span class="sr">Przesuń w dół: ' + esc(what) + '</span>', 'down', { list, i }, 'ed-ico')}${btn('<span aria-hidden="true">✕</span><span class="sr">Usuń: ' + esc(what) + '</span>', 'del', { list, i }, 'ed-ico ed-ico--del')}</span>`;
  function imgField(label, path) {
    const v = get(st.cur.data, path) || '';
    return `<div class="ed-img"><p class="ed-img__l">${esc(label)}</p>
      <div class="ed-img__row">${v ? `<img src="${esc(v)}" alt="" class="ed-img__th">` : '<span class="ed-img__none">brak</span>'}
      <div class="ed-img__btns">${btn('Wgraj z komputera', 'img-up', { k: path }, 'btn btn--ghost btn--sm')}${v ? btn('Usuń zdjęcie', 'img-clear', { k: path }) : ''}</div></div></div>`;
  }

  /* ---------- lista linków do podpowiedzi ---------- */
  const SPECIAL = [['index.html', 'Strona główna'], ['wydarzenia.html', 'Kalendarium'], ['wynajem.html', 'Wynajem Domu PZKO'], ['miejscowki.html', 'Rezerwacje na imprezy']];
  const linkList = () => `<datalist id="ed-links">${[...SPECIAL, ...strony.map((s) => [CMS.pageHref(s), s.tytul.pl])].map(([h, t]) => `<option value="${esc(h)}">${esc(t)}</option>`).join('')}</datalist>`;

  /* ---------- edytor tekstu ---------- */
  const RTE_BTNS = [['bold', '<b>B</b>', 'Pogrubienie'], ['italic', '<i>I</i>', 'Kursywa'], ['h3', 'Nagłówek', 'Nagłówek w tekście'], ['p', 'Zwykły tekst', 'Zwykły akapit'],
    ['insertUnorderedList', '• Lista', 'Lista punktowana'], ['insertOrderedList', '1. Lista', 'Lista numerowana'], ['link', 'Link', 'Wstaw link'], ['unlink', 'Usuń link', 'Usuń link'],
    ['img', 'Zdjęcie', 'Wstaw zdjęcie z komputera'], ['removeFormat', 'Wyczyść', 'Usuń formatowanie']];
  function rte(label, path) { // tekst polski i czeski obok siebie, każdy z własnym paskiem
    const one = (lng) => {
      const id = `f${++uid}`, v = get(st.cur.data, `${path}.${lng}`) || '';
      return `<div class="field rte"><p class="rte__label" id="${id}l">${esc(label)} <span class="ed-lng">${lng.toUpperCase()}</span></p>
      <div class="rte__bar" role="toolbar" aria-label="Formatowanie tekstu ${lng.toUpperCase()}">${RTE_BTNS.map(([c, t, a]) => `<button type="button" class="rte__b" data-cmd="${c}" title="${a}" aria-label="${a}">${t}</button>`).join('')}</div>
      <div class="rte__area art" id="${id}" contenteditable="true" role="textbox" aria-multiline="true" aria-labelledby="${id}l" data-k="${esc(path)}" data-lng="${lng}" lang="${lng}" data-rte>${CMS.sanitize(v)}</div></div>`;
    };
    return `<div class="bi2 bi2--rte">${one('pl')}${one('cs')}</div>`;
  }

  /* ---------- sekcje ---------- */
  const TYPES = {
    tekst: 'Tekst', podsekcja: 'Podsekcja (mniejszy nagłówek)', galeria: 'Galeria zdjęć', przyciski: 'Przyciski / linki', karty: 'Karty z logo lub zdjęciem',
    pliki: 'Pliki i linki do pobrania', wpisy: 'Lista wpisów', kontakt: 'Dane kontaktowe Koła', kluby: 'Spis zespołów i klubów (z menu)',
  };
  const NEW = {
    tekst: () => ({ typ: 'tekst', tytul: { pl: '', cs: '' }, poziom: 2, html: { pl: '', cs: '' } }),
    podsekcja: () => ({ typ: 'tekst', tytul: { pl: '', cs: '' }, poziom: 3, html: { pl: '', cs: '' } }),
    galeria: () => ({ typ: 'galeria', tytul: { pl: '', cs: '' }, obrazy: [] }),
    przyciski: () => ({ typ: 'przyciski', linki: [] }),
    karty: () => ({ typ: 'karty', tytul: { pl: '', cs: '' }, karty: [] }),
    pliki: () => ({ typ: 'pliki', tytul: { pl: '', cs: '' }, pliki: [] }),
    wpisy: () => ({ typ: 'wpisy', tytul: { pl: '', cs: '' }, kategoria: st.cur && st.cur.kind === 'strona' ? st.cur.slug : '*', ile: 0 }),
    kontakt: () => ({ typ: 'kontakt' }),
    kluby: () => ({ typ: 'kluby', tytul: { pl: 'Zespoły i kluby', cs: 'Soubory a kluby' } }),
  };
  const ITEM = {
    link: () => ({ nazwa: { pl: '', cs: '' }, url: '', glowny: false }),
    karta: () => ({ obraz: '', nazwa: { pl: '', cs: '' }, tekst: { pl: '', cs: '' }, url: '' }),
    plik: () => ({ nazwa: { pl: '', cs: '' }, url: '', info: '' }),
    menulink: () => ({ pl: '', cs: '', href: '' }),
  };

  function linksEditor(list, title) {
    const arr = get(st.cur.data, list) || [];
    return `<div class="ed-sub"><p class="ed-sub__h">${title}</p>${arr.length ? '' : '<p class="small">Brak – dodaj pierwszy przycisk.</p>'}<ol class="ed-rows">${arr.map((b, i) => `<li class="ed-row">
      <div class="ed-row__f">${fld('Napis', `${list}.${i}.nazwa`, { bi: true })}${fld('Adres (strona albo https://…)', `${list}.${i}.url`, { list: 'ed-links' })}${chk('Wyróżniony (kolorowy)', `${list}.${i}.glowny`)}</div>
      ${moveBtns(list, i, arr.length, (b.nazwa && b.nazwa.pl) || `przycisk ${i + 1}`)}</li>`).join('')}</ol>${btn('+ Dodaj przycisk', 'item-add', { list, tpl: 'link' })}</div>`;
  }

  function sectionEditor(s, i) {
    const p = `sekcje.${i}`;
    const kind = s.typ === 'tekst' && s.poziom === 3 ? 'podsekcja' : s.typ;
    let body = '';
    switch (s.typ) {
      case 'tekst':
        body = fld(s.poziom === 3 ? 'Nagłówek podsekcji' : 'Nagłówek sekcji (opcjonalnie)', `${p}.tytul`, { bi: true })
          + fld('Rodzaj', `${p}.poziom`, { num: true, select: [[2, 'Sekcja – duży nagłówek'], [3, 'Podsekcja – mniejszy nagłówek']] })
          + rte('Treść', `${p}.html`);
        break;
      case 'galeria': {
        const arr = s.obrazy || [];
        body = fld('Nagłówek galerii (opcjonalnie)', `${p}.tytul`, { bi: true })
          + `<p class="small">${arr.length ? `${arr.length} zdj. Na stronie kliknięte zdjęcie otwiera się w powiększeniu, a strzałkami przechodzi się do kolejnych.` : 'Brak zdjęć. Możesz wybrać kilka naraz.'}</p>
          <ol class="ed-gal">${arr.map((im, j) => `<li class="ed-gal__it"><img src="${esc(im.src)}" alt="">
            ${fld('Podpis', `${p}.obrazy.${j}.opis`, { bi: true })}${moveBtns(`${p}.obrazy`, j, arr.length, `zdjęcie ${j + 1}`)}</li>`).join('')}</ol>`
          + btn('+ Wgraj zdjęcia z komputera', 'gal-up', { list: `${p}.obrazy` }, 'btn btn--cta btn--sm');
        break;
      }
      case 'przyciski': body = linksEditor(`${p}.linki`, 'Przyciski'); break;
      case 'karty': {
        const arr = s.karty || [];
        body = fld('Nagłówek (opcjonalnie)', `${p}.tytul`, { bi: true }) + `<ol class="ed-rows">${arr.map((k, j) => `<li class="ed-row"><div class="ed-row__f">
          ${imgField('Logo / zdjęcie', `${p}.karty.${j}.obraz`)}${fld('Nazwa', `${p}.karty.${j}.nazwa`, { bi: true })}${fld('Opis (opcjonalnie)', `${p}.karty.${j}.tekst`, { bi: true, area: true, rows: 2 })}${fld('Link (opcjonalnie)', `${p}.karty.${j}.url`, { list: 'ed-links' })}
          </div>${moveBtns(`${p}.karty`, j, arr.length, (k.nazwa && k.nazwa.pl) || `karta ${j + 1}`)}</li>`).join('')}</ol>${btn('+ Dodaj kartę', 'item-add', { list: `${p}.karty`, tpl: 'karta' })}`;
        break;
      }
      case 'pliki': {
        const arr = s.pliki || [];
        body = fld('Nagłówek (np. „Pliki do pobrania”)', `${p}.tytul`, { bi: true }) + `<ol class="ed-rows">${arr.map((f, j) => `<li class="ed-row"><div class="ed-row__f">
          ${fld('Nazwa', `${p}.pliki.${j}.nazwa`, { bi: true })}${fld('Adres pliku albo strony', `${p}.pliki.${j}.url`, { list: 'ed-links' })}
          <div class="ed-inline">${btn('Wgraj PDF z komputera', 'pdf-up', { k: `${p}.pliki.${j}.url`, info: `${p}.pliki.${j}.info` })}</div>${fld('Dopisek (np. „PDF, 2 MB”)', `${p}.pliki.${j}.info`)}
          </div>${moveBtns(`${p}.pliki`, j, arr.length, (f.nazwa && f.nazwa.pl) || `plik ${j + 1}`)}</li>`).join('')}</ol>${btn('+ Dodaj plik lub link', 'item-add', { list: `${p}.pliki`, tpl: 'plik' })}`;
        break;
      }
      case 'wpisy': {
        const cats = [['*', 'Wszystkie aktualności'], ...strony.map((x) => [x.slug, `${x.tytul.pl} (${x.slug})`])];
        body = fld('Nagłówek (opcjonalnie)', `${p}.tytul`, { bi: true })
          + fld('Które wpisy', `${p}.kategoria`, { select: cats, hint: 'Wpis trafia na tę listę, gdy przy wpisie zaznaczysz tę stronę jako kategorię.' })
          + fld('Ile pokazać (0 = wszystkie, pogrupowane latami)', `${p}.ile`, { type: 'number', num: true });
        break;
      }
      case 'kontakt': body = '<p class="small">Tu pojawią się dane kontaktowe Koła (prezes, gospodarz, adres, konto) – te same co w stopce.</p>'; break;
      case 'kluby': body = fld('Nagłówek', `${p}.tytul`, { bi: true }) + '<p class="small">Spis tworzy się sam z menu: każde podmenu (np. nowy klub) pojawi się tu z linkami.</p>'; break;
      default: body = `<p class="small">Nieznany rodzaj sekcji: ${esc(s.typ)}</p>`;
    }
    return `<li class="ed-sec" id="sec-${i}"><div class="ed-sec__head"><p class="ed-sec__t"><span class="ed-sec__n">${i + 1}</span> ${esc(TYPES[kind] || s.typ)}</p>${moveBtns('sekcje', i, 0, `sekcja ${i + 1}`)}</div>${body}</li>`;
  }
  const addSectionBar = () => `<div class="ed-add"><p class="ed-sub__h">Dodaj sekcję</p><div class="ed-add__btns">${Object.entries(TYPES).map(([k, t]) => btn(`+ ${esc(t)}`, 'sec-add', { typ: k })).join('')}</div></div>`;

  /* ---------- widoki ---------- */
  function setTab(tab) {
    st.tab = tab;
    document.querySelectorAll('.ed-tab').forEach((b) => { const on = b.dataset.tab === tab; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    ed.setAttribute('aria-labelledby', `tab-${tab}`);
  }
  function confirmLeave() { return !st.dirty || confirm('Masz niezapisane zmiany. Porzucić je?'); }

  function viewList() {
    st.cur = null; uid = 0;
    if (st.tab === 'menu') return editMenu();
    const q = st.q.toLowerCase();
    if (st.tab === 'strony') {
      const list = strony.filter((s) => !q || `${s.tytul.pl} ${s.slug}`.toLowerCase().includes(q));
      ed.innerHTML = `<div class="sec__row"><h2 class="h3">Strony (${strony.length})</h2><div class="ed-inline">${btn('+ Nowa strona', 'new-page', {}, 'btn btn--cta')}${btn('+ Nowy klub / zespół', 'new-club', {}, 'btn btn--ghost')}</div></div>
        <div class="field"><label for="ed-q">Szukaj strony</label><input id="ed-q" type="search" value="${esc(st.q)}"></div>
        <ul class="adm__list">${list.map((s) => `<li class="adm__item"><div><p class="adm__title">${esc(s.tytul.pl)}</p><p class="adm__date">${esc(CMS.pageHref(s))}${s.tytul.cs ? '' : ' · <span class="ed-miss">brak tytułu CS</span>'}</p></div>
          <div class="adm__actions">${btn('Edytuj', 'open-page', { slug: s.slug }, 'btn btn--cta btn--sm')}<a class="btn btn--ghost btn--sm" href="${esc(CMS.pageHref(s))}" target="_blank" rel="noopener">Zobacz</a></div></li>`).join('')}</ul>
        <p class="small">Strony główna, Kalendarium, Wynajem i Rezerwacje mają własne panele: <a href="admin.html">wydarzenia i baner</a>, <a href="admin-sala.html">projektant sali</a>.</p>`;
    } else {
      const list = wpisy.filter((w) => !q || `${w.t.pl} ${w.s} ${w.d}`.toLowerCase().includes(q));
      ed.innerHTML = `<div class="sec__row"><h2 class="h3">Wpisy (${wpisy.length})</h2>${btn('+ Nowy wpis', 'new-post', {}, 'btn btn--cta')}</div>
        <div class="field"><label for="ed-q">Szukaj wpisu (tytuł albo rok)</label><input id="ed-q" type="search" value="${esc(st.q)}"></div>
        <ul class="adm__list">${list.slice(0, 60).map((w) => `<li class="adm__item"><div><p class="adm__date">${esc(CMS.fmtDate(w.d))}${w.akt ? '' : ' · nie ma go w Aktualnościach'}</p><p class="adm__title">${esc(w.t.pl)}</p></div>
          <div class="adm__actions">${btn('Edytuj', 'open-post', { slug: w.s }, 'btn btn--cta btn--sm')}<a class="btn btn--ghost btn--sm" href="${esc(CMS.postHref(w))}" target="_blank" rel="noopener">Zobacz</a></div></li>`).join('')}</ul>
        ${list.length > 60 ? `<p class="small">Pokazano 60 z ${list.length} – wpisz w wyszukiwarkę tytuł albo rok.</p>` : ''}`;
    }
  }

  function editDoc(focusSel) {
    uid = 0;
    const c = st.cur, d = c.data;
    const isPage = c.kind === 'strona';
    const href = isPage ? CMS.pageHref({ slug: c.slug, plik: d.plik }) : CMS.postHref({ s: c.slug, plik: d.plik });
    const catPages = strony.filter((s) => s.lista);
    ed.innerHTML = `${linkList()}
      <p>${btn('← Wróć do listy', 'back', {}, 'btn btn--ghost btn--sm')}</p>
      <h2 class="h3">${c.nowy ? (isPage ? 'Nowa strona' : 'Nowy wpis') : esc(d.tytul.pl || c.slug)}</h2>
      <div class="ed-box">
        ${fld(isPage ? 'Tytuł strony' : 'Tytuł wpisu', 'tytul', { bi: true, req: true })}
        ${c.nowy ? `<p class="small">Adres zrobi się sam z tytułu: <b id="ed-slug-show">${esc(c.slug || '…')}</b> <button type="button" class="linkbtn" data-act="slug-edit">zmień adres</button></p>
          <div class="field" id="ed-slug-box" hidden><label for="ed-slug">Adres (końcówka linku)</label><input id="ed-slug" value="${esc(c.slug)}" pattern="[a-z0-9][a-z0-9-]*"><p class="small">Tylko małe litery, cyfry i myślniki. Po zapisaniu adresu nie da się zmienić.</p></div>`
        : `<p class="small">Adres: <a href="${esc(href)}" target="_blank" rel="noopener">${esc(href)}</a></p>`}
        ${isPage ? fld('Podtytuł na banerze (opcjonalnie)', 'lead', { bi: true })
        : `<div class="form__row">${fld('Data wpisu', 'data', { type: 'date' })}<div class="field">${chk('<b>Pokaż w Aktualnościach</b> i na stronie głównej', 'akt')}</div></div>
           <fieldset class="adm__zapisy"><legend>Gdzie jeszcze pokazać wpis</legend>${catPages.length ? catPages.map((s) => { const id = `kat-${s.slug}`; return `<div class="check"><input type="checkbox" id="${id}" data-kat="${esc(s.slug)}"${(d.kat || []).includes(s.slug) ? ' checked' : ''}><label for="${id}">${esc(s.tytul.pl)}</label></div>`; }).join('') : '<p class="small">Nie ma jeszcze stron z listą wpisów.</p>'}</fieldset>`}
        ${imgField(isPage ? 'Zdjęcie na banerze (u góry strony)' : 'Zdjęcie główne (na banerze i na kafelku; puste = pierwsze zdjęcie z wpisu)', 'obraz')}
        ${linksEditor('przyciski', 'Przyciski na banerze (podlinki pod tytułem)')}
      </div>
      <h3 class="ed-sub__h ed-sub__h--big">Treść – sekcje</h3>
      <ol class="ed-secs">${(d.sekcje || []).map(sectionEditor).join('')}</ol>
      ${addSectionBar()}
      <div class="ed-save">
        ${btn('Zapisz i opublikuj', 'save', {}, 'btn btn--cta')}
        ${isPage ? '' : btn('📅 Zrób z tego wydarzenie', 'ev-form', {}, 'btn btn--ghost ed-evbtn')}
        ${c.nowy ? '' : `<a class="btn btn--ghost" href="${esc(href)}" target="_blank" rel="noopener">Zobacz na stronie</a>`}
      </div>
      <div class="ed-more">
        ${isPage && !c.nowy ? `<span class="ed-inline"><label for="ed-menu-g">Dodaj tę stronę do menu:</label><select id="ed-menu-g" class="ed-sel">${menu.map((g, i) => `<option value="${i}">${esc(g.label.pl)}</option>`).join('')}</select>${btn('Dodaj do menu', 'add-to-menu')}</span>` : ''}
        ${c.nowy ? '' : btn(isPage ? 'Usuń stronę' : 'Usuń wpis', 'delete', {}, 'btn btn--ghost ed-danger')}
      </div>
      <div id="ed-ev"></div>`;
    if (focusSel) { const el = ed.querySelector(focusSel); if (el) el.focus(); }
  }

  function editMenu() {
    uid = 0;
    if (!st.cur || st.cur.kind !== 'menu') st.cur = { kind: 'menu', data: { g: clone(menu) } };
    const g = st.cur.data.g;
    ed.innerHTML = `${linkList()}
      <div class="sec__row"><h2 class="h3">Menu główne</h2>${btn('+ Nowy klub / zespół (z gotowymi stronami)', 'new-club', {}, 'btn btn--ghost')}</div>
      <p class="small">Każda pozycja to albo pojedynczy link, albo podmenu z kilkoma linkami (tak jak kluby). Kolejność tu = kolejność na stronie.</p>
      <ol class="ed-secs">${g.map((x, i) => `<li class="ed-sec"><div class="ed-sec__head"><p class="ed-sec__t"><span class="ed-sec__n">${i + 1}</span> ${esc(x.label.pl || 'Nowa pozycja')}</p>${moveBtns('g', i, 0, x.label.pl || `pozycja ${i + 1}`)}</div>
        ${fld('Nazwa w menu', `g.${i}.label`, { bi: true })}
        <fieldset class="adm__radios"><legend>Rodzaj</legend>
          <div class="check"><input type="radio" name="gt${i}" id="gt${i}a" data-act="grp-type" data-i="${i}" value="link"${x.items ? '' : ' checked'}><label for="gt${i}a">Pojedynczy link</label></div>
          <div class="check"><input type="radio" name="gt${i}" id="gt${i}b" data-act="grp-type" data-i="${i}" value="sub"${x.items ? ' checked' : ''}><label for="gt${i}b">Podmenu (kilka linków)</label></div></fieldset>
        ${x.items ? `<ol class="ed-rows">${x.items.map((it, j) => `<li class="ed-row"><div class="ed-row__f">${fld('Napis', `g.${i}.items.${j}`, { bi: true })}${fld('Adres', `g.${i}.items.${j}.href`, { list: 'ed-links' })}${chk('Wyróżniony (kolorowy)', `g.${i}.items.${j}.cta`)}</div>${moveBtns(`g.${i}.items`, j, 0, it.pl || `link ${j + 1}`)}</li>`).join('')}</ol>${btn('+ Dodaj link do podmenu', 'item-add', { list: `g.${i}.items`, tpl: 'menulink' })}`
        : fld('Adres', `g.${i}.href`, { list: 'ed-links' })}
      </li>`).join('')}</ol>
      <div class="ed-add__btns">${btn('+ Dodaj link w menu', 'grp-add', { t: 'link' })}${btn('+ Dodaj podmenu', 'grp-add', { t: 'sub' })}</div>
      <div class="ed-save">${btn('Zapisz menu i opublikuj', 'save-menu', {}, 'btn btn--cta')}</div>`;
  }

  function clubForm() {
    ed.innerHTML = `<p>${btn('← Wróć', 'back', {}, 'btn btn--ghost btn--sm')}</p><h2 class="h3">Nowy klub albo zespół</h2>
      <p>Powstanie nowe podmenu i od razu gotowe strony – potem uzupełnisz je tekstem i zdjęciami.</p>
      <form id="club-form" class="ed-box" novalidate>
        <div class="form__row"><div class="field"><label for="cl-pl">Nazwa (PL) *</label><input id="cl-pl" required></div><div class="field"><label for="cl-cs">Nazwa (CS)</label><input id="cl-cs" lang="cs" placeholder="puste = jak po polsku"></div></div>
        <fieldset class="adm__zapisy"><legend>Strony klubu</legend>
          <div class="check"><input type="checkbox" id="cl-o" checked disabled><label for="cl-o">O klubie (strona główna klubu)</label></div>
          <div class="check"><input type="checkbox" id="cl-a" checked><label for="cl-a">Artykuły / reportaże (lista wpisów)</label></div>
          <div class="check"><input type="checkbox" id="cl-g"><label for="cl-g">Fotogaleria</label></div>
          <div class="check"><input type="checkbox" id="cl-k" checked><label for="cl-k">Kontakt</label></div>
        </fieldset>
        <button class="btn btn--cta" type="submit">Utwórz klub</button>
      </form>`;
    $('#cl-pl').focus();
    $('#club-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const pl = $('#cl-pl').value.trim(), cs = $('#cl-cs').value.trim() || pl;
      if (!pl) { status('Podaj nazwę klubu.'); $('#cl-pl').focus(); return; }
      let base = slugify(pl) || 'klub'; let k = 2;
      while (strony.some((s) => s.slug === base || s.slug.startsWith(base + '-'))) base = `${slugify(pl)}-${k++}`;
      const t = (a, b) => ({ pl: a, cs: b });
      const pages = [{ slug: base, tytul: t(pl, cs), sekcje: [{ typ: 'tekst', tytul: t('', ''), poziom: 2, html: t(`<p>${esc(pl)} działa przy Miejscowym Kole PZKO w Suchej Górnej.</p>`, '') }], m: t(`O klubie ${pl}`, `O klubu ${cs}`) }];
      if ($('#cl-a').checked) pages.push({ slug: `${base}-artykuly`, tytul: t(`Artykuły – ${pl}`, `Články – ${cs}`), sekcje: [{ typ: 'wpisy', tytul: t('', ''), kategoria: `${base}-artykuly`, ile: 0 }], m: t('Artykuły', 'Články') });
      if ($('#cl-g').checked) pages.push({ slug: `${base}-galeria`, tytul: t(`Fotogaleria – ${pl}`, `Fotogalerie – ${cs}`), sekcje: [{ typ: 'galeria', tytul: t('', ''), obrazy: [] }], m: t('Fotogaleria', 'Fotogalerie') });
      if ($('#cl-k').checked) pages.push({ slug: `${base}-kontakt`, tytul: t(`Kontakt – ${pl}`, `Kontakt – ${cs}`), sekcje: [{ typ: 'tekst', tytul: t('', ''), poziom: 2, html: t('<p>Kierownik: …<br>e-mail: …</p>', '') }], m: t('Kontakt', 'Kontakt') });
      try {
        status('Tworzę strony klubu…');
        for (const pg of pages) {
          const data = { tytul: pg.tytul, lead: t('', ''), obraz: '', przyciski: [], sekcje: pg.sekcje };
          await api('zapisz', { plik: 'strona', slug: pg.slug, dane: data });
          upsertPage(pg.slug, { ...data, plik: '' });
        }
        const key = `k-${base}`.slice(0, 40);
        menu.push({ key, label: t(pl, cs), items: pages.map((pg) => ({ pl: pg.m.pl, cs: pg.m.cs, href: `strona.html?s=${pg.slug}` })) });
        await api('zapisz', { plik: 'menu', dane: menu });
        st.dirty = false;
        setTab('strony'); await openPage(base, `Gotowe: klub „${pl}” jest w menu. Uzupełnij teraz jego stronę.`);
      } catch (err) { status('Nie udało się: ' + err.message); }
    });
  }

  /* ---------- otwieranie i zapis ---------- */
  function upsertPage(slug, data) {
    const lista = (data.sekcje || []).find((s) => s.typ === 'wpisy' && s.kategoria && s.kategoria !== '*');
    const e = { slug, plik: data.plik || '', tytul: data.tytul, lista: lista ? lista.kategoria : '' };
    strony = strony.filter((s) => s.slug !== slug).concat(e).sort((a, b) => a.slug.localeCompare(b.slug));
  }
  async function openPage(slug, msg = '') {
    status('Wczytuję stronę…');
    try {
      const data = await loadJs(`dane/strony/${slug}.js`);
      data.przyciski ||= []; data.lead ||= { pl: '', cs: '' }; data.sekcje ||= [];
      st.cur = { kind: 'strona', slug, data, nowy: false }; st.dirty = false;
      editDoc('h2'); status(msg);
    } catch (err) { status(err.message); }
  }
  async function openPost(slug) {
    status('Wczytuję wpis…');
    try {
      const data = await loadJs(`dane/wpisy/${slug}.js`);
      data.przyciski ||= []; data.sekcje ||= []; data.kat ||= [];
      st.cur = { kind: 'wpis', slug, data, nowy: false }; st.dirty = false;
      editDoc('h2'); status('');
    } catch (err) { status(err.message); }
  }
  const strip = (h) => { const d = document.createElement('div'); d.innerHTML = CMS.sanitize(h || ''); return d.textContent.replace(/\s+/g, ' ').trim(); };
  const cut = (t, n = 170) => (t.length <= n ? t : t.slice(0, n).replace(/\s+\S*$/, '') + '…');
  function postMeta(d) {
    let img = d.obraz || '';
    for (const s of d.sekcje || []) {
      if (img) break;
      if (s.typ === 'galeria' && s.obrazy && s.obrazy[0]) img = s.obrazy[0].src;
      if (s.typ === 'tekst') { const m = String((s.html && s.html.pl) || '').match(/<img[^>]+src="([^"]+)"/); if (m) img = m[1]; }
    }
    const first = (d.sekcje || []).find((s) => s.typ === 'tekst' && s.html && strip(s.html.pl));
    return { img, x: { pl: first ? cut(strip(first.html.pl)) : '', cs: first && first.html.cs ? cut(strip(first.html.cs)) : '' } };
  }
  async function save() {
    const c = st.cur, d = c.data;
    if (c.nowy) {
      const s = c.slug || '';
      if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(s)) { status('Adres: małe litery, cyfry i myślniki (bez polskich znaków).'); $('#ed-slug-box').hidden = false; $('#ed-slug').focus(); return; }
      if ((c.kind === 'strona' ? strony.some((x) => x.slug === s) : wpisy.some((x) => x.s === s))) { status('Taki adres już istnieje – wpisz inny.'); $('#ed-slug-box').hidden = false; $('#ed-slug').focus(); return; }
      c.slug = s;
    }
    if (!d.tytul.pl.trim()) { status('Podaj tytuł po polsku.'); editDoc('[data-k="tytul"][data-lng="pl"]'); return; }
    const b = ed.querySelector('[data-act="save"]'); b.disabled = true; status('Zapisuję…');
    try {
      if (c.kind === 'strona') {
        const r = await api('zapisz', { plik: 'strona', slug: c.slug, dane: d });
        d.plik = r.plik || ''; upsertPage(c.slug, d);
      } else {
        const meta = postMeta(d);
        const r = await api('zapisz', { plik: 'wpis', slug: c.slug, dane: d, meta });
        d.plik = r.plik || '';
        wpisy = wpisy.filter((w) => w.s !== c.slug).concat({ s: c.slug, plik: d.plik, t: d.tytul, d: d.data, img: meta.img, x: meta.x, kat: d.kat, akt: !!d.akt }).sort((x, y) => String(y.d).localeCompare(String(x.d)));
      }
      c.nowy = false; st.dirty = false;
      editDoc();
      status('Opublikowano – zmiany są już na stronie.');
    } catch (err) { status('Nie zapisano: ' + err.message); b.disabled = false; }
  }

  /* ---------- wydarzenie z wpisu (kalendarz i baner na stronie głównej) ---------- */
  const MIES = ['stycz', 'lut', 'mar', 'kwie', 'maj', 'czerw', 'lip', 'sierp', 'wrze', 'paźdz', 'listop', 'grud'];
  function guessWhen(d) {
    const txt = [d.tytul.pl, ...(d.sekcje || []).map((x) => (x.typ === 'tekst' && x.html ? strip(x.html.pl) : ''))].join(' ');
    const pad = (n) => String(n).padStart(2, '0');
    let date = '';
    let m = txt.match(/\b(\d{1,2})\.\s?(\d{1,2})\.\s?(20\d\d)\b/);
    if (m) date = `${m[3]}-${pad(m[2])}-${pad(m[1])}`;
    else {
      m = txt.toLowerCase().match(/\b(\d{1,2})\s+([a-ząćęłńóśźż]+)\s+(20\d\d)\b/);
      const i = m ? MIES.findIndex((x) => m[2].startsWith(x) || (x === 'maj' && m[2].startsWith('maja'))) : -1;
      if (i >= 0) date = `${m[3]}-${pad(i + 1)}-${pad(m[1])}`;
    }
    const t = txt.match(/\b(?:godz\.?\s*|o\s+godz(?:inie)?\.?\s*)?([01]?\d|2[0-3])[:.](\d{2})\b(?!\.\d)/);
    return { date, time: t ? `${+t[1]}:${t[2]}` : '' };
  }
  const posterOfImg = (img) => (img ? img.replace(/^assets\/img\/plakaty\//, '') : '');
  function evForm() {
    const c = st.cur, d = c.data, g = guessWhen(d), img = postMeta(d).img;
    const wyd = (window.WYDARZENIA && window.WYDARZENIA.wydarzenia) || [];
    const href = CMS.postHref({ s: c.slug, plik: d.plik });
    const old = wyd.find((w) => w.link === href) || wyd.find((w) => w.link && w.link.replace(/\/+$/, '').endsWith('/' + c.slug));
    const v = old ? { date: old.data, time: old.godzina, pl: old.miejsce.pl, cs: old.miejsce.cs } : { date: g.date, time: g.time, pl: 'Dom PZKO', cs: 'Dům PZKO' };
    $('#ed-ev').innerHTML = `<div class="ed-box ed-ev">
      <h3 class="h4">${old ? 'To wydarzenie już jest w kalendarzu – możesz je poprawić' : 'Nowe wydarzenie z tego wpisu'}</h3>
      <p class="small">Tytuł, link do wpisu i plakat weźmiemy z wpisu. Wydarzenie pojawi się w Kalendarium i (gdy jest najbliższe) na banerze strony głównej.${g.date && !old ? ' Datę i godzinę odczytałem z treści – sprawdź je.' : ''}</p>
      <div class="form__row">
        <div class="field"><label for="ev-d">Data</label><input id="ev-d" type="date" value="${esc(v.date)}" required></div>
        <div class="field"><label for="ev-t">Godzina</label><input id="ev-t" placeholder="np. 17:00" value="${esc(v.time)}"></div>
      </div>
      <div class="form__row">
        <div class="field"><label for="ev-p">Miejsce (PL)</label><input id="ev-p" value="${esc(v.pl)}" required></div>
        <div class="field"><label for="ev-pc">Miejsce (CS)</label><input id="ev-pc" value="${esc(v.cs || '')}"></div>
      </div>
      ${img ? `<div class="check"><input type="checkbox" id="ev-img" checked><label for="ev-img">Użyj zdjęcia z wpisu jako plakatu</label></div>` : '<p class="small">Wpis nie ma zdjęcia – wydarzenie będzie bez plakatu.</p>'}
      <div class="pub__row">${btn(old ? 'Zapisz zmiany w kalendarzu' : 'Dodaj do kalendarza', 'ev-save', { id: old ? old.id : '' }, 'btn btn--cta')}${btn('Anuluj', 'ev-cancel')}</div>
    </div>`;
    $('#ev-d').focus();
  }
  async function evSave() {
    const c = st.cur, d = c.data;
    const date = $('#ev-d').value, time = $('#ev-t').value.trim().replace(/^0(\d)[:.]/, '$1:').replace('.', ':'), pl = $('#ev-p').value.trim();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { status('Podaj datę wydarzenia.'); $('#ev-d').focus(); return; }
    if (time && !/^([01]?\d|2[0-3]):[0-5]\d$/.test(time)) { status('Godzina w formacie np. 17:00.'); $('#ev-t').focus(); return; }
    if (!pl) { status('Podaj miejsce.'); $('#ev-p').focus(); return; }
    const all = clone(window.WYDARZENIA || { baner: { tryb: 'auto' }, wydarzenia: [] });
    all.wydarzenia = all.wydarzenia || [];
    const editId = ed.querySelector('[data-act="ev-save"]').dataset.id;
    const prev = all.wydarzenia.find((w) => w.id === editId) || {};
    let id = editId || `${slugify(d.tytul.pl) || 'wydarzenie'}-${date.slice(0, 4)}`.slice(0, 80);
    if (!editId) while (all.wydarzenia.some((w) => w.id === id)) id += '-x';
    const img = $('#ev-img') && $('#ev-img').checked ? posterOfImg(postMeta(d).img) : (prev.plakat || '');
    const item = Object.assign({}, prev, {
      id, data: date, godzina: time,
      tytul: { pl: d.tytul.pl.trim(), cs: (d.tytul.cs || '').trim() || d.tytul.pl.trim() },
      miejsce: { pl, cs: $('#ev-pc').value.trim() || pl },
      link: CMS.postHref({ s: c.slug, plik: d.plik }), plakat: img, miejscowki: prev.miejscowki || '',
    });
    all.wydarzenia = all.wydarzenia.filter((w) => w.id !== id).concat(item).sort((a, b) => String(a.data).localeCompare(String(b.data)));
    const b = ed.querySelector('[data-act="ev-save"]'); b.disabled = true; status('Zapisuję wydarzenie…');
    try {
      await api('zapisz', { plik: 'wydarzenia', dane: all });
      window.WYDARZENIA = all;
      $('#ed-ev').innerHTML = `<p class="note">Dodano do kalendarza: <b>${esc(item.tytul.pl)}</b>, ${esc(date.split('-').reverse().join('.'))}${time ? ', godz. ' + esc(time) : ''}. Szczegóły (np. miejscówki, zapisy) ustawisz w zakładce <a href="admin.html">Wydarzenia i baner</a>.</p>`;
      status('Wydarzenie zapisane.');
    } catch (err) { status('Nie zapisano wydarzenia: ' + err.message); b.disabled = false; }
  }

  /* ---------- zdarzenia ---------- */
  ed.addEventListener('input', (e) => {
    const el = e.target;
    if (el.id === 'ed-q') { st.q = el.value; const pos = el.selectionStart; viewList(); const q = $('#ed-q'); q.focus(); q.setSelectionRange(pos, pos); return; }
    if (el.id === 'ed-slug') { st.slugTouched = true; st.cur.slug = el.value.trim(); return; }
    if (el.dataset.kat != null) {
      const k = el.dataset.kat, d = st.cur.data;
      d.kat = el.checked ? [...new Set([...(d.kat || []), k])] : (d.kat || []).filter((x) => x !== k);
      markDirty(); return;
    }
    if (!el.dataset.k) return;
    const path = el.dataset.k + (el.dataset.lng ? `.${el.dataset.lng}` : el.dataset.bi != null ? `.${st.lang}` : '');
    let v = el.dataset.rte != null ? el.innerHTML : el.dataset.bool != null ? el.checked : el.value;
    if (el.dataset.num != null) v = +v || (el.tagName === 'SELECT' ? 2 : 0);
    if (el.dataset.rte != null && !el.textContent.trim() && !el.querySelector('img')) v = '';
    set(st.cur.data, path, v); markDirty();
    if (path === 'tytul.pl' && st.cur.nowy && !st.slugTouched) { st.cur.slug = slugify(v); if ($('#ed-slug')) $('#ed-slug').value = st.cur.slug; if ($('#ed-slug-show')) $('#ed-slug-show').textContent = st.cur.slug || '…'; }
    if (el.tagName === 'SELECT' && el.dataset.k.endsWith('.poziom')) editDoc();
  });
  // wklejanie do edytora: tylko bezpieczny tekst i formatowanie
  ed.addEventListener('paste', (e) => {
    const area = e.target.closest('[data-rte]'); if (!area) return;
    const h = e.clipboardData.getData('text/html'), t = e.clipboardData.getData('text/plain');
    e.preventDefault();
    document.execCommand('insertHTML', false, h ? CMS.sanitize(h) : esc(t).replace(/\n{2,}/g, '</p><p>').replace(/\n/g, '<br>'));
  });

  async function rteCmd(cmd, area) {
    area.focus();
    if (cmd === 'h3' || cmd === 'p') document.execCommand('formatBlock', false, cmd.toUpperCase());
    else if (cmd === 'link') {
      const u = prompt('Adres linku (np. https://… albo nazwa strony z listy, np. kontakt.html):', 'https://');
      if (u && u !== 'https://') document.execCommand('createLink', false, u.trim());
    } else if (cmd === 'img') {
      const sel = window.getSelection(); const range = sel.rangeCount ? sel.getRangeAt(0).cloneRange() : null;
      const up = await upload(await pick('image/*', true));
      area.focus(); if (range) { sel.removeAllRanges(); sel.addRange(range); }
      up.forEach((u) => document.execCommand('insertHTML', false, `<img src="${esc(u.url)}" alt="">`));
    } else document.execCommand(cmd, false, null);
    area.dispatchEvent(new Event('input', { bubbles: true }));
  }

  ed.addEventListener('click', async (e) => {
    const rb = e.target.closest('.rte__b');
    if (rb) { e.preventDefault(); rteCmd(rb.dataset.cmd, rb.closest('.rte').querySelector('[data-rte]')); return; }
    const b = e.target.closest('[data-act]'); if (!b) return;
    const a = b.dataset.act, d = st.cur && st.cur.data;
    const rerender = (sel) => { markDirty(); if (st.cur.kind === 'menu') editMenu(); else editDoc(sel); };
    switch (a) {
      case 'back': if (confirmLeave()) { st.dirty = false; viewList(); } break;
      case 'open-page': openPage(b.dataset.slug); break;
      case 'open-post': openPost(b.dataset.slug); break;
      case 'new-page':
        st.cur = { kind: 'strona', slug: '', nowy: true, data: { tytul: { pl: '', cs: '' }, lead: { pl: '', cs: '' }, obraz: '', przyciski: [], sekcje: [NEW.tekst()] } };
        st.slugTouched = false; st.dirty = false; editDoc('[data-k="tytul"]'); break;
      case 'new-post':
        st.cur = { kind: 'wpis', slug: '', nowy: true, data: { tytul: { pl: '', cs: '' }, data: today(), akt: true, kat: [], obraz: '', przyciski: [], sekcje: [NEW.tekst(), NEW.galeria()] } };
        st.slugTouched = false; st.dirty = false; editDoc('[data-k="tytul"]'); break;
      case 'new-club': if (confirmLeave()) { st.dirty = false; clubForm(); } break;
      case 'sec-add': d.sekcje.push(NEW[b.dataset.typ]()); rerender(`#sec-${d.sekcje.length - 1} input, #sec-${d.sekcje.length - 1} [data-rte], #sec-${d.sekcje.length - 1} button`); break;
      case 'up': case 'down': case 'del': {
        const arr = get(d, b.dataset.list), i = +b.dataset.i;
        if (a === 'del') { if (!confirm('Usunąć ten element?')) return; arr.splice(i, 1); } else {
          const j = a === 'up' ? i - 1 : i + 1; if (j < 0 || j >= arr.length) return;
          [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        rerender(); break;
      }
      case 'item-add': { const arr = get(d, b.dataset.list) || []; arr.push(ITEM[b.dataset.tpl]()); set(d, b.dataset.list, arr); rerender(); break; }
      case 'img-up': { const up = await upload(await pick('image/*', false)); if (up[0]) { set(d, b.dataset.k, up[0].url); rerender(); } break; }
      case 'img-clear': set(d, b.dataset.k, ''); rerender(); break;
      case 'gal-up': {
        const up = await upload(await pick('image/*', true));
        if (up.length) { const arr = get(d, b.dataset.list) || []; up.forEach((u) => arr.push({ src: u.url, opis: { pl: '', cs: '' } })); set(d, b.dataset.list, arr); rerender(); }
        break;
      }
      case 'pdf-up': {
        const up = await upload(await pick('application/pdf,image/*', false));
        if (up[0]) { set(d, b.dataset.k, up[0].url); if (!get(d, b.dataset.info)) set(d, b.dataset.info, `${/\.pdf$/.test(up[0].url) ? 'PDF' : 'Zdjęcie'}, ${sizeTxt(up[0].size)}`); rerender(); }
        break;
      }
      case 'copy-pl': set(d, `${b.dataset.k}.cs`, get(d, `${b.dataset.k}.pl`) || ''); rerender(); break;
      case 'save': save(); break;
      case 'delete': {
        const c = st.cur;
        if (!confirm(`Na pewno usunąć ${c.kind === 'strona' ? 'stronę' : 'wpis'} „${d.tytul.pl}”? (Zostanie kopia w dane/kopie.)`)) return;
        try {
          await api('usun', { plik: c.kind, slug: c.slug });
          if (c.kind === 'strona') strony = strony.filter((s) => s.slug !== c.slug); else wpisy = wpisy.filter((w) => w.s !== c.slug);
          st.dirty = false; viewList(); status(c.kind === 'strona' ? 'Usunięto. Jeśli była w menu, usuń ją też w zakładce „Menu i kluby”.' : 'Usunięto wpis.');
        } catch (err) { status('Nie usunięto: ' + err.message); }
        break;
      }
      case 'ev-form': {
        if (st.cur.nowy || st.dirty) { status('Najpierw zapisuję wpis…'); await save(); if (st.cur.nowy || st.dirty) return; }
        evForm(); $('#ed-ev').scrollIntoView({ behavior: 'smooth', block: 'center' }); break;
      }
      case 'slug-edit': $('#ed-slug-box').hidden = false; b.hidden = true; $('#ed-slug').focus(); break;
      case 'ev-cancel': $('#ed-ev').innerHTML = ''; break;
      case 'ev-save': await evSave(); break;
      case 'add-to-menu': {
        const g = menu[+$('#ed-menu-g').value]; if (!g) return;
        const href = CMS.pageHref({ slug: st.cur.slug, plik: d.plik });
        if (!g.items) { status(`„${g.label.pl}” to pojedynczy link – zamień go na podmenu w zakładce „Menu i kluby”.`); return; }
        if (g.items.some((i) => i.href === href)) { status('Ta strona już jest w tym podmenu.'); return; }
        const next = clone(menu); next[+$('#ed-menu-g').value].items.push({ pl: d.tytul.pl, cs: d.tytul.cs || '', href });
        try { await api('zapisz', { plik: 'menu', dane: next }); menu = next; status(`Dodano do menu: ${g.label.pl}.`); } catch (err) { status('Nie dodano: ' + err.message); }
        break;
      }
      case 'grp-add': d.g.push(b.dataset.t === 'sub' ? { key: `g${Date.now().toString(36)}`, label: { pl: '', cs: '' }, items: [ITEM.menulink()] } : { key: `g${Date.now().toString(36)}`, label: { pl: '', cs: '' }, href: '' }); rerender(); break;
      case 'grp-type': {
        const g = d.g[+b.dataset.i];
        if (b.value === 'sub' && !g.items) { g.items = g.href ? [{ pl: g.label.pl, cs: g.label.cs, href: g.href }] : [ITEM.menulink()]; delete g.href; }
        if (b.value === 'link' && g.items) { g.href = (g.items[0] && g.items[0].href) || ''; delete g.items; }
        rerender(); break;
      }
      case 'save-menu': {
        const bad = d.g.find((g) => !g.label.pl.trim() || (g.items ? g.items.some((i) => !i.pl.trim() || !i.href.trim()) : !String(g.href || '').trim()));
        if (bad) { status(`Uzupełnij nazwę i adres w pozycji „${bad.label.pl || 'bez nazwy'}”.`); return; }
        b.disabled = true; status('Zapisuję menu…');
        try { await api('zapisz', { plik: 'menu', dane: d.g }); menu = clone(d.g); st.dirty = false; status('Opublikowano menu – zmiany są już na stronie.'); } catch (err) { status('Nie zapisano: ' + err.message); }
        b.disabled = false; break;
      }
      default: break;
    }
  });

  document.querySelectorAll('.ed-tab').forEach((t) => t.addEventListener('click', () => {
    if (t.dataset.tab === st.tab && !st.cur) return;
    if (!confirmLeave()) return;
    st.dirty = false; st.q = ''; setTab(t.dataset.tab); viewList();
  }));
  $('.ed-tabs').addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(e.key)) return;
    const tabs = [...document.querySelectorAll('.ed-tab')]; const i = tabs.findIndex((x) => x.dataset.tab === st.tab);
    const n = tabs[(i + (e.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length]; n.focus(); n.click();
  });
  document.querySelectorAll('[name="ed-lang"]').forEach((r) => r.addEventListener('change', () => {
    st.lang = r.value;
    if (!st.cur) return;
    if (st.cur.kind === 'menu') editMenu(); else editDoc();
  }));

  window.PZKOPublish.init({
    anchor: $('.adm__help'), status,
    onLogin: () => { if (!ed.innerHTML) { setTab('strony'); viewList(); } },
  });
})();

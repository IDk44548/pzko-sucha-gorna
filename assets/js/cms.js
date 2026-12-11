/* Strony i wpisy zapisane w panelu (dane/strony/*.js, dane/wpisy/*.js) → HTML.
   Treść PL i CS jest w dokumencie naraz – przełącznik języka tylko pokazuje właściwą wersję.
   Tu jest też galeria: kliknięte zdjęcie otwiera się w powiększeniu, strzałki przewijają kolejne. */
(() => {
  'use strict';
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const has = (o) => !!(o && (o.pl || o.cs));
  const txt = (o, tag = 'span', attrs = '') => {
    const pl = (o && o.pl) || '', cs = (o && o.cs) || pl;
    return `<${tag}${attrs} data-pl="${esc(pl)}" data-cs="${esc(cs)}">${esc(pl)}</${tag}>`;
  };
  const fmtDate = (d) => { const m = String(d || '').match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${+m[3]}.${+m[2]}.${m[1]}` : ''; };
  const pageHref = (s) => (s.plik || `strona.html?s=${encodeURIComponent(s.slug)}`);
  const postHref = (e) => (e.plik || `wpis.html?w=${encodeURIComponent(e.s || e.slug)}`);

  /* ---------- czyszczenie HTML z edytora (tylko bezpieczne znaczniki) ---------- */
  const TAGS = new Set(['P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S', 'A', 'H2', 'H3', 'H4', 'UL', 'OL', 'LI', 'IMG', 'FIGURE', 'FIGCAPTION',
    'BLOCKQUOTE', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'DIV', 'SPAN', 'HR', 'SUB', 'SUP']);
  const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'FORM', 'INPUT', 'BUTTON', 'TEXTAREA', 'SELECT', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'MATH', 'LINK', 'META']);
  const ATTRS = { A: ['href', 'title'], IMG: ['src', 'alt', 'width', 'height'], TD: ['colspan', 'rowspan'], TH: ['colspan', 'rowspan'] };
  const CLASSES = new Set(['art__table']);
  const safeUrl = (u) => {
    const v = String(u || '').trim();
    if (!v) return '';
    try { const p = new URL(v, location.href).protocol; return ['http:', 'https:', 'mailto:', 'tel:'].includes(p) ? v : ''; } catch (e) { return ''; }
  };
  function sanitize(html) {
    const doc = new DOMParser().parseFromString(`<body>${html || ''}</body>`, 'text/html');
    const walk = (node) => {
      [...node.childNodes].forEach((n) => {
        if (n.nodeType === 8) { n.remove(); return; }
        if (n.nodeType !== 1) return;
        if (DROP.has(n.tagName)) { n.remove(); return; }
        walk(n);
        if (!TAGS.has(n.tagName)) { n.replaceWith(...n.childNodes); return; }
        if (n.tagName === 'A' && !safeUrl(n.getAttribute('href'))) { n.replaceWith(...n.childNodes); return; }
        const keep = ATTRS[n.tagName] || [];
        [...n.attributes].forEach((a) => {
          if (a.name === 'class') { const c = a.value.split(/\s+/).filter((x) => CLASSES.has(x)); if (c.length) n.setAttribute('class', c.join(' ')); else n.removeAttribute('class'); return; }
          if (!keep.includes(a.name)) { n.removeAttribute(a.name); return; }
          if ((a.name === 'href' || a.name === 'src') && !safeUrl(a.value)) n.removeAttribute(a.name);
        });
        if (n.tagName === 'IMG') { n.setAttribute('loading', 'lazy'); if (!n.hasAttribute('alt')) n.setAttribute('alt', ''); }
      });
    };
    walk(doc.body);
    return doc.body.innerHTML;
  }

  /* ---------- sekcje ---------- */
  let missingCs = false;
  function rich(o) {
    const pl = sanitize(o && o.pl), cs = (o && o.cs) ? sanitize(o.cs) : '';
    if (!pl && !cs) return '';
    if (cs && cs !== pl) return `<div class="L L--pl" lang="pl">${pl}</div><div class="L L--cs" lang="cs">${cs}</div>`;
    if (!cs) missingCs = true;
    return cs ? `<div>${pl}</div>` : `<div lang="pl">${pl}</div>`;
  }
  const heading = (o, lvl = 2, cls = '') => (has(o) ? txt(o, `h${lvl}`, cls ? ` class="${cls}"` : '') : '');

  function gallery(imgs) {
    const list = (imgs || []).filter((i) => safeUrl(i.src));
    if (!list.length) return '';
    const alt = (i) => esc((i.opis && i.opis.pl) || '');
    const cap = (i) => (has(i.opis) ? txt(i.opis, 'figcaption') : '');
    if (list.length === 1) {
      const i = list[0];
      return `<figure class="art__fig" data-lb-group><a href="${esc(i.src)}" data-lb><img src="${esc(i.src)}" alt="${alt(i)}" loading="lazy"></a>${cap(i)}</figure>`;
    }
    return `<ul class="art__gallery" data-lb-group>${list.map((i, n) => `<li><a href="${esc(i.src)}" data-lb${has(i.opis) ? ` data-cap-pl="${esc(i.opis.pl)}" data-cap-cs="${esc(i.opis.cs || i.opis.pl)}"` : ''}><img src="${esc(i.src)}" alt="${alt(i) || `Zdjęcie ${n + 1} z ${list.length}`}" loading="lazy"></a></li>`).join('')}</ul>`;
  }

  function card(e) {
    const img = e.img && safeUrl(e.img) ? e.img : '';
    const media = img ? `<img src="${esc(img)}" alt="" loading="lazy">` : '<span class="news__ph"><img src="assets/img/logo-pzko.png" alt="" loading="lazy"></span>';
    const x = e.x && e.x.pl ? `<p class="news__text"${e.x.cs ? '' : ' lang="pl"'}>${txt(e.x)}</p>` : '';
    return `<li class="news__item">
        <article class="news__card">
          <div class="news__media${img ? ' news__media--img news__media--photo' : ''}" aria-hidden="true"${img ? ` style="--bg:url('${esc(new URL(img, document.baseURI).href)}')"` : ''}>${media}</div>
          <div class="news__body">
            <p class="news__date">${txt({ pl: 'Opublikowano', cs: 'Publikováno' })} <time datetime="${esc(e.d)}">${fmtDate(e.d)}</time></p>
            <h3 class="news__title"${e.t.cs ? '' : ' lang="pl"'}><a class="news__link" href="${esc(postHref(e))}">${txt(e.t)}</a></h3>
            ${x}
          </div>
        </article>
      </li>`;
  }
  const postsOf = (kat) => (window.WPISY || []).filter((e) => (kat === '*' ? e.akt : (e.kat || []).includes(kat))).sort((a, b) => String(b.d).localeCompare(String(a.d)));

  function postList(s) {
    const list = postsOf(s.kategoria || '*');
    const ile = +s.ile || 0;
    if (!list.length) return `<p>${txt({ pl: 'Brak wpisów.', cs: 'Žádné příspěvky.' })}</p>`;
    if (ile) return `<ul class="news">${list.slice(0, ile).map(card).join('')}</ul>`;
    const years = {};
    list.forEach((e) => { (years[String(e.d).slice(0, 4) || '—'] ||= []).push(e); });
    const ys = Object.keys(years).sort().reverse();
    const chips = ys.length > 2 ? `<nav class="years" aria-label="Lata">${ys.map((y) => `<a class="chip" href="#rok-${y}">${y}</a>`).join('')}</nav>` : '';
    return chips + ys.map((y) => `<h2 class="year" id="rok-${y}">${y}</h2><ul class="news">${years[y].map(card).join('')}</ul>`).join('');
  }

  function buttons(links, cls = 'post__links') {
    const l = (links || []).filter((b) => safeUrl(b.url) && has(b.nazwa));
    if (!l.length) return '';
    return `<div class="${cls}">${l.map((b) => `<a class="btn ${b.glowny ? 'btn--cta' : 'btn--ghost'}" href="${esc(b.url)}">${txt(b.nazwa)}${/^https?:/.test(b.url) ? ' <span aria-hidden="true">↗</span>' : ''}</a>`).join('')}</div>`;
  }

  function clubs() {
    const groups = (window.NAV || []).filter((g) => g.items && g.items.length && g.key !== 'mk');
    return `<ol class="gindex">${groups.map((g) => `<li><h3>${txt(g.label)}</h3><ul>${g.items.map((i) => `<li><a href="${esc(i.href)}">${txt({ pl: i.pl, cs: i.cs })}</a></li>`).join('')}</ul></li>`).join('')}</ol>`;
  }

  function section(s) {
    switch (s.typ) {
      case 'tekst': return `<div class="cms-sec cms-sec--tekst">${heading(s.tytul, s.poziom === 3 ? 3 : 2)}${rich(s.html)}</div>`;
      case 'galeria': return `<div class="cms-sec cms-sec--galeria">${heading(s.tytul)}${gallery(s.obrazy)}</div>`;
      case 'przyciski': return `<div class="cms-sec">${heading(s.tytul)}${buttons(s.linki)}</div>`;
      case 'karty': return `<div class="cms-sec cms-sec--karty">${heading(s.tytul)}<ul class="sponsors">${(s.karty || []).map((k) => {
        const inner = `${k.obraz && safeUrl(k.obraz) ? `<span class="sp__logo"><img src="${esc(k.obraz)}" alt="" loading="lazy"></span>` : ''}<span class="sp__name">${txt(k.nazwa)}</span>`;
        return `<li class="sp${has(k.tekst) ? ' sp--grant' : ''}">${safeUrl(k.url) ? `<a class="sp__link" href="${esc(k.url)}">${inner}</a>` : `<div class="sp__link">${inner}</div>`}${has(k.tekst) ? txt(k.tekst, 'p') : ''}</li>`;
      }).join('')}</ul></div>`;
      case 'pliki': return `<div class="cms-sec">${heading(s.tytul, 2, 'h3')}<ul class="filelist">${(s.pliki || []).filter((f) => safeUrl(f.url)).map((f) => `<li><a href="${esc(f.url)}">${txt(f.nazwa)}<span class="meta">${f.info ? esc(f.info) : (/^https?:/.test(f.url) ? '↗' : '')}</span></a></li>`).join('')}</ul></div>`;
      case 'wpisy': return `<div class="cms-sec cms-sec--wpisy">${heading(s.tytul)}${postList(s)}</div>`;
      case 'kontakt': return '<div class="cms-sec"><div class="contact contact--page" id="contact-page"></div></div>';
      case 'kluby': return `<div class="cms-sec">${heading(s.tytul)}${clubs()}</div>`;
      default: return '';
    }
  }
  const sections = (list) => (list || []).map(section).join('\n');

  /* ---------- układ strony ---------- */
  const groupOf = (href) => (window.NAV || []).find((g) => g.items && g.items.some((i) => i.href === href));
  function sidenav(g, current) {
    if (!g) return '';
    return `<nav class="sidenav" aria-label="${esc(g.label.pl)}"><p class="sidenav__h">${txt(g.label)}</p><ul>${g.items.map((i) => {
      const ext = /^https?:/.test(i.href);
      return `<li><a href="${esc(i.href)}"${i.href === current ? ' aria-current="page"' : ''}${ext ? ' class="is-ext"' : ''}>${txt({ pl: i.pl, cs: i.cs })}${ext ? ' <span aria-hidden="true">↗</span>' : ''}</a></li>`;
    }).join('')}</ul></nav>`;
  }
  function band(title, crumbs, img, lead, btns) {
    const media = img && safeUrl(img) ? `<img src="${esc(img)}" alt="">` : '<span class="logostack logostack--one"><img src="assets/img/logo-pzko.png" alt=""></span>';
    return `<section class="band band--media" aria-labelledby="h-page">
      <div class="wrap band__in">
        <div class="band__txt">
          <nav class="crumbs" aria-label="Ścieżka" data-i18n-aria="crumbs"><a href="index.html" data-i18n="home">Strona główna</a> <span aria-hidden="true">/</span> ${crumbs.join(' <span aria-hidden="true">/</span> ')}</nav>
          <h1 id="h-page" class="band__title">${txt(title)}</h1>
          ${lead}
          ${buttons(btns, 'band__btns')}
        </div>
        <div class="band__media" aria-hidden="true">${media}</div>
      </div>
    </section>`;
  }
  const note = () => (missingCs ? `<p class="only-cs note">Tento text je k dispozici pouze v polštině.</p>` : '');
  const notFound = () => `<section class="sec sec--page"><div class="wrap"><h1 class="band__title">${txt({ pl: 'Nie ma takiej strony', cs: 'Stránka nenalezena' })}</h1><p><a class="btn btn--cta" href="index.html">${txt({ pl: 'Strona główna', cs: 'Hlavní stránka' })}</a></p></div></section>`;

  function renderPage(p) {
    missingCs = false;
    const href = pageHref(p);
    const g = groupOf(href);
    const crumbs = [];
    if (g) crumbs.push(`<a href="${esc(g.items.find((i) => !/^https?:/.test(i.href)).href)}">${txt(g.label)}</a>`);
    crumbs.push(`<span aria-current="page">${txt(p.tytul)}</span>`);
    const list = (p.sekcje || []).find((s) => s.typ === 'wpisy' && !+s.ile);
    const lead = has(p.lead) ? txt(p.lead, 'p', ' class="band__lead"')
      : (list ? `<p class="band__lead">${postsOf(list.kategoria || '*').length} ${txt({ pl: 'wpisów', cs: 'příspěvků' })}</p>` : '');
    const body = sections(p.sekcje);
    const wide = (p.sekcje || []).some((s) => s.typ === 'wpisy' || s.typ === 'karty');
    return band(p.tytul, crumbs, p.obraz, lead, p.przyciski) + `
    <section class="sec sec--page">
      <div class="wrap page${g ? '' : ' page--full'}">
        <div class="page__main${wide || !g ? ' page__main--wide' : ''}">${note()}<article class="art">${body}</article></div>
        ${g ? `<aside class="page__side">${sidenav(g, href)}</aside>` : ''}
      </div>
    </section>`;
  }

  function renderPost(w) {
    missingCs = false;
    const cat = (w.kat || [])[0];
    const catPage = cat && (window.STRONY || []).find((s) => s.slug === cat);
    const back = catPage ? { href: pageHref(catPage), t: catPage.tytul } : { href: 'aktualnosci.html', t: { pl: 'Aktualności', cs: 'Aktuality' } };
    const first = (w.sekcje || []).find((s) => s.typ === 'galeria' && s.obrazy && s.obrazy.length);
    const img = w.obraz || (first ? first.obrazy[0].src : '');
    const lead = `<p class="band__lead">${txt({ pl: 'Opublikowano', cs: 'Publikováno' })} ${fmtDate(w.data)}</p>`;
    const crumbs = [`<a href="${esc(back.href)}">${txt(back.t)}</a>`, `<span aria-current="page">${txt({ pl: w.tytul.pl.slice(0, 60), cs: (w.tytul.cs || w.tytul.pl).slice(0, 60) })}</span>`];
    const body = sections(w.sekcje);
    return band(w.tytul, crumbs, img, lead, w.przyciski) + `
    <section class="sec sec--page">
      <div class="wrap page page--single">
        <div class="page__main">${note()}<article class="art">${body}</article>
          <p class="art__nav"><a class="btn btn--ghost" href="${esc(back.href)}">← ${txt({ pl: 'Wróć do listy', cs: 'Zpět na seznam' })}</a></p>
        </div>
      </div>
    </section>
    <div id="post-reg" data-post="${esc(postHref({ s: w.slug, plik: w.plik }))}"></div>`;
  }

  /* ---------- galeria w powiększeniu ---------- */
  function initLightbox() {
    let dlg, items = [], idx = 0, lastFocus = null;
    const lang = () => (document.documentElement.lang === 'cs' ? 'cs' : 'pl');
    const L = { pl: { close: 'Zamknij', prev: 'Poprzednie zdjęcie', next: 'Następne zdjęcie', of: 'z' }, cs: { close: 'Zavřít', prev: 'Předchozí fotografie', next: 'Další fotografie', of: 'z' } };
    const build = () => {
      dlg = document.createElement('dialog');
      dlg.className = 'lb';
      dlg.innerHTML = `<figure class="lb__fig"><img class="lb__img" alt=""><figcaption class="lb__cap"></figcaption></figure>
        <p class="lb__count" aria-live="polite"></p>
        <button type="button" class="lb__btn lb__prev"><span aria-hidden="true">‹</span><span class="sr"></span></button>
        <button type="button" class="lb__btn lb__next"><span aria-hidden="true">›</span><span class="sr"></span></button>
        <button type="button" class="lb__btn lb__close"><span aria-hidden="true">✕</span><span class="sr"></span></button>`;
      document.body.appendChild(dlg);
      dlg.querySelector('.lb__prev').addEventListener('click', () => show(idx - 1));
      dlg.querySelector('.lb__next').addEventListener('click', () => show(idx + 1));
      dlg.querySelector('.lb__close').addEventListener('click', () => dlg.close());
      dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close(); });
      dlg.addEventListener('keydown', (e) => { if (e.key === 'ArrowLeft') show(idx - 1); if (e.key === 'ArrowRight') show(idx + 1); });
      dlg.addEventListener('close', () => { document.documentElement.classList.remove('lb-open'); if (lastFocus) lastFocus.focus(); });
      let x0 = null;
      dlg.addEventListener('touchstart', (e) => { x0 = e.touches[0].clientX; }, { passive: true });
      dlg.addEventListener('touchend', (e) => { if (x0 == null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) show(idx + (dx < 0 ? 1 : -1)); x0 = null; });
    };
    const show = (i) => {
      idx = (i + items.length) % items.length;
      const a = items[idx], img = a.querySelector('img'), t = L[lang()];
      const im = dlg.querySelector('.lb__img');
      im.src = a.getAttribute('href') || img.src; im.alt = (img && img.alt) || '';
      const cap = lang() === 'cs' ? (a.dataset.capCs || a.dataset.capPl) : a.dataset.capPl;
      dlg.querySelector('.lb__cap').textContent = cap || '';
      dlg.querySelector('.lb__count').textContent = items.length > 1 ? `${idx + 1} ${t.of} ${items.length}` : '';
      dlg.querySelector('.lb__prev .sr').textContent = t.prev; dlg.querySelector('.lb__next .sr').textContent = t.next; dlg.querySelector('.lb__close .sr').textContent = t.close;
      dlg.querySelectorAll('.lb__prev, .lb__next').forEach((b) => { b.hidden = items.length < 2; });
      // następne zdjęcie wczytuje się w tle
      const nx = items[(idx + 1) % items.length]; if (nx) { const p = new Image(); p.src = nx.getAttribute('href'); }
    };
    document.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
      let a = e.target.closest('a[data-lb], .art__gallery a, .art__fig a');
      if (!a) {
        // zdjęcie wstawione w tekst (bez linku) też się powiększa
        const img = e.target.closest('.art img');
        if (!img || img.closest('a, .news, .sponsors')) return;
        a = img;
      }
      const href = a.tagName === 'IMG' ? a.src : a.getAttribute('href');
      if (!/\.(jpe?g|png|gif|webp)(\?|$)/i.test(href || '')) return;
      e.preventDefault();
      if (!dlg) build();
      const group = a.closest('[data-lb-group], .art__gallery, .art') || document.body;
      items = [...group.querySelectorAll('a[data-lb], .art__gallery a, .art__fig a')].filter((x) => /\.(jpe?g|png|gif|webp)(\?|$)/i.test(x.getAttribute('href') || ''));
      if (a.tagName === 'IMG') {
        // samotne zdjęcie: owijamy w „wirtualny link”, żeby galeria działała tak samo
        const fake = document.createElement('a'); fake.setAttribute('href', a.src); fake.appendChild(a.cloneNode());
        items = [fake]; a = fake;
      }
      lastFocus = e.target.closest('a, img');
      document.documentElement.classList.add('lb-open');
      dlg.showModal();
      show(Math.max(0, items.indexOf(a)));
    });
    // zdjęcia w tekście dostają kursor „lupy” i obsługę klawiaturą
    document.querySelectorAll('.art img').forEach((img) => {
      if (img.closest('a, .news, .sponsors')) return;
      img.tabIndex = 0; img.classList.add('is-zoom');
      img.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); img.click(); } });
    });
  }

  window.PZKOCMS = { sanitize, sections, renderPage, renderPost, pageHref, postHref, fmtDate };

  const root = document.getElementById('cms');
  if (root) {
    const b = document.body;
    if (b.dataset.strona) root.outerHTML = window.STRONA && window.STRONA.slug ? renderPage(window.STRONA) : notFound();
    else if (b.dataset.wpis) root.outerHTML = window.WPIS && window.WPIS.slug ? renderPost(window.WPIS) : notFound();
  }
  initLightbox();
})();

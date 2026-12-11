(() => {
  'use strict';

  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseIso = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };

  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* brak dostępu */ } },
  };

  const today = new Date(); today.setHours(0, 0, 0, 0);
  const params = new URLSearchParams(location.search);
  const urlLang = params.get('lang');
  const page = document.body.dataset.page || 'start';
  const has = (sel) => !!document.querySelector(sel);

  const state = {
    lang: (urlLang === 'cs' || urlLang === 'pl') ? urlLang : (store.get('pzko-lang') === 'cs' ? 'cs' : 'pl'),
    month: new Date(today.getFullYear(), today.getMonth(), 1),
    focusDate: iso(today),
    rentSel: new Set(),
    seatEvent: window.SEAT_EVENTS.some((e) => e.id === params.get('e') && !e.archive) ? params.get('e') : (window.SEAT_EVENTS.find((e) => e.status === 'open') || window.SEAT_EVENTS[0]).id,
    seatView: 'plan',
    pickTable: null,
    cart: new Map(), // klucz "stół/miejsce" -> { t, s, dinner }
    seatForm: {},
    seatMsg: '',
    seatDone: null,
    signupForm: {},
    heroIdx: 0,
    signupDone: null,
  };

  state.motion = true; // animacje zawsze włączone (decyzja właściciela strony)
  document.documentElement.classList.add('motion');

  const T = () => window.I18N[state.lang];
  const L = (o) => (o && typeof o === 'object' && !Array.isArray(o)) ? (o[state.lang] ?? o.pl) : o;
  const locale = () => (state.lang === 'cs' ? 'cs-CZ' : 'pl-PL');

  const booked = new Set(window.RENTAL.booked);
  const pending = new Set(window.RENTAL.pending);
  const minMonth = new Date(today.getFullYear(), today.getMonth(), 1);
  const maxMonth = new Date(2027, 11, 1);

  /* ---------------- Teksty statyczne ---------------- */
  function applyStatic() {
    const t = T();
    document.documentElement.lang = state.lang;
    $$('[data-pl]').forEach((el) => { el.textContent = state.lang === 'cs' ? el.dataset.cs : el.dataset.pl; });
    const tk = document.body.dataset.titleKey;
    if (!window.__origTitle) window.__origTitle = document.title.split(' – ')[0];
    const own = document.querySelector('h1#h-page [data-pl]');
    document.title = page === 'start' ? t.docTitle : `${t[tk] || (own ? own.textContent : window.__origTitle)} – ${t.docTitle}`;
    $$('[data-i18n]').forEach((el) => { const v = t[el.dataset.i18n]; if (v != null) el.textContent = v; });
    $$('[data-i18n-alt]').forEach((el) => { const v = t[el.dataset.i18nAlt]; if (v) el.alt = v; });
    $$('[data-i18n-aria]').forEach((el) => { const v = t[el.dataset.i18nAria]; if (v) el.setAttribute('aria-label', v); });
    $$('.lang__btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === state.lang)));
  }

  /* ---------------- Nawigacja ---------------- */
  const here = () => {
    const f = location.pathname.split('/').pop() || 'index.html';
    const b = document.body.dataset;
    if (f === 'strona.html' && b.strona) return `strona.html?s=${b.strona}`;
    if (f === 'wpis.html' && b.wpis) return `wpis.html?w=${b.wpis}`;
    return f;
  };
  function renderNav() {
    const list = $('#nav-list');
    list.innerHTML = window.NAV.map((n) => {
      if (!n.items) {
        const cur = n.href.split('#')[0] === here() ? ' aria-current="page"' : '';
        return `<li class="nav__item"><a class="nav__top" href="${esc(n.href)}"${cur}>${esc(L(n.label))}</a></li>`;
      }
      const id = `panel-${n.key}`;
      return `<li class="nav__item">
        <button type="button" class="nav__top" aria-expanded="false" aria-controls="${id}">${esc(L(n.label))} <span class="nav__chev" aria-hidden="true">▾</span></button>
        <div class="nav__panel" id="${id}" hidden>
          <div class="nav__panel-inner">
            <p class="nav__panel-title" aria-hidden="true">${esc(L(n.label))}</p>
            <ul class="nav__sub">${n.items.map((i) => `<li><a href="${esc(i.href)}"${i.cta ? ' class="is-cta"' : ''}${i.href === here() ? ' aria-current="page"' : ''}>${esc(i[state.lang])}</a></li>`).join('')}</ul>
          </div>
        </div>
      </li>`;
    }).join('');
  }

  function closePanels(except) {
    $$('.nav__top[aria-expanded]').forEach((b) => {
      if (b === except) return;
      b.setAttribute('aria-expanded', 'false');
      const p = document.getElementById(b.getAttribute('aria-controls'));
      if (p) p.hidden = true;
    });
  }

  function bindNav() {
    const nav = $('.nav');
    const toggle = $('.nav__toggle');
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', String(open));
      $('#nav-list').classList.toggle('is-open', open);
      toggle.querySelector('[data-i18n]').textContent = open ? T().close : T().menu;
    });
    nav.addEventListener('click', (e) => {
      const b = e.target.closest('button.nav__top');
      if (b) {
        const open = b.getAttribute('aria-expanded') !== 'true';
        closePanels(b);
        b.setAttribute('aria-expanded', String(open));
        document.getElementById(b.getAttribute('aria-controls')).hidden = !open;
        return;
      }
      const a = e.target.closest('a');
      if (a && a.getAttribute('href').includes('#')) {
        closePanels();
        toggle.setAttribute('aria-expanded', 'false');
        $('#nav-list').classList.remove('is-open');
        toggle.querySelector('[data-i18n]').textContent = T().menu;
      }
    });
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const open = $('.nav__top[aria-expanded="true"]');
      if (open) { closePanels(); open.focus(); }
    });
    document.addEventListener('click', (e) => { if (!e.target.closest('.nav')) closePanels(); });
  }

  /* ---------------- Daty ---------------- */
  function fmtEvent(ev) {
    const d = parseIso(ev.date);
    if (state.lang === 'pl') {
      const wd = new Intl.DateTimeFormat('pl-PL', { weekday: 'short' }).format(d);
      const mo = new Intl.DateTimeFormat('pl-PL', { month: 'short' }).format(d);
      return `${wd} ${d.getDate()} ${mo} ${d.getFullYear()}, godz. ${ev.time}`;
    }
    const wd = new Intl.DateTimeFormat('cs-CZ', { weekday: 'short' }).format(d);
    return `${wd} ${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}, ${ev.time}`;
  }
  const dmy = (s) => { const [d, m, y] = s.split('.'); return `${y}-${pad(m)}-${pad(d)}`; };

  /* ---------------- Wydarzenia ---------------- */
  const seatHref = (id) => `miejscowki.html?e=${id}${window.PODGLAD ? '&podglad=1' : ''}`;
  function seatButton(ev, cls = 'btn btn--cta') {
    const t = T();
    const label = ev.seats === 'mc2026' ? t.seatsBtnMC : ev.seats === 'bal2027' ? t.seatsBtnBal : t.reserveSeat;
    return `<a class="${cls}" href="${seatHref(ev.seats)}">${esc(label)} <span class="btn__arrow" aria-hidden="true">→</span></a>`;
  }
  const upcoming = () => {
    const list = window.EVENTS.filter((e) => e.date && parseIso(e.date) >= today).sort((a, b) => a.date.localeCompare(b.date));
    // baner: „przypięte” wydarzenie z panelu admina idzie na początek listy
    const pin = window.BANNER.tryb === 'przypiete' && list.find((e) => e.id === window.BANNER.przypiete);
    return pin ? [pin, ...list.filter((e) => e !== pin)] : list;
  };
  const seatEv = (id) => window.SEAT_EVENTS.find((e) => e.id === id);
  const posterFor = (url) => {
    if (!url) return '';
    const k = Object.keys(window.POSTERS).find((x) => url.includes(x));
    return k ? 'assets/img/plakaty/' + window.POSTERS[k] : '';
  };
  // ozdobny rysunek stołów i miejsc (zamiast zdjęcia przy rezerwacji miejscówek)
  const seatArt = (cls = '') => {
    const pat = ['tftft', 'ffsff', 'tfftf'];
    const row = (p) => `<span class="seatart__row">${[...p].map((c) => `<i class="seatart__s seatart__s--${c}"></i>`).join('')}</span>`;
    const table = (i) => `<span class="seatart__t">${row(pat[i % 3])}<span class="seatart__tab"></span>${row(pat[(i + 1) % 3])}</span>`;
    return `<div class="seatart ${cls}" aria-hidden="true"><span class="seatart__stage"></span><span class="seatart__tables">${[0, 1, 2, 3].map(table).join('')}</span></div>`;
  };
  const monthShort = (d) => new Intl.DateTimeFormat(locale(), { month: 'short' }).format(d).replace('.', '');

  function renderHero() {
    const t = T();
    const list = upcoming();
    if (!list.length) { $('#hero').innerHTML = `<a class="more" href="wydarzenia.html">${esc(t.allEvents)} →</a>`; return; }
    if (state.heroIdx >= list.length) state.heroIdx = 0;
    const ev = list[state.heroIdx];
    const d = parseIso(ev.date);
    const se = ev.seats && seatEv(ev.seats);
    const poster = ev.poster ? (ev.poster.includes('/') ? ev.poster : 'assets/img/plakaty/' + ev.poster) : posterFor(ev.link);
    const note = state.heroIdx === 0 ? L(window.BANNER.dopisek || {}) : '';
    const actions = [eventAction(ev, 'btn btn--cta')];
    if ((ev.signup || se) && ev.link) actions.push(`<a class="btn btn--ghost" href="${esc(ev.link)}">${esc(t.details)}<span class="sr"> – ${esc(L(ev.title))}</span></a>`);
    const others = list.map((e, i) => {
      const dd = parseIso(e.date);
      return `<li><button type="button" class="hn${i === state.heroIdx ? ' is-on' : ''}" data-hero="${i}" aria-pressed="${i === state.heroIdx}">
        <span class="hn__d" aria-hidden="true"><b>${dd.getDate()}</b> ${esc(monthShort(dd))}</span>
        <span class="hn__t">${esc(L(e.title))}<span class="sr">, ${esc(fmtEvent(e))}</span></span>
        ${eventOpen(e) ? `<span class="hn__dot" title="${esc(e.signup ? t.signupOpen : t.statusOpen)}"><span class="sr">${esc(e.signup ? t.signupOpen : t.statusOpen)}</span></span>` : ''}
      </button></li>`;
    }).join('');
    $('#hero').innerHTML = `${window.PODGLAD ? `<p class="preview-note">${esc(t.previewNote)}</p>` : ''}
      <p class="eyebrow">${esc(state.heroIdx === 0 ? t.nextEvent : t.upcomingEvents)}</p>
      <div class="hero-ev" aria-live="polite">
        <p class="datebox" aria-hidden="true"><span class="datebox__d">${d.getDate()}</span><span class="datebox__m">${esc(monthShort(d))}</span></p>
        <div class="hero-ev__txt">
          <h2 class="hero-ev__title">${esc(L(ev.title))}</h2>
          <p class="hero-ev__meta"><time datetime="${ev.date}">${esc(fmtEvent(ev))}</time></p>
          <p class="hero-ev__meta">${esc(L(ev.place))}</p>
          ${eventOpen(ev) ? `<p class="badge badge--open">${esc(ev.signup ? t.signupOpen : t.statusOpen)}</p>` : ''}
          ${note ? `<p class="hero-ev__note">${esc(note)}</p>` : ''}
        </div>
        ${poster ? `<img class="hero-ev__poster" src="${poster}" alt="" width="600" height="848">` : ''}
      </div>
      <div class="hero-ev__actions">${actions.filter(Boolean).join('')}</div>
      ${list.length > 1 ? `<div class="hero-next"><p class="hero-next__h" id="hero-next-h">${esc(t.upcomingEvents)} (${list.length})</p>
        <ul class="hero-next__list" aria-labelledby="hero-next-h">${others}</ul></div>` : ''}
      <a class="more hero-next__all" href="wydarzenia.html">${esc(t.allEvents)} <span aria-hidden="true">→</span></a>`;
  }

  const stepsList = (steps, cls = 'steps') => `<ol class="${cls}">${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>`;
  function nextFreeDays(n) {
    const free = [];
    for (let d = new Date(today); free.length < n && d.getFullYear() < 2028; d.setDate(d.getDate() + 1)) {
      const k = iso(d); if (!booked.has(k) && !pending.has(k)) free.push(new Date(d));
    }
    return free;
  }

  function renderHomeRes() {
    const t = T();
    const open = window.SEAT_EVENTS.filter((e) => e.status === 'open');
    const f = new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'numeric' });
    $('#home-res').innerHTML = `
      <article class="opt opt--rent" aria-labelledby="opt-rent-h">
        <p class="opt__no">${esc(t.option)} 1</p>
        <h3 class="opt__title" id="opt-rent-h">${esc(t.optRent)}</h3>
        <p class="opt__for">${esc(t.optRentFor)}</p>
        <p class="opt__price">${esc(t.pricePerDay)}</p>
        <h4 class="opt__sub">${esc(t.howItWorks)}</h4>
        ${stepsList(t.rentSteps)}
        <p class="opt__sub">${esc(t.nextFree)}:</p>
        <ul class="chips">${nextFreeDays(6).map((d) => `<li><a class="chip" href="wynajem.html?d=${iso(d)}#cal"><time datetime="${iso(d)}">${esc(f.format(d))}</time></a></li>`).join('')}</ul>
        <a class="btn btn--cta opt__cta" href="wynajem.html">${esc(t.checkFree)} <span class="btn__arrow" aria-hidden="true">→</span></a>
      </article>
      <article class="opt opt--seats" aria-labelledby="opt-seats-h">
        <p class="opt__no">${esc(t.option)} 2</p>
        <h3 class="opt__title" id="opt-seats-h">${esc(t.optSeats)}</h3>
        <p class="opt__for">${esc(t.optSeatsFor)}</p>
        ${open.length ? open.map((e) => `<div class="opt__ev"><p class="badge badge--open">${esc(t.statusOpen)}</p><p class="opt__evt">${esc(L(e.title))}</p><p class="opt__meta">${esc(L(e.when))}</p>
          <p class="opt__meta">${esc(t.seatPrice)}: <b>${seatPriceOf(e)},- Kč</b>${dinnerPriceOf(e) ? ` · ${esc(t.dinnerPrice)}: <b>${dinnerPriceOf(e)},- Kč</b>` : ''}</p></div>`).join('') : `<p>${esc(t.noOpenSeats)}</p>`}
        <h4 class="opt__sub">${esc(t.howItWorks)}</h4>
        ${stepsList(t.seatSteps)}
        <a class="btn btn--light opt__cta" href="${open.length ? seatHref(open[0].id) : 'miejscowki.html'}">${esc(t.pickSeats)} <span class="btn__arrow" aria-hidden="true">→</span></a>
      </article>`;
  }

  function renderEventsAll() {
    const t = T();
    const list = upcoming().sort((a, b) => a.date.localeCompare(b.date));
    $('#events-all').innerHTML = list.length ? `<ol class="agenda">${list.map((ev) => {
      const d = parseIso(ev.date);
      const open = eventOpen(ev);
      const poster = ev.poster ? (ev.poster.includes('/') ? ev.poster : 'assets/img/plakaty/' + ev.poster) : posterFor(ev.link);
      const act = [eventAction(ev, open ? 'btn btn--cta' : 'btn btn--ghost'), (ev.signup || ev.seats) && ev.link ? `<a class="more" href="${esc(ev.link)}">${esc(t.details)}<span class="sr"> – ${esc(L(ev.title))}</span></a>` : ''].join('');
      return `<li class="ag${open ? ' ag--hot' : ''}">
        <p class="ag__date" aria-hidden="true"><span class="ag__d">${d.getDate()}</span><span class="ag__m">${esc(monthShort(d))} ${d.getFullYear()}</span></p>
        <div class="ag__body">
          <h2 class="ag__title">${esc(L(ev.title))}</h2>
          <p class="ag__meta"><time datetime="${ev.date}">${esc(fmtEvent(ev))}</time> · ${esc(L(ev.place))}</p>
          ${open ? `<p class="badge badge--open">${esc(ev.signup ? t.signupOpen : t.statusOpen)}</p>` : ''}
        </div>
        ${poster ? `<img class="ag__poster" src="${poster}" alt="" loading="lazy">` : ''}
        <div class="ag__act">${act}</div>
      </li>`;
    }).join('')}</ol>` : `<p>${esc(t.noUpcoming)}</p>`;
  }

  function renderSteps() {
    const t = T();
    if (has('#rent-steps')) $('#rent-steps').innerHTML = `<h2 class="sr">${esc(t.howItWorks)}</h2>${stepsList(t.rentSteps, 'stepper')}`;
    if (has('#seat-steps')) $('#seat-steps').innerHTML = `<h2 class="sr">${esc(t.howItWorks)}</h2>${stepsList(t.seatSteps, 'stepper stepper--dark')}`;
  }

  const ICON = {
    fb: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.5V4.4c-.3 0-1.2-.1-2.2-.1-2.2 0-3.7 1.3-3.7 3.8v2.4H8v3h2.6V21z"/></svg>',
    ig: '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 7.3a4.7 4.7 0 1 0 0 9.4 4.7 4.7 0 0 0 0-9.4zm0 7.7a3 3 0 1 1 0-6 3 3 0 0 1 0 6zm4.9-7.9a1.1 1.1 0 1 1-2.2 0 1.1 1.1 0 0 1 2.2 0zM12 3.6c2.7 0 3 0 4.1.1 2.7.1 4 1.4 4.1 4.1.1 1.1.1 1.4.1 4.1s0 3-.1 4.1c-.1 2.7-1.4 4-4.1 4.1-1.1.1-1.4.1-4.1.1s-3 0-4.1-.1c-2.7-.1-4-1.4-4.1-4.1C3.7 15 3.6 14.7 3.6 12s0-3 .1-4.1C3.8 5.2 5.1 3.8 7.9 3.7 9 3.6 9.3 3.6 12 3.6zM12 2C9.3 2 8.9 2 7.9 2.1 4.2 2.2 2.2 4.2 2.1 7.9 2 8.9 2 9.3 2 12s0 3.1.1 4.1c.1 3.7 2.1 5.7 5.8 5.8 1 .1 1.4.1 4.1.1s3.1 0 4.1-.1c3.7-.1 5.7-2.1 5.8-5.8.1-1 .1-1.4.1-4.1s0-3.1-.1-4.1c-.1-3.7-2.1-5.7-5.8-5.8C15.1 2 14.7 2 12 2z"/></svg>',
  };
  function renderSocial() {
    const t = T(); const c = window.CONFIG;
    const items = [['fb', 'Facebook', t.fbPzko, c.facebookPzko], ['ig', 'Instagram', t.igPzko, c.instagram],
      ['fb', 'Facebook', t.fbKm, c.facebookKlubMlodych], ['ig', 'Instagram', t.igKm, c.instagramKlubMlodych],
      ['fb', 'Facebook', t.fbZes, c.facebookZespolik], ['ig', 'Instagram', t.igZes, c.instagramZespolik]];
    const li = (cls) => items.map(([k, net, name, href]) => `<li><a class="${cls} ${cls}--${k}" href="${esc(href)}"><span class="soc__ic">${ICON[k]}</span><span class="soc__txt"><span class="soc__net">${net}</span> <span class="soc__name">${esc(name)}</span></span></a></li>`).join('');
    if (has('#social-side')) $('#social-side').innerHTML = items.map(([k, net, name, href]) => `<li><a class="side side--${k}" href="${esc(href)}"><span class="soc__ic">${ICON[k]}</span><span class="side__tip">${net} – ${esc(name)}</span></a></li>`).join('');
    if (has('#social-foot')) $('#social-foot').innerHTML = li('soc');
    if (has('#social-big')) $('#social-big').innerHTML = li('socbig');
  }

  /* ---------------- Aktualności – siatka kart ---------------- */
  const posterOf = (p) => posterFor(p.url);

  function renderCards(el, limit, full) {
    const t = T();
    const posts = [...window.POSTS].sort((a, b) => dmy(b.d).localeCompare(dmy(a.d))).slice(0, limit || undefined);
    el.innerHTML = `<ul class="news">${posts.map((p) => {
      const img = posterOf(p) || p.img || '';
      const media = img ? `<img src="${img}" alt="" loading="lazy">`
        : (p.seats ? seatArt() : `<span class="news__ph"><img src="assets/img/logo-pzko.png" alt="" loading="lazy"></span>`);
      const text = (L(p.x) || [])[0];
      const extra = [];
      if (p.seats) extra.push(`<a class="btn btn--cta news__btn" href="${seatHref(p.seats)}">${esc(t.reserveSeat)} <span class="btn__arrow" aria-hidden="true">→</span></a>`);
      if (p.form) extra.push(`<a class="btn btn--ghost news__btn" href="${esc(p.form.href)}">${esc(L(p.form.label))}</a>`);
      const agenda = full && p.agenda ? `<details class="news__more"><summary>${esc(t.agenda)}</summary><ol class="post__agenda">${L(p.agenda).map((a) => `<li>${esc(a)}</li>`).join('')}</ol></details>` : '';
      return `<li class="news__item"${state.lang === 'cs' && p.t.cs === p.t.pl ? ' lang="pl"' : ''}>
        <article class="news__card">
          <div class="news__media${img ? ' news__media--img' : ''}" aria-hidden="true"${img ? ` style="--bg:url('${new URL(img, location.href).href}')"` : ''}>${media}</div>
          <div class="news__body">
            <p class="news__date">${esc(t.posted)} <time datetime="${dmy(p.d)}">${esc(p.d)}</time></p>
            <h3 class="news__title"><a class="news__link" href="${esc(p.url)}">${esc(L(p.t))}</a></h3>
            ${text ? `<p class="news__text">${esc(text)}</p>` : ''}
            ${agenda}
            ${extra.length ? `<div class="news__actions">${extra.join('')}</div>` : ''}
          </div>
        </article>
      </li>`;
    }).join('')}</ul>${full ? `<p class="posts__older"><a class="more" href="aktualnosci.html">${esc(t.olderPosts)} <span aria-hidden="true">→</span></a></p>` : ''}`;
  }
  function renderPosts() { renderCards($('#posts'), 0, true); }
  function renderLatest() { renderCards($('#posts-latest'), 6, false); }

  /* ---------------- 03 Wynajem ---------------- */
  function renderRentText() {
    const t = T(); const r = window.RULES[state.lang];
    $('#rent-warning').innerHTML = `<h3 id="rent-warning-h">${esc(r.warning[0])}</h3>${r.warning.slice(1).map((s) => `<p>${esc(s)}</p>`).join('')}<p><b>${esc(t.required)}</b></p>`;

    $('#rent-rules').innerHTML = `
      <div class="price">
        <h3 class="price__title" id="price-h">${esc(t.priceTitle)}</h3>
        <p>${esc(r.members)}</p>
        <p class="price__label">${esc(r.othersTitle)}</p>
        <p class="price__label">${esc(r.whole)}</p>
        <p class="price__big">${esc(r.price)}</p>
        <p class="price__note">${esc(r.priceNote)}</p>
        <p class="price__old"><s>${esc(r.oldPrice)}</s></p>
      </div>
      <div class="callout">
        <h4 class="price__label">${esc(r.changeTitle)}</h4>
        ${r.change.map((s) => `<p>${esc(s)}</p>`).join('')}
      </div>
      <h3 class="h3">${esc(t.rulesTitle)}</h3>
      <ol class="rules">${r.rules.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>
      ${r.longTerm ? `<p class="callout">${esc(r.longTerm)}</p>` : ''}
      <h4 class="price__label">${esc(r.stornoTitle)}</h4>
      <p>${esc(r.stornoIntro)}</p>
      <table class="storno">
        <caption class="sr">${esc(r.stornoTitle)}</caption>
        <tbody>${r.storno.map(([w, v]) => `<tr><th scope="row">${esc(r.stornoRowPrefix)} ${esc(w)}</th><td>${esc(v)}</td></tr>`).join('')}</tbody>
      </table>
      <p>${esc(r.short)}</p>
      <p class="sig">${esc(r.sign)}</p>
      <div class="contact-mini">
        <p>${esc(r.questions)}</p>
        <p><b>Renata Zydrová</b> – ${esc(t.houseMgr)}</p>
        <p>${esc(t.mobile)}: <a href="tel:+420603786708">(+420) 603 786 708</a></p>
        <p>e-mail: <a href="mailto:wynajem@pzkosuchagorna.cz">wynajem@pzkosuchagorna.cz</a></p>
        <p class="small">${esc(t.hours)}: ${esc(t.hoursV)}</p>
      </div>`;
  }

  function dayStatus(d) {
    const k = iso(d);
    if (d < today) return 'past';
    if (booked.has(k)) return 'booked';
    if (pending.has(k)) return 'pending';
    if (state.rentSel.has(k)) return 'selected';
    return 'free';
  }

  function renderCalendar(focus = false) {
    const t = T();
    const m = state.month;
    $('#cal-month').textContent = new Intl.DateTimeFormat(locale(), { month: 'long', year: 'numeric' }).format(m);
    $('#cal-prev').disabled = m <= minMonth;
    $('#cal-next').disabled = m >= maxMonth;

    const dowFmt = new Intl.DateTimeFormat(locale(), { weekday: 'short' });
    const dowLong = new Intl.DateTimeFormat(locale(), { weekday: 'long' });
    const monday = new Date(2024, 0, 1);
    $('#cal-dow').innerHTML = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday); d.setDate(1 + i);
      return `<th scope="col" abbr="${esc(dowLong.format(d))}">${esc(dowFmt.format(d).replace('.', ''))}</th>`;
    }).join('');

    // pilnuj, by fokus był w bieżącym miesiącu
    const fd = parseIso(state.focusDate);
    if (fd.getMonth() !== m.getMonth() || fd.getFullYear() !== m.getFullYear()) {
      const first = (m.getMonth() === today.getMonth() && m.getFullYear() === today.getFullYear()) ? today : m;
      state.focusDate = iso(first);
    }

    const label = new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    const names = { free: t.stFree, booked: t.stBooked, pending: t.stPending, selected: t.stSelected, past: t.stPast };
    const icons = { booked: '×', pending: '?', selected: '✓', free: '', past: '' };
    const start = (m.getDay() + 6) % 7;
    const days = new Date(m.getFullYear(), m.getMonth() + 1, 0).getDate();
    let html = '<tr>';
    for (let i = 0; i < start; i++) html += '<td role="gridcell"></td>';
    for (let n = 1; n <= days; n++) {
      const d = new Date(m.getFullYear(), m.getMonth(), n);
      const k = iso(d); const st = dayStatus(d);
      const col = (start + n - 1) % 7;
      if (col === 0 && n !== 1) html += '</tr><tr>';
      const disabled = st === 'booked' || st === 'pending' || st === 'past';
      html += `<td role="gridcell"><button type="button" class="day day--${st}${k === iso(today) ? ' day--today' : ''}" data-date="${k}"
        tabindex="${k === state.focusDate ? 0 : -1}" ${disabled ? 'aria-disabled="true"' : `aria-pressed="${st === 'selected'}"`}
        aria-label="${esc(label.format(d))}, ${esc(names[st])}"><span class="day__n" aria-hidden="true">${n}</span>${icons[st] ? `<span class="day__ic" aria-hidden="true">${icons[st]}</span>` : ''}</button></td>`;
    }
    const end = (start + days) % 7;
    if (end) for (let i = end; i < 7; i++) html += '<td role="gridcell"></td>';
    html += '</tr>';
    $('#cal-body').innerHTML = html;

    $('#cal-legend').innerHTML = `<p class="sr">${esc(t.legend)}</p>` + [
      ['free', t.stFree, ''], ['booked', t.stBooked, '×'], ['pending', t.stPending, '?'], ['selected', t.stSelected, '✓'],
    ].map(([k, n, ic]) => `<span class="legend__i"><span class="legend__sw day day--${k}" aria-hidden="true">${ic}</span>${esc(n)}</span>`).join('');

    if (focus) { const b = $(`.day[data-date="${state.focusDate}"]`); if (b) b.focus(); }
  }

  function renderPicked() {
    const t = T();
    const days = [...state.rentSel].sort();
    const f = new Intl.DateTimeFormat(locale(), { weekday: 'short', day: 'numeric', month: 'numeric', year: 'numeric' });
    $('#rent-picked').innerHTML = days.map((k) => `<li>${esc(f.format(parseIso(k)))}<button type="button" data-unpick="${k}" aria-label="${esc(t.removeDay)}: ${esc(f.format(parseIso(k)))}">×</button></li>`).join('');
    $('#rent-picked-empty').hidden = days.length > 0;
  }

  function moveFocus(deltaDays) {
    const d = parseIso(state.focusDate); d.setDate(d.getDate() + deltaDays);
    const mm = new Date(d.getFullYear(), d.getMonth(), 1);
    if (mm < minMonth || mm > maxMonth) return;
    state.focusDate = iso(d);
    if (mm.getTime() !== state.month.getTime()) state.month = mm;
    renderCalendar(true);
  }

  function bindCalendar() {
    $('#cal-prev').addEventListener('click', () => { state.month = new Date(state.month.getFullYear(), state.month.getMonth() - 1, 1); renderCalendar(); });
    $('#cal-next').addEventListener('click', () => { state.month = new Date(state.month.getFullYear(), state.month.getMonth() + 1, 1); renderCalendar(); });
    $('#cal-body').addEventListener('click', (e) => {
      const b = e.target.closest('.day'); if (!b) return;
      state.focusDate = b.dataset.date;
      if (b.getAttribute('aria-disabled') === 'true') { renderCalendar(true); return; }
      const k = b.dataset.date;
      state.rentSel.has(k) ? state.rentSel.delete(k) : state.rentSel.add(k);
      renderCalendar(true); renderPicked();
    });
    $('#cal-body').addEventListener('keydown', (e) => {
      const map = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      if (map[e.key]) { e.preventDefault(); moveFocus(map[e.key]); return; }
      const d = parseIso(state.focusDate);
      if (e.key === 'Home') { e.preventDefault(); moveFocus(-((d.getDay() + 6) % 7)); }
      if (e.key === 'End') { e.preventDefault(); moveFocus(6 - ((d.getDay() + 6) % 7)); }
      if (e.key === 'PageUp' || e.key === 'PageDown') {
        e.preventDefault();
        const n = new Date(d.getFullYear(), d.getMonth() + (e.key === 'PageUp' ? -1 : 1), 1);
        if (n < minMonth || n > maxMonth) return;
        state.month = n; state.focusDate = iso(new Date(n.getFullYear(), n.getMonth(), Math.min(d.getDate(), 28)));
        renderCalendar(true);
      }
    });
    $('#rent-picked').addEventListener('click', (e) => {
      const b = e.target.closest('[data-unpick]'); if (!b) return;
      state.rentSel.delete(b.dataset.unpick); renderPicked(); renderCalendar();
      const first = $('#rent-picked button'); (first || $('#r-surname')).focus();
    });
  }

  /* ---------------- Walidacja i wysyłka ---------------- */
  function setFieldError(input, msg) {
    const wrap = input.closest('.field, .check');
    let err = wrap.querySelector('.field__err');
    if (msg) {
      if (!err) { err = document.createElement('p'); err.className = 'field__err'; err.id = input.id + '-err'; wrap.appendChild(err); }
      err.textContent = msg;
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', [input.dataset.desc, err.id].filter(Boolean).join(' '));
    } else {
      if (err) err.remove();
      input.removeAttribute('aria-invalid');
      if (input.dataset.desc) input.setAttribute('aria-describedby', input.dataset.desc); else input.removeAttribute('aria-describedby');
    }
  }

  function showErrors(box, errors) {
    const t = T();
    if (!errors.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.innerHTML = `<h4>${esc(t.errSummary)}</h4><ul>${errors.map((e) => `<li><a href="#${e.id}">${esc(e.msg)}</a></li>`).join('')}</ul>`;
    box.hidden = false; box.focus();
  }

  function labelText(input) {
    const l = document.querySelector(`label[for="${input.id}"]`);
    return l ? l.textContent.replace('*', '').trim() : input.name;
  }

  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);

  async function deliver(endpoint, to, subject, body, payload) {
    if (endpoint) {
      const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });
      if (!res.ok) throw new Error(String(res.status));
      return { sent: true };
    }
    const href = `mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    return { sent: false, href };
  }

  function bindRentForm() {
    const form = $('#rent-form');
    $('#r-venue').dataset.desc = 'r-venue-note';
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const t = T();
      if (form.website.value) return; // pułapka na boty
      const errors = [];
      if (!state.rentSel.size) errors.push({ id: 'cal-body', msg: t.errDays });
      ['r-surname', 'r-email', 'r-phone'].forEach((id) => {
        const el = $('#' + id); const v = el.value.trim(); let msg = '';
        if (!v) msg = `${t.errReq}: ${labelText(el)}`;
        else if (id === 'r-email' && !emailOk(v)) msg = t.errEmail;
        setFieldError(el, msg); if (msg) errors.push({ id, msg });
      });
      const c = $('#r-consent');
      setFieldError(c, c.checked ? '' : t.errConsent); if (!c.checked) errors.push({ id: 'r-consent', msg: t.errConsent });
      const box = $('#rent-errors');
      showErrors(box, errors);
      if (errors.length) {
        if (errors[0].id === 'cal-body') { const b = $('.day[tabindex="0"]'); if (b) b.setAttribute('aria-describedby', 'rent-errors'); }
        return;
      }
      const f = new Intl.DateTimeFormat(locale(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
      const days = [...state.rentSel].sort();
      const lines = [
        `${t.picked}: ${days.map((k) => f.format(parseIso(k))).join('; ')}`,
        `${t.fVenue}: ${t.venueWhole}`,
        `${t.fSurname}: ${form.surname.value.trim()}`,
        `${t.fName}: ${form.name.value.trim()}`,
        `${t.fEmail}: ${form.email.value.trim()}`,
        `${t.fPhone}: ${form.phone.value.trim()}`,
        form.clean.checked ? `☑ ${t.fClean}` : '',
        form.before.checked ? `☑ ${t.fDayBefore}` : '',
        `${t.fInfo}: ${form.info.value.trim()}`,
        '', window.RULES[state.lang].warning.join(' '),
      ].filter((l, i) => l !== '' || i === 9);
      const body = lines.join('\n');
      const done = $('#rent-done');
      try {
        const r = await deliver(window.CONFIG.rentalEndpoint, window.CONFIG.rentalEmail, `${t.formTitle} – ${t.venueWhole} – ${days.join(', ')}`, body,
          { days, surname: form.surname.value, name: form.name.value, email: form.email.value, phone: form.phone.value, clean: form.clean.checked, dayBefore: form.before.checked, info: form.info.value, lang: state.lang });
        done.innerHTML = r.sent
          ? `<h4>${esc(t.okRentTitle)}</h4><p>${esc(t.okSent)}</p>`
          : `<h4>${esc(t.okRentTitle)}</h4><p>${esc(t.okRent)}</p><pre>${esc(body)}</pre><p><a class="btn btn--cta" href="${esc(r.href)}">${esc(t.openMail)}</a></p>`;
        done.hidden = false; done.focus();
        if (!r.sent) location.href = r.href;
      } catch (err) {
        showErrors(box, [{ id: 'r-email', msg: t.okRent }]);
      }
    });
  }

  /* ---------------- 04 Miejscówki ---------------- */
  // plan sali: istniejący (window.HALL_…) albo szablon z projektanta (dane/sale.js)
  function getHall(ev) {
    if (!ev) return { cols: 23, rows: 10, marks: [], seats: [] };
    if (String(ev.hall).startsWith('szablon:')) {
      const id = ev.hall.slice(8);
      const tpl = ((window.SALE && window.SALE.szablony) || []).find((x) => x.id === id);
      return tpl || { cols: 23, rows: 10, marks: [], seats: [] };
    }
    return window[ev.hall] || { cols: 23, rows: 10, marks: [], seats: [] };
  }
  const curEv = () => seatEv(state.seatEvent) || {};
  const seatPriceOf = (ev = curEv()) => (ev.prices && ev.prices.seat != null ? ev.prices.seat : window.CONFIG.seatPrice);
  const dinnerPriceOf = (ev = curEv()) => (ev.prices ? (ev.prices.dinner || 0) : window.CONFIG.dinnerPrice);
  const seatsEmailOf = (ev = curEv()) => ev.email || window.CONFIG.seatsEmail;
  const seatKind = (c) => (c === 'a' ? 'free' : c === 's' ? 'staff' : c === 'n' ? 'na' : 'taken');
  const dinnerOpen = (ev = curEv()) => dinnerPriceOf(ev) > 0 && today <= parseIso((ev.prices && ev.prices.dinnerUntil) || (ev.prices ? '2999-12-31' : window.CONFIG.dinnerDeadline));
  const money = (n) => new Intl.NumberFormat(locale(), { style: 'currency', currency: 'CZK', minimumFractionDigits: 2 }).format(n);

  function cartTable() { const first = state.cart.values().next().value; return first ? first.t : null; }

  function seatBtn(s, t) {
    const [, , tb, sn, code] = s;
    const key = `${tb}/${sn}`;
    const sel = state.cart.has(key);
    const kind = sel ? 'sel' : seatKind(code);
    const names = { free: t.seatFree, taken: t.seatTaken, staff: t.seatStaff, na: t.seatNA, sel: t.seatSel };
    const ct = cartTable();
    const dim = ct !== null && ct !== tb && kind === 'free';
    const dis = kind === 'taken' || kind === 'staff' || kind === 'na';
    return `<button type="button" class="st st--${kind}${dim ? ' st--dim' : ''}" data-seat="${key}"
      ${dis ? 'aria-disabled="true"' : `aria-pressed="${sel}"`}
      aria-label="${esc(t.table)} ${tb}, ${esc(t.seat)} ${sn} – ${esc(names[kind])}">${tb}/${sn}${kind === 'sel' ? '<small aria-hidden="true">✓</small>' : (kind === 'taken' ? '<small aria-hidden="true">×</small>' : (kind === 'staff' ? '<small aria-hidden="true">S</small>' : ''))}</button>`;
  }

  function renderHall(t) {
    const H = getHall(seatEv(state.seatEvent));
    const markName = { 'Scena': ['stage', t.sStage], 'Ściana': ['wall', t.sWall], 'Bar na sali': ['bar', t.sBar], 'Balkon': ['balcony', t.sBalcony], '': ['blank', ''] };
    if (state.seatView === 'list') {
      const byT = new Map();
      H.seats.forEach((s) => { if (!byT.has(s[2])) byT.set(s[2], []); byT.get(s[2]).push(s); });
      return `<ul class="tables">${[...byT.entries()].map(([tb, list]) => {
        const free = list.filter((s) => s[4] === 'a').length;
        return `<li><h4>${esc(t.tableNr)} ${tb} <span>– ${free} ${esc(t.freeOf)} / ${list.length}</span></h4>
          <ul class="tables__seats">${list.map((s) => `<li>${seatBtn(s, t)}</li>`).join('')}</ul></li>`;
      }).join('')}</ul>`;
    }
    const marks = H.marks.map(([x, y, w, h, n]) => {
      const [cls, label] = markName[n] || ['blank', n];
      return `<div class="mark mark--${cls}" style="grid-column:${x}/span ${w};grid-row:${y}/span ${h}" ${label ? '' : 'aria-hidden="true"'}><span>${esc(label)}</span></div>`;
    }).join('');
    const seats = H.seats.map((s) => `<div style="grid-column:${s[0]};grid-row:${s[1]}">${seatBtn(s, t)}</div>`).join('');
    const stats = tableStats(H);
    const boxes = stats.map((b) => `<button type="button" class="tbox${b.free ? '' : ' tbox--full'}${state.pickTable === b.t ? ' is-picked' : ''}" data-pick-table="${b.t}" style="grid-column:${b.x1}/${b.x2 + 1};grid-row:${b.y1}/${b.y2 + 1}">
        <span class="tbox__b"><span class="tbox__w">${esc(t.table)} </span>${b.t}<span class="tbox__n"> · ${b.free ? `${b.free} ${esc(t.freeN)}` : esc(t.tableFull)}</span></span></button>`).join('');
    let pick = '';
    if (state.pickTable) {
      const b = stats.find((x) => x.t === state.pickTable);
      const list = H.seats.filter((s) => s[2] === state.pickTable).sort((a, c) => a[3] - c[3]);
      pick = `<div class="pick" id="pick" tabindex="-1" aria-labelledby="pick-h">
        <div class="pick__head"><h4 id="pick-h">${esc(t.tableNr)} ${state.pickTable} <span>– ${b.free} ${esc(t.freeOf)} / ${b.all}</span></h4>
          <button type="button" class="iconbtn" data-pick-close aria-label="${esc(t.close)}">×</button></div>
        <ul class="pick__seats">${list.map((s) => `<li>${seatBtn(s, t)}</li>`).join('')}</ul>
      </div>`;
    }
    return `<p class="small" id="plan-help">${esc(t.planHelpFit)}</p>
      <div class="hall-scroll" role="region" aria-label="${esc(t.viewPlan)}" aria-describedby="plan-help">
        <div class="hall" style="--cols:${H.cols}">${marks}${boxes}${seats}</div>
      </div>${pick}`;
  }

  function tableStats(H) {
    const m = new Map();
    H.seats.forEach(([x, y, tb, , code]) => {
      const b = m.get(tb) || { t: tb, x1: x, x2: x, y1: y, y2: y, free: 0, all: 0 };
      b.x1 = Math.min(b.x1, x); b.x2 = Math.max(b.x2, x); b.y1 = Math.min(b.y1, y); b.y2 = Math.max(b.y2, y);
      b.all += 1;
      if (code === 'a') b.free += 1;
      m.set(tb, b);
    });
    return [...m.values()].sort((a, b) => a.t - b.t);
  }

  function renderFree(t) {
    const H = getHall(seatEv(state.seatEvent));
    const stats = tableStats(H);
    const free = stats.reduce((a, b) => a + b.free, 0);
    const all = stats.reduce((a, b) => a + b.all, 0);
    return `<div class="freebox">
      <p class="freebox__n"><span class="freebox__big">${free}</span> <span>${esc(t.freeSeats)} ${esc(t.ofSeats)} ${all}</span></p>
      <p class="freebox__label">${esc(t.tablesWithFree)}:</p>
      <ul class="chips chips--tables">${stats.filter((b) => b.free).map((b) => `<li><button type="button" class="chip chip--free" data-jump-table="${b.t}">${esc(t.table)} ${b.t} <b>${b.free}</b><span class="sr"> ${esc(t.freeN)}</span></button></li>`).join('')}</ul>
    </div>`;
  }

  function renderCart(t) {
    const rows = [...state.cart.entries()].sort((a, b) => a[1].s - b[1].s);
    const open = dinnerOpen();
    let total = 0;
    const body = rows.map(([key, it], i) => {
      const price = seatPriceOf() + (it.dinner ? dinnerPriceOf() : 0);
      total += price;
      return `<tr><td>${i + 1}</td><td>${esc(t.tableNr)} ${it.t}, ${esc(t.seat)} ${it.s}</td>
        <td><label class="sr" for="din-${key.replace('/', '-')}">${esc(t.cDinner)} – ${esc(t.table)} ${it.t}, ${esc(t.seat)} ${it.s}</label>
          <select id="din-${key.replace('/', '-')}" data-dinner="${key}" ${open ? '' : 'disabled'}${dinnerPriceOf() ? '' : ' hidden'}>
            <option value="0"${it.dinner ? '' : ' selected'}>${esc(t.noDinner)}</option>
            <option value="1"${it.dinner ? ' selected' : ''}>${esc(t.withDinner)} (+${money(dinnerPriceOf())})</option>
          </select></td>
        <td>${money(price)}</td>
        <td><button type="button" class="iconbtn" data-uncart="${key}" aria-label="${esc(t.remove)}: ${esc(t.table)} ${it.t}, ${esc(t.seat)} ${it.s}">×</button></td></tr>`;
    }).join('');
    return `<div class="cart" aria-labelledby="cart-h">
      <h3 class="h3" id="cart-h">${esc(t.cart)}</h3>
      <p class="cart__msg" id="cart-msg" role="alert">${esc(state.seatMsg)}</p>
      <p class="sr" aria-live="polite" id="cart-count">${esc(t.seatsSelected)}: ${rows.length}</p>
      ${rows.length ? `<table class="cart__t"><thead><tr><th scope="col">#</th><th scope="col">${esc(t.cName)}</th><th scope="col">${esc(t.cDinner)}</th><th scope="col">${esc(t.cPrice)}</th><th scope="col"><span class="sr">${esc(t.remove)}</span></th></tr></thead>
        <tbody>${body}</tbody><tfoot><tr><td colspan="3">${esc(t.cTotal)}</td><td colspan="2">${money(total)}</td></tr></tfoot></table>`
        : `<p>${esc(t.cartEmpty)}</p>`}
      ${seatForm(t)}
    </div>`;
  }

  function seatForm(t) {
    const v = state.seatForm;
    if (state.seatDone) return state.seatDone;
    return `<form id="seat-form" class="seatform" novalidate>
      <p class="small">${esc(T().required.replace('obowiązkowe', 'wymagane'))}</p>
      <div class="errsum" id="seat-errors" tabindex="-1" hidden></div>
      <div class="form__row">
        <div class="field"><label for="s-surname">${esc(t.fSurname)} *</label><input id="s-surname" name="surname" autocomplete="family-name" value="${esc(v.surname)}" required></div>
        <div class="field"><label for="s-name">${esc(t.fName)}</label><input id="s-name" name="name" autocomplete="given-name" value="${esc(v.name)}"></div>
      </div>
      <div class="form__row">
        <div class="field"><label for="s-email">${esc(t.fEmail)} *</label><input id="s-email" name="email" type="email" autocomplete="email" value="${esc(v.email)}" required></div>
        <div class="field"><label for="s-phone">${esc(t.fPhone)}</label><input id="s-phone" name="phone" type="tel" autocomplete="tel" placeholder="00420123456789" value="${esc(v.phone)}"></div>
      </div>
      <div class="field"><label for="s-notes">${esc(t.sNotes)}</label><textarea id="s-notes" name="notes" rows="3">${esc(v.notes)}</textarea></div>
      <p class="small">${esc(t.sConfirm)}</p>
      <p class="small">${esc(t.sConsent)}</p>
      <div class="form__actions"><button type="submit" class="btn btn--cta">${esc(t.book)}</button></div>
    </form>`;
  }

  function renderSeats() {
    const t = T();
    const evs = window.SEAT_EVENTS;
    const badge = (st) => `<span class="badge badge--${st}">${esc(st === 'open' ? t.statusOpen : st === 'ended' ? t.statusEnded : t.statusNotyet)}</span>`;
    const regs = regList();
    const reg = regs.find((r) => r.id === state.seatEvent) || regs[0];
    const current = reg && reg.kind === 'seats' ? reg.seat : null;
    const sbadge = (r) => (r.kind === 'seats' ? badge(r.status) : `<span class="badge badge--${r.status}">${esc(r.status === 'open' ? t.signupOpen : t.signupEnded)}</span>`);

    const tabs = state.singleReg ? '' : `<ul class="seats__events">${regs.map((r) => `<li class="sev">
      <button type="button" aria-pressed="${r.id === (reg && reg.id)}" data-pick-event="${esc(r.id)}" aria-controls="seats-body">
        <span class="sev__k">${esc(kindLabel(r.kind))}</span>
        <span class="sev__t">${esc(L(r.title))}</span><span class="sev__w">${esc(L(r.when))}</span><span class="sev__s">${sbadge(r)}</span>
      </button></li>`).join('')}</ul>`;

    let body = '';
    if (reg && reg.kind !== 'seats') {
      body = renderSignup(reg);
    } else if (current && current.status === 'open') {
      const legend = [['free', t.seatFree, ''], ['taken', t.seatTaken, '×'], ['staff', t.seatStaff, 'S'], ['sel', t.seatSel, '✓']]
        .map(([k, n, ic]) => `<span class="legend__i"><span class="legend__sw st st--${k}" aria-hidden="true">${ic}</span>${esc(n)}</span>`).join('');
      body = `<div class="seats__body" id="seats-body">
        <div class="seats__info">
          <h3 class="h3">${esc(L(current.title))}</h3>
          <p>${esc(L(current.when))}</p>
          <dl class="facts">
            <div><dt>${esc(t.seatPrice)}</dt><dd>${seatPriceOf(current)},- Kč</dd></div>
            ${dinnerPriceOf(current) ? `<div><dt>${esc(t.dinnerPrice)}</dt><dd>${dinnerPriceOf(current)},- Kč</dd></div>` : ''}
          </dl>
          ${t.mcRules.map((s) => `<p>${esc(s)}</p>`).join('')}
          ${current.prices ? `${L(current.opis || {}) ? `<p>${esc(L(current.opis))}</p>` : ''}${current.prices.dinnerUntil && dinnerPriceOf(current) ? `<p><b>${esc(t.dinnerUntilGen)} ${esc(current.prices.dinnerUntil.split('-').reverse().join('.'))}</b></p>` : ''}`
            : `<p>${esc(t.dinnerChef)}</p><p><b>${esc(t.dinnerUntil)}</b></p>`}
          <h4 class="price__label">${esc(t.payTitle)}</h4>
          <p>${esc(current.prices ? t.payGeneric : t.pay)}</p>
          <dl class="facts">
            <div><dt>${esc(t.payAcc)}</dt><dd>7217584002/5500</dd></div>
          </dl>
          <p><b>${esc(t.payVS)}:</b> ${esc(t.payVSv)}</p>
          <p>${esc(t.payHelp)} <a href="mailto:${esc(seatsEmailOf(current))}">${esc(seatsEmailOf(current))}</a>.</p>
          <p><b>${esc(t.organizer)}:</b> ${esc(t.organizerV)}</p>
          <p class="small">${esc(t.compatSeatsNote)}</p>
        </div>
        <div class="seats__plan">
          <div class="tabs" role="group" aria-label="${esc(t.viewPlan)} / ${esc(t.viewList)}">
            <button type="button" data-view="plan" aria-pressed="${state.seatView === 'plan'}">${esc(t.viewPlan)}</button>
            <button type="button" data-view="list" aria-pressed="${state.seatView === 'list'}">${esc(t.viewList)}</button>
          </div>
          <div class="legend">${legend}</div>
          <div id="free-wrap">${renderFree(t)}</div>
          <div id="hall-wrap">${renderHall(t)}</div>
          <div id="cart-wrap">${renderCart(t)}</div>
        </div>
      </div>`;
    } else if (current && current.status === 'notyet') {
      body = `<div class="seats__status panel" id="seats-body"><h3 class="h3">${esc(L(current.title))}</h3><p>${esc(L(current.when))}</p><p>${badge('notyet')}</p><p>${esc(t.notyetText)}</p></div>`;
    }

    const archive = `<div class="archive"><h3 class="h3">${esc(t.archive)}</h3><ul class="archive__list">${evs.filter((e) => e.archive).map((e) => `<li>
      ${badge('ended')}<h4>${esc(L(e.title))}</h4>
      ${L(e.text).map((s) => `<p>${esc(s)}</p>`).join('')}
      <p class="small">${esc(t.posted)} ${esc(e.posted)} · <a href="${esc(e.old)}">${esc(t.readMore)}<span class="sr"> – ${esc(L(e.title))}</span></a></p>
    </li>`).join('')}</ul></div>`;

    $('#seats').innerHTML = state.singleReg
      ? `<h2 class="sec__title">${esc(reg && reg.kind === 'seats' ? t.optSeats : t.regTitle)}</h2>` + body
      : tabs + body + archive;
    requestAnimationFrame(fitHall);
  }

  function refreshSeatParts(focusKey) {
    const t = T();
    const hall = $('#hall-wrap'); const cart = $('#cart-wrap');
    if (!hall) return;
    const sc = hall.querySelector('.hall-scroll');
    const pos = sc ? [sc.scrollLeft, sc.scrollTop] : null;
    hall.innerHTML = renderHall(t);
    cart.innerHTML = renderCart(t);
    const sc2 = hall.querySelector('.hall-scroll');
    if (sc2 && pos) { sc2.scrollLeft = pos[0]; sc2.scrollTop = pos[1]; }
    fitHall();
    if (focusKey) {
      const b = hall.querySelector(`.pick [data-seat="${focusKey}"]`) || hall.querySelector(`.hall:not(.hall--small) [data-seat="${focusKey}"]`);
      if (b) b.focus({ preventScroll: true });
    }
  }

  // plan sali zawsze mieści się w szerokości ekranu
  function fitHall() {
    const sc = document.querySelector('#hall-wrap .hall-scroll'); const hall = sc && sc.querySelector('.hall');
    if (!hall) return;
    const cols = +getComputedStyle(hall).getPropertyValue('--cols') || 23;
    const w = sc.clientWidth - 16;
    const gap = w < 700 ? 2 : 4;
    const cell = Math.max(10, Math.min(48, Math.floor((w - (cols - 1) * gap) / cols)));
    const small = cell < 34;
    hall.style.setProperty('--cell', cell + 'px');
    hall.style.setProperty('--rowh', (small ? Math.round(cell * 1.7) : cell) + 'px'); // wyższe rzędy = większe stoły do klikania
    hall.style.setProperty('--gap', gap + 'px');
    hall.classList.toggle('hall--small', small);
    hall.querySelectorAll('.st').forEach((b) => { if (small) b.setAttribute('tabindex', '-1'); else b.removeAttribute('tabindex'); });
  }
  if ('ResizeObserver' in window) new ResizeObserver(() => fitHall()).observe(document.documentElement);

  function findSeat(key) {
    const H = getHall(seatEv(state.seatEvent));
    const [tb, sn] = key.split('/').map(Number);
    return H.seats.find((s) => s[2] === tb && s[3] === sn);
  }

  function bindSeats() {
    const root = $('#seats');
    root.addEventListener('click', (e) => {
      const t = T();
      const ev = e.target.closest('[data-pick-event]');
      if (ev) { state.seatEvent = ev.dataset.pickEvent; state.seatMsg = ''; state.signupDone = null; renderSeats(); $(`[data-pick-event="${CSS.escape(state.seatEvent)}"]`).focus(); return; }
      let jt = e.target.closest('[data-jump-table], [data-pick-table]');
      // kliknięcie w puste miejsce planu → najbliższy stół
      if (!jt && e.target.closest('.hall')) {
        let best = null, bd = Infinity;
        document.querySelectorAll('#hall-wrap .tbox').forEach((b) => {
          const r = b.getBoundingClientRect();
          const dx = Math.max(r.left - e.clientX, 0, e.clientX - r.right), dy = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
          const d = Math.hypot(dx, dy);
          if (d < bd) { bd = d; best = b; }
        });
        if (best && bd < 60) jt = best;
      }
      if (jt) {
        state.pickTable = +(jt.dataset.jumpTable || jt.dataset.pickTable);
        refreshSeatParts();
        const p = $('#pick');
        if (p) { p.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); p.focus({ preventScroll: true }); }
        return;
      }
      if (e.target.closest('[data-pick-close]')) {
        const tb = state.pickTable; state.pickTable = null; refreshSeatParts();
        const b = $(`[data-pick-table="${tb}"]`); if (b) b.focus();
        return;
      }
      const v = e.target.closest('[data-view]');
      if (v) { state.seatView = v.dataset.view; renderSeats(); $(`[data-view="${state.seatView}"]`).focus(); return; }
      const sb = e.target.closest('[data-seat]');
      if (sb) {
        const key = sb.dataset.seat; const s = findSeat(key);
        state.seatDone = null;
        if (state.cart.has(key)) { state.cart.delete(key); state.seatMsg = ''; }
        else if (s[4] !== 'a') { state.seatMsg = t.errNotFree; }
        else if (cartTable() !== null && cartTable() !== s[2]) { state.seatMsg = t.errOneTable; }
        else { state.cart.set(key, { t: s[2], s: s[3], dinner: false }); state.seatMsg = ''; }
        refreshSeatParts(key); return;
      }
      const un = e.target.closest('[data-uncart]');
      if (un) { state.cart.delete(un.dataset.uncart); state.seatMsg = ''; refreshSeatParts(); const f = $('[data-uncart]') || $('#s-surname'); if (f) f.focus(); }
    });
    root.addEventListener('change', (e) => {
      const d = e.target.closest('[data-dinner]');
      if (d) { state.cart.get(d.dataset.dinner).dinner = d.value === '1'; const id = d.id; refreshSeatParts(); $('#' + id).focus(); }
    });
    root.addEventListener('input', (e) => {
      if (e.target.form && e.target.form.id === 'seat-form') state.seatForm[e.target.name] = e.target.value;
      if (e.target.form && e.target.form.id === 'signup-form') state.signupForm[e.target.name] = e.target.value;
    });
    root.addEventListener('submit', async (e) => {
      if (e.target.id === 'signup-form') { e.preventDefault(); submitSignup(e.target); return; }
      if (e.target.id !== 'seat-form') return;
      e.preventDefault();
      const t = T(); const form = e.target;
      const errors = [];
      if (!state.cart.size) { state.seatMsg = t.errEmptyCart; errors.push({ id: 'cart-h', msg: t.errEmptyCart }); }
      const sur = form.surname; const em = form.email;
      const e1 = sur.value.trim() ? '' : `${t.errReq}: ${t.fSurname}`;
      const e2 = !em.value.trim() ? `${t.errReq}: ${t.fEmail}` : (emailOk(em.value.trim()) ? '' : t.errEmail);
      setFieldError(sur, e1); setFieldError(em, e2);
      if (e1) errors.push({ id: 's-surname', msg: e1 });
      if (e2) errors.push({ id: 's-email', msg: e2 });
      showErrors($('#seat-errors'), errors);
      if (errors.length) return;
      const ev = window.SEAT_EVENTS.find((x) => x.id === state.seatEvent);
      const items = [...state.cart.values()].sort((a, b) => a.s - b.s);
      const total = items.reduce((a, i) => a + seatPriceOf(ev) + (i.dinner ? dinnerPriceOf(ev) : 0), 0);
      const body = [
        `${L(ev.title)} – ${L(ev.when)}`, '',
        ...items.map((i, n) => `${n + 1}. ${t.tableNr} ${i.t}, ${t.seat} ${i.s} – ${i.dinner ? t.withDinner : t.noDinner} – ${money(seatPriceOf(ev) + (i.dinner ? dinnerPriceOf(ev) : 0))}`),
        `${t.cTotal}: ${money(total)}`, '',
        `${t.fSurname}: ${form.surname.value.trim()}`, `${t.fName}: ${form.name.value.trim()}`,
        `${t.fEmail}: ${form.email.value.trim()}`, `${t.fPhone}: ${form.phone.value.trim()}`, `${t.sNotes}: ${form.notes.value.trim()}`,
      ].join('\n');
      try {
        const r = await deliver(window.CONFIG.seatsEndpoint, seatsEmailOf(ev), `${L(ev.title)} – ${t.tableNr} ${items[0].t}`, body,
          { event: ev.id, seats: items, surname: form.surname.value, name: form.name.value, email: form.email.value, phone: form.phone.value, notes: form.notes.value, lang: state.lang });
        state.seatDone = `<div class="done" id="seat-done" tabindex="-1"><h4>${esc(t.okSeatsTitle)}</h4><p>${esc(r.sent ? t.sConfirm : t.okSeats)}</p><pre>${esc(body)}</pre>${r.sent ? '' : `<p><a class="btn btn--cta" href="${esc(r.href)}">${esc(t.openMail)}</a></p>`}<p>${esc(ev.prices ? t.payGeneric : t.pay)}</p></div>`;
        refreshSeatParts(); $('#seat-done').focus();
        if (!r.sent) location.href = r.href;
      } catch (err) {
        showErrors($('#seat-errors'), [{ id: 's-surname', msg: t.compatSeats }]);
      }
    });
  }

  /* ---------------- Zapisy: miejscówki + zgłoszenia ---------------- */
  const regHref = (id) => `miejscowki.html?e=${encodeURIComponent(id)}${window.PODGLAD ? '&podglad=1' : ''}`;
  const signupEnded = (ev) => !!(ev.signup && ev.signup.termin && parseIso(ev.signup.termin) < today);
  function regList() {
    const seats = window.SEAT_EVENTS.filter((e) => !e.archive).map((e) => ({ id: e.id, kind: 'seats', title: e.title, when: e.when, status: e.status, seat: e }));
    const forms = upcoming().filter((e) => e.signup && ['osoby', 'druzyny', 'link'].includes(e.signup.typ)).map((e) => ({
      id: 'f:' + e.id, kind: e.signup.typ, title: e.title, ev: e,
      when: { pl: `${fmtEvent(e)}, ${L(e.place)}`, cs: `${fmtEvent(e)}, ${L(e.place)}` },
      status: signupEnded(e) ? 'ended' : 'open',
    }));
    return [...forms, ...seats].sort((a, b) => (a.status === 'open' ? 0 : 1) - (b.status === 'open' ? 0 : 1));
  }
  const kindLabel = (k) => { const t = T(); return { seats: t.typeSeats, osoby: t.typePeople, druzyny: t.typeTeams, link: t.typeLink }[k]; };
  const signupBtnLabel = (k) => { const t = T(); return k === 'druzyny' ? t.signUpTeam : k === 'link' ? t.extForm : t.signUp; };

  // przycisk akcji przy imprezie (baner, kalendarium)
  function eventAction(ev, cls) {
    const t = T();
    if (ev.signup && !signupEnded(ev)) {
      const href = ev.signup.typ === 'link' && ev.signup.link ? ev.signup.link : regHref('f:' + ev.id);
      return `<a class="${cls}" href="${esc(href)}">${esc(signupBtnLabel(ev.signup.typ))}<span class="sr"> – ${esc(L(ev.title))}</span> <span class="btn__arrow" aria-hidden="true">→</span></a>`;
    }
    const se = ev.seats && seatEv(ev.seats);
    if (se && se.status === 'open') return seatButton(ev, cls);
    if (se) return `<a class="btn btn--ghost" href="${regHref(ev.seats)}">${esc(t.seatsCta)}<span class="sr"> – ${esc(L(ev.title))}</span></a>`;
    if (ev.link) return `<a class="${cls}" href="${esc(ev.link)}">${esc(t.details)}<span class="sr"> – ${esc(L(ev.title))}</span></a>`;
    return '';
  }
  const eventOpen = (ev) => (ev.signup && !signupEnded(ev)) || (ev.seats && seatEv(ev.seats) && seatEv(ev.seats).status === 'open');

  function renderHomeReg() {
    const t = T();
    const open = regList().filter((r) => r.status === 'open');
    $('#home-reg').innerHTML = open.length ? `<ul class="reglist">${open.map((r) => {
      const href = r.kind === 'link' && r.ev.signup.link ? r.ev.signup.link : regHref(r.id);
      const label = r.kind === 'seats' ? t.reserveSeat : signupBtnLabel(r.kind);
      const extra = r.kind === 'seats' ? `${t.seatPrice}: ${seatPriceOf(r.seat)},- Kč` + (dinnerPriceOf(r.seat) ? ` · ${t.dinnerPrice}: ${dinnerPriceOf(r.seat)},- Kč` : '')
        : [r.ev.signup.termin ? `${t.deadline}: ${new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'numeric', year: 'numeric' }).format(parseIso(r.ev.signup.termin))}` : '',
          r.kind === 'druzyny' && r.ev.signup.min ? `${t.teamSize} ${r.ev.signup.min}–${r.ev.signup.max || r.ev.signup.min} ${t.persons}` : ''].filter(Boolean).join(' · ');
      return `<li class="reg reg--${r.kind}">
        <p class="reg__type">${esc(kindLabel(r.kind))}</p>
        <h3 class="reg__title">${esc(L(r.title))}</h3>
        <p class="reg__when">${esc(L(r.when))}</p>
        ${extra ? `<p class="reg__extra">${esc(extra)}</p>` : ''}
        <a class="btn ${r.kind === 'seats' ? 'btn--light' : 'btn--cta'}" href="${esc(href)}">${esc(label)}<span class="sr"> – ${esc(L(r.title))}</span> <span class="btn__arrow" aria-hidden="true">→</span></a>
      </li>`;
    }).join('')}</ul>` : `<p class="reg__none">${esc(t.noReg)}</p>`;
    $('#home-reg-all').innerHTML = `<a class="more" href="miejscowki.html">${esc(t.regAll)} <span aria-hidden="true">→</span></a>`;
  }

  function renderSignup(r) {
    const t = T(); const s = r.ev.signup; const v = state.signupForm;
    const fmtD = (d) => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'long', year: 'numeric' }).format(parseIso(d));
    const facts = [
      `<div><dt>${esc(t.place)}</dt><dd class="dd--txt">${esc(L(r.ev.place))}</dd></div>`,
      s.termin ? `<div><dt>${esc(t.deadline)}</dt><dd class="dd--txt">${esc(fmtD(s.termin))}</dd></div>` : '',
      r.kind === 'druzyny' && s.min ? `<div><dt>${esc(t.teamSize)}</dt><dd class="dd--txt">${esc(s.min)}–${esc(s.max || s.min)} ${esc(t.persons)}</dd></div>` : '',
    ].join('');
    const info = `<div class="seats__info">
      <p class="badge badge--${r.status}">${esc(r.status === 'open' ? t.signupOpen : t.signupEnded)}</p>
      <h3 class="h3">${esc(L(r.title))}</h3>
      <p>${esc(fmtEvent(r.ev))}</p>
      <dl class="facts">${facts}</dl>
      ${L(s.opis || {}) ? `<p>${esc(L(s.opis))}</p>` : ''}
      ${r.ev.link ? `<p><a class="more" href="${esc(r.ev.link)}">${esc(t.details)} →</a></p>` : ''}
    </div>`;
    let main;
    if (r.status !== 'open') main = `<div class="seats__plan"><p>${esc(t.signupEnded)}.</p></div>`;
    else if (r.kind === 'link') main = `<div class="seats__plan"><h3 class="h3">${esc(t.typeLink)}</h3><p><a class="btn btn--cta" href="${esc(s.link)}">${esc(t.goExtForm)} <span class="btn__arrow" aria-hidden="true">→</span></a></p></div>`;
    else if (state.signupDone) main = `<div class="seats__plan">${state.signupDone}</div>`;
    else {
      const team = r.kind === 'druzyny';
      const min = team ? (+s.min || 1) : 1; const max = team ? (+s.max || +s.min || 20) : (+s.maxOsob || 10);
      const f = (id, name, label, req, attrs = '', val = '') => `<div class="field"><label for="${id}">${esc(label)}${req ? ' *' : ''}</label><input id="${id}" name="${name}" ${attrs} value="${esc(v[name] ?? val)}"${req ? ' required' : ''}></div>`;
      main = `<div class="seats__plan">
        <h3 class="h3">${esc(team ? t.typeTeams : t.typePeople)}</h3>
        <form id="signup-form" novalidate data-min="${min}" data-max="${max}" data-team="${team ? 1 : 0}">
          <p class="small">${esc(t.required)}</p>
          <div class="errsum" id="signup-errors" tabindex="-1" hidden></div>
          ${team ? f('g-team', 'team', t.fTeam, true) : ''}
          <div class="form__row">
            ${f('g-name', 'fullname', team ? t.fCaptain : t.fFullName, true, 'autocomplete="name"')}
            ${f('g-count', 'count', team ? t.fTeamCount : t.fCount, true, `type="number" inputmode="numeric" min="${min}" max="${max}"`, String(min))}
          </div>
          <div class="form__row">
            ${f('g-email', 'email', t.fEmail, true, 'type="email" autocomplete="email"')}
            ${f('g-phone', 'phone', t.fPhone, false, 'type="tel" autocomplete="tel"')}
          </div>
          ${team ? `<div class="field"><label for="g-members">${esc(t.fMembers)}</label><textarea id="g-members" name="members" rows="3">${esc(v.members)}</textarea></div>` : ''}
          <div class="field"><label for="g-notes">${esc(t.fNotes)}</label><textarea id="g-notes" name="notes" rows="3">${esc(v.notes)}</textarea></div>
          <div class="check"><input type="checkbox" id="g-consent" name="consent"><label for="g-consent">${esc(t.fConsent)} *</label></div>
          <div class="form__actions"><button type="submit" class="btn btn--cta">${esc(t.sendSignup)}</button></div>
        </form>
      </div>`;
    }
    return `<div class="seats__body" id="seats-body">${info}${main}</div>`;
  }

  async function submitSignup(form) {
    const t = T();
    const r = regList().find((x) => x.id === state.seatEvent);
    const team = form.dataset.team === '1';
    const min = +form.dataset.min; const max = +form.dataset.max;
    const errors = [];
    const need = [['g-name', team ? t.fCaptain : t.fFullName]];
    if (team) need.unshift(['g-team', t.fTeam]);
    need.forEach(([id, label]) => { const el = $('#' + id); const m = el.value.trim() ? '' : `${t.errReq}: ${label}`; setFieldError(el, m); if (m) errors.push({ id, msg: m }); });
    const em = $('#g-email'); const emv = em.value.trim();
    const me = !emv ? `${t.errReq}: ${t.fEmail}` : (emailOk(emv) ? '' : t.errEmail); setFieldError(em, me); if (me) errors.push({ id: 'g-email', msg: me });
    const cnt = $('#g-count'); const n = Number(cnt.value);
    const mc = Number.isInteger(n) && n >= min && n <= max ? '' : `${t.errRange} ${min}–${max}`; setFieldError(cnt, mc); if (mc) errors.push({ id: 'g-count', msg: mc });
    const c = $('#g-consent'); setFieldError(c, c.checked ? '' : t.errConsent); if (!c.checked) errors.push({ id: 'g-consent', msg: t.errConsent });
    showErrors($('#signup-errors'), errors);
    if (errors.length) return;
    const to = r.ev.signup.email || window.CONFIG.signupEmail;
    const body = [
      `${L(r.title)} – ${fmtEvent(r.ev)}, ${L(r.ev.place)}`, '',
      team ? `${t.fTeam}: ${form.team.value.trim()}` : '',
      `${team ? t.fCaptain : t.fFullName}: ${form.fullname.value.trim()}`,
      `${team ? t.fTeamCount : t.fCount}: ${n}`,
      `${t.fEmail}: ${emv}`, `${t.fPhone}: ${form.phone.value.trim()}`,
      team ? `${t.fMembers}: ${form.members.value.trim()}` : '',
      `${t.fNotes}: ${form.notes.value.trim()}`,
    ].filter((l, i) => l !== '' || i === 1).join('\n');
    try {
      const res = await deliver(window.CONFIG.signupEndpoint, to, `${team ? t.typeTeams : t.typePeople}: ${L(r.title)}`, body,
        { event: r.ev.id, type: r.kind, team: team ? form.team.value : '', name: form.fullname.value, count: n, email: emv, phone: form.phone.value, members: team ? form.members.value : '', notes: form.notes.value, lang: state.lang });
      state.signupDone = `<div class="done" id="signup-done" tabindex="-1"><h4>${esc(t.okSignupTitle)}</h4><p>${esc(res.sent ? t.okSignupSent : t.okSignup.replace('{email}', to))}</p><pre>${esc(body)}</pre>${res.sent ? '' : `<p><a class="btn btn--cta" href="${esc(res.href)}">${esc(t.openMail)}</a></p>`}</div>`;
      state.signupForm = {};
      renderSeats(); $('#signup-done').focus();
      if (!res.sent) location.href = res.href;
    } catch (err) {
      showErrors($('#signup-errors'), [{ id: 'g-email', msg: t.okSignup.replace('{email}', to) }]);
    }
  }

  /* ---------------- 05–08 ---------------- */
  function renderGroups() {
    const t = T();
    const g = (key) => window.NAV.find((n) => n.key === key);
    const sz = g('suszanie');
    const others = ['chor', 'chorek', 'klubch', 'klubk', 'klubm'].map(g);
    $('#groups').innerHTML = `
      <figure class="feature__photo"><img src="assets/img/suszanie.jpg" width="1024" height="768" alt="${esc(t.suszanieAlt)}" loading="lazy"></figure>
      <article class="feature" id="suszanie" aria-labelledby="sz-h" tabindex="-1">
        <h3 class="feature__name" id="sz-h">${esc(L(sz.label))}</h3>
        <p class="feature__year">1953</p>
        <p class="feature__text">${esc(t.suszanieText)}</p>
        <div class="people" id="suszanie-kontakt" tabindex="-1">
          <div><p class="role">${esc(t.artDir)}</p><p class="who">Dorota Śmiłowska</p><p><a href="mailto:suszanie@pzkosuchagorna.cz">suszanie@pzkosuchagorna.cz</a></p></div>
          <div><p class="role">${esc(t.orgDir)}</p><p class="who">Marek Waleczek</p><p><a href="tel:+420604948068">+420 604 948 068</a></p><p><a href="mailto:suszanie@pzkosuchagorna.cz">suszanie@pzkosuchagorna.cz</a></p></div>
        </div>
        <div class="post__links">
          ${sz.items.filter((i) => !i.href.startsWith('zespoly.html')).map((i) => `<a class="btn ${i.cta ? 'btn--cta' : 'btn--ghost'}" href="${esc(i.href)}">${esc(i[state.lang])}</a>`).join('')}
        </div>
      </article>
      <ol class="gindex">${others.map((o) => `<li><h3>${esc(L(o.label))}</h3><ul>${o.items.map((i) => `<li><a href="${esc(i.href)}">${esc(i[state.lang])}<span class="sr"> – ${esc(L(o.label))}</span></a></li>`).join('')}</ul></li>`).join('')}</ol>`;
  }

  function renderSponsors() {
    $('#sponsors').innerHTML = window.SPONSORS.map((s, i) => `<li class="sp${s.x ? ' sp--grant' : ''}">
      <a class="sp__link" href="${esc(s.href)}"><span class="sp__logo"><img src="assets/img/partnerzy/${window.SPONSOR_LOGOS[i]}" alt="" loading="lazy"></span><span class="sp__name">${esc(L(s.n))}</span></a>${s.x ? `<p>${esc(L(s.x))}</p>` : ''}</li>`).join('');
  }

  function renderFiles() {
    $('#files').innerHTML = window.FILES.map((f) => `<li><a href="${esc(f.href)}"><span>${esc(f[state.lang])}</span><span class="meta">${esc(f.meta)}</span></a></li>`).join('');
    $('#links').innerHTML = window.LINKS.map((l) => `<li><a href="${esc(l.href)}"><span>${esc(l[state.lang])}</span><span aria-hidden="true">↗</span></a></li>`).join('');
  }

  function renderContact() {
    const t = T();
    const csAttr = state.lang === 'cs' ? '' : ' lang="cs"';
    $('#contact').innerHTML = `
      <div><h3>${esc(t.president)}</h3><p class="big">Mgr. Jan Zyder</p><p><a href="mailto:prezes@pzkosuchagorna.cz">prezes@pzkosuchagorna.cz</a></p></div>
      <div><h3>${esc(t.houseMgr)}</h3><p class="big">Renata Zydrová</p>
        <p>${esc(t.mobile)}: <a href="tel:+420603786708">(+420) 603 786 708</a></p>
        <p><a href="mailto:wynajem@pzkosuchagorna.cz">wynajem@pzkosuchagorna.cz</a></p>
        <p>${esc(t.hours)}: ${esc(t.hoursV)}</p></div>
      <div><h3>${esc(t.address)}</h3><p class="big"${csAttr}>Centrum 235<br>Horní Suchá 735 35</p><p><a href="mailto:info@pzkosuchagorna.cz">info@pzkosuchagorna.cz</a></p></div>
      <div><h3>${esc(t.regData)}</h3><p${csAttr}>Místní skupina Polského kulturně-osvětového svazu v Horní Suché, pobočný spolek</p>
        <p${csAttr}>ul. Centrum 235/3a, 735 35 Horní Suchá</p><p>IČ: 70920656</p><p${csAttr}>${esc(t.dataBox)}: yxzz9hn</p></div>
      <div><h3>${esc(t.bank)}</h3><p>Raiffeisen Bank</p><p${csAttr}>č. ú.: 7217584002/5500</p></div>
      <div class="footer__end">
        <span>© ${today.getFullYear()} ${esc(t.orgShort)}</span>
        <span><a href="https://www.facebook.com/PZKOsuchagorna">Facebook</a> · <a href="https://www.instagram.com/_pzkosuchagorna/">Instagram</a> · <a href="${esc(window.CONFIG.oldWp)}">${esc(t.oldSite)}</a> · <a href="${esc(window.CONFIG.oldPages)}">${esc(t.oldSiteAntique)}</a></span>
      </div>`;
  }

  /* ---------------- Pojawianie się elementów przy przewijaniu ---------------- */
  function initReveal() {
    if (!('IntersectionObserver' in window)) return;
    const SEL = '.news__item, .ag, .reg, .sp, .gindex > li, .feature, .feature__photo, .sec__title, .sec__row, .art > *, .cal, .form, .price, .rules li, .socbig, .opt, .stepper li, .filelist li, .linklist li, .contact > div, .year, .album';
    const io = new IntersectionObserver((entries) => entries.forEach((e) => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    }), { rootMargin: '0px 0px -8% 0px' });
    const tag = () => {
      let i = 0;
      document.querySelectorAll(SEL).forEach((el) => {
        if (el.classList.contains('rv')) return;
        const r = el.getBoundingClientRect();
        el.classList.add('rv');
        if (r.top < innerHeight) { el.classList.add('is-in'); return; } // już widoczne – bez animacji
        el.style.setProperty('--rv-d', ((i++ % 4) * 70) + 'ms');
        io.observe(el);
      });
    };
    tag();
    new MutationObserver(() => requestAnimationFrame(tag)).observe(document.body, { childList: true, subtree: true });
  }

  /* ---------------- Płynność: pasek postępu, karty 3D, fale ---------------- */
  // lampa lawowa: duże, miękkie krople koloru unoszą się i opadają za treścią + poświata za kursorem
  function initLava() {
    const layer = document.createElement('div');
    layer.className = 'lava'; layer.setAttribute('aria-hidden', 'true');
    const DROPS = [
      // odcienie szarości – spokojnie, bez rozpraszania
      ['#B8B2A7', 36, 10, 34, 0, 0.08], ['#D9D4CB', 32, 68, 40, -10, 0.14],
      ['#8F8A80', 26, 40, 30, -18, 0.05], ['#CFC9BE', 28, 86, 37, -6, 0.11],
    ];
    const n = innerWidth < 640 ? 2 : DROPS.length;
    DROPS.slice(0, n).forEach(([c, size, x, dur, del, d], i) => {
      const o = document.createElement('span');
      o.className = 'lava__drop lava__drop--' + (i % 4);
      o.style.cssText = `--c:${c};--size:${size}vmax;left:${x}%;--dur:${dur}s;--del:${del}s;--d:${d}`;
      layer.appendChild(o);
    });
    document.body.prepend(layer);
    const glow = document.createElement('div');
    glow.className = 'cursor-glow'; glow.setAttribute('aria-hidden', 'true');
    document.body.prepend(glow);
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      glow.style.setProperty('--mx', e.clientX + 'px'); glow.style.setProperty('--my', e.clientY + 'px');
      glow.classList.add('on');
    }, { passive: true });
  }

  function initFlow() {
    initLava();
    // pasek postępu przewijania
    const bar = document.createElement('div');
    bar.className = 'progress'; bar.setAttribute('aria-hidden', 'true');
    document.body.appendChild(bar);
    const upd = () => {
      const h = document.documentElement.scrollHeight - innerHeight;
      bar.style.transform = `scaleX(${h > 0 ? Math.min(1, scrollY / h) : 0})`;
    };
    addEventListener('scroll', upd, { passive: true }); upd();

    // fale między sekcjami i miękkie plamy w sekcjach
    document.querySelectorAll('main > section.sec, main > section.band').forEach((sec, i) => {
      if (sec.querySelector(':scope > .wave')) return;
      const w = document.createElement('div');
      w.className = 'wave wave--' + (i % 3); w.setAttribute('aria-hidden', 'true');
      w.innerHTML = '<span></span><span></span>';
      sec.prepend(w);
      const b = document.createElement('div');
      b.className = 'blob blob--' + (i % 4); b.setAttribute('aria-hidden', 'true');
      sec.prepend(b);
    });

    // karty przechylają się za kursorem
    const SEL = '.news__card, .ag, .reg, .sp, .gindex > li, .socbig, .cover__card, .opt';
    document.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const c = e.target.closest(SEL);
      document.querySelectorAll('.is-tilt').forEach((x) => { if (x !== c) { x.classList.remove('is-tilt'); x.style.removeProperty('--rx'); x.style.removeProperty('--ry'); } });
      if (!c) return;
      const r = c.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
      c.classList.add('is-tilt');
      c.style.setProperty('--rx', (-py * 6).toFixed(2) + 'deg');
      c.style.setProperty('--ry', (px * 8).toFixed(2) + 'deg');
      c.style.setProperty('--gx', ((px + 0.5) * 100).toFixed(0) + '%');
      c.style.setProperty('--gy', ((py + 0.5) * 100).toFixed(0) + '%');
    }, { passive: true });
  }

  /* ---------------- Przełącznik animacji (stopka) ---------------- */
  function initMotionToggle() {
    const foot = $('.footer .wrap');
    const tools = $('.masthead__tools');
    const btns = [];
    const make = (cls, parent, before) => {
      if (!parent) return;
      const x = document.createElement('button');
      x.type = 'button'; x.className = cls;
      if (before) parent.insertBefore(x, before); else parent.appendChild(x);
      btns.push(x);
    };
    make('motion-toggle', foot);
    make('motion-toggle motion-toggle--top', tools, tools && tools.firstChild);
    const label = () => btns.forEach((b) => {
      const on = state.motion;
      b.setAttribute('aria-pressed', String(on));
      const txt = state.lang === 'cs' ? `Animace: ${on ? 'zapnuté' : 'vypnuté'}` : `Animacje: ${on ? 'włączone' : 'wyłączone'}`;
      b.innerHTML = b.classList.contains('motion-toggle--top')
        ? `<span aria-hidden="true">${on ? '✦' : '✧'}</span><span class="motion-toggle__t">${txt}</span>`
        : txt;
    });
    label();
    const toggle = () => {
      state.motion = !state.motion;
      store.set('pzko-motion', state.motion ? 'on' : 'off');
      document.documentElement.classList.toggle('motion', state.motion);
      if (!state.motion) document.querySelectorAll('[style*="--py"]').forEach((el) => el.style.removeProperty('--py'));
      document.querySelectorAll('.rv').forEach((el) => el.classList.add('is-in'));
      label();
      dispatchEvent(new Event('scroll'));
    };
    btns.forEach((b) => b.addEventListener('click', toggle));
    document.querySelectorAll('.lang__btn').forEach((x) => x.addEventListener('click', () => setTimeout(label, 0)));
  }

  /* ---------------- Wróć na górę ---------------- */
  function initToTop() {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'totop'; b.hidden = true;
    b.innerHTML = `<span aria-hidden="true">↑</span><span class="totop__t" data-pl="Wróć na górę" data-cs="Zpět nahoru">${state.lang === 'cs' ? 'Zpět nahoru' : 'Wróć na górę'}</span>`;
    document.body.appendChild(b);
    const show = () => { b.hidden = scrollY < 600; };
    addEventListener('scroll', show, { passive: true }); show();
    b.addEventListener('click', () => {
      scrollTo({ top: 0, behavior: 'smooth' });
      const m = $('#tresc'); if (m) m.focus({ preventScroll: true });
    });
  }

  /* ---------------- Efekt głębi przy przewijaniu ---------------- */
  function initDepth() {
    let ticking = false;
    const update = () => {
      ticking = false;
      const vh = innerHeight;
      document.documentElement.style.setProperty('--sy', Math.round(scrollY) + 'px');
      if (!state.motion) return;
      document.querySelectorAll('.news__media--img, .cover').forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < 0 || r.top > vh) return;
        const p = ((r.top + r.height / 2) - vh / 2) / vh; // -1 … 1
        el.style.setProperty('--py', (p * 40).toFixed(1) + 'px');
      });
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    new MutationObserver(onScroll).observe(document.body, { childList: true, subtree: true });
    update();
  }

  /* ---------------- Język ---------------- */
  function renderAll() {
    const run = (sel, fn) => { if (has(sel)) fn(); };
    applyStatic(); renderNav(); renderSocial();
    renderSteps();
    run('#hero', renderHero); run('#events-all', renderEventsAll); run('#home-reg', renderHomeReg);
    run('#posts-latest', renderLatest); run('#posts', renderPosts);
    run('#rent-rules', renderRentText);
    run('#cal-body', () => { renderCalendar(); renderPicked(); });
    run('#seats', renderSeats); run('#groups', renderGroups); run('#sponsors', renderSponsors);
    run('#files', renderFiles); run('#contact', renderContact);
    if (has('#contact-page')) $('#contact-page').innerHTML = $('#contact').innerHTML.replace(/<div class="footer__end">[\s\S]*$/, '');
    if (has('#rent-form')) {
      $$('#rent-form .field__err').forEach((e) => e.remove());
      $$('#rent-form [aria-invalid]').forEach((el) => setFieldError(el, ''));
      $('#rent-errors').hidden = true;
    }
  }

  $$('.lang__btn').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.lang === state.lang) return;
    state.lang = b.dataset.lang; store.set('pzko-lang', state.lang);
    if (state.seatDone) state.seatDone = null;
    renderAll();
    $(`.lang__btn[data-lang="${state.lang}"]`).focus();
  }));

  // wynajem.html?d=RRRR-MM-DD – dzień kliknięty na stronie głównej od razu jest zaznaczony
  const pre = params.get('d');
  if (pre && has('#cal-body') && /^\d{4}-\d{2}-\d{2}$/.test(pre) && !booked.has(pre) && !pending.has(pre) && parseIso(pre) >= today) {
    state.rentSel.add(pre); state.focusDate = pre;
    const pd = parseIso(pre); state.month = new Date(pd.getFullYear(), pd.getMonth(), 1);
  }
  // wpis o imprezie z rezerwacją – pod tekstem plan sali albo formularz zgłoszeń
  if (has('#post-reg')) {
    const here2 = $('#post-reg').dataset.post;
    const r = regList().find((x) => (x.seat && x.seat.old === here2) || (x.ev && x.ev.link === here2));
    if (r && (r.kind !== 'seats' || r.seat.status !== 'ended')) {
      $('#post-reg').outerHTML = `<section class="sec sec--seats sec--postreg" aria-label="${esc(L(r.title))}"><div class="wrap grid"><div class="seats" id="seats"></div></div></section>`;
      state.seatEvent = r.id; state.singleReg = true;
    }
  }
  {
    const regs = regList(); const pe = params.get('e');
    if (state.singleReg) { /* wybrane we wpisie */ } else if (pe && regs.some((r) => r.id === pe)) state.seatEvent = pe;
    else if (!pe) { const first = regs.find((r) => r.status === 'open') || regs[0]; if (first) state.seatEvent = first.id; }
  }
  renderAll();
  bindNav();
  initToTop();
  initReveal();
  initFlow();
  initDepth();
  if (has('#hero')) $('#hero').addEventListener('click', (e) => {
    const b = e.target.closest('[data-hero]'); if (!b) return;
    state.heroIdx = +b.dataset.hero; renderHero();
    $(`#hero [data-hero="${state.heroIdx}"]`).focus();
  });
  if (has('#cal-body')) { bindCalendar(); bindRentForm(); }
  if (has('#seats')) bindSeats();
})();

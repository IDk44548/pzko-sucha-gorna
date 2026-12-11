/* Publikacja z panelu prosto na stronę (admin/api.php).
   Logowanie: login + hasło → kod z e-maila → sesja. Gdy zaplecza nie ma – zostaje pobieranie pliku. */
(() => {
  'use strict';
  const API = 'admin/api.php';
  const ss = {
    get(k) { try { return sessionStorage.getItem(k) || ''; } catch (e) { return ''; } },
    set(k, v) { try { sessionStorage.setItem(k, v); } catch (e) { /* nic */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch (e) { /* nic */ } },
  };
  const post = async (body) => {
    const r = await fetch(API, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' });
    let j = null; try { j = await r.json(); } catch (e) { /* brak JSON */ }
    if (!r.ok || !j || !j.ok) { const err = new Error((j && j.blad) || `Błąd ${r.status}`); err.status = r.status; throw err; }
    return j;
  };
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* Bez zalogowania edycja jest ukryta (klasa adm-locked na <body>). */
  const lock = (on) => { document.body.classList.toggle('adm-locked', on); };
  const listeners = { in: [], out: [] };

  /* ---------- ostrzeżenie „brak wersji czeskiej” przy każdym polu CS ---------- */
  const val = (el) => (el ? (el.isContentEditable ? el.textContent : el.value || '').trim() : '');
  function plOf(cs) {
    if (cs.dataset.lng === 'cs') { const box = cs.closest('.bi2'); return box && box.querySelector('[data-lng="pl"]'); }
    return cs.id && /-cs$/.test(cs.id) ? document.getElementById(cs.id.replace(/-cs$/, '-pl')) : null;
  }
  function checkCs() {
    document.querySelectorAll('[data-lng="cs"], [id$="-cs"]').forEach((cs) => {
      if (!/^(INPUT|TEXTAREA)$/.test(cs.tagName) && !cs.isContentEditable) return;
      const pl = plOf(cs); if (!pl) return;
      const field = cs.closest('.field') || cs.parentNode;
      let w = field.querySelector(':scope > .cs-miss');
      const miss = !!val(pl) && !val(cs);
      if (miss && !w) { w = document.createElement('p'); w.className = 'cs-miss'; w.textContent = 'Brak wersji czeskiej – na stronie pokaże się tekst polski.'; field.appendChild(w); }
      if (w) w.hidden = !miss;
      cs.classList.toggle('is-cs-miss', miss);
    });
  }
  let csT = 0;
  const csLater = () => { cancelAnimationFrame(csT); csT = requestAnimationFrame(checkCs); };
  document.addEventListener('input', csLater);
  document.addEventListener('DOMContentLoaded', () => { checkCs(); new MutationObserver(csLater).observe(document.body, { childList: true, subtree: true }); });

  window.PZKOPublish = {
    /* wywołanie zaplecza z bieżącą sesją, np. api('zapisz', { plik: 'strona', dane }) */
    async api(akcja, body = {}) {
      try { return await post(Object.assign({ akcja, token: ss.get('pzko-token') }, body)); } catch (err) {
        if (err.status === 401) { ss.del('pzko-token'); lock(true); listeners.out.forEach((f) => f()); }
        throw err;
      }
    },
    /* opts: { plik (opcjonalnie), getData, onDone(kopia), status(msg), anchor, onLogin(login), onLogout() } */
    async init(opts) {
      lock(true);
      if (opts.onLogin) listeners.in.push(opts.onLogin);
      if (opts.onLogout) listeners.out.push(opts.onLogout);
      let st;
      try { const r = await fetch(API + '?co=stan', { cache: 'no-store' }); st = await r.json(); } catch (e) { st = null; }
      if (!st || !st.ok) {
        // brak zaplecza (np. plik otwarty dwuklikiem z dysku) – nie da się zalogować ani nic zapisać
        const warn = document.createElement('div');
        warn.className = 'pub pub--off';
        warn.innerHTML = `<h2 class="h3">Panel działa tylko na serwerze</h2>
          <p>Ta strona jest otwarta bez zaplecza (np. z dysku), więc nie można się zalogować ani nic zapisać.</p>
          <p class="small">Na serwerze: wejdź na <b>www.pzkosuchagorna.cz/${esc(location.pathname.split('/').pop())}</b>. Na komputerze: uruchom <code>python narzedzia/serwer.py</code> i otwórz <b>http://127.0.0.1:8765/${esc(location.pathname.split('/').pop())}</b>.</p>`;
        opts.anchor.prepend(warn);
        return;
      }
      const box = document.createElement('div');
      box.className = 'pub';
      box.innerHTML = `
        <h2 class="h3">Logowanie do panelu</h2>
        ${st.konta ? '' : '<p class="note">Nie ma jeszcze konta administratora – otwórz <a href="admin/ustaw-haslo.php">admin/ustaw-haslo.php</a>.</p>'}
        <form class="pub__step" data-step="login" novalidate>
          <div class="field"><label for="pub-login">Login</label><input id="pub-login" autocomplete="username" required></div>
          <div class="field"><label for="pub-pw">Hasło</label><input id="pub-pw" type="password" autocomplete="current-password" required></div>
          <button class="btn btn--cta" type="submit">Dalej</button>
        </form>
        <form class="pub__step" data-step="kod" novalidate hidden>
          <p class="pub__info" id="pub-kod-info"></p>
          <div class="field"><label for="pub-kod">Kod z e-maila (6 cyfr)</label><input id="pub-kod" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required></div>
          <div class="pub__row"><button class="btn btn--cta" type="submit">Zaloguj</button><button class="btn btn--ghost pub__back" type="button">Wróć</button></div>
        </form>
        <div class="pub__step" data-step="in" hidden>
          <p class="pub__info">Zalogowano jako <b class="pub__who"></b>.</p>
          <div class="pub__row">${opts.plik ? `<button class="btn btn--cta pub__go" type="button">${esc(opts.goLabel || 'Opublikuj na stronie')}</button>` : ''}<button class="btn btn--ghost pub__out" type="button">Wyloguj</button></div>
          <details class="pub__add"><summary>Dodaj administratora</summary>
            <form class="pub__addform" novalidate>
              <div class="field"><label for="na-login">Login</label><input id="na-login" autocomplete="off" required></div>
              <div class="field"><label for="na-email">E-mail (na kody logowania)</label><input id="na-email" type="email" autocomplete="off" required></div>
              <div class="field"><label for="na-pw">Hasło (min. 10 znaków)</label><input id="na-pw" type="password" autocomplete="new-password" required minlength="10"></div>
              <button class="btn btn--ghost" type="submit">Dodaj</button>
            </form>
          </details>
        </div>
        <p class="small pub__hint">${esc(opts.hint || 'Zaloguj się, żeby edytować. Po opublikowaniu zmiany są od razu widoczne dla wszystkich, a poprzednia wersja zostaje w kopii zapasowej.')}</p>`;
      opts.anchor.prepend(box);
      const $ = (s) => box.querySelector(s);
      let pendingLogin = '';
      const show = (step) => { box.querySelectorAll('.pub__step').forEach((el) => { el.hidden = el.dataset.step !== step; }); $('.pub__hint').hidden = step === 'in'; };
      const loggedIn = (login) => { $('.pub__who').textContent = login; show('in'); lock(false); listeners.in.forEach((f) => f(login)); };
      listeners.out.push(() => { show('login'); opts.status('Sesja wygasła – zaloguj się ponownie.'); });

      // przywrócenie sesji po odświeżeniu strony
      if (ss.get('pzko-token')) {
        try { const r = await post({ akcja: 'sprawdz', token: ss.get('pzko-token') }); loggedIn(r.login); }
        catch (e) { ss.del('pzko-token'); show('login'); }
      }

      $('[data-step="login"]').addEventListener('submit', async (e) => {
        e.preventDefault();
        const login = $('#pub-login').value.trim(), haslo = $('#pub-pw').value;
        if (!login || !haslo) { opts.status('Wpisz login i hasło.'); return; }
        opts.status('Sprawdzam…');
        try {
          const r = await post({ akcja: 'login', login, haslo });
          $('#pub-pw').value = '';
          if (r.token) { // logowanie bez kodu z e-maila (np. wersja pokazowa)
            ss.set('pzko-token', r.token); loggedIn(r.login);
            opts.status(opts.plik && !opts.goLabel ? 'Zalogowano – możesz publikować.' : 'Zalogowano – możesz edytować.'); ($('.pub__go') || $('.pub__out')).focus();
            return;
          }
          pendingLogin = login;
          $('#pub-kod-info').innerHTML = `Wysłaliśmy kod na <b>${esc(r.email)}</b>. Kod jest ważny 10 minut.`;
          show('kod'); $('#pub-kod').value = ''; $('#pub-kod').focus();
          opts.status('Kod wysłany – sprawdź e-mail.');
        } catch (err) { opts.status(err.message); $('#pub-pw').focus(); }
      });
      $('[data-step="kod"]').addEventListener('submit', async (e) => {
        e.preventDefault();
        try {
          const r = await post({ akcja: 'kod', login: pendingLogin, kod: $('#pub-kod').value });
          ss.set('pzko-token', r.token); loggedIn(r.login);
          opts.status(opts.plik && !opts.goLabel ? 'Zalogowano – możesz publikować.' : 'Zalogowano – możesz edytować.'); ($('.pub__go') || $('.pub__out')).focus();
        } catch (err) {
          opts.status(err.message);
          if (/wygasł|Za dużo/.test(err.message)) { show('login'); $('#pub-login').focus(); } else { $('#pub-kod').select(); }
        }
      });
      $('.pub__back').addEventListener('click', () => { show('login'); $('#pub-login').focus(); });
      $('.pub__out').addEventListener('click', async () => {
        try { await post({ akcja: 'wyloguj', token: ss.get('pzko-token') }); } catch (e) { /* i tak wylogowujemy */ }
        ss.del('pzko-token'); show('login'); lock(true); opts.status('Wylogowano.');
      });
      if (opts.plik) $('.pub__go').addEventListener('click', async (e) => {
        const b = e.currentTarget; b.disabled = true; opts.status(opts.goLabel ? 'Zapisuję…' : 'Publikuję…');
        try {
          const r = await post({ akcja: 'zapisz', token: ss.get('pzko-token'), plik: opts.plik, dane: opts.getData() });
          opts.onDone(r.kopia || '');
        } catch (err) {
          if (err.status === 401) { ss.del('pzko-token'); show('login'); lock(true); }
          opts.status((opts.goLabel ? 'Nie zapisano: ' : 'Nie opublikowano: ') + err.message);
        } finally { b.disabled = false; }
      });
      $('.pub__addform').addEventListener('submit', async (e) => {
        e.preventDefault();
        const nowy = { login: $('#na-login').value.trim(), email: $('#na-email').value.trim(), haslo: $('#na-pw').value };
        try {
          await post({ akcja: 'dodaj_konto', token: ss.get('pzko-token'), nowy });
          e.target.reset(); opts.status(`Dodano administratora „${nowy.login}”. Przy logowaniu dostanie kod na ${nowy.email}.`);
        } catch (err) { opts.status('Nie dodano: ' + err.message); }
      });
    },
  };
})();

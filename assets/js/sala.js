/* Projektant sali – tworzenie szablonów planu sali do rezerwacji miejscówek.
   Wynik: plik dane/sale.js (window.SALE.szablony). */
(() => {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const KEY = 'pzko-sale-szkic';
  const store = {
    get() { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)); } catch (e) { /* brak pamięci */ } },
    del() { try { localStorage.removeItem(KEY); } catch (e) { /* nic */ } },
  };
  const clone = (o) => JSON.parse(JSON.stringify(o));
  const MARKS = { 'Scena': 'stage', 'Ściana': 'wall', 'Bar na sali': 'bar', 'Balkon': 'balcony', '': 'blank' };

  let original = clone(window.SALE || { szablony: [] });
  let data = store.get() || clone(original);
  if (!data.szablony.length) data.szablony.push(blank('Nowa sala'));
  let cur = 0;
  let selTable = null;
  let cursor = { x: 1, y: 1 };
  let rectStart = null;
  let dragging = false;

  function blank(name) { return { id: 'sala-' + Date.now().toString(36), nazwa: name, cols: 23, rows: 30, marks: [], seats: [] }; }
  const tpl = () => data.szablony[cur];
  const tool = () => document.querySelector('input[name="tool"]:checked').value;
  const status = (m) => { $('#sd-status').textContent = m; };
  const save = (m) => { store.set(data); if (m) status(m); render(); };

  const seatAt = (x, y) => tpl().seats.find((s) => s[0] === x && s[1] === y);
  const markAt = (x, y) => tpl().marks.find(([mx, my, w, h]) => x >= mx && x < mx + w && y >= my && y < my + h);
  const free = (x, y) => x >= 1 && y >= 1 && x <= tpl().cols && y <= tpl().rows && !seatAt(x, y) && !markAt(x, y);
  const tables = () => [...new Set(tpl().seats.map((s) => s[2]))].sort((a, b) => a - b);
  const nextTable = () => (tables().length ? Math.max(...tables()) + 1 : 1);

  function renumber(t) {
    tpl().seats.filter((s) => s[2] === t).sort((a, b) => a[1] - b[1] || a[0] - b[0]).forEach((s, i) => { s[3] = i + 1; });
  }

  /* ---------- rysowanie ---------- */
  function render() {
    const T = tpl();
    $('#sd-tpl').innerHTML = data.szablony.map((s, i) => `<option value="${i}"${i === cur ? ' selected' : ''}>${esc(s.nazwa)}</option>`).join('');
    $('#sd-name').value = T.nazwa; $('#sd-cols').value = T.cols; $('#sd-rows').value = T.rows;
    const grid = $('#sd-grid');
    grid.style.setProperty('--cols', T.cols);
    let html = '';
    for (let y = 1; y <= T.rows; y++) {
      for (let x = 1; x <= T.cols; x++) {
        const s = seatAt(x, y); const m = !s && markAt(x, y);
        const cls = ['sd__cell'];
        let txt = '';
        if (s) { cls.push(s[4] === 's' ? 'is-staff' : s[4] === 'n' ? 'is-na' : 'is-seat'); if (s[2] === selTable) cls.push('is-sel'); txt = `${s[2]}/${s[3]}`; }
        else if (m) { cls.push('is-mark', 'm-' + MARKS[m[4]]); if (m[0] === x && m[1] === y) txt = m[4]; }
        if (cursor.x === x && cursor.y === y) cls.push('is-cursor');
        if (rectStart && rectStart.x === x && rectStart.y === y) cls.push('is-start');
        html += `<div class="${cls.join(' ')}" data-x="${x}" data-y="${y}">${esc(txt)}</div>`;
      }
    }
    grid.innerHTML = html;
    const st = { all: T.seats.length, staff: T.seats.filter((s) => s[4] === 's').length };
    $('#sd-stats').textContent = `Stołów: ${tables().length} · miejsc: ${st.all} (w tym służbowych: ${st.staff}) · do rezerwacji: ${st.all - st.staff - T.seats.filter((s) => s[4] === 'n').length}`;
    const here = seatAt(cursor.x, cursor.y), hm = markAt(cursor.x, cursor.y);
    $('#sd-cursor').textContent = `Kursor: kolumna ${cursor.x}, rząd ${cursor.y}` + (here ? ` – stół ${here[2]}, miejsce ${here[3]}` : hm ? ` – ${hm[4] || 'strefa wyłączona'}` : ' – puste');
    document.querySelectorAll('.sd__opts').forEach((o) => { o.hidden = !o.dataset.tool.split(' ').includes(tool()) && !(tool() === '' && o.dataset.tool.includes('Scena')); });
    if (selTable) $('#sd-renum').value = selTable;
  }

  /* ---------- narzędzia ---------- */
  function apply(x, y, phase) {
    const T = tpl(); const t = tool();
    if (t === 'table') {
      if (phase !== 'down') return;
      const per = Math.max(1, Math.min(20, +$('#sd-per').value || 5)); const rows = +$('#sd-tr').value || 2;
      const cells = [];
      for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) cells.push([x + i, y + r]);
      if (!cells.every(([cx, cy]) => free(cx, cy))) { status('Tu nie zmieści się stół – miejsce zajęte albo poza planem.'); return; }
      const n = nextTable();
      cells.forEach(([cx, cy]) => T.seats.push([cx, cy, n, 0, 'a']));
      renumber(n); selTable = n;
      save(`Dodano stół ${n} (${cells.length} miejsc).`);
    } else if (t === 'seat' || t === 'staff') {
      if (!free(x, y)) return;
      const n = Math.max(1, +$('#sd-table').value || 1);
      T.seats.push([x, y, n, 0, t === 'staff' ? 's' : 'a']); renumber(n);
      save();
    } else if (t === 'erase') {
      const s = seatAt(x, y);
      if (s) { T.seats = T.seats.filter((q) => q !== s); renumber(s[2]); save(); return; }
      const m = markAt(x, y);
      if (m && phase === 'down') { T.marks = T.marks.filter((q) => q !== m); save('Usunięto element sali.'); }
    } else if (t === 'select') {
      if (phase !== 'down') return;
      const s = seatAt(x, y); selTable = s ? s[2] : null;
      status(s ? `Zaznaczono stół ${s[2]}.` : 'Nic nie zaznaczono.'); render();
    } else { // prostokąt: scena, bar, ściana, balkon, strefa
      if (phase === 'down' && !rectStart) { rectStart = { x, y }; render(); return; }
      if (phase === 'up' || (phase === 'down' && rectStart)) {
        if (!rectStart) return;
        const x1 = Math.min(rectStart.x, x), y1 = Math.min(rectStart.y, y), x2 = Math.max(rectStart.x, x), y2 = Math.max(rectStart.y, y);
        rectStart = null;
        T.marks.push([x1, y1, x2 - x1 + 1, y2 - y1 + 1, t]);
        save(`Dodano: ${t || 'strefa wyłączona'}.`);
      }
    }
  }

  function moveTable(dx, dy) {
    if (!selTable) { status('Najpierw zaznacz stół.'); return; }
    const T = tpl(); const mine = T.seats.filter((s) => s[2] === selTable);
    const ok = mine.every((s) => {
      const nx = s[0] + dx, ny = s[1] + dy;
      if (nx < 1 || ny < 1 || nx > T.cols || ny > T.rows) return false;
      const o = seatAt(nx, ny); return (!o || o[2] === selTable) && !markAt(nx, ny);
    });
    if (!ok) { status('Nie można przesunąć – przeszkoda albo krawędź planu.'); return; }
    mine.forEach((s) => { s[0] += dx; s[1] += dy; }); renumber(selTable); save();
  }

  /* ---------- zdarzenia planu ---------- */
  const grid = $('#sd-grid');
  const cellOf = (e) => { const c = e.target && e.target.closest ? e.target.closest('.sd__cell') : null; return c ? { x: +c.dataset.x, y: +c.dataset.y } : null; };
  grid.addEventListener('pointerdown', (e) => {
    const c = cellOf(e); if (!c) return;
    e.preventDefault(); grid.focus({ preventScroll: true });
    cursor = c; dragging = true; apply(c.x, c.y, 'down');
  });
  grid.addEventListener('pointerover', (e) => {
    if (!dragging) return; const c = cellOf(e); if (!c) return;
    if (['seat', 'staff', 'erase'].includes(tool())) apply(c.x, c.y, 'move');
  });
  addEventListener('pointerup', (e) => {
    if (!dragging) return; dragging = false;
    const c = cellOf(e);
    if (rectStart && c && (c.x !== rectStart.x || c.y !== rectStart.y)) apply(c.x, c.y, 'up');
  });
  grid.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (d) {
      e.preventDefault();
      if (tool() === 'select' && selTable) { moveTable(...d); return; }
      cursor = { x: Math.max(1, Math.min(tpl().cols, cursor.x + d[0])), y: Math.max(1, Math.min(tpl().rows, cursor.y + d[1])) };
      render(); return;
    }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); apply(cursor.x, cursor.y, 'down'); }
    if (e.key === 'Delete' && tool() === 'select' && selTable) { $('#sd-deltable').click(); }
  });

  /* ---------- panel ---------- */
  document.querySelectorAll('input[name="tool"]').forEach((r) => r.addEventListener('change', () => { rectStart = null; render(); }));
  document.querySelectorAll('[data-move]').forEach((b) => b.addEventListener('click', () => { const [dx, dy] = b.dataset.move.split(',').map(Number); moveTable(dx, dy); }));
  $('#sd-deltable').addEventListener('click', () => {
    if (!selTable) return;
    if (!confirm(`Usunąć stół ${selTable}?`)) return;
    tpl().seats = tpl().seats.filter((s) => s[2] !== selTable); const n = selTable; selTable = null; save(`Usunięto stół ${n}.`);
  });
  $('#sd-renum').addEventListener('change', (e) => {
    const n = +e.target.value; if (!selTable || !n || n === selTable) return;
    if (tables().includes(n)) { status(`Stół ${n} już istnieje – wybierz inny numer.`); e.target.value = selTable; return; }
    tpl().seats.forEach((s) => { if (s[2] === selTable) s[2] = n; }); selTable = n; save(`Zmieniono numer stołu na ${n}.`);
  });
  $('#sd-tpl').addEventListener('change', (e) => { cur = +e.target.value; selTable = null; render(); });
  $('#sd-name').addEventListener('change', (e) => { tpl().nazwa = e.target.value.trim() || 'Bez nazwy'; save('Zmieniono nazwę.'); });
  ['cols', 'rows'].forEach((k) => $('#sd-' + k).addEventListener('change', (e) => {
    const v = Math.max(8, Math.min(k === 'cols' ? 40 : 60, +e.target.value || 23));
    const T = tpl(); const lost = T.seats.filter((s) => (k === 'cols' ? s[0] : s[1]) > v).length;
    if (lost && !confirm(`Zmniejszenie usunie ${lost} miejsc poza planem. Kontynuować?`)) { render(); return; }
    T[k] = v; T.seats = T.seats.filter((s) => s[0] <= T.cols && s[1] <= T.rows);
    T.marks = T.marks.filter((m) => m[0] <= T.cols && m[1] <= T.rows); save();
  }));
  $('#sd-new').addEventListener('click', () => { data.szablony.push(blank('Nowa sala ' + (data.szablony.length + 1))); cur = data.szablony.length - 1; save('Utworzono pusty szablon.'); $('#sd-name').focus(); });
  $('#sd-dup').addEventListener('click', () => {
    const c = clone(tpl()); c.id = 'sala-' + Date.now().toString(36); c.nazwa += ' – kopia';
    data.szablony.push(c); cur = data.szablony.length - 1; save('Utworzono kopię szablonu.');
  });
  $('#sd-del').addEventListener('click', () => {
    if (data.szablony.length < 2) { status('Musi zostać przynajmniej jeden szablon.'); return; }
    if (!confirm(`Usunąć szablon „${tpl().nazwa}”? Imprezy, które go używają, stracą plan sali.`)) return;
    data.szablony.splice(cur, 1); cur = 0; save('Usunięto szablon.');
  });
  $('#sd-reset').addEventListener('click', () => {
    if (!confirm('Odrzucić szkic i wrócić do wersji z serwera?')) return;
    store.del(); data = clone(original); if (!data.szablony.length) data.szablony.push(blank('Nowa sala')); cur = 0; render(); status('Przywrócono wersję z serwera.');
  });
  $('#sd-download') && $('#sd-download').addEventListener('click', () => {
    const txt = `/* Szablony sal do rezerwacji miejscówek.
   Najwygodniej edytować w projektancie admin-sala.html („Pobierz plik sale.js”),
   potem wgrać na serwer do folderu dane/ w miejsce starego.
   Miejsce: [kolumna, rząd, stół, numer miejsca, typ]  typ: a = do rezerwacji, s = służbowe, n = niedostępne
   Element sali: [kolumna, rząd, szerokość, wysokość, nazwa]  nazwa: Scena | Ściana | Bar na sali | Balkon | '' (puste) */
window.SALE = ${JSON.stringify(data)};
`;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([txt], { type: 'text/javascript;charset=utf-8' })); a.download = 'sale.js';
    document.body.appendChild(a); a.click(); a.remove();
    status('Pobrano sale.js – wgraj go na serwer do folderu dane/.');
  });
  $('#sd-import').addEventListener('change', async (e) => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const t = await f.text(); const j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1));
      if (!Array.isArray(j.szablony)) throw new Error('brak listy szablonów');
      data = j; cur = 0; save(`Wczytano ${f.name}.`);
    } catch (err) { status('Nie udało się wczytać pliku: ' + err.message); }
    e.target.value = '';
  });

  if (window.PZKOPublish) window.PZKOPublish.init({
    plik: 'sale', anchor: document.querySelector('.sd__side'), status,
    goLabel: 'Zapisz szablony sal',
    hint: 'Zaloguj się, żeby rysować. Zapisane szablony wybierasz potem przy imprezie w zakładce „Wydarzenia i baner”.',
    getData: () => data,
    onDone: (k) => { original = clone(data); store.del(); status('Zapisano szablony. Wybierzesz je przy imprezie w zakładce „Wydarzenia i baner” (Zapisy → Miejscówki).' + (k ? ` Poprzednia wersja: dane/${k}` : '')); },
  });
  render();
  if (store.get()) status('Wczytano niezapisany szkic z tej przeglądarki.');
})();

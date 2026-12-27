// Вкладка «Кабина»
(function () {
  const $ = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; };
  const css = `
  .ck{--g:#39ff88;--a:#ffb000;background:#14181d;color:#cfe3d8;border:6px solid #2b323a;border-radius:18px;padding:14px;font:12px ui-monospace,Consolas,monospace}
  .ck-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:10px}
  .ck-box{background:#0d1014;border:1px solid #38424d;border-radius:8px;padding:10px;min-width:0}
  .ck-wide{grid-column:1/-1}.ck h4{margin:0 0 8px;color:var(--a);font-size:13px}
  .ck-scroll{max-height:280px;overflow:auto}.ck table{width:100%;border-collapse:collapse}
  .ck td,.ck th{padding:2px 6px;border-bottom:1px solid #222a32;text-align:left;white-space:nowrap;max-width:420px;overflow:hidden;text-overflow:ellipsis}
  .ck-gauges{display:flex;flex-wrap:wrap;gap:14px;justify-content:center;margin-bottom:12px}
  .ck-dial{width:104px;height:104px;border-radius:50%;display:grid;place-content:center;text-align:center;border:5px solid #38424d;background:conic-gradient(var(--g) calc(var(--v)*1%),#0d1014 0);box-shadow:inset 0 0 0 36px #0d1014}
  .ck-dial b{font-size:22px;color:var(--g)}
  .ck button,.ck input{background:#222a32;color:#cfe3d8;border:1px solid #4a5662;border-radius:5px;padding:6px 10px;margin:3px;font:inherit;cursor:pointer}
  .ck button.on{background:var(--a);color:#000}.ck .red{background:#8c1d1d;color:#fff}
  .ck-bar{height:8px;background:var(--g)}.ck.alarm{animation:ckal .5s infinite alternate}
  @keyframes ckal{to{border-color:#e02424}} @media(prefers-reduced-motion:reduce){.ck.alarm{animation:none;border-color:#e02424}}`;
  let root, data, timer, paused = false, filter = '', boxes = {};
  const cell = (v) => v && typeof v === 'object' ? JSON.stringify(v) : String(v ?? '—');

  function box(title, wide) {
    const b = $('div', 'ck-box' + (wide ? ' ck-wide' : '')), body = $('div', 'ck-scroll');
    b.append($('h4', '', title), body); return [b, body];
  }
  function table(el, rows) {
    const t = $('table');
    if (!rows || !rows.length) { el.replaceChildren($('div', '', 'Пока пусто')); return; }
    const keys = Object.keys(rows[0]), head = $('tr');
    keys.forEach(k => head.append($('th', '', k))); t.append(head);
    rows.forEach(r => { const tr = $('tr'); keys.forEach(k => { const td = $('td', '', cell(r[k])); td.title = cell(r[k]); tr.append(td); }); t.append(tr); });
    el.replaceChildren(t);
  }
  function bars(el, rows) {
    const max = Math.max(1, ...rows.map(r => r.n)), t = $('table');
    rows.forEach(r => { const tr = $('tr'), td = $('td'), bar = $('div', 'ck-bar'); bar.style.width = (r.n / max * 140) + 'px'; td.append(bar); tr.append($('td', '', cell(r.key)), $('td', '', r.n), td); t.append(tr); });
    el.replaceChildren(t);
  }

  function draw() {
    const g = boxes.gauges; g.replaceChildren();
    for (const [name, v] of Object.entries(data.gauges)) {
      const d = $('div', 'ck-dial'); d.style.setProperty('--v', Math.min(100, Number(v) || 0));
      d.append($('b', '', cell(v)), $('div', '', name)); g.append(d);
    }
    root.classList.toggle('alarm', data.gauges['Загрузка CPU, %'] > 85 || data.gauges['Память сервера, %'] > 92);
    table(boxes.system, Object.entries(data.system).map(([k, v]) => ({ прибор: k, значение: v })));
    table(boxes.online, data.online.map(u => ({ игрок: u })));
    ['hourly', 'types', 'actors', 'ips', 'urls', 'statuses'].forEach(k => bars(boxes[k], data[k]));
    ['tables', 'queries', 'console'].forEach(k => table(boxes[k], data[k]));
    table(boxes.feed, data.feed.filter(r => !filter || JSON.stringify(r).toLowerCase().includes(filter)));
  }
  async function refresh() {
    if (!root.offsetParent) return; // вкладка скрыта
    try { data = await apiGet('/admin/cockpit'); draw(); boxes.status.textContent = 'Обновлено ' + new Date().toLocaleTimeString(); }
    catch (e) { boxes.status.textContent = 'Нет связи: ' + e.message; }
  }

  function controls() {
    const c = $('div', 'ck-box ck-wide'), user = $('input'), search = $('input'), msg = $('input');
    user.placeholder = 'ник игрока'; search.placeholder = 'поиск по ленте'; msg.placeholder = 'текст всем игрокам';
    search.oninput = () => { filter = search.value.toLowerCase(); data && draw(); };
    const btn = (label, fn, cls) => { const b = $('button', cls, label); b.onclick = () => fn(b); c.append(b); };
    const act = (path, body, question) => async () => {
      if (!confirm(question())) return;
      try { await apiPost(path, body()); boxes.status.textContent = 'Выполнено'; } catch (e) { boxes.status.textContent = e.message; }
    };
    c.append($('h4', '', 'Пульт'), user);
    [['Бан', 'ban'], ['Разбан', 'unban'], ['Теневой бан', 'shadowban'], ['Снять теневой', 'unshadowban'], ['Бан по IP', 'ipban'], ['Полный разбан', 'unban-full']]
      .forEach(([label, path]) => btn(label, act('/admin/' + path, () => ({ username: user.value.trim() }), () => label + ': ' + user.value + '?'), path.includes('un') ? '' : 'red'));
    c.append($('br'), msg);
    btn('Отправить всем', act('/admin/system-message', () => ({ to: 'all', text: msg.value }), () => 'Отправить сообщение ВСЕМ?'), 'red');
    c.append($('br'), search);
    btn('Стоп-кадр', (b) => { paused = !paused; b.classList.toggle('on', paused); });
    btn('Обновить', refresh);
    btn('Скачать всё (JSON)', () => { const a = $('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)])); a.download = 'cockpit.json'; a.click(); });
    // совершенно бесполезные тумблеры
    ['Шасси', 'Закрылки', 'Автопилот', 'Обогрев коня', 'Форсаж ферзя', 'Кофе капитану'].forEach(n => btn(n, (b) => { b.classList.toggle('on'); boxes.status.textContent = n + (b.classList.contains('on') ? ': включено' : ': выключено'); }));
    boxes.status = $('div', '', 'Прогрев двигателей…'); c.append(boxes.status);
    return c;
  }

  window.loadCockpit = function () {
    if (!root) {
      document.head.append($('style', '', css));
      root = $('div', 'ck'); boxes.gauges = $('div', 'ck-gauges');
      const grid = $('div', 'ck-grid'); grid.append(controls());
      [['feed', 'Бортовой самописец (150 последних действий)', 1], ['system', 'Двигатели и системы'], ['online', 'Пассажиры на борту'],
       ['hourly', 'Действия по часам (24 ч)'], ['types', 'Типы событий'], ['actors', 'Самые активные'], ['ips', 'Радар IP'],
       ['urls', 'Популярные запросы'], ['statuses', 'Коды ответов'], ['tables', 'Грузовой отсек: таблицы БД', 1],
       ['queries', 'Запросы в БД сейчас', 1], ['console', 'Аварийные сигналы сервера (только владельцу)', 1]]
        .forEach(([key, title, wide]) => { const [b, body] = box(title, wide); boxes[key] = body; grid.append(b); });
      root.append(boxes.gauges, grid);
      document.getElementById('panel-cockpit').append(root);
      timer = setInterval(() => { if (!paused && !document.hidden) refresh(); }, 5000);
    }
    refresh();
  };
})();
// Админ-инструменты на всех страницах (кнопка 🛠 или Ctrl+Shift+K)
(async () => {
  const get = async (p) => { const r = await fetch('/api' + p, { credentials: 'same-origin' }); if (!r.ok) throw new Error('Ошибка ' + r.status); return r.json(); };
  try { if (!(await get('/admin/cockpit/me')).admin) return; } catch { return; }
  const post = async (p, body) => { const r = await fetch('/api' + p, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d.error || 'Ошибка ' + r.status); return d; };
  const $ = (tag, text, cls) => { const e = document.createElement(tag); if (text !== undefined) e.textContent = text; if (cls) e.className = cls; return e; };
  const errors = [];
  addEventListener('error', e => errors.push({ время: new Date().toLocaleTimeString(), ошибка: e.message, файл: e.filename + ':' + e.lineno }));
  addEventListener('unhandledrejection', e => errors.push({ время: new Date().toLocaleTimeString(), ошибка: String(e.reason) }));

  document.head.append($('style', `
  #ckt-btn{position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:100000;width:52px;height:52px;border-radius:50%;border:2px solid #d4a843;background:#14161c;font-size:22px;cursor:pointer;box-shadow:0 6px 24px #0008}
  #ckt{position:fixed;top:0;right:0;bottom:0;width:min(460px,100%);z-index:100001;background:#12141a;color:#e8e6e1;border-left:1px solid #d4a84366;box-shadow:-12px 0 40px #0009;display:flex;flex-direction:column;font:13px system-ui,sans-serif;padding-top:env(safe-area-inset-top,0px)}
  #ckt[hidden]{display:none}#ckt nav{display:flex;flex-wrap:wrap;gap:4px;padding:10px;border-bottom:1px solid #ffffff14}
  #ckt button,#ckt input{font:inherit;color:inherit;background:#1d2029;border:1px solid #ffffff1f;border-radius:8px;padding:7px 11px;cursor:pointer}
  #ckt button:hover{border-color:#d4a843}#ckt button.on{background:#d4a843;color:#14161c}#ckt button.red{background:#5c1f24}
  #ckt input{width:100%;box-sizing:border-box;cursor:text}#ckt main{overflow:auto;padding:12px;flex:1}
  #ckt .row{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0}#ckt h4{margin:14px 0 6px;color:#d4a843}
  #ckt .card{background:#1a1d25;border-radius:10px;padding:8px 10px;margin:6px 0;overflow-wrap:anywhere}#ckt .card.link{cursor:pointer}
  #ckt .status{padding:8px 12px;border-top:1px solid #ffffff14;color:#d4a843}
  .ckt-x *{outline:1px solid #ff4d6d66}`));

  const panel = $('div'), nav = $('nav'), main = $('main'), status = $('div', 'Готов', 'status'); panel.id = 'ckt'; panel.hidden = true; panel.append(nav, main, status);
  const fab = $('button', '🛠'); fab.id = 'ckt-btn'; fab.title = 'Админ-инструменты (Ctrl+Shift+K)'; fab.onclick = () => { panel.hidden = !panel.hidden; };
  document.body.append(panel, fab);

  const say = (t) => { status.textContent = t; };
  const run = async (fn) => { try { await fn(); } catch (e) { say(e.message); } };
  const btn = (where, label, fn, cls) => { const b = $('button', label, cls); b.onclick = () => run(() => fn(b)); where.append(b); return b; };
  const row = () => { const r = $('div', undefined, 'row'); main.append(r); return r; };
  const cards = (list, pick) => {
    if (!list.length) return main.append($('div', 'Пока пусто', 'card'));
    list.forEach(o => { const c = $('div', Object.entries(o).filter(([, v]) => v !== null && v !== '' && typeof v !== 'object').map(([k, v]) => k + ': ' + v).join(' | '), 'card'); if (pick) { c.classList.add('link'); c.onclick = () => run(() => pick(o)); } main.append(c); });
  };
  const fromUrl = () => decodeURIComponent((location.pathname.match(/^\/profile\/([^/]+)/) || [])[1] || '');
  let current = fromUrl(), view = 0;

  const views = {
    'Игрок': async (id) => {
      const inp = $('input'); inp.placeholder = 'Ник игрока и Enter'; inp.value = current;
      inp.onkeydown = e => { if (e.key === 'Enter') { current = inp.value.trim(); show('Игрок'); } }; main.append(inp);
      if (!current) return main.append($('div', 'Впиши ник или сделай Alt+клик по ссылке на профиль в любом месте сайта.', 'card'));
      const u = encodeURIComponent(current), acts = row();
      const act = (label, path, body, cls) => btn(acts, label, async () => { if (!confirm(label + ': ' + current + '?')) return; await post(path, { username: current, ...body }); say(label + ': выполнено'); show('Игрок'); }, cls);
      act('Бан', '/admin/ban', {}, 'red'); act('Разбан', '/admin/unban'); act('Теневой бан', '/admin/shadowban', {}, 'red'); act('Снять теневой', '/admin/unshadowban');
      act('Бан по IP', '/admin/ipban', {}, 'red'); act('Полный разбан', '/admin/unban-full'); act('Мут в чате на час', '/admin/chat-ban', { durationMinutes: 60 }); act('Удалить его сообщения', '/admin/chat/user/' + u, {}, 'red');
      act('VIP на 30 дней', '/admin/vip/grant', { days: 30 }); act('Забрать VIP', '/admin/vip/revoke');
      btn(acts, 'Профиль', () => { location.href = '/profile/' + u; });
      const [all, info] = await Promise.all([get('/admin/users'), get('/admin/cockpit/user/' + u)]);
      if (id !== view) return;
      const me = all.find(x => x.username.toLowerCase() === current.toLowerCase());
      main.append($('h4', 'Досье')); cards(me ? Object.entries(me).filter(([, v]) => v !== null && v !== '').map(([k, v]) => ({ [k]: typeof v === 'object' ? JSON.stringify(v).slice(0, 300) : v })) : []);
      main.append($('h4', 'IP и устройства')); cards(info.signals);
      main.append($('h4', 'Последние действия')); cards(info.events);
    },
    'Все игроки': async (id) => {
      const all = await get('/admin/users'); if (id !== view) return;
      const inp = $('input'); inp.placeholder = 'Поиск по любому полю'; main.append(inp);
      const r = row(), box = $('div'); main.append(box); let list = all;
      const draw = () => { const q = inp.value.toLowerCase(); box.replaceChildren(); list.filter(x => JSON.stringify(x).toLowerCase().includes(q)).slice(0, 100).forEach(x => { const c = $('div', `${x.username} | рейтинг ${x.rating}${x.banned ? ' | бан' : ''}`, 'card link'); c.onclick = () => { current = x.username; show('Игрок'); }; box.append(c); }); };
      inp.oninput = draw;
      btn(r, 'Все', () => { list = all; draw(); }); btn(r, 'Забаненные', () => { list = all.filter(x => x.banned || x.shadowBanned); draw(); });
      btn(r, 'Слабые', () => { list = [...all].sort((a, b) => a.rating - b.rating); draw(); }); btn(r, 'Сильные', () => { list = [...all].sort((a, b) => b.rating - a.rating); draw(); });
      draw(); say('Игроков: ' + all.length);
    },
    'Эфир': async (id) => {
      const d = await get('/admin/cockpit'); if (id !== view) return;
      btn(row(), 'Обновить', () => show('Эфир'));
      main.append($('h4', 'Сейчас онлайн')); cards(d.online.map(u => ({ игрок: u })), o => { current = o.игрок; show('Игрок'); });
      main.append($('h4', 'Действия')); cards(d.feed.slice(0, 60).map(e => ({ когда: new Date(e.ts).toLocaleTimeString(), кто: e.actor, что: e.type, ip: e.ip })), o => { if (o.кто) { current = o.кто; show('Игрок'); } });
    },
    'Сервер': async (id) => {
      const d = await get('/admin/cockpit'); if (id !== view) return;
      const r = row(); btn(r, 'Обновить', () => show('Сервер')); btn(r, 'Открыть кабину', () => { location.href = '/admin'; });
      btn(r, 'Пинг', async () => { const t = performance.now(); await get('/admin/cockpit/me'); say('Ответ за ' + Math.round(performance.now() - t) + ' мс'); });
      cards(Object.entries({ ...d.gauges, ...d.system }).map(([k, v]) => ({ [k]: v })));
      main.append($('h4', 'Ошибки сервера')); cards(d.console);
    },
    'Связь': async () => {
      const inp = $('input'); inp.placeholder = 'Текст системного сообщения'; main.append(inp); const r = row();
      const send = async (to) => { if (!to) return say('Сначала выбери игрока'); if (!confirm('Отправить: ' + to + '?')) return; await post('/admin/system-message', { to, text: inp.value }); say('Отправлено'); };
      btn(r, 'Выбранному игроку', () => send(current)); btn(r, 'Всем', () => send('all'), 'red');
    },
    'Страница': async () => {
      const r = row();
      btn(r, 'Скопировать ссылку', async () => { await navigator.clipboard.writeText(location.href); say('Ссылка скопирована'); });
      btn(r, 'Контуры блоков', () => document.documentElement.classList.toggle('ckt-x'));
      btn(r, 'Править текст (только у себя)', (b) => { document.designMode = document.designMode === 'on' ? 'off' : 'on'; b.classList.toggle('on'); });
      btn(r, 'Перезагрузить', () => location.reload()); btn(r, 'Наверх', () => scrollTo(0, 0)); btn(r, 'Вниз', () => scrollTo(0, document.body.scrollHeight));
      const n = performance.getEntriesByType('navigation')[0];
      cards([{ путь: location.pathname }, { 'загрузка, мс': Math.round(n?.duration || 0) }, { запросов: performance.getEntriesByType('resource').length }, { элементов: document.getElementsByTagName('*').length }, { экран: innerWidth + '×' + innerHeight }]);
      main.append($('h4', 'Ошибки JS на этой странице')); cards(errors);
    },
  };

  async function show(name) {
    const id = ++view; main.replaceChildren(); panel.hidden = false; say(name);
    [...nav.children].forEach(b => b.classList.toggle('on', b.textContent === name));
    await run(() => views[name](id));
  }
  Object.keys(views).forEach(n => btn(nav, n, () => show(n))); btn(nav, '✕', () => { panel.hidden = true; });
  show(current ? 'Игрок' : 'Эфир').then(() => { panel.hidden = true; });
  addEventListener('keydown', e => { if (e.ctrlKey && e.shiftKey && e.code === 'KeyK') { e.preventDefault(); panel.hidden = !panel.hidden; } if (e.key === 'Escape') panel.hidden = true; });
  addEventListener('click', e => {
    const m = e.altKey && e.target.closest('a[href*="/profile/"]')?.getAttribute('href').match(/\/profile\/([^/?#]+)/);
    if (!m) return; e.preventDefault(); e.stopPropagation(); current = decodeURIComponent(m[1]); show('Игрок');
  }, true);
})();
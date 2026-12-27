// routes/cockpit.js — данные для вкладки «Кабина»
const os = require('os');
const fs = require('fs');
const { db, io, onlineUsers, bannedIPs, bannedDevices, authMiddleware, requireAdmin } = require('../core');
const { isSiteOwner } = require('./_shared');

// последние ошибки и предупреждения процесса (в памяти, до перезапуска)
const consoleLog = [];
for (const level of ['error', 'warn']) {
  const orig = console[level].bind(console);
  console[level] = (...a) => {
    consoleLog.unshift({ time: new Date().toISOString(), level, text: a.map(x => x?.stack || String(x)).join(' ').slice(0, 400) });
    consoleLog.length = Math.min(consoleLog.length, 100);
    orig(...a);
  };
}

const q = (sql) => db(sql).then(r => r.rows).catch(e => [{ ошибка: e.message }]);
const mb = (b) => Math.round(b / 1048576) + ' МБ';
const since = "FROM audit_events WHERE ts > now() - interval '24 hours'";
const top = (col) => q(`SELECT ${col} AS key, COUNT(*)::int AS n ${since} AND ${col} IS NOT NULL GROUP BY 1 ORDER BY 2 DESC LIMIT 15`);

module.exports = function register(app) {
  app.get('/api/admin/cockpit/me', authMiddleware, async (req, res) => {
    await requireAdmin(req, res, async () => res.json({ admin: true }));
  });

  app.get('/api/admin/cockpit/user/:name', authMiddleware, async (req, res) => {
    await requireAdmin(req, res, async () => {
      const name = String(req.params.name).toLowerCase();
      const [events, signals] = await Promise.all([
        db('SELECT ts, type, actor, target, ip FROM audit_events WHERE actor=$1 OR target=$1 ORDER BY id DESC LIMIT 50', [name]),
        db('SELECT kind, value, hits, last_seen FROM user_signals WHERE username=$1 ORDER BY last_seen DESC LIMIT 30', [name]),
      ]);
      res.json({ events: events.rows, signals: signals.rows });
    });
  });

  app.get('/api/admin/cockpit', authMiddleware, async (req, res) => {
    await requireAdmin(req, res, async () => {
      let disk = '—';
      try { const s = fs.statfsSync('/'); disk = mb(s.bavail * s.bsize) + ' из ' + mb(s.blocks * s.bsize); } catch {}
      const [dbi, tables, queries, feed, types, actors, ips, urls, statuses, hourly, users] = await Promise.all([
        q(`SELECT pg_size_pretty(pg_database_size(current_database())) AS size,
             (SELECT COUNT(*) FROM pg_stat_activity WHERE datname=current_database())::int AS conns, version() AS v`),
        q(`SELECT relname AS "таблица", n_live_tup::int AS "строк≈", n_tup_ins::int AS "вставок", n_tup_upd::int AS "изменений",
             n_tup_del::int AS "удалений", pg_size_pretty(pg_total_relation_size(relid)) AS "размер"
           FROM pg_stat_user_tables ORDER BY pg_total_relation_size(relid) DESC`),
        q(`SELECT pid, state, EXTRACT(EPOCH FROM now()-query_start)::int AS "сек", LEFT(query,120) AS "запрос"
           FROM pg_stat_activity WHERE datname=current_database() AND pid<>pg_backend_pid() ORDER BY query_start DESC NULLS LAST LIMIT 20`),
        q(`SELECT ts, type, actor, target, ip, meta, ua FROM audit_events ORDER BY id DESC LIMIT 150`),
        top('type'), top('actor'), top('ip'), top("meta->>'url'"), top("meta->>'status'"),
        q(`SELECT to_char(date_trunc('hour', ts),'HH24:00') AS key, COUNT(*)::int AS n ${since} GROUP BY date_trunc('hour', ts) ORDER BY date_trunc('hour', ts)`),
        q(`SELECT COUNT(*)::int AS n FROM users`),
      ]);
      const m = process.memoryUsage();
      res.json({
        gauges: {
          'Онлайн': onlineUsers.size, 'Сокеты': io.engine.clientsCount, 'Игроков всего': users[0]?.n,
          'Загрузка CPU, %': Math.min(100, Math.round(os.loadavg()[0] / os.cpus().length * 100)),
          'Память сервера, %': Math.round((1 - os.freemem() / os.totalmem()) * 100),
          'Соединения с БД': dbi[0]?.conns,
        },
        system: {
          'Аптайм сайта, мин': Math.round(process.uptime() / 60), 'Аптайм сервера, ч': Math.round(os.uptime() / 3600),
          'Node': process.version, 'PID': process.pid, 'Память Node': mb(m.rss), 'Heap': mb(m.heapUsed),
          'Load 1/5/15': os.loadavg().map(x => x.toFixed(2)).join(' / '), 'Ядер': os.cpus().length,
          'ОЗУ свободно': mb(os.freemem()), 'Диск свободно': disk, 'ОС': os.type() + ' ' + os.release(),
          'Хост': os.hostname(), 'Размер БД': dbi[0]?.size, 'PostgreSQL': String(dbi[0]?.v).split(' ')[1],
          'Банов по IP': bannedIPs.size, 'Банов устройств': bannedDevices.size,
        },
        online: [...onlineUsers],
        feed, hourly, types, actors, ips, urls, statuses, tables, queries,
        console: isSiteOwner(req.user) ? consoleLog : [],
      });
    });
  });
};
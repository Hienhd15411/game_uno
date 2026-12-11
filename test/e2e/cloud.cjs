// Kiểm thử chơi qua máy chủ (Supabase Realtime) bằng trình duyệt thật.
// Cần một Supabase có Realtime: SUPA_URL, SUPA_KEY (publishable/anon key).
//   Cục bộ: npx supabase start  → SUPA_URL=http://127.0.0.1:54321 SUPA_KEY=<publishable key> node test/e2e/cloud.cjs
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const URL_ = process.env.SUPA_URL, KEY = process.env.SUPA_KEY;
if (!URL_ || !KEY) { console.log('Bỏ qua: thiếu SUPA_URL / SUPA_KEY'); process.exit(0); }
const ROOT = path.resolve(__dirname, '../..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      if (u === '/src/config.js') { res.writeHead(200, { 'Content-Type': 'text/javascript' }); res.end(`window.NOU_CONFIG=${JSON.stringify({ supabaseUrl: URL_, supabaseKey: KEY })};`); return; }
      const f = path.join(ROOT, u === '/' ? 'index.html' : u);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve(srv));
  });
}

const results = [];
const check = (name, cond, info = '') => { results.push(cond); console.log(`${cond ? '✔' : '✘'} ${name}${info ? ' — ' + info : ''}`); };

(async () => {
  const srv = await serve();
  const BASE = `http://127.0.0.1:${srv.address().port}/`;
  console.log('CLOUD NoU —', BASE, '→', URL_);
  const b = await chromium.launch();
  const errors = [];
  const ctx = async (opt = {}) => {
    const c = await b.newContext(opt);
    await c.route(/fonts\.(googleapis|gstatic)\.com|cdn\.jsdelivr\.net/, (r) => r.abort());
    return c;
  };
  const page = async (c, name) => {
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
    return p;
  };
  const body = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
  const mkHost = async (c) => {
    const h = await page(c, 'host');
    await h.goto(BASE + '?debug=1'); await h.fill('#nm', 'Chu'); await h.click('#create');
    await h.waitForURL(/room=/, { timeout: 20000 });
    return [h, new URL(h.url()).searchParams.get('room')];
  };
  const join = async (c, code, name, how = 'link') => {
    const g = await page(c, name);
    if (how === 'link') { await g.goto(BASE + '?debug=1&room=' + code); await g.fill('#nm', name); await g.click('#join-direct'); }
    else { await g.goto(BASE + '?debug=1'); await g.fill('#nm', name); await g.fill('#code', code.toLowerCase()); await g.click('#join'); }
    return g;
  };
  const joined = (g, ms) => g.waitForFunction(() => !/Đang vào phòng/.test(document.body.innerText), null, { timeout: ms }).then(() => true, () => false);
  const v = (p) => p.evaluate(() => window.__nou && window.__nou.view && { turn: window.__nou.view.turn, you: window.__nou.view.you, drawn: window.__nou.view.drawn, phase: window.__nou.view.phase, hand: window.__nou.view.hand.length, n: window.__nou.view.events && window.__nou.view.events.length });
  // Chơi N lượt: ai tới lượt thì rút (và bỏ lượt nếu cần) — kiểm tra hành động đi 2 chiều qua máy chủ
  async function playTurns(pages, n) {
    let done = 0;
    for (let i = 0; i < n * 20 && done < n; i++) {
      for (const p of pages) {
        const s = await v(p).catch(() => null);
        if (!s || s.phase !== 'play' || s.turn !== s.you) continue;
        await p.evaluate((d) => window.__nou.room.sendAct(d ? { a: 'pass' } : { a: 'draw' }), s.drawn != null);
        done++;
      }
      await sleep(300);
    }
    return done;
  }

  try {
    const [h, code] = await mkHost(await ctx());
    check('tạo phòng qua máy chủ', /^[A-Z0-9]{4}$/.test(code), code);
    const gc = await ctx({ isMobile: true, hasTouch: true, viewport: { width: 390, height: 800 } });
    const g1 = await join(gc, code, 'Link');
    await joined(g1, 20000);
    const g2 = await join(await ctx(), code, 'Ma', 'code');
    await joined(g2, 20000);
    await sleep(800);
    check('vào bằng link mời', (await body(h)).includes('Link') && (await body(g1)).includes('(bạn)'));
    check('vào bằng nhập mã (gõ chữ thường)', (await body(h)).includes('Ma') && (await body(g2)).includes('(bạn)'));

    // Khách vào lúc chủ phòng đang ở app khác, chủ quay lại sau 12s
    const hc2 = await ctx(); const [h2, code2] = await mkHost(hc2);
    await h2.close();
    const g3 = await join(await ctx(), code2, 'Cho');
    await sleep(12000);
    const waiting = await body(g3);
    const h2b = await page(hc2, 'host2'); await h2b.goto(BASE + '?debug=1&room=' + code2 + '&host=1');
    const ok3 = await joined(g3, 30000);
    await sleep(800);
    check('khách chờ chủ phòng quay lại', ok3 && (await body(h2b)).includes('Cho'), (waiting.match(/Chưa thấy phòng[^.]*…/) || ['(không có dòng trạng thái)'])[0]);

    const g4 = await join(await ctx(), 'ZZZ9', 'Sai');
    await joined(g4, 45000);
    check('mã không tồn tại → báo rõ', /Không thấy phòng/.test(await body(g4)), await g4.textContent('#err'));

    await h.click('#start');
    check('bắt đầu ván, khách nhận bài', await g1.waitForSelector('#hand .hc', { timeout: 15000 }).then(() => true, () => false));
    const t = await playTurns([h, g1, g2], 9);
    const sv = [await v(h), await v(g1), await v(g2)];
    check('chơi 9 lượt qua máy chủ, 3 máy cùng lượt', t >= 9 && sv.every((x) => x.turn === sv[0].turn), `lượt đã đi: ${t}`);

    // Khách F5 giữa ván → vào lại đúng ghế, giữ bài
    const before = (await v(g2)).hand;
    await g2.goto(BASE + '?debug=1&room=' + code); await g2.fill('#nm', 'Ma').catch(() => {});
    if (await g2.$('#join-direct')) await g2.click('#join-direct');
    const back = await g2.waitForSelector('#hand .hc', { timeout: 30000 }).then(() => true, () => false);
    await sleep(600);
    check('khách F5 giữa ván vào lại đúng ghế', back && (await v(g2)).hand === before && !(await body(h)).includes('Ma (2)'), `bài: ${before} → ${back ? (await v(g2)).hand : '?'}`);

    // Chủ phòng F5 giữa ván → mở lại phòng, khách tự nối lại, chơi tiếp
    await h.goto(BASE + '?debug=1&room=' + code + '&host=1'); // = F5 (URL giữ debug)
    const hostBack = await h.waitForSelector('#hand .hc', { timeout: 30000 }).then(() => true, () => false);
    const g1Back = await g1.waitForFunction(() => !/Mất kết nối/.test(document.body.innerText) && document.querySelector('#hand .hc'), null, { timeout: 45000 }).then(() => true, () => false);
    const t2 = await playTurns([h, g1, g2], 3);
    check('chủ phòng F5 giữa ván, mọi người chơi tiếp', hostBack && g1Back && t2 >= 3, `lượt sau F5: ${t2}`);

    // Khách không nhận được view của người khác (kênh riêng)
    const leaked = await g1.evaluate(() => (window.__nou.view.players || []).some((p) => p.id !== window.__nou.view.you && Array.isArray(p.hand)));
    check('khách không thấy bài người khác', !leaked);
  } catch (e) {
    console.log('✘ lỗi:', e.message); results.push(false);
  }
  check('không lỗi JS', errors.length === 0, errors.slice(0, 3).join(' | '));
  await b.close(); srv.close();
  const fail = results.filter((x) => !x).length;
  console.log(`\n${results.length - fail}/${results.length} đạt`);
  process.exit(fail ? 1 : 0);
})();

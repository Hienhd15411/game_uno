// Kiểm thử kết nối P2P thật (WebRTC qua PeerJS) với máy chủ ghép phòng chạy cục bộ.
// Chạy: npm i --no-save playwright@1.63.0 peer@1.0.2 peerjs@1.5.4 && node test/e2e/p2p.cjs
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');
const { PeerServer } = require('peer');

const ROOT = path.resolve(__dirname, '../..');
const LIB = fs.readFileSync(path.join(path.dirname(require.resolve('peerjs')), 'peerjs.min.js'));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg' };
const BROKER = Number(process.env.P2P_PORT || 9100);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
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
  await new Promise((r) => PeerServer({ port: BROKER, host: '127.0.0.1', path: '/' }, r));
  const srv = await serve();
  const BASE = `http://127.0.0.1:${srv.address().port}/`;
  const P = `&peer=127.0.0.1:${BROKER}`;
  console.log('P2P NoU —', BASE, 'broker :' + BROKER);
  const b = await chromium.launch();
  // Trình duyệt không được dùng UDP → giống mạng chặn kết nối trực tiếp
  const bBlocked = await chromium.launch({ args: ['--force-webrtc-ip-handling-policy=disable_non_proxied_udp'] });
  const ctx = async (br, opt = {}) => {
    const c = await br.newContext(opt);
    await c.route(/cdn\.jsdelivr\.net\/npm\/peerjs/, (r) => r.fulfill({ body: LIB, contentType: 'text/javascript' }));
    await c.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.abort());
    return c;
  };
  const body = async (p) => (await p.innerText('body')).replace(/\s+/g, ' ');
  const mkHost = async (c) => {
    const h = await c.newPage();
    await h.goto(BASE + '?x=1' + P); await h.fill('#nm', 'Chu'); await h.click('#create');
    await h.waitForURL(/room=/);
    return [h, new URL(h.url()).searchParams.get('room')];
  };
  const join = async (c, code, name, how = 'link') => {
    const g = await c.newPage();
    if (how === 'link') { await g.goto(BASE + '?room=' + code + P); await g.fill('#nm', name); await g.click('#join-direct'); }
    else { await g.goto(BASE + '?x=1' + P); await g.fill('#nm', name); await g.fill('#code', code.toLowerCase()); await g.click('#join'); }
    return g;
  };
  const joined = (g, ms) => g.waitForFunction(() => !/Đang vào phòng/.test(document.body.innerText), null, { timeout: ms }).then(() => true, () => false);

  try {
    const [h, code] = await mkHost(await ctx(b));
    const g1 = await join(await ctx(b, { isMobile: true, hasTouch: true, viewport: { width: 390, height: 800 } }), code, 'Link');
    await joined(g1, 20000);
    const g2 = await join(await ctx(b), code, 'Ma', 'code');
    await joined(g2, 20000);
    await sleep(500);
    check('vào bằng link mời', (await body(h)).includes('Link') && (await body(g1)).includes('(bạn)'));
    check('vào bằng nhập mã (gõ chữ thường)', (await body(h)).includes('Ma') && (await body(g2)).includes('(bạn)'));

    // Chủ phòng sang app khác để gửi mã (trang bị dừng) → khách vẫn chờ được, chủ quay lại là vào
    const hc2 = await ctx(b); const [h2, code2] = await mkHost(hc2);
    await h2.close(); await sleep(1500);
    const g3 = await join(await ctx(b), code2, 'Cho');
    await sleep(9000);
    const waiting = await body(g3);
    await sleep(9000);
    const h2b = await hc2.newPage(); await h2b.goto(BASE + '?room=' + code2 + '&host=1' + P);
    const ok3 = await joined(g3, 30000);
    await sleep(800);
    check('khách chờ chủ phòng quay lại sau 18s', ok3 && (await body(h2b)).includes('Cho'), (waiting.match(/Chưa thấy phòng[^.]*…/) || ['(không có dòng trạng thái)'])[0]);

    const g4 = await join(await ctx(b), 'ZZZZ', 'Sai');
    await joined(g4, 40000);
    check('mã không tồn tại → báo rõ', /Không thấy phòng/.test(await body(g4)), await g4.textContent('#err'));

    const g5 = await join(await ctx(bBlocked), code, 'Chan');
    await joined(g5, 45000);
    check('mạng chặn P2P → báo rõ', /chặn kết nối trực tiếp/.test(await body(g5)), await g5.textContent('#err').catch(() => ''));

    await h.click('#start');
    check('bắt đầu ván, khách nhận bài qua P2P', await g1.waitForSelector('#hand .hc', { timeout: 15000 }).then(() => true, () => false));
  } catch (e) {
    console.log('✘ lỗi:', e.message); results.push(false);
  }
  await b.close(); await bBlocked.close(); srv.close();
  const fail = results.filter((x) => !x).length;
  console.log(`\n${results.length - fail}/${results.length} đạt`);
  process.exit(fail ? 1 : 0);
})();

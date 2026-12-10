// QC bot: chơi trọn ván như người thật trên nhiều cỡ màn hình, soi lỗi UX ở MỌI khung hình.
// Chạy: node test/qc/qc.cjs  [QC_GAMES=2] [QC_OUT=test/qc/out]
// Kết quả: báo cáo test/qc/out/report.md + ảnh chụp từng lỗi (lần đầu gặp) + ảnh mẫu mỗi màn hình.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium, devices } = require('playwright');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.resolve(process.env.QC_OUT || path.join(__dirname, 'out'));
const GAMES = Number(process.env.QC_GAMES || 2);
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.mp3': 'audio/mpeg' };

const ALL_VIEWPORTS = [
  { name: 'iphone-13', ...devices['iPhone 13'] },
  { name: 'android-nho', viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 },
  { name: 'ipad', viewport: { width: 820, height: 1180 }, hasTouch: true, isMobile: true },
  { name: 'laptop', viewport: { width: 1366, height: 768 } },
];
const VIEWPORTS = process.env.QC_ONLY ? ALL_VIEWPORTS.filter((v) => process.env.QC_ONLY.split(',').includes(v.name)) : ALL_VIEWPORTS;
const ARENAS = ['forest', 'volcano', 'ocean', 'sky', 'noel'];

// ---- Các luật QC, chạy trong trang ở mỗi requestAnimationFrame ----
function monitor() {
  const seen = new Map();
  const since = new Map();
  window.__qc = [];
  const report = (code, msg) => {
    const k = code + '|' + msg.replace(/-?\d+(\.\d+)?px/g, '#');
    if (seen.has(k)) return;
    seen.set(k, 1);
    window.__qc.push({ code, msg, t: Math.round(performance.now()) });
  };
  const inside = (r, b, pad = 0.5) => r.left >= b.left - pad && r.right <= b.right + pad && r.top >= b.top - pad && r.bottom <= b.bottom + pad;
  const tappable = (el) => {
    const r = el.getBoundingClientRect();
    for (const fy of [0.5, 0.35, 0.65]) for (let fx = 0.08; fx < 1; fx += 0.12) {
      const h = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
      if (h && el.contains(h)) return true;
    }
    return false;
  };
  const tick = () => {
    requestAnimationFrame(tick);
    if (document.querySelector('.overlay, .popover')) { checkSheets(); return; }
    const vp = { left: 0, top: 0, right: innerWidth, bottom: innerHeight };
    if (document.documentElement.scrollWidth > innerWidth + 1) report('TRAN_NGANG', `trang rộng ${document.documentElement.scrollWidth}px > ${innerWidth}px`);
    const hand = document.querySelector('#hand');
    if (!hand) return;
    const hr = hand.getBoundingClientRect();
    const scroll = hand.classList.contains('scroll');
    const moving = (b) => b.getAnimations().length || b.parentElement.getAnimations().length || b.classList.contains('incoming');
    // nhãn trên lá (Đánh / + Kèm / Chen!) không được bị cắt
    document.querySelectorAll('#tips .tip').forEach((t) => {
      const r = t.getBoundingClientRect();
      if (!inside(r, vp)) report('NHAN_BI_CAT', `nhãn "${t.textContent}" ra ngoài màn hình (trái ${Math.round(r.left)}px, phải ${Math.round(r.right)}px, trên ${Math.round(r.top)}px; màn ${innerWidth}px)`);
      const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (h !== t) report('NHAN_BI_CHE', `nhãn "${t.textContent}" bị ${h ? h.tagName.toLowerCase() + '.' + String(h.className.baseVal ?? h.className).trim() : 'gì đó'} che`);
    });
    // lá có nhãn (đang thấy trên màn hình) thì nhãn phải hiện
    document.querySelectorAll('#hand .hc[data-tip]').forEach((b) => {
      if (moving(b)) return;
      const r = b.getBoundingClientRect();
      const cx = r.left + r.width / 2;
      if (cx < Math.max(0, hr.left) || cx > Math.min(innerWidth, hr.right)) return;
      if (!document.querySelector(`#tips .tip[data-id="${b.parentElement.dataset.id}"]`)) report('NHAN_THIEU', `lá ${b.parentElement.dataset.id} thiếu nhãn "${b.dataset.tip}"`);
    });
    // lá trên tay không được tràn khỏi màn hình (trừ khi tay bài đang cuộn ngang)
    document.querySelectorAll('#hand .hc').forEach((b) => {
      if (moving(b) || b.classList.contains('dragging')) return;
      const r = b.getBoundingClientRect();
      if (r.bottom > innerHeight + 0.5) report('LA_TRAN_DAY', `lá ${b.parentElement.dataset.id} lòi khỏi đáy màn hình ${Math.round(r.bottom - innerHeight)}px`);
      if (!scroll && (r.left < -0.5 || r.right > innerWidth + 0.5)) report('LA_TRAN_NGANG', `lá ${b.parentElement.dataset.id} lòi khỏi mép màn hình (trái ${Math.round(r.left)}px, phải ${Math.round(r.right)}px / ${innerWidth}px, ${hand.children.length} lá, ${b.className})`);
    });
    // lá đánh được / đánh kèm được phải chạm được (không bị lá khác che hết)
    document.querySelectorAll('#hand .hc.ok, #hand .hc.mate, #hand .hc.jump, #hand .hc.sel').forEach((b) => {
      if (moving(b)) return; // đang bay/trượt
      const br = b.getBoundingClientRect();
      if (scroll && (br.left < Math.max(0, hr.left) || br.right > Math.min(innerWidth, hr.right))) return; // phải cuộn mới thấy — bình thường
      if (!tappable(b)) {
        const r = b.getBoundingClientRect();
        const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        const who = h ? `${h.tagName.toLowerCase()}.${String(h.className.baseVal ?? h.className).trim().replace(/\s+/g, '.')}${h.closest('.slot') ? ' (lá ' + h.closest('.slot').dataset.id + ')' : ''}` : 'ngoài màn hình';
        report('KHONG_CHAM_DUOC', `lá ${b.parentElement.dataset.id} (${b.className}) bị che, không có điểm nào chạm được — che bởi ${who}; lá ở ${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}×${Math.round(r.height)}`);
      }
    });
    // lá mới không được kẹt ở trạng thái ẩn
    const now = performance.now();
    document.querySelectorAll('#hand .hc.incoming').forEach((b) => {
      if (!since.has(b)) since.set(b, now);
      else if (now - since.get(b) > 4500) report('LA_KET_AN', `lá ${b.parentElement.dataset.id} ẩn quá 4,5 giây sau khi rút`);
    });
    // lá bay: phải giữ 3D (không opacity < 1) để không lộ mặt khi lật, và không được kẹt
    document.querySelectorAll('#fx-layer .flyer').forEach((f) => {
      if (!since.has(f)) since.set(f, now);
      else if (now - since.get(f) > 3500) report('LA_BAY_KET', 'lá bay không biến mất sau 3,5 giây');
      if (f.querySelector('.flip3d')) {
        const cs = getComputedStyle(f);
        if (cs.transformStyle !== 'preserve-3d' || Number(cs.opacity) < 1) report('LAT_LO_MAT', 'lá đang lật bị dẹt 3D → lộ mặt bài trước khi lật');
      }
    });
    // nút thao tác đủ lớn để chạm
    document.querySelectorAll('#actions .btn, .topbar .btn, .catch-btn').forEach((b) => {
      const r = b.getBoundingClientRect();
      if (r.width && (r.height < 34 || r.width < 34)) report('NUT_NHO', `nút "${(b.textContent || b.getAttribute('aria-label')).trim()}" chỉ ${Math.round(r.width)}×${Math.round(r.height)}px`);
    });
    // chữ có emoji trên nút (giao diện đã chuyển sang icon SVG)
    document.querySelectorAll('.topbar, #actions').forEach((el) => {
      if (/\p{Extended_Pictographic}/u.test(el.textContent)) report('EMOJI_UI', 'nút giao diện còn emoji');
    });
  };
  function checkSheets() {
    document.querySelectorAll('.overlay[data-dismiss]').forEach((o) => {
      if (!o.querySelector('.sheet-x')) report('KHONG_NUT_DONG', `bảng "${(o.querySelector('h2') || {}).textContent || '?'}" không có nút đóng`);
    });
    document.querySelectorAll('.sheet, .popover').forEach((s) => {
      if (s.getAnimations().length || s.parentElement.getAnimations().length) return; // đang trượt lên
      const r = s.getBoundingClientRect();
      if (r.left < -0.5 || r.right > innerWidth + 0.5 || r.top < -0.5 || r.bottom > innerHeight + 0.5) report('BANG_TRAN', `bảng ${s.className} tràn màn hình`);
    });
  }
  addEventListener('DOMContentLoaded', () => requestAnimationFrame(tick));
}

function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = decodeURIComponent(req.url.split('?')[0]);
      const f = path.join(ROOT, u === '/' ? 'index.html' : u);
      if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    });
    srv.listen(0, () => resolve(srv));
  });
}

// Chạm như người: tìm điểm thật sự nằm trên phần tử rồi chạm/bấm vào đó
async function tapSel(p, sel, touch) {
  for (let i = 0; i < 15; i++) {
    const pt = await p.evaluate((q) => {
      const el = document.querySelector(q);
      if (!el) return null;
      el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      const r = el.getBoundingClientRect();
      // chạm vào GIỮA phần đang lộ ra (như người thật), không chạm sát mép:
      // Chrome trên điện thoại tự "nắn" cú chạm sát mép sang phần tử bên cạnh
      for (const fy of [0.55, 0.4, 0.7, 0.25]) {
        const xs = [];
        for (let x = Math.max(0, r.left + 2); x < Math.min(innerWidth, r.right - 2); x += 3) {
          const hit = document.elementFromPoint(x, r.top + r.height * fy);
          if (hit && el.contains(hit)) xs.push(x);
        }
        if (xs.length) return { x: xs[Math.floor(xs.length / 2)], y: r.top + r.height * fy };
      }
      return null;
    }, sel);
    if (pt) { if (touch) await p.touchscreen.tap(pt.x, pt.y); else await p.mouse.click(pt.x, pt.y); return true; }
    await p.waitForTimeout(80);
  }
  return false;
}

async function playGames(p, vp, shots, issues) {
  const touch = !!vp.hasTouch;
  const press = async (sel) => {
    if (!(await p.$(sel))) return false;
    if (await tapSel(p, sel, touch)) return true;
    const who = await p.evaluate((q) => { const r = document.querySelector(q).getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return h ? h.tagName.toLowerCase() + '.' + String(h.className.baseVal ?? h.className).trim() : 'ngoài màn hình'; }, sel);
    issues.push({ code: 'KHONG_CHAM_DUOC', msg: `nút ${sel} bị che bởi ${who}` });
    return false;
  };
  let games = 0;
  const T_END = Date.now() + Number(process.env.QC_SECONDS || 240) * 1000;
  let lastSeq = -1;
  let lastMove = Date.now();
  while (games < GAMES && Date.now() < T_END) {
    const st = await p.evaluate(() => {
      const v = window.__nou && window.__nou.view;
      const s = window.__nou && window.__nou.room && window.__nou.room.state;
      return v && { phase: v.phase, mine: v.phase === 'play' && v.turn === v.you, drawn: v.drawn, pending: v.pending, n: v.hand.length, canArm: v.canArm, seq: s ? s.evSeq : 0, turn: v.turn };
    });
    // ván kẹt = không có sự kiện mới trong 20 giây khi đang chơi
    if (st && st.seq !== lastSeq) { lastSeq = st.seq; lastMove = Date.now(); }
    else if (st && st.phase === 'play' && Date.now() - lastMove > 20000) {
      const ui = await p.evaluate(() => ({ drawn: window.__nou.view.drawn, playable: window.__nou.view.playable, actions: (document.querySelector('#actions') || {}).innerText, ok: document.querySelectorAll('#hand .hc.ok').length, sel: document.querySelectorAll('#hand .hc.sel').length, overlay: (document.querySelector('.overlay h2') || {}).textContent || null, scroll: document.querySelector('#hand').classList.contains('scroll') }));
      issues.push({ code: 'KET_VAN', msg: `ván đứng yên 20 giây (lượt ${st.turn}, phạt ${st.pending}, ${st.n} lá) — ${JSON.stringify(ui).replace(/\n/g, ' / ')}` });
      await p.screenshot({ path: path.join(OUT, `${vp.name}-loi-KET_VAN.png`) });
      break;
    }
    if (!st) { await p.waitForTimeout(200); continue; }
    if (await p.$('.result-sheet')) {
      if (!shots.result) { shots.result = 1; await p.waitForTimeout(700); await p.screenshot({ path: path.join(OUT, `${vp.name}-ket-qua.png`) }); }
      games++;
      if (games >= GAMES) break;
      await tapSel(p, '#again', touch);
      await p.waitForTimeout(600);
      continue;
    }
    if (!st.mine) { await p.waitForTimeout(250); continue; }
    if (!shots.game) { shots.game = 1; await p.screenshot({ path: path.join(OUT, `${vp.name}-ban-choi.png`) }); }
    await p.keyboard.press('Escape').catch(() => {});
    if (st.n === 2 || st.canArm) await press('#a-nou:not([disabled])');
    const okId = await p.evaluate(() => { const b = document.querySelector('#hand .hc.ok'); return b && b.parentElement.dataset.id; });
    if (okId) {
      if (!(await tapSel(p, `#hand .slot[data-id="${okId}"] .hc`, touch))) issues.push({ code: 'KHONG_CHAM_DUOC', msg: `bot QC không chạm được lá ${okId}` });
      await p.waitForTimeout(150);
      // có lá kèm: chạm từng lá kèm (như người), chụp lại combo lần đầu
      for (let k = 0; k < 4; k++) {
        const mate = await p.evaluate(() => { const b = document.querySelector('#hand .hc.mate'); return b && b.parentElement.dataset.id; });
        if (!mate) break;
        if (!(await tapSel(p, `#hand .slot[data-id="${mate}"] .hc`, touch))) { issues.push({ code: 'KHONG_CHAM_DUOC', msg: `không chạm được lá kèm ${mate}` }); break; }
        await p.waitForTimeout(150);
        if (!shots.combo) { shots.combo = 1; await p.screenshot({ path: path.join(OUT, `${vp.name}-chon-combo.png`) }); }
      }
      await press('#a-play');
      await p.waitForTimeout(150);
      if (await p.$('.color-pick button')) { if (!shots.color) { shots.color = 1; await p.screenshot({ path: path.join(OUT, `${vp.name}-chon-mau.png`) }); } await press('.color-pick button'); }
      await p.waitForTimeout(100);
      await press('.target-pick button');
    } else if (await p.$('#a-draw')) {
      await press('#a-draw');
      if (!shots.draw) { shots.draw = 1; await p.waitForTimeout(260); await p.screenshot({ path: path.join(OUT, `${vp.name}-dang-rut.png`) }); }
      await p.waitForTimeout(700);
      await press('#a-pass');
    } else {
      await press('#a-pass');
    }
    await p.waitForTimeout(250);
  }
  return games;
}
const notes = [];

(async () => {
  fs.rmSync(OUT, { recursive: true, force: true }); // xoá ảnh lỗi của lần chạy trước
  fs.mkdirSync(OUT, { recursive: true });
  const srv = await serve();
  const BASE = `http://localhost:${srv.address().port}`;
  const browser = await chromium.launch();
  const all = [];
  console.log(`QC NoU — ${VIEWPORTS.length} màn hình × ${GAMES} ván`);
  for (const [i, vp] of VIEWPORTS.entries()) {
    const { name, ...opts } = vp;
    const ctx = await browser.newContext(opts);
    await ctx.addInitScript(monitor);
    const p = await ctx.newPage();
    const issues = [];
    p.on('pageerror', (e) => issues.push({ code: 'LOI_JS', msg: e.message }));
    const arena = process.env.QC_ARENA || ARENAS[ALL_VIEWPORTS.indexOf(vp) % ARENAS.length];
    await p.goto(BASE + '/?net=local&debug=1');
    await p.fill('#nm', 'QC');
    await p.screenshot({ path: path.join(OUT, `${name}-trang-chu.png`) });
    await p.click('#create');
    await p.waitForSelector('.room-code .code');
    for (let b = 0; b < 3; b++) await p.click('#addbot');
    await p.evaluate((a) => window.__nou.room.setRules({ turnSeconds: 0, arena: a, multi: true, handSize: 5 }), arena);
    await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(OUT, `${name}-sanh.png`), fullPage: true });
    await p.click('#start');
    await p.waitForSelector('.game');
    const shots = {};
    const games = await playGames(p, vp, shots, issues);
    if (games < GAMES && !issues.some((x) => x.code === 'KET_VAN')) notes.push(`${name}: hết giờ khi mới xong ${games}/${GAMES} ván (ván vẫn chạy bình thường, chỉ dài)`);
    const inPage = await p.evaluate(() => window.__qc || []);
    for (const x of [...inPage, ...issues]) {
      if (all.some((y) => y.vp === name && y.code === x.code && y.msg === x.msg)) continue;
      all.push({ vp: name, ...x });
    }
    // chụp lại lần đầu gặp mỗi loại lỗi (ảnh hiện tại — đủ để mở xem bố cục)
    const codes = [...new Set(inPage.map((x) => x.code))];
    for (const c of codes) await p.screenshot({ path: path.join(OUT, `${name}-loi-${c}.png`) });
    console.log(`  ${codes.length || issues.length ? '✘' : '✔'} ${name} (${opts.viewport.width}×${opts.viewport.height}, sân ${arena}): ${games} ván, ${inPage.length + issues.length} lỗi`);
    await ctx.close();
  }
  await browser.close();
  srv.close();
  const md = ['# Báo cáo QC NoU', '', `${VIEWPORTS.length} màn hình × ${GAMES} ván. Ảnh chụp nằm cùng thư mục.`, ''];
  if (notes.length) md.push('Ghi chú:', ...notes.map((n) => '- ' + n), '');
  if (!all.length) md.push('Không phát hiện lỗi.');
  else {
    md.push('| Màn hình | Mã lỗi | Chi tiết |', '|---|---|---|');
    for (const x of all) md.push(`| ${x.vp} | ${x.code} | ${String(x.msg).replace(/\|/g, '/')} |`);
  }
  fs.writeFileSync(path.join(OUT, 'report.md'), md.join('\n') + '\n');
  all.slice(0, 40).forEach((x) => console.log(`    - [${x.vp}] ${x.code}: ${x.msg}`));
  notes.forEach((n) => console.log('    · ' + n));
  console.log(`\nQC: ${all.length} lỗi — báo cáo ${path.relative(process.cwd(), path.join(OUT, 'report.md'))}`);
  process.exit(all.length ? 1 : 0);
})();

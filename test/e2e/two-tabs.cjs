const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 420, height: 860 } });
  const errs = [];
  const host = await ctx.newPage();
  host.on('pageerror', e => errs.push('host: ' + e.message));
  host.on('console', m => { if (m.type() === 'error') errs.push('host console: ' + m.text()); });
  await host.goto('http://localhost:8765/?net=local');
  await host.fill('#nm', 'Hardy');
  await host.click('#create');
  await host.waitForSelector('.room-code .code');
  const code = await host.textContent('.room-code .code');
  const guest = await ctx.newPage();
  guest.on('pageerror', e => errs.push('guest: ' + e.message));
  await guest.goto('http://localhost:8765/?net=local');
  await guest.fill('#nm', 'Minh');
  await guest.fill('#code', code);
  await guest.click('#join');
  await guest.waitForSelector('.seat-list');
  await host.waitForFunction(() => document.querySelectorAll('.seat-list li').length === 2);
  await host.click('#addbot');
  await host.click('#start');
  await host.waitForSelector('.game');
  await guest.waitForSelector('.game');
  await host.waitForTimeout(1500);
  await host.screenshot({ path: (process.argv[2] || '.') + '/host.png' });
  await guest.screenshot({ path: (process.argv[2] || '.') + '/guest.png' });
  // play loop: whoever's turn among humans plays first playable or draws
  for (let i = 0; i < 60; i++) {
    for (const p of [host, guest]) {
      const over = await p.$('.result'); if (over) { console.log('round over at', i); i = 999; break; }
      const ok = await p.$('#hand .hc.ok');
      if (ok) { await ok.click(); const sel = await p.$('#hand .hc.sel'); if (sel) await sel.click();
        const cp = await p.$('.color-pick button'); if (cp) await cp.click(); continue; }
      const d = await p.$('#a-draw'); if (d) { await d.click(); continue; }
      const pass = await p.$('#a-pass'); if (pass) await pass.click();
    }
    await host.waitForTimeout(700);
  }
  await host.screenshot({ path: (process.argv[2] || '.') + '/host2.png' });
  const log = await host.evaluate(() => document.querySelector('#hint')?.innerText);
  console.log('hint', log);
  console.log('ERRORS', errs.length, errs.slice(0, 10).join('\n'));
  await b.close();
})();

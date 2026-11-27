const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1360, height: 860 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ok = (n, c) => console.log((c ? 'PASS ' : 'FAIL ') + n);
  const reg = async (name, email, code) => {
    await p.click('.auth-switch button'); await p.fill('input[autocomplete=name]', name); await p.fill('input[type=email]', email);
    await p.fill('input[autocomplete=new-password] >> nth=0', 'secret1'); await p.fill('input[autocomplete=new-password] >> nth=1', 'secret1');
    if (code !== undefined) { await p.getByRole('radio', { name: /Teach/ }).click(); await p.getByLabel(/Instructor access code/).fill(code); }
    await p.click('.auth-submit');
  };
  await p.goto('http://localhost:4173');
  await reg('Fake Prof', 'fake@x.co', 'wrong'); await p.waitForSelector('.auth-error');
  ok('wrong code refused', (await p.textContent('.auth-error')).includes('access code') && !(await p.isVisible('.app-shell')));
  await p.getByLabel(/Instructor access code/).fill('TEACH2026'); await p.click('.auth-submit'); await p.waitForSelector('.app-shell');
  await p.waitForSelector('text=Teach on LearnXP');
  ok('teacher lands on Teach', p.url().includes('#/teach'));
  ok('Teacher badge', (await p.textContent('.role-badge')) === 'Teacher');
  await p.click('.signout-mini'); await p.waitForSelector('.auth-page');
  await reg('Sam Student', 'sam@x.co'); await p.waitForSelector('.app-shell');
  ok('student lands on dashboard, not Teach', (await p.title()).startsWith('Dashboard') && !p.url().includes('teach'));
  ok('Student badge + no Teach menu', (await p.textContent('.role-badge')) === 'Student' && !(await p.isVisible('.sidebar >> text="Teach"')));
  await p.click('.sidebar-bottom >> text=Settings'); await p.waitForSelector('text=Account type: Learner');
  ok('no role switch in Settings', (await p.getByRole('button', { name: /instructor/i }).count()) === 0);
  await p.evaluate(() => { const s = JSON.parse(localStorage.getItem('learnxp-session')); s.role = 'instructor'; localStorage.setItem('learnxp-session', JSON.stringify(s)); });
  await p.reload(); await p.waitForSelector('.app-shell');
  ok('tampered session does not unlock Teach', !(await p.isVisible('.sidebar >> text="Teach"')));
  await p.goto('http://localhost:4173/#/teach'); await p.waitForTimeout(600);
  ok('Teach address refused for student', !(await p.isVisible('text=Teach on LearnXP')));
  await p.setViewportSize({ width: 390, height: 800 }); await p.reload(); await p.waitForSelector('.app-shell');
  ok('no horizontal scroll on phone', await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1));
  console.log('page errors:', errs); await b.close();
})();

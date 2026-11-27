const { chromium } = require('playwright');
const S = process.argv[2];
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1360, height: 860 }, acceptDownloads: true }); const p = await ctx.newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  const ok = (name, cond) => console.log((cond ? 'PASS ' : 'FAIL ') + name);
  await p.goto('http://localhost:4173');
  await p.screenshot({ path: `${S}/shots/auth.png` });
  // second account first (for leaderboard)
  const register = async (name, email) => {
    await p.click('.auth-switch button'); await p.fill('input[autocomplete=name]', name); await p.fill('input[type=email]', email);
    await p.fill('input[autocomplete=new-password] >> nth=0', 'secret1'); await p.fill('input[autocomplete=new-password] >> nth=1', 'secret1'); await p.click('.auth-submit'); await p.waitForSelector('.app-shell');
  };
  await register('Sara Rival', 'sara@x.co'); await p.click('.signout-mini');
  await register('Alex Test', 'a@b.co');
  await p.screenshot({ path: `${S}/shots/dashboard-new.png` });
  // JavaScript Basics: finish every lesson
  await p.click('nav >> text=Courses'); await p.click('.course-card:has-text("JavaScript Basics") .full-button');
  ok('JS details show 5 lessons', (await p.textContent('.detail-facts')).includes('5 lessons'));
  for (let i = 0; i < 5; i++) {
    await p.click('.detail-hero .button-primary');
    if (i === 0) { await p.fill('.lesson-notes textarea', 'remember const'); await p.click('.bookmark-button'); await p.screenshot({ path: `${S}/shots/lesson.png` }); }
    await p.click('.lesson-footer .button-primary');
  }
  ok('5 lessons -> 250 XP', (await p.evaluate(() => JSON.parse(localStorage.getItem('learnxp-progress:a@b.co')).xp)) === 250);
  // quiz with timer on
  await p.click('.sidebar-bottom >> text=Settings'); await p.click('[aria-label="Quiz timer"]'); await p.screenshot({ path: `${S}/shots/settings.png`, fullPage: true });
  await p.click('nav >> text=Courses'); await p.click('.course-card:has-text("JavaScript Basics") .full-button');
  await p.click('.detail-hero .button-primary'); // -> Final quiz
  await p.waitForSelector('.quiz-card');
  ok('timer shown', (await p.textContent('.quiz-hint')).includes('s left'));
  const correct = [2, 3, 2, 1, 2];
  for (let i = 0; i < 5; i++) {
    await p.click(`.quiz-option >> nth=${i === 4 ? 0 : correct[i]}`); // last answer deliberately wrong
    await p.click('.quiz-footer .button-primary'); await p.click('.quiz-footer .button-primary');
  }
  await p.waitForSelector('.result-wrap');
  console.log('result:', (await p.textContent('.result-wrap h2')), '|', (await p.textContent('.result-time-note')));
  ok('course completed', (await p.textContent('.result-wrap h1')).includes('Course completed'));
  await p.screenshot({ path: `${S}/shots/result.png`, fullPage: true });
  await p.click('text=Certificate'); await p.waitForSelector('.certificate');
  ok('certificate has name+course', (await p.textContent('.certificate')).includes('Alex Test') && (await p.textContent('.certificate')).includes('JavaScript Basics'));
  await p.screenshot({ path: `${S}/shots/certificate.png` });
  // streak on dashboard
  await p.click('nav >> text=Dashboard'); ok('streak shown', (await p.textContent('.streak-stat')).includes('1-day streak'));
  // leaderboard
  await p.click('nav >> text=Leaderboard'); await p.waitForSelector('.leaderboard-row'); const rows = await p.$$eval('.leaderboard-row', r => r.map(x => x.innerText.replace(/\n/g, ' ')));
  console.log(rows); ok('leaderboard ranks you first', rows[0].includes('Alex Test (you)'));
  await p.screenshot({ path: `${S}/shots/leaderboard.png` });
  // export -> reset -> import
  await p.click('.sidebar-bottom >> text=Settings');
  const [dl] = await Promise.all([p.waitForEvent('download'), p.getByRole('button',{name:'Export'}).click()]); const path = await dl.path();
  const exported = JSON.parse(require('fs').readFileSync(path, 'utf8')); ok('export has progress', exported.progress.xp === 650 && exported.format === 'LearnXP-export');
  p.once('dialog', d => d.accept()); await p.click('.reset-button'); await p.waitForSelector('.stats-grid');
  ok('reset -> 0 xp', (await p.evaluate(() => JSON.parse(localStorage.getItem('learnxp-progress:a@b.co')).xp)) === 0);
  await p.click('.sidebar-bottom >> text=Settings'); p.once('dialog', d => d.accept()); await p.setInputFiles('input[type=file]', path); await p.waitForSelector('.stats-grid');
  ok('import restores 650 xp + note', (await p.evaluate(() => { const x = JSON.parse(localStorage.getItem('learnxp-progress:a@b.co')); return x.xp === 650 && Object.values(x.notes)[0] === 'remember const'; })));
  // dark mode
  await p.click('.sidebar-bottom >> text=Settings'); await p.click('[aria-label="Dark mode"]'); ok('dark attr set', (await p.evaluate(() => document.documentElement.dataset.theme)) === 'dark');
  await p.click('nav >> text=Dashboard'); await p.screenshot({ path: `${S}/shots/dark-dashboard.png` });
  await p.click('nav >> text=Courses'); await p.screenshot({ path: `${S}/shots/dark-courses.png` });
  await p.click('.signout-mini'); ok('sign out removes dark theme', (await p.evaluate(() => document.documentElement.dataset.theme)) === undefined);
  console.log('page errors:', errs);
  await b.close();
})().catch(e => { console.error('E2E ERROR', e.message.split('\n').slice(0,4).join(' | ')); process.exit(1); });

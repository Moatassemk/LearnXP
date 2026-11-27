const { chromium } = require('playwright');
const S = process.argv[2];
(async () => {
  const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 1360, height: 900 } })).newPage();
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !m.text().includes('ERR_TUNNEL') && errs.push(m.text().slice(0, 200)));
  const ok = (n, c) => console.log((c ? 'PASS ' : 'FAIL ') + n);
  await p.goto('http://localhost:4173');
  const register = async (name, email, role) => {
    await p.click('.auth-switch button'); await p.fill('input[autocomplete=name]', name); await p.fill('input[type=email]', email);
    await p.fill('input[autocomplete=new-password] >> nth=0', 'secret1'); await p.fill('input[autocomplete=new-password] >> nth=1', 'secret1');
    if (role === 'instructor') { await p.click('.role-picker button:has-text("Teach")'); await p.getByLabel(/Instructor access code/).fill('TEACH2026'); }
    await p.click('.auth-submit'); await p.waitForSelector('.app-shell');
  };
  const nav = (t) => p.click(`.sidebar >> text="${t}"`);
  const fillCourse = async (title, lessonCount) => {
    await p.fill('.builder-field:has-text("Title") input >> nth=0', title);
    await p.fill('textarea[placeholder^="What will learners"]', 'Learn the basics of Python step by step.');
    for (let i = 1; i < lessonCount; i++) await p.click('button:has-text("Add lesson")');
    await p.evaluate(() => document.querySelectorAll('details').forEach(d => (d.open = true)));
    const lessons = p.locator('section[aria-labelledby=b-lessons] .builder-item');
    for (let i = 0; i < lessonCount; i++) {
      const l = lessons.nth(i);
      await l.getByLabel('Lesson title').fill(`Lesson ${i + 1} basics`); await l.getByLabel('Introduction').fill('A short intro.');
      await l.getByLabel('Section 1 text').fill('Main explanation of the topic.'); await l.getByLabel('Key concept (optional)').fill('Remember this.');
      await l.getByLabel('Code example (optional)').fill('print("hi")');
    }
    const qs = p.locator('section[aria-labelledby=b-quiz] .builder-item');
    for (let i = 0; i < 3; i++) {
      const q = qs.nth(i); await q.getByLabel('Question', { exact: true }).fill(`Question ${i + 1}?`);
      const opts = q.locator('.builder-option input:not([type=radio])');
      for (let o = 0; o < 4; o++) await opts.nth(o).fill(`Q${i + 1} answer ${o + 1}`);
      if (i === 1) await q.locator('input[type=radio]').nth(2).check();
    }
  };

  // ---- instructor creates a draft + a published course
  await register('Ines Prof', 'ines@x.co', 'instructor');
  ok('Teach nav visible for instructor', await p.isVisible('.sidebar >> text="Teach"'));
  await nav('Teach'); await p.click('button:has-text("New course")');
  await p.fill('.builder-field:has-text("Title") input >> nth=0', 'Secret Draft'); await p.click('button:has-text("Save draft")');
  await p.waitForSelector('.teach-row, .teach-card, :text("Secret Draft")');
  await p.click('button:has-text("New course")');
  await p.click('button:has-text("Save & publish")'); // empty -> must be rejected
  ok('empty publish rejected with errors', await p.isVisible('.notice-error'));
  await p.screenshot({ path: `${S}/shots/builder-errors.png` });
  await fillCourse('Python for Beginners', 2);
  await p.screenshot({ path: `${S}/shots/builder.png`, fullPage: true });
  await p.click('button:has-text("Save & publish")'); await p.waitForSelector('text=Python for Beginners');
  await p.screenshot({ path: `${S}/shots/teach.png` });
  await p.click('.sidebar-bottom .signout-mini, .signout-mini');

  // ---- learner
  await register('Lea Student', 'lea@x.co', 'learner');
  ok('Teach nav hidden for learner', !(await p.isVisible('.sidebar >> text="Teach"')));
  await nav('Courses');
  const cardText = await p.innerText('.courses-grid');
  ok('published course visible with instructor name', cardText.includes('Python for Beginners') && cardText.includes('Ines Prof'));
  ok('draft hidden from learner', !cardText.includes('Secret Draft'));
  await p.click('.course-card:has-text("Python for Beginners") .full-button');
  await p.screenshot({ path: `${S}/shots/custom-details.png` });
  await p.click('button:has-text("Enroll")'); 
  ok('enrolled', (await p.evaluate(() => JSON.parse(localStorage.getItem('learnxp-progress:lea@x.co')).enrolledCourses.length)) === 1);
  for (let i = 0; i < 2; i++) { await p.click('.detail-hero .button-primary'); await p.waitForSelector('.lesson-content'); if (i === 0) ok('lesson shows custom content', (await p.innerText('.lesson-content')).includes('Main explanation')); await p.click('.lesson-footer .button-primary'); }
  await p.click('.detail-hero .button-primary'); await p.waitForSelector('.quiz-card');
  // answers: q1 option0 (correct), q2 option2 (correct), q3 option1 (wrong)
  for (const pick of [0, 2, 1]) { await p.click(`.quiz-option >> nth=${pick}`); await p.click('.quiz-footer .button-primary'); await p.click('.quiz-footer .button-primary'); }
  await p.waitForSelector('.result-wrap');
  console.log('  result:', await p.textContent('.result-wrap h2'), '|', (await p.innerText('.result-wrap')).match(/Passing score[^\n]*\n?[^\n]*/)?.[0]);
  ok('2/3 passes custom quiz and completes course', (await p.innerText('.result-wrap')).toLowerCase().includes('course completed'));
  await p.click('.signout-mini');

  // ---- instructor sees analytics
  await p.fill('input[type=email]', 'ines@x.co'); await p.fill('input[type=password]', 'secret1'); await p.click('.auth-submit'); await p.waitForSelector('.app-shell');
  await nav('Teach'); await p.waitForSelector('text=Python for Beginners');
  await p.evaluate(() => document.querySelectorAll('.teach-details').forEach(d => (d.open = true)));
  const teach = await p.innerText('.page-content');
  console.log('  teach:', teach.replace(/\n+/g, ' | ').slice(-330));
  ok('stats: 1 enrolled / 1 completed', /Enrolled\s*\|?\s*1/.test(teach.replace(/\n/g, ' ')) && teach.includes('Lea Student'));
  await p.screenshot({ path: `${S}/shots/teach-stats.png`, fullPage: true });
  // edit a live course: title locked
  await p.click('button:has-text("Edit") >> nth=-1').catch(() => {});
  await p.click(`button:has-text("Edit")`).catch(() => {});
  const readonly = await p.evaluate(() => document.querySelector('.builder-field input')?.readOnly);
  ok('live course title locked', readonly === true);
  console.log('page errors:', errs); await b.close();
})().catch(e => { console.error('E2E ERROR', e.message.split('\n').slice(0, 5).join(' | ')); process.exit(1); });

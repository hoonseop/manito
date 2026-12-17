// 화면 시험: node tests/e2e.js [캡처 폴더]
// 저장소를 /manito/ 하위 경로로 띄우고, 휴대폰 화면 크기로 확인한다. 지어낸 별칭만 쓴다.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert/strict');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const SHOTS = process.argv[2] || null;
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8' };

function serve() {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (!u.pathname.startsWith('/manito/')) { res.writeHead(404); return res.end(); }
    let p = decodeURIComponent(u.pathname.slice('/manito/'.length)) || 'index.html';
    const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r(srv)));
}

const NAMES = Array.from({ length: 25 }, (_, i) => '별칭' + (i + 1));
NAMES[4] = '🍷와인러버✨';

async function main() {
  const srv = await serve();
  const BASE = `http://127.0.0.1:${srv.address().port}/manito/`;
  const browser = await chromium.launch();
  const external = [];
  const errors = [];

  async function newPage(ctxOpts = {}) {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1, isMobile: true, hasTouch: true,
      permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true, ...ctxOpts,
    });
    ctx.on('request', (req) => {
      const u = req.url();
      if (!u.startsWith(BASE) && !u.startsWith('blob:') && !u.startsWith('data:')) external.push(u);
    });
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('dialog', (d) => d.accept());
    return { ctx, page };
  }
  const shot = async (page, name) => { if (SHOTS) await page.screenshot({ path: path.join(SHOTS, name + '.png'), fullPage: true }); };
  const ok = (msg) => console.log('ok -', msg);

  // ---------- 주최자 ----------
  const { ctx, page } = await newPage();
  await page.goto(BASE);
  await shot(page, '1-host-first');
  assert.equal(await page.inputValue('#event-name'), new Date().getFullYear() + ' 송년회 마니또');
  assert.equal(await page.locator('#storage-warn').count(), 0);
  assert.ok((await page.textContent('.guide')).includes('삼성 인터넷'));
  await page.click('text=행사 만들기');

  // 중복 막기
  await page.fill('#names', '별칭1\n별칭2\n별칭1\n별칭3');
  await page.click('text=추첨하기');
  assert.ok((await page.textContent('#error')).includes('같은 별칭'));
  ok('중복 별칭 안내');

  await page.fill('#names', '  ' + NAMES.join('  \n\n') + '\n');
  assert.equal(await page.textContent('#count'), '25명');
  await shot(page, '2-host-people');
  await page.click('text=추첨하기');

  // 링크 보내기 화면: 결과가 보이지 않아야 한다
  assert.equal(await page.textContent('#progress'), '25명 중 0명 보냄');
  const state0 = await page.evaluate(() => JSON.parse(localStorage.getItem('manito:v1:state')));
  const keys = await page.evaluate(() => Object.keys(localStorage));
  assert.ok(keys.every((k) => k.startsWith('manito')));
  const recv = (s, g) => { const a = s.order.filter((n) => !s.absent.includes(n)); return a[(a.indexOf(g) + 1) % a.length]; };
  const html = await page.content();
  const leaks = NAMES.filter((g) => html.includes(g + ' → ') || html.includes('→ ' + recv(state0, g)));
  assert.equal(leaks.length, 0);
  ok('주최자 화면에 결과가 보이지 않음');

  // 링크 복사
  const rows = page.locator('.send-row');
  for (let i = 0; i < 18; i++) await rows.nth(i).locator('text=링크 복사').click();
  assert.equal(await page.textContent('#progress'), '25명 중 18명 보냄');
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(copied.startsWith(BASE + 'm.html#'));
  for (const n of NAMES) assert.ok(!copied.includes(n) && !copied.includes(encodeURIComponent(n)));
  ok('링크 복사, 진행 상황, 링크에 별칭 평문 없음');
  // 손으로 되돌리기
  await rows.nth(17).locator('input[type=checkbox]').uncheck();
  assert.equal(await page.textContent('#progress'), '25명 중 17명 보냄');
  await rows.nth(17).locator('input[type=checkbox]').check();
  // 안내 문구 포함 모드
  await page.check('input[value=msg]');
  await rows.nth(18).locator('text=링크 복사').click();
  const copied2 = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(copied2.startsWith(NAMES[18] + '님, 마니또 확인 링크예요. 혼자 열어 보세요.\n' + BASE + 'm.html#'));
  // 안내 직접 쓰기
  assert.equal(await page.locator('#custom-msg').count(), 0);
  await page.check('input[value=custom]');
  await page.fill('#custom-msg', '  올해도 즐겁게 🎁 혼자 보세요!  ');
  await page.reload();
  assert.ok(await page.locator('#status').isVisible(), '다시 열면 첫 화면');
  await page.click('text=링크 보내기');
  assert.equal(await page.isChecked('input[value=custom]'), true, '고른 방식이 저장됨');
  assert.equal(await page.inputValue('#custom-msg'), '  올해도 즐겁게 🎁 혼자 보세요!  ');
  await page.locator('.send-row').nth(19).locator('text=링크 복사').click();
  const copied3 = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(copied3.startsWith(NAMES[19] + '님, 올해도 즐겁게 🎁 혼자 보세요!\n' + BASE + 'm.html#'));
  await page.fill('#custom-msg', '');
  await page.locator('.send-row').nth(20).locator('text=링크 복사').click();
  const copied4 = await page.evaluate(() => navigator.clipboard.readText());
  assert.ok(copied4.startsWith(BASE + 'm.html#') && !copied4.includes('\n'), '비우면 링크만');
  await page.fill('#custom-msg', '올해도 즐겁게 🎁 혼자 보세요!');
  for (const i of [19, 20]) await page.locator('.send-row').nth(i).locator('input[type=checkbox]').uncheck();
  await shot(page, '3c-host-send-custom');
  ok('안내 직접 쓰기: 저장, 복사, 비우면 링크만');
  await page.check('input[value=link]');
  await shot(page, '3-host-send');
  ok('보냄 표시 되돌리기, 복사 문구 선택');

  // ---------- 참가자 ----------
  const { page: g } = await newPage();
  await g.addInitScript(() => {
    window.__ls = 0;
    const desc = Object.getOwnPropertyDescriptor(window, 'localStorage');
    Object.defineProperty(window, 'localStorage', { get() { window.__ls++; return desc.get.call(window); } });
  });
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('manito:v1:state')));
  const giver = NAMES[18];
  await g.goto(copied2.split('\n')[1]);
  const body0 = await g.textContent('body');
  assert.ok(body0.includes(st.name) && body0.includes(giver + '님, 당신의 마니또는'));
  assert.ok(!body0.includes(recv(st, giver)), '버튼 누르기 전에는 이름이 안 보임');
  await shot(g, '6-guest-before');
  await g.click('#reveal-btn');
  assert.equal((await g.textContent('.receiver')).trim(), recv(st, giver));
  assert.ok((await g.textContent('body')).includes('이 화면은 저장되지 않아요.'));
  assert.equal(await g.locator('button, a, nav').count(), 0, '그 밖의 버튼 없음');
  assert.equal(await g.evaluate(() => window.__ls), 0, '참가자 화면은 localStorage를 쓰지 않음');
  await shot(g, '7-guest-after');
  await g.goto(BASE + 'm.html#abcdefgh');
  assert.ok((await g.textContent('body')).includes('링크가 올바르지 않아요. 주최자에게 다시 받아 주세요.'));
  await shot(g, '8-guest-broken');
  await g.goto(BASE + 'm.html');
  assert.ok((await g.textContent('body')).includes('링크가 올바르지 않아요.'));
  ok('참가자 화면: 확인 전 숨김, 결과, 저장 안 함, 깨진 링크');

  // ---------- 불참 ----------
  await page.click('text=처음으로');
  await page.click('text=참가자 입력');
  const absentName = NAMES[2];
  const before = await page.evaluate(() => JSON.parse(localStorage.getItem('manito:v1:state')));
  const act0 = before.order;
  const pred = act0[(act0.indexOf(absentName) - 1 + act0.length) % act0.length];
  await page.locator('.row', { hasText: absentName }).locator('text=불참').click();
  const notice = await page.textContent('#notice');
  assert.ok(notice.includes(absentName) && notice.includes('다시 보낼 사람') && notice.includes(pred));
  const shown = await page.$$eval('#notice b', (bs) => bs.map((b) => b.textContent));
  assert.deepEqual(shown.sort(), [absentName, pred].sort(), '불참자와 다시 보낼 사람 이름만');
  await shot(page, '4-host-absent');
  const after = await page.evaluate(() => JSON.parse(localStorage.getItem('manito:v1:state')));
  assert.equal(recv(after, pred), recv(before, absentName));
  for (const n of NAMES) if (n !== pred && n !== absentName) assert.equal(recv(after, n), recv(before, n));
  assert.ok(!after.sent[pred]);
  ok('불참 처리: 앞사람만 다시 보내기, 보냄 표시 지움');
  await page.click('text=불참 취소');
  assert.ok((await page.textContent('#notice')).includes('불참을 취소했어요'));
  assert.equal(await page.locator('text=불참 취소').count(), 0, '한 번만');
  const undone = await page.evaluate(() => JSON.parse(localStorage.getItem('manito:v1:state')));
  for (const n of NAMES) assert.equal(recv(undone, n), recv(before, n));
  // 다시 불참 처리해 두고 공개로
  await page.locator('.row', { hasText: absentName }).locator('text=불참').click();
  ok('불참 취소');

  // ---------- 다시 뽑기: 보낸 링크가 있으면 확인 ----------
  page.removeAllListeners('dialog');
  let msg = '';
  page.once('dialog', (d) => { msg = d.message(); d.dismiss(); });
  const orderBefore = (await page.evaluate(() => JSON.parse(localStorage.getItem('manito:v1:state')))).order;
  await page.click('text=명단 고쳐서 다시 뽑기');
  await page.click('button:text-is("다시 뽑기")');
  assert.ok(msg.includes('보낸 링크가 모두 무효가 됩니다'));
  assert.deepEqual((await page.evaluate(() => JSON.parse(localStorage.getItem('manito:v1:state')))).order, orderBefore);
  page.on('dialog', (d) => d.accept());
  await page.click('text=그만두기');
  ok('다시 뽑기는 확인 뒤에만 (취소하면 그대로)');


  // ---------- 공개 ----------
  await page.click('text=처음으로');
  await page.click('button:text-is("공개")');
  await page.selectOption('#start-from', NAMES[0]);
  await page.click('button:text-is("시작")');
  const cur = await page.evaluate(() => JSON.parse(localStorage.getItem('manito:v1:state')));
  const activeN = cur.order.length - cur.absent.length;
  let giverNow = NAMES[0];
  for (let i = 0; i < activeN; i++) {
    assert.ok((await page.textContent('.stage-giver')).startsWith(giverNow + '의 마니또는'));
    assert.equal(await page.locator('#stage-receiver').count(), 0);
    await page.click('#stage');
    const r = (await page.textContent('#stage-receiver')).trim();
    assert.equal(r, recv(cur, giverNow));
    if (i === 1) await shot(page, '5-host-reveal');
    if (i === 2) { // 이전 버튼
      await page.click('text=이전');
      assert.equal((await page.textContent('#stage-receiver')).trim(), giverNow);
      await page.click('text=다음');
      await page.click('#stage');
    }
    await page.click('text=다음');
    giverNow = r;
  }
  assert.equal(giverNow, NAMES[0]);
  assert.equal(await page.textContent('#reveal-done'), '모두 공개했어요');
  await shot(page, '5-host-reveal-done');
  ok('공개: 원을 따라 한 바퀴');

  // ---------- 설정 ----------
  await page.click('text=처음으로');
  await page.click('text=설정');
  assert.equal(await page.locator('#all-results').count(), 0);
  await shot(page, '9-host-settings');
  await page.click('text=전체 결과 보기');
  assert.equal(await page.locator('#all-results li').count(), activeN);
  ok('전체 결과는 확인 뒤에만');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.click('text=결과 파일로 보관하기')]);
  const file = path.join(require('os').tmpdir(), 'manito-e2e-backup.txt');
  await dl.saveAs(file);
  const content = fs.readFileSync(file, 'utf8');
  for (const n of NAMES) assert.ok(!content.includes(n));
  await page.click('text=새 행사 시작');
  assert.equal(await page.evaluate(() => localStorage.getItem('manito:v1:state')), null);
  assert.ok(await page.locator('#event-name').isVisible());
  ok('새 행사 시작 시 결과 삭제');
  await page.click('text=행사 만들기');
  await page.click('text=지난 명단 불러오기');
  assert.equal(await page.inputValue('#names'), NAMES.join('\n'));
  ok('지난 명단 불러오기');
  await page.click('text=처음으로');
  await page.click('text=설정');
  await page.setInputFiles('#restore-file', file);
  await page.waitForSelector('#notice');
  assert.ok((await page.textContent('#notice')).includes('되살렸어요'));
  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('manito:v1:state')));
  assert.deepEqual(restored.order, cur.order);
  assert.deepEqual(restored.absent, cur.absent);
  fs.unlinkSync(file);
  ok('보관 파일 되살리기');
  await ctx.close();

  // ---------- 복사가 막힌 브라우저: 예비 칸 ----------
  {
    const { page: p3 } = await newPage({ permissions: [] });
    await p3.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', { get() { return undefined; } });
      document.execCommand = () => false;
    });
    await p3.goto(BASE);
    await p3.click('text=행사 만들기');
    await p3.fill('#names', '별칭1\n별칭2\n별칭3');
    await p3.click('text=추첨하기');
    // 다시 뽑기: 보낸 링크가 없으면 바로
    await p3.click('text=처음으로'); await p3.click('text=참가자 입력');
    await p3.click('text=명단 고쳐서 다시 뽑기');
    let dialogs = 0;
    p3.on('dialog', () => dialogs++);
    await p3.click('button:text-is("다시 뽑기")');
    assert.equal(dialogs, 0);
    assert.equal(await p3.textContent('#progress'), '3명 중 0명 보냄');
    await p3.locator('.send-row').first().locator('text=링크 복사').click();
    await p3.waitForSelector('#fallback-text');
    const v = await p3.inputValue('#fallback-text');
    assert.ok(v.startsWith(BASE + 'm.html#'));
    const sel = await p3.evaluate(() => { const t = document.getElementById('fallback-text'); return t.selectionEnd - t.selectionStart; });
    assert.equal(sel, v.length);
    assert.equal(await p3.textContent('#progress'), '3명 중 1명 보냄');
    await shot(p3, '3b-host-send-fallback');
    ok('복사가 막히면 선택된 칸으로 대신 (다시 뽑기는 보낸 링크 없을 때 바로)');
  }

  // ---------- 저장 불가 브라우저 ----------
  const { page: p2 } = await newPage();
  await p2.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
  });
  await p2.goto(BASE);
  assert.equal(await p2.textContent('#storage-warn'), '이 브라우저에서는 결과가 저장되지 않아요. 기본 브라우저로 열어 주세요');
  ok('저장 불가 안내');

  assert.deepEqual(external, [], '외부 요청 0건');
  ok('외부 요청 0건');
  assert.deepEqual(errors, []);
  ok('자바스크립트 오류 없음');

  await browser.close();
  srv.close();
  console.log('\n모든 화면 시험 통과');
}

main().catch((e) => { console.error(e); process.exit(1); });

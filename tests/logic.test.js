// node --test tests/  (지어낸 별칭만 쓴다)
'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const C = require('../js/core.js');
const Codec = require('../js/codec.js');
const Store = require('../js/store.js');

const fake = (n) => Array.from({ length: n }, (_, i) => '별칭' + (i + 1));

function checkCircle(state) {
  const a = C.activeOrder(state);
  const pairs = C.pairs(state);
  assert.equal(pairs.length, a.length);
  const givers = new Set(pairs.map((p) => p[0]));
  const receivers = new Set(pairs.map((p) => p[1]));
  assert.equal(givers.size, a.length);
  assert.equal(receivers.size, a.length);
  const map = new Map(pairs);
  for (const [g, r] of pairs) {
    assert.notEqual(g, r, '자기 자신');
    assert.notEqual(map.get(r), g, '둘이 서로');
  }
  // 한 사람에서 출발해 전원을 거쳐 제자리로 → 원이 하나
  let cur = a[0];
  const seen = new Set();
  for (let i = 0; i < a.length; i++) { seen.add(cur); cur = map.get(cur); }
  assert.equal(cur, a[0]);
  assert.equal(seen.size, a.length);
}

function drawn(n) {
  return C.applyDraw(C.newEvent('2026 송년회 마니또'), fake(n));
}

for (const n of [3, 4, 25, 40]) {
  test(`${n}명: 원 하나, 자기 자신·서로 뽑기 없음 (1,000회)`, () => {
    for (let k = 0; k < 1000; k++) checkCircle(drawn(n));
  });
}

test('명단 읽기: 공백 제거, 빈 줄 무시, 중복 막기, 인원 제한', () => {
  const p = C.parseNames('  별칭1 \n\n별칭2\n🍷와인러버✨\n  \n');
  assert.deepEqual(p.names, ['별칭1', '별칭2', '🍷와인러버✨']);
  assert.equal(p.error, null);
  const d = C.parseNames('별칭1\n별칭2\n별칭1 \n별칭3');
  assert.deepEqual(d.dupes, ['별칭1']);
  assert.match(d.error, /같은 별칭/);
  assert.match(C.parseNames('별칭1\n별칭2').error, /3명 이상/);
  assert.match(C.parseNames(fake(41).join('\n')).error, /40명까지/);
  assert.equal(C.parseNames(fake(40).join('\n')).error, null);
});

test('복사할 글: 링크만, 기본 안내, 직접 쓴 안내, 별칭님 접두사', () => {
  const url = 'https://hoonseop.github.io/manito/m.html#abc';
  assert.equal(C.composeCopy('link', '무시', url, '별칭1'), url, '링크만에는 접두사 없음');
  assert.equal(C.composeCopy('msg', '무시', url, '별칭1'), '별칭1님, 마니또 확인 링크예요. 혼자 열어 보세요.\n' + url);
  assert.equal(C.composeCopy('msg', '', url, '🍷와인러버✨'), '🍷와인러버✨님, 마니또 확인 링크예요. 혼자 열어 보세요.\n' + url);
  assert.equal(C.composeCopy('custom', '  올해도 🎁\n즐겁게  ', url, '별칭2'), '별칭2님, 올해도 🎁 즐겁게\n' + url);
  assert.equal(C.composeCopy('custom', '   ', url, '별칭2'), url, '비우면 링크만 (접두사만 남지 않음)');
  assert.equal(C.composeCopy('custom', undefined, url, '별칭2'), url);
  assert.equal(C.composeCopy('custom', '가'.repeat(150), url, '별칭3'), '별칭3님, ' + '가'.repeat(C.CUSTOM_MAX) + '\n' + url, '100자 제한은 접두사를 세지 않음');
  assert.equal(C.composeCopy(undefined, '', url, '별칭3'), url);
  assert.equal(C.composeCopy('msg', '', url), '마니또 확인 링크예요. 혼자 열어 보세요.\n' + url, '별칭이 없으면 접두사 없음');
});

test('기본 행사 이름에 연도', () => {
  assert.equal(C.defaultEventName(2026), '2026 송년회 마니또');
});

const odd = ['🍷와인러버✨', '(주)포도밭#1 & <b>', '가'.repeat(80) + '😀'.repeat(20), 'a b  c', 'Ab12_-'];

test('링크 왕복: 이모지·특수문자·긴 별칭', () => {
  for (const g of odd) for (const r of odd) {
    if (g === r) continue;
    const info = { id: 'abc123', name: '2026 송년회 마니또', giver: g, receiver: r };
    const tok = Codec.encodeLink(info);
    assert.match(tok, /^[A-Za-z0-9_-]+$/);
    assert.deepEqual(Codec.decodeLink(tok), info);
    assert.deepEqual(Codec.decodeLink('#' + tok), info);
  }
});

test('링크에 별칭이 평문으로 없음', () => {
  for (const g of [...odd, ...fake(5)]) {
    const r = '받는별칭';
    const tok = Codec.encodeLink({ id: 'x1', name: '2026 송년회 마니또', giver: g, receiver: r });
    for (const s of [g, r]) {
      assert.ok(!tok.includes(s));
      assert.ok(!tok.includes(encodeURIComponent(s)));
      const b64 = Buffer.from(s).toString('base64url');
      assert.ok(!tok.includes(b64.slice(0, Math.min(8, b64.length))) || b64.length < 6);
    }
    // 같은 내용이어도 링크마다 다르게 섞인다
    const tok2 = Codec.encodeLink({ id: 'x1', name: '2026 송년회 마니또', giver: g, receiver: r });
    assert.notEqual(tok, tok2);
  }
});

test('깨진 링크 거절', () => {
  const tok = Codec.encodeLink({ id: 'x1', name: '행사', giver: '별칭1', receiver: '별칭2' });
  assert.equal(Codec.decodeLink(''), null);
  assert.equal(Codec.decodeLink('#'), null);
  assert.equal(Codec.decodeLink('hello world'), null);
  assert.equal(Codec.decodeLink('%%%'), null);
  assert.equal(Codec.decodeLink(tok.slice(0, -3)), null);
  assert.equal(Codec.decodeLink(tok.slice(5)), null);
  assert.equal(Codec.decodeLink(tok + 'A'), null);
  // 한 글자만 바꿔도 거절
  let rejected = 0;
  for (let i = 0; i < tok.length; i++) {
    const c = tok[i] === 'A' ? 'B' : 'A';
    if (Codec.decodeLink(tok.slice(0, i) + c + tok.slice(i + 1)) === null) rejected++;
  }
  assert.ok(rejected >= tok.length - 1);
  // 보관 파일 문자열은 링크로 열리지 않음
  const backup = Codec.encodeBackup({ v: 1 }).split('\n')[1];
  assert.equal(Codec.decodeLink(backup), null);
});

test('불참: 원 하나 유지, 다른 사람 결과 그대로, 다시 보낼 사람 정확', () => {
  for (let k = 0; k < 200; k++) {
    let s = drawn(25);
    for (const n of s.names) s.sent[n] = true;
    for (let round = 0; round < 5; round++) {
      for (const n of C.activeOrder(s)) s.sent[n] = true;
      const a = C.activeOrder(s);
      const x = a[Math.floor(Math.random() * a.length)];
      const before = new Map(C.pairs(s));
      const pred = [...before].find(([, r]) => r === x)[0];
      const res = C.markAbsent(s, x);
      assert.equal(res.resend, pred);
      s = res.state;
      checkCircle(s);
      const after = new Map(C.pairs(s));
      assert.ok(!after.has(x));
      assert.equal(after.get(pred), before.get(x));
      for (const [g, r] of after) if (g !== pred) assert.equal(r, before.get(g));
      assert.ok(!s.sent[pred], '다시 보낼 사람의 보냄 표시가 지워짐');
      for (const g of after.keys()) if (g !== pred) assert.ok(s.sent[g]);
    }
  }
});

test('불참 취소: 가장 최근 한 건만, 원래대로', () => {
  let s = drawn(6);
  for (const n of s.names) s.sent[n] = true;
  const a = C.activeOrder(s);
  s = C.markAbsent(s, a[0]).state;
  const mid = new Map(C.pairs(s));
  const r2 = C.markAbsent(s, a[3]);
  s = r2.state;
  const u = C.undoAbsent(s);
  assert.equal(u.name, a[3]);
  assert.equal(u.resend, r2.resend);
  assert.deepEqual(new Map(C.pairs(u.state)), mid);
  assert.ok(!u.state.sent[u.resend]);
  checkCircle(u.state);
  assert.throws(() => C.undoAbsent(u.state), /되돌릴 불참이 없어요/);
});

test('불참으로 3명 미만이 되면 막음', () => {
  let s = drawn(4);
  s = C.markAbsent(s, s.order[0]).state;
  assert.throws(() => C.markAbsent(s, C.activeOrder(s)[0]), /3명/);
});

test('공개: 원을 따라 한 바퀴 돌고 끝남', () => {
  for (const n of [3, 4, 25, 40]) {
    let s = drawn(n);
    if (n > 4) s = C.markAbsent(s, s.order[2]).state;
    const a = C.activeOrder(s);
    for (const start of [null, a[a.length - 1]]) {
      const seq = C.revealSequence(s, start);
      assert.equal(seq.length, a.length);
      if (start) assert.equal(seq[0][0], start);
      for (let i = 0; i < seq.length; i++) {
        assert.equal(seq[i][1], C.receiverOf(s, seq[i][0]));
        if (i + 1 < seq.length) assert.equal(seq[i + 1][0], seq[i][1]);
      }
      assert.equal(seq[seq.length - 1][1], seq[0][0]);
      assert.equal(new Set(seq.map((p) => p[0])).size, a.length);
    }
  }
});

function memStorage() {
  const m = new Map();
  return {
    getItem: (k) => (m.has(k) ? m.get(k) : null),
    setItem: (k, v) => m.set(k, String(v)),
    removeItem: (k) => m.delete(k),
    keys: () => [...m.keys()],
  };
}

test('보관 파일 왕복, 열어 봐도 결과가 보이지 않음, 깨진 파일 거절', () => {
  let s = drawn(25);
  s.names[0] = '🍷와인러버✨';
  s = C.applyDraw(s, s.names);
  s = C.markAbsent(s, s.order[1]).state;
  s.sent[s.order[3]] = true;
  const file = Codec.encodeBackup(s);
  const back = Codec.decodeBackup(file);
  assert.deepEqual(back, s);
  assert.ok(C.isValidState(back));
  for (const n of s.names) assert.ok(!file.includes(n));
  const t = file.trimEnd();
  const flipped = t.slice(0, -2) + (t.slice(-2, -1) === 'A' ? 'B' : 'A') + t.slice(-1);
  assert.equal(Codec.decodeBackup(flipped), null);
  assert.equal(Codec.decodeBackup('아무 글'), null);
  assert.ok(!C.isValidState({ v: 1 }));
});

test('저장 키는 manito 접두어, 새 행사 시작 시 결과 삭제', () => {
  const mem = memStorage();
  const st = Store.create(mem);
  assert.ok(st.available());
  const s = drawn(5);
  st.save(s);
  assert.deepEqual(st.load(), s);
  for (const k of mem.keys()) assert.ok(k.startsWith('manito'));
  st.clearEvent();
  assert.equal(st.load(), null);
  assert.ok(!mem.keys().some((k) => mem.getItem(k).includes(JSON.stringify(s.order))));
  assert.deepEqual(st.lastNames(), s.names, '지난 명단은 불러올 수 있게 남음');
});

test('저장 불가 브라우저 감지', () => {
  const broken = { getItem() { throw new Error('x'); }, setItem() { throw new Error('quota'); }, removeItem() {} };
  assert.equal(Store.create(broken).available(), false);
  assert.equal(Store.create(null).available(), false);
});

/* 마니또 추첨·불참·공개 규칙 (주최자 화면 전용) */
(function (root) {
  'use strict';

  var MIN = 3;
  var MAX = 40;

  function randInt(n) {
    // 0 이상 n 미만의 고른 난수 (암호학적 난수, 치우침 없이)
    var limit = Math.floor(0x100000000 / n) * n;
    var buf = new Uint32Array(1);
    do { crypto.getRandomValues(buf); } while (buf[0] >= limit);
    return buf[0] % n;
  }

  function randomId() {
    var b = new Uint8Array(6);
    crypto.getRandomValues(b);
    var s = '';
    for (var i = 0; i < b.length; i++) s += (b[i] + 256).toString(16).slice(1);
    return s;
  }

  function defaultEventName(year) {
    return (year || new Date().getFullYear()) + ' 송년회 마니또';
  }

  // 붙여 넣은 명단 → { names, dupes, error }
  function parseNames(text) {
    var seen = {};
    var names = [];
    var dupes = [];
    String(text || '').split(/\r?\n/).forEach(function (line) {
      var n = line.trim().normalize('NFC');
      if (!n) return;
      if (seen[n]) { if (dupes.indexOf(n) < 0) dupes.push(n); return; }
      seen[n] = true;
      names.push(n);
    });
    var error = null;
    if (dupes.length) error = '같은 별칭이 있어요: ' + dupes.join(', ');
    else if (names.length < MIN) error = MIN + '명 이상 넣어 주세요. (지금 ' + names.length + '명)';
    else if (names.length > MAX) error = MAX + '명까지 넣을 수 있어요. (지금 ' + names.length + '명)';
    return { names: names, dupes: dupes, error: error };
  }

  // 무작위 순서의 원 하나: order[i] → order[i+1] → … → order[0]
  function draw(names) {
    var a = names.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = randInt(i + 1);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function newEvent(name) {
    return {
      v: 1,
      id: randomId(),
      name: name,
      names: [],
      order: null,
      absent: [],
      sent: {},
      undo: null,
      copyMode: 'link',
      customMsg: ''
    };
  }

  function sentCount(state) {
    return activeOrder(state).filter(function (n) { return state.sent[n]; }).length;
  }

  // 명단을 정하고 추첨한다 (다시 뽑기도 같다). 새 행사 식별값을 받는다.
  function applyDraw(state, names) {
    var s = clone(state);
    s.names = names.slice();
    s.order = draw(names);
    s.id = randomId();
    s.absent = [];
    s.sent = {};
    s.undo = null;
    return s;
  }

  function activeOrder(state) {
    if (!state.order) return [];
    return state.order.filter(function (n) { return state.absent.indexOf(n) < 0; });
  }

  function receiverOf(state, giver) {
    var a = activeOrder(state);
    var i = a.indexOf(giver);
    if (i < 0) return null;
    return a[(i + 1) % a.length];
  }

  function pairs(state) {
    var a = activeOrder(state);
    return a.map(function (g, i) { return [g, a[(i + 1) % a.length]]; });
  }

  function giverOf(state, receiver) {
    var a = activeOrder(state);
    var i = a.indexOf(receiver);
    if (i < 0) return null;
    return a[(i - 1 + a.length) % a.length];
  }

  // 불참: 원에서 빼고, 앞사람이 뒷사람에게 주게 잇는다. 다시 보낼 사람 = 앞사람
  function markAbsent(state, name) {
    var a = activeOrder(state);
    if (a.indexOf(name) < 0) throw new Error('참가자 명단에 없거나 이미 불참이에요.');
    if (a.length - 1 < MIN) throw new Error('남은 사람이 ' + MIN + '명보다 적어지면 불참 처리를 할 수 없어요.');
    var resend = giverOf(state, name);
    var s = clone(state);
    s.absent.push(name);
    delete s.sent[resend];
    s.undo = { name: name, resend: resend };
    return { state: s, resend: resend };
  }

  // 가장 최근 불참 한 건만 되돌린다. 다시 보낼 사람 = 그 앞사람
  function undoAbsent(state) {
    if (!state.undo) throw new Error('되돌릴 불참이 없어요.');
    var u = state.undo;
    var s = clone(state);
    s.absent = s.absent.filter(function (n) { return n !== u.name; });
    delete s.sent[u.resend];
    s.undo = null;
    return { state: s, name: u.name, resend: u.resend };
  }

  // 공개 순서: start부터 원을 따라 한 바퀴. start가 없으면 무작위
  function revealSequence(state, start) {
    var a = activeOrder(state);
    if (!a.length) return [];
    var i = start ? a.indexOf(start) : randInt(a.length);
    if (i < 0) i = 0;
    var seq = [];
    for (var k = 0; k < a.length; k++) {
      var g = a[(i + k) % a.length];
      seq.push([g, a[(i + k + 1) % a.length]]);
    }
    return seq;
  }

  var DEFAULT_MSG = '마니또 확인 링크예요. 혼자 열어 보세요.';
  var CUSTOM_MAX = 100;

  // 직접 쓰는 안내: 한 줄로 만들고 앞뒤 공백을 지운다
  function cleanMsg(text) {
    return String(text || '').replace(/\s+/g, ' ').trim().slice(0, CUSTOM_MAX);
  }

  // 복사할 글: link(링크만), msg(기본 안내 + 링크), custom(직접 쓴 안내 + 링크, 비었으면 링크만)
  // 안내가 있으면 앞에 '별칭님, '을 붙인다 (링크를 받을 본인의 별칭)
  function composeCopy(mode, customMsg, url, name) {
    var m = '';
    if (mode === 'msg') m = DEFAULT_MSG;
    else if (mode === 'custom') m = cleanMsg(customMsg);
    if (!m) return url;
    var who = String(name || '').trim();
    return (who ? who + '님, ' : '') + m + '\n' + url;
  }

  function linkInfo(state, giver) {
    return { id: state.id, name: state.name, giver: giver, receiver: receiverOf(state, giver) };
  }

  // 보관 파일에서 되살린 값이 올바른지 확인
  function isValidState(s) {
    if (!s || typeof s !== 'object' || s.v !== 1) return false;
    if (typeof s.id !== 'string' || typeof s.name !== 'string') return false;
    if (!Array.isArray(s.names) || !Array.isArray(s.absent)) return false;
    if (!s.sent || typeof s.sent !== 'object') return false;
    if (s.order !== null) {
      if (!Array.isArray(s.order) || s.order.length !== s.names.length) return false;
      var sorted1 = s.order.slice().sort().join('\n');
      var sorted2 = s.names.slice().sort().join('\n');
      if (sorted1 !== sorted2) return false;
    }
    return true;
  }

  function clone(x) { return JSON.parse(JSON.stringify(x)); }

  var api = {
    MIN: MIN, MAX: MAX,
    defaultEventName: defaultEventName,
    parseNames: parseNames,
    draw: draw,
    newEvent: newEvent,
    applyDraw: applyDraw,
    activeOrder: activeOrder,
    receiverOf: receiverOf,
    pairs: pairs,
    sentCount: sentCount,
    markAbsent: markAbsent,
    undoAbsent: undoAbsent,
    revealSequence: revealSequence,
    linkInfo: linkInfo,
    DEFAULT_MSG: DEFAULT_MSG,
    CUSTOM_MAX: CUSTOM_MAX,
    cleanMsg: cleanMsg,
    composeCopy: composeCopy,
    isValidState: isValidState
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ManitoCore = api;
})(this);

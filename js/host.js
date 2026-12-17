/* 주최자 화면 */
(function () {
  'use strict';

  var VERSION = '0.1.0';
  var C = window.ManitoCore;
  var Codec = window.ManitoCodec;
  var store = ManitoStore.create((function () { try { return window.localStorage; } catch (e) { return null; } })());
  var storeOk = store.available();

  var app = document.getElementById('app');
  var fileInput = document.getElementById('restore-file');

  var state = storeOk ? store.load() : null;
  if (state && !C.isValidState(state)) state = null;
  var screen = 'home';
  var ui = {};          // 화면마다 잠깐 쓰는 값 (저장하지 않음)

  if (storeOk && navigator.storage && navigator.storage.persist) {
    try { navigator.storage.persist(); } catch (e) { /* 무시 */ }
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function save() { if (storeOk && state) store.save(state); }

  function go(name) { screen = name; ui = {}; render(); window.scrollTo(0, 0); }

  function drawn() { return !!(state && state.order); }

  function anySent() { return !!state && Object.keys(state.sent).some(function (k) { return state.sent[k]; }); }

  function linkFor(giver) {
    var base = location.href.split('#')[0].split('?')[0].replace(/[^/]*$/, '');
    return base + 'm.html#' + Codec.encodeLink(C.linkInfo(state, giver));
  }

  function copyText(giver) {
    var url = linkFor(giver);
    return C.composeCopy(state.copyMode, state.customMsg, url, giver);
  }

  function topBar(title) {
    return '<div class="top"><button type="button" class="btn small" data-act="home">처음으로</button></div>' +
      '<h1>' + esc(title) + '</h1>';
  }

  /* ---------- 첫 화면 ---------- */
  function homeGuide() {
    return '<section class="guide">' +
      '<h2>홈 화면에 추가해 두세요</h2>' +
      '<p>추첨 결과는 이 휴대폰에만 저장돼요. 며칠 뒤에도 남아 있게 홈 화면에 추가하고, 그 아이콘으로 열어 쓰세요.</p>' +
      '<p><b>아이폰 사파리</b><br>아래 공유 버튼 → ‘홈 화면에 추가’.<br>아이콘으로 연 화면은 사파리와 저장 공간이 따로예요. 추가한 뒤 아이콘으로 열어서 처음부터 하세요.</p>' +
      '<p><b>갤럭시 크롬</b><br>오른쪽 위 ⋮ → ‘홈 화면에 추가’.</p>' +
      '<p><b>삼성 인터넷</b><br>아래 ≡ → ‘현재 페이지 추가’ → ‘홈 화면’.</p>' +
      '</section>';
  }

  function renderHome() {
    var h = '';
    if (!storeOk) {
      h += '<p class="warn" id="storage-warn">이 브라우저에서는 결과가 저장되지 않아요. 기본 브라우저로 열어 주세요</p>';
    }
    if (!state) {
      h += '<h1>마니또</h1>' +
        '<label class="field">행사 이름<input id="event-name" type="text" value="' + esc(C.defaultEventName()) + '"></label>' +
        '<button type="button" class="btn primary" data-act="create">행사 만들기</button>';
    } else {
      var status;
      if (!drawn()) status = '명단을 넣고 추첨해 주세요.';
      else status = C.activeOrder(state).length + '명 추첨 완료 · ' + C.sentCount(state) + '명 보냄';
      h += '<h1>' + esc(state.name) + '</h1>' +
        '<p class="status" id="status">' + esc(status) + '</p>' +
        '<div class="menu">' +
        '<button type="button" class="btn" data-act="go" data-to="people">참가자 입력</button>' +
        '<button type="button" class="btn" data-act="go" data-to="send"' + (drawn() ? '' : ' disabled') + '>링크 보내기</button>' +
        '<button type="button" class="btn" data-act="go" data-to="reveal"' + (drawn() ? '' : ' disabled') + '>공개</button>' +
        '<button type="button" class="btn" data-act="go" data-to="settings">설정</button>' +
        '</div>';
    }
    if (!state) {
      h += '<button type="button" class="btn" data-act="go" data-to="settings">설정</button>';
    }
    h += homeGuide();
    return h;
  }

  /* ---------- 참가자 입력 ---------- */
  function renderPeople() {
    var h = topBar('참가자 입력');
    if (!drawn() || ui.editing) {
      var text = ui.text != null ? ui.text : state.names.join('\n');
      var last = storeOk ? store.lastNames() : [];
      h += '<p>당근 별칭을 한 줄에 한 명씩 붙여 넣어 주세요. 주최자 본인도 넣어 주세요.</p>' +
        '<textarea id="names" rows="12" autocomplete="off" autocapitalize="off" spellcheck="false">' + esc(text) + '</textarea>' +
        '<p class="count" id="count">' + C.parseNames(text).names.length + '명</p>';
      if (last.length && !text.trim()) {
        h += '<button type="button" class="btn" data-act="load-last">지난 명단 불러오기 (' + last.length + '명)</button>';
      }
      h += '<p class="error" id="error">' + esc(ui.error || '') + '</p>' +
        '<button type="button" class="btn primary" data-act="draw">' + (drawn() ? '다시 뽑기' : '추첨하기') + '</button>';
      if (ui.editing) h += '<button type="button" class="btn" data-act="cancel-edit">그만두기</button>';
      return h;
    }
    var active = C.activeOrder(state);
    h += '<p>' + active.length + '명 추첨 완료. 당일 못 오는 분은 ‘불참’을 눌러 주세요.</p>';
    if (ui.msg) h += '<p class="notice" id="notice">' + ui.msg + '</p>';
    else if (state.undo) {
      h += '<p class="notice" id="notice">불참: <b>' + esc(state.undo.name) + '</b>님<br>링크를 다시 보낼 사람: <b>' +
        esc(state.undo.resend) + '</b>님</p>';
    }
    if (state.undo) h += '<button type="button" class="btn" data-act="undo-absent">불참 취소 (' + esc(state.undo.name) + ')</button>';
    h += '<ul class="list">';
    state.names.forEach(function (n, i) {
      var isAbsent = state.absent.indexOf(n) >= 0;
      h += '<li class="row' + (isAbsent ? ' absent' : '') + '"><span class="nm">' + esc(n) + '</span>' +
        (isAbsent ? '<span class="tag">불참</span>'
          : '<button type="button" class="btn small" data-act="absent" data-i="' + i + '">불참</button>') +
        '</li>';
    });
    h += '</ul>' +
      '<button type="button" class="btn" data-act="edit">명단 고쳐서 다시 뽑기</button>';
    return h;
  }

  /* ---------- 링크 보내기 ---------- */
  function renderSend() {
    var h = topBar('링크 보내기');
    var active = state.names.filter(function (n) { return state.absent.indexOf(n) < 0; });
    var mode = state.copyMode === 'msg' || state.copyMode === 'custom' ? state.copyMode : 'link';
    h += '<p class="progress" id="progress">' + active.length + '명 중 ' + C.sentCount(state) + '명 보냄</p>' +
      '<fieldset class="mode"><legend>복사할 글</legend>' +
      '<label><input type="radio" name="mode" value="link"' + (mode === 'link' ? ' checked' : '') + '> 링크만</label>' +
      '<label><input type="radio" name="mode" value="msg"' + (mode === 'msg' ? ' checked' : '') + '> 안내 한 줄 + 링크</label>' +
      '<label><input type="radio" name="mode" value="custom"' + (mode === 'custom' ? ' checked' : '') + '> 안내 직접 쓰기 + 링크</label>' +
      (mode === 'custom'
        ? '<input id="custom-msg" type="text" maxlength="' + C.CUSTOM_MAX + '" placeholder="' + esc(C.DEFAULT_MSG) + '" value="' + esc(state.customMsg || '') + '">' +
          '<p class="hint">앞에 ‘별칭님, ’이 붙고, 링크 위에 한 줄로 들어가요. 비워 두면 링크만 복사해요.</p>'
        : '') +
      '</fieldset>' +
      '<p class="hint">당근 채팅에서 그 사람에게 붙여 넣어 보내 주세요.</p>' +
      '<ul class="list">';
    active.forEach(function (n) {
      var i = state.names.indexOf(n);
      var sent = !!state.sent[n];
      h += '<li class="row send-row' + (sent ? ' sent' : '') + '"><span class="nm">' + esc(n) + '</span>' +
        '<button type="button" class="btn small" data-act="copy" data-i="' + i + '">링크 복사</button>' +
        '<label class="chk"><input type="checkbox" data-act="toggle-sent" data-i="' + i + '"' + (sent ? ' checked' : '') + '> 보냄</label>';
      if (ui.fallback === n) {
        h += '<div class="fallback"><p>복사가 안 되면 아래 칸을 길게 눌러 복사해 주세요.</p>' +
          '<textarea id="fallback-text" rows="3" readonly>' + esc(copyText(n)) + '</textarea></div>';
      }
      h += '</li>';
    });
    h += '</ul>';
    if (state.absent.length) h += '<p class="hint">불참: ' + esc(state.absent.join(', ')) + '</p>';
    return h;
  }

  /* ---------- 공개 ---------- */
  function renderReveal() {
    var h = topBar('공개');
    var r = ui.reveal;
    if (!r) {
      h += '<p>누구부터 시작할까요?</p>' +
        '<select id="start-from"><option value="">아무나</option>';
      state.names.forEach(function (n) {
        if (state.absent.indexOf(n) < 0) h += '<option value="' + esc(n) + '">' + esc(n) + '</option>';
      });
      h += '</select><button type="button" class="btn primary" data-act="reveal-start">시작</button>';
      return h;
    }
    if (r.i >= r.seq.length) {
      h += '<p class="stage-done" id="reveal-done">모두 공개했어요</p>' +
        '<button type="button" class="btn" data-act="reveal-prev">이전</button>';
      return h;
    }
    var pair = r.seq[r.i];
    h += '<p class="step">' + (r.i + 1) + ' / ' + r.seq.length + '</p>' +
      '<div class="stage" data-act="reveal-show" id="stage">' +
      '<p class="stage-giver">' + esc(pair[0]) + '의 마니또는</p>' +
      (r.shown ? '<p class="stage-receiver" id="stage-receiver">' + esc(pair[1]) + '</p>'
        : '<p class="stage-tap">눌러서 보기</p>') +
      '</div>' +
      '<div class="pair-btns">' +
      '<button type="button" class="btn" data-act="reveal-prev"' + (r.i === 0 && !r.shown ? ' disabled' : '') + '>이전</button>' +
      '<button type="button" class="btn primary" data-act="reveal-next"' + (r.shown ? '' : ' disabled') + '>다음</button>' +
      '</div>';
    return h;
  }

  /* ---------- 설정 ---------- */
  function renderSettings() {
    var h = topBar('설정');
    h += '<button type="button" class="btn" data-act="backup"' + (state ? '' : ' disabled') + '>결과 파일로 보관하기</button>' +
      '<button type="button" class="btn" data-act="restore">보관 파일 되살리기</button>';
    if (ui.msg) h += '<p class="notice" id="notice">' + esc(ui.msg) + '</p>';
    h += '<button type="button" class="btn" data-act="show-all"' + (drawn() ? '' : ' disabled') + '>전체 결과 보기</button>';
    if (ui.showAll && drawn()) {
      h += '<ol class="all" id="all-results">';
      C.pairs(state).forEach(function (p) { h += '<li>' + esc(p[0]) + ' → ' + esc(p[1]) + '</li>'; });
      h += '</ol>';
    }
    h += '<button type="button" class="btn danger" data-act="new-event"' + (state ? '' : ' disabled') + '>새 행사 시작</button>' +
      '<p class="version">버전 ' + VERSION + '</p>';
    return h;
  }

  function render() {
    if (!state && screen !== 'settings') screen = 'home';
    var f = { home: renderHome, people: renderPeople, send: renderSend, reveal: renderReveal, settings: renderSettings }[screen];
    app.innerHTML = f();
    if (ui.fallback) {
      var t = document.getElementById('fallback-text');
      if (t) { t.focus(); t.select(); }
    }
  }

  /* ---------- 동작 ---------- */
  function fallbackCopy(text) {
    try {
      var t = document.createElement('textarea');
      t.value = text;
      t.setAttribute('readonly', '');
      t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t);
      t.select(); t.setSelectionRange(0, text.length);
      var ok = document.execCommand('copy');
      document.body.removeChild(t);
      return ok;
    } catch (e) { return false; }
  }

  function doCopy(name) {
    var text = copyText(name);
    state.sent[name] = true;
    save();
    ui.fallback = null;
    render();
    function done(ok) { if (!ok) { ui.fallback = name; render(); } }
    if (navigator.clipboard && navigator.clipboard.writeText && window.isSecureContext) {
      navigator.clipboard.writeText(text).then(function () { done(true); }, function () { done(fallbackCopy(text)); });
    } else {
      done(fallbackCopy(text));
    }
  }

  function doDraw() {
    var text = document.getElementById('names').value;
    var p = C.parseNames(text);
    if (p.error) { ui.text = text; ui.error = p.error; render(); return; }
    if (drawn() && anySent() && !confirm('보낸 링크가 모두 무효가 됩니다. 다시 뽑을까요?')) return;
    state = C.applyDraw(state, p.names);
    save();
    go('send');
  }

  function doBackup() {
    var blob = new Blob([Codec.encodeBackup(state)], { type: 'text/plain' });
    var a = document.createElement('a');
    var d = new Date();
    var stamp = d.getFullYear() + String(d.getMonth() + 1).padStart(2, '0') + String(d.getDate()).padStart(2, '0');
    a.href = URL.createObjectURL(blob);
    a.download = 'manito-' + stamp + '.txt';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    ui.msg = '보관 파일을 저장했어요.';
    render();
  }

  fileInput.addEventListener('change', function () {
    var f = fileInput.files && fileInput.files[0];
    fileInput.value = '';
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var s = Codec.decodeBackup(String(reader.result));
      if (!C.isValidState(s)) { ui.msg = '보관 파일을 읽을 수 없어요.'; render(); return; }
      if (state && !confirm('지금 행사를 지우고 보관 파일로 바꿀까요?')) return;
      state = s;
      save();
      ui = { msg: '보관 파일을 되살렸어요.' };
      render();
    };
    reader.readAsText(f);
  });

  app.addEventListener('input', function (e) {
    if (e.target.id === 'custom-msg') { state.customMsg = e.target.value; save(); }
    if (e.target.id === 'names') {
      var c = document.getElementById('count');
      if (c) c.textContent = C.parseNames(e.target.value).names.length + '명';
    }
  });

  app.addEventListener('change', function (e) {
    var t = e.target;
    if (t.name === 'mode') {
      state.copyMode = t.value;
      save();
      render();
      if (t.value === 'custom') { var cm = document.getElementById('custom-msg'); if (cm) cm.focus(); }
    }
    if (t.dataset.act === 'toggle-sent') {
      var n = state.names[+t.dataset.i];
      if (t.checked) state.sent[n] = true; else delete state.sent[n];
      save();
      if (ui.fallback === n && !t.checked) ui.fallback = null;
      render();
    }
  });

  app.addEventListener('click', function (e) {
    var t = e.target.closest('[data-act]');
    if (!t || t.disabled || t.type === 'checkbox') return;
    var act = t.dataset.act;
    var name = t.dataset.i != null ? state.names[+t.dataset.i] : null;
    switch (act) {
      case 'home': go('home'); break;
      case 'go': go(t.dataset.to); break;
      case 'create':
        var nm = document.getElementById('event-name').value.trim() || C.defaultEventName();
        state = C.newEvent(nm);
        save();
        go('people');
        break;
      case 'load-last':
        ui.text = store.lastNames().join('\n'); render(); break;
      case 'draw': doDraw(); break;
      case 'edit': ui.editing = true; render(); break;
      case 'cancel-edit': go('people'); break;
      case 'absent':
        if (!confirm(name + '님을 불참으로 처리할까요?')) return;
        try {
          state = C.markAbsent(state, name).state;
          save();
          ui = {};
        } catch (err) { ui.msg = esc(err.message); }
        render();
        break;
      case 'undo-absent':
        var u = C.undoAbsent(state);
        state = u.state;
        save();
        ui = { msg: '<b>' + esc(u.name) + '</b>님 불참을 취소했어요.<br>링크를 다시 보낼 사람: <b>' + esc(u.resend) + '</b>님' };
        render();
        break;
      case 'copy': doCopy(name); break;
      case 'reveal-start':
        var start = document.getElementById('start-from').value || null;
        ui.reveal = { seq: C.revealSequence(state, start), i: 0, shown: false };
        render();
        break;
      case 'reveal-show':
        if (ui.reveal && ui.reveal.i < ui.reveal.seq.length && !ui.reveal.shown) { ui.reveal.shown = true; render(); }
        break;
      case 'reveal-next':
        ui.reveal.i++; ui.reveal.shown = false; render(); break;
      case 'reveal-prev':
        var r = ui.reveal;
        if (r.i >= r.seq.length) { r.i = r.seq.length - 1; r.shown = true; }
        else if (r.shown && r.i === 0) r.shown = false;
        else if (r.i > 0) { r.i--; r.shown = true; }
        render();
        break;
      case 'backup': doBackup(); break;
      case 'restore': fileInput.click(); break;
      case 'show-all':
        if (confirm('주최자도 참가자입니다. 결과를 보면 비밀이 깨집니다. 그래도 볼까요?')) { ui.showAll = true; render(); }
        break;
      case 'new-event':
        if (!confirm('지난 결과를 지우고 새 행사를 시작할까요? 지운 결과는 되돌릴 수 없어요.')) return;
        store.clearEvent();
        state = null;
        go('home');
        break;
    }
  });

  render();
})();

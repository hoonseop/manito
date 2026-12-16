/* 참가자 화면: 링크만으로 동작하고 아무것도 저장하지 않는다 */
(function () {
  'use strict';
  var app = document.getElementById('app');

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  function render() {
    app.textContent = '';
    var info = ManitoCodec.decodeLink(location.hash);
    if (!info) {
      app.appendChild(el('p', 'big-msg', '링크가 올바르지 않아요. 주최자에게 다시 받아 주세요.'));
      return;
    }
    document.title = info.name;
    app.appendChild(el('h1', 'event-name', info.name));
    app.appendChild(el('p', 'lead', info.giver + '님, 당신의 마니또는'));
    var box = el('div', 'reveal-box');
    var btn = el('button', 'btn primary', '확인하기');
    btn.type = 'button';
    btn.id = 'reveal-btn';
    btn.addEventListener('click', function () {
      box.textContent = '';
      box.appendChild(el('p', 'receiver', info.receiver));
    });
    box.appendChild(btn);
    app.appendChild(box);
    app.appendChild(el('p', 'note', '이 화면은 저장되지 않아요. 다시 보려면 받은 링크를 다시 여세요.'));
  }

  window.addEventListener('hashchange', render);
  render();
})();

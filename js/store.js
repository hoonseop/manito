/* 주최자 휴대폰 저장 (localStorage, 'manito' 접두어) */
(function (root) {
  'use strict';

  var KEY_STATE = 'manito:v1:state';
  var KEY_NAMES = 'manito:v1:lastNames';
  var KEY_PROBE = 'manito:v1:probe';

  function create(storage) {
    function available() {
      try {
        if (!storage) return false;
        storage.setItem(KEY_PROBE, '1');
        var ok = storage.getItem(KEY_PROBE) === '1';
        storage.removeItem(KEY_PROBE);
        return ok;
      } catch (e) { return false; }
    }

    function load() {
      try {
        var raw = storage.getItem(KEY_STATE);
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    }

    function save(state) {
      try {
        storage.setItem(KEY_STATE, JSON.stringify(state));
        if (state && state.names && state.names.length) {
          storage.setItem(KEY_NAMES, JSON.stringify(state.names));
        }
        return true;
      } catch (e) { return false; }
    }

    // 새 행사 시작: 지난 결과를 지운다 (명단만 남겨 다시 불러올 수 있게)
    function clearEvent() {
      try { storage.removeItem(KEY_STATE); return true; } catch (e) { return false; }
    }

    function lastNames() {
      try {
        var raw = storage.getItem(KEY_NAMES);
        var v = raw ? JSON.parse(raw) : null;
        return Array.isArray(v) ? v : [];
      } catch (e) { return []; }
    }

    return { available: available, load: load, save: save, clearEvent: clearEvent, lastNames: lastNames };
  }

  var api = { create: create, KEY_STATE: KEY_STATE, KEY_NAMES: KEY_NAMES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ManitoStore = api;
})(this);

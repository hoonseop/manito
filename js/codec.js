/* 마니또 링크·보관 파일 난독화 (강한 암호가 아니라, 눈으로 이름을 알 수 없게 섞는 용도) */
(function (root) {
  'use strict';

  var KEY = 'manito-v1-songnyeon';
  var enc = new TextEncoder();
  var dec = new TextDecoder('utf-8', { fatal: true });
  var KEY_BYTES = enc.encode(KEY);

  function fnv1a(parts) {
    var h = 0x811c9dc5;
    for (var p = 0; p < parts.length; p++) {
      var b = parts[p];
      for (var i = 0; i < b.length; i++) {
        h ^= b[i];
        h = Math.imul(h, 0x01000193) >>> 0;
      }
    }
    return h >>> 0;
  }

  function keystream(salt, n) {
    var s = fnv1a([KEY_BYTES, salt]) || 0x9e3779b9;
    var out = new Uint8Array(n);
    for (var i = 0; i < n; i++) {
      s ^= s << 13; s >>>= 0;
      s ^= s >>> 17;
      s ^= s << 5; s >>>= 0;
      out[i] = s & 0xff;
    }
    return out;
  }

  function u32(h) {
    return new Uint8Array([h >>> 24, (h >>> 16) & 0xff, (h >>> 8) & 0xff, h & 0xff]);
  }

  function toB64url(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function fromB64url(str) {
    if (typeof str !== 'string' || !/^[A-Za-z0-9_-]+$/.test(str)) return null;
    var b = str.replace(/-/g, '+').replace(/_/g, '/');
    while (b.length % 4) b += '=';
    var s;
    try { s = atob(b); } catch (e) { return null; }
    var out = new Uint8Array(s.length);
    for (var i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
    return out;
  }

  function randomBytes(n) {
    var b = new Uint8Array(n);
    crypto.getRandomValues(b);
    return b;
  }

  // 값 → 섞인 문자열: [salt 4][섞인 내용][검사값 4]
  function pack(value) {
    var plain = enc.encode(JSON.stringify(value));
    var salt = randomBytes(4);
    var ks = keystream(salt, plain.length);
    var body = new Uint8Array(plain.length);
    for (var i = 0; i < plain.length; i++) body[i] = plain[i] ^ ks[i];
    var check = u32(fnv1a([salt, plain, KEY_BYTES]));
    var all = new Uint8Array(4 + body.length + 4);
    all.set(salt, 0); all.set(body, 4); all.set(check, 4 + body.length);
    return toB64url(all);
  }

  // 섞인 문자열 → 값 (깨졌거나 검사값이 틀리면 null)
  function unpack(token) {
    var all = fromB64url(token);
    if (!all || all.length < 9) return null;
    var salt = all.subarray(0, 4);
    var body = all.subarray(4, all.length - 4);
    var check = all.subarray(all.length - 4);
    var ks = keystream(salt, body.length);
    var plain = new Uint8Array(body.length);
    for (var i = 0; i < body.length; i++) plain[i] = body[i] ^ ks[i];
    var want = u32(fnv1a([salt, plain, KEY_BYTES]));
    for (var j = 0; j < 4; j++) if (want[j] !== check[j]) return null;
    try { return JSON.parse(dec.decode(plain)); } catch (e) { return null; }
  }

  function isStr(x) { return typeof x === 'string' && x.length > 0; }

  // 개인 링크의 # 뒤 값
  function encodeLink(info) {
    return pack(['L1', info.id, info.name, info.giver, info.receiver]);
  }

  function decodeLink(token) {
    if (typeof token === 'string' && token.charAt(0) === '#') token = token.slice(1);
    var v = unpack(token);
    if (!Array.isArray(v) || v.length !== 5 || v[0] !== 'L1') return null;
    if (!isStr(v[1]) || !isStr(v[2]) || !isStr(v[3]) || !isStr(v[4])) return null;
    return { id: v[1], name: v[2], giver: v[3], receiver: v[4] };
  }

  var BACKUP_HEAD = 'MANITO-BACKUP-1';

  function encodeBackup(state) {
    return BACKUP_HEAD + '\n' + pack(['B1', state]) + '\n';
  }

  function decodeBackup(text) {
    if (typeof text !== 'string') return null;
    var lines = text.replace(/\r/g, '').split('\n');
    if (lines[0].trim() !== BACKUP_HEAD || !lines[1]) return null;
    var v = unpack(lines[1].trim());
    if (!Array.isArray(v) || v.length !== 2 || v[0] !== 'B1') return null;
    return v[1];
  }

  var api = {
    encodeLink: encodeLink,
    decodeLink: decodeLink,
    encodeBackup: encodeBackup,
    decodeBackup: decodeBackup
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ManitoCodec = api;
})(this);

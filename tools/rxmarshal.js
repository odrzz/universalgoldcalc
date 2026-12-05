// rxmarshal.js
// Minimal Ruby Marshal (4.8) reader for RPG Maker XP data files (Map###.rxdata, MapInfos.rxdata).
// Ruby objects come back as plain JS objects: { __class: 'RPG::Event', name: ..., pages: [...] } (the '@' is dropped
// from instance variable names). Hashes come back as Maps (keys can be numbers). User-defined binary types such as
// Table, Color and Tone come back as { __class, __bytes } and are not decoded (the dex doesn't need them).
'use strict';

function load(buf) {
  let pos = 0;
  const symbols = [], objects = [];
  if (buf[0] !== 4 || buf[1] !== 8) throw new Error('Not a Ruby Marshal 4.8 file');
  pos = 2;
  const byte = () => buf[pos++];
  function long() {
    const c = (byte() << 24) >> 24;          // signed
    if (c === 0) return 0;
    if (c >= 5) return c - 5;
    if (c <= -5) return c + 5;
    if (c > 0) { let x = 0; for (let i = 0; i < c; i++) x |= byte() << (8 * i); return x >>> 0; }
    let x = -1;
    for (let i = 0; i < -c; i++) { x &= ~(0xff << (8 * i)); x |= byte() << (8 * i); }
    return x;
  }
  const bytes = () => { const n = long(); const b = buf.slice(pos, pos + n); pos += n; return b; };
  function symbol() {
    const t = byte();
    if (t === 0x3a) { const s = bytes().toString('utf8'); symbols.push(s); return s; }   // ':'
    if (t === 0x3b) return symbols[long()];                                                // ';'
    throw new Error('Expected a symbol at ' + (pos - 1));
  }
  const ivName = (s) => (s[0] === '@' ? s.slice(1) : s);
  function value() {
    const t = String.fromCharCode(byte());
    switch (t) {
      case '0': return null;
      case 'T': return true;
      case 'F': return false;
      case 'i': return long();
      case ':': { pos--; return symbol(); }
      case ';': { pos--; return symbol(); }
      case '@': return objects[long()];
      case '"': { const s = bytes().toString('utf8'); objects.push(s); return s; }
      case 'I': {                                   // value with instance variables (strings: encoding)
        const v = value();
        const n = long();
        for (let i = 0; i < n; i++) { symbol(); value(); }
        return v;
      }
      case '[': { const a = []; objects.push(a); const n = long(); for (let i = 0; i < n; i++) a.push(value()); return a; }
      case '{': case '}': {
        const m = new Map(); objects.push(m); const n = long();
        for (let i = 0; i < n; i++) { const k = value(); m.set(k, value()); }
        if (t === '}') value();                      // default value
        return m;
      }
      case 'o': {
        const o = { __class: symbol() }; objects.push(o); const n = long();
        for (let i = 0; i < n; i++) { const k = ivName(symbol()); o[k] = value(); }
        return o;
      }
      case 'u': { const cls = symbol(); const o = { __class: cls, __bytes: bytes() }; objects.push(o); return o; }
      case 'U': { const o = { __class: symbol() }; objects.push(o); o.data = value(); return o; }
      case 'f': { const s = bytes().toString(); const f = s === 'inf' ? Infinity : s === '-inf' ? -Infinity : s === 'nan' ? NaN : parseFloat(s); objects.push(f); return f; }
      case 'l': { const sign = byte(); const n = long() * 2; let x = 0n; for (let i = n - 1; i >= 0; i--) x = (x << 8n) | BigInt(buf[pos + i]); pos += n; const v = Number(sign === 0x2d ? -x : x); objects.push(v); return v; }
      case 'e': { symbol(); return value(); }       // extended by a module
      case 'C': { symbol(); return value(); }       // subclass of String/Array/Hash
      case 'S': {
        const o = { __class: symbol() }; objects.push(o); const n = long();
        for (let i = 0; i < n; i++) { const k = symbol(); o[k] = value(); }
        return o;
      }
      case '/': { const s = bytes().toString('utf8'); byte(); objects.push(s); return s; }
      case 'c': case 'm': case 'M': { const s = bytes().toString('utf8'); objects.push(s); return s; }
      case 'd': { symbol(); return value(); }
      default: throw new Error(`Unsupported Marshal type '${t}' at ${pos - 1}`);
    }
  }
  return value();
}

module.exports = { load };

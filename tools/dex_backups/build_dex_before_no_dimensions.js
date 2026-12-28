// build_dex.js
// Builds the Universal Gold Dex (src/dex, published as /dex) from the game's PBS files and Pokémon icons.
//
// Usage (run from the calc folder):
//   node tools/build_dex.js "C:\path\to\Universal Gold"
//
// It writes:
//   src/dex/data.js     every species, form, move, ability and item with ALL of its PBS fields in file order
//                       (so the dex can turn an edited entry back into an exact PBS block), plus type names
//   src/dex/icons/      the game's Pokémon icons (Graphics/Pokemon/Icons), copied only when new or changed
//   src/dex/items/      the game's item icons (Graphics/Items), same rule
//   src/dex/trainers/   trainer sprites for the trainer types used in trainers.txt
// It also reads the maps (Data/Map*.rxdata, via tools/rxmarshal.js) for trainer locations and items, encounters.txt,
// PBS/dex_notes.txt (your change notes) and compares against official Gen 9 data (@pkmn/dex) for the Custom lists.
// update.ps1 runs this automatically.

const fs = require('fs');
const path = require('path');

const gameDir = process.argv[2];
if (!gameDir || !fs.existsSync(path.join(gameDir, 'PBS'))) {
  console.error('Usage: node tools/build_dex.js "<path to the game folder (the one with PBS in it)>"');
  process.exit(1);
}
const pbsDir = path.join(gameDir, 'PBS');
const outDir = path.join('src', 'dex');

// Every "<base>.txt" plus "<base>_*.txt" (v21 lets you split PBS files), main file first.
function pbsFiles(base, exclude = []) {
  return fs.readdirSync(pbsDir)
    .filter((f) => new RegExp(`^${base}(_.*)?\\.txt$`, 'i').test(f))
    .filter((f) => !exclude.some((re) => re.test(f)))
    .sort((a, b) => (a.toLowerCase() === `${base}.txt` ? -1 : b.toLowerCase() === `${base}.txt` ? 1 : a.localeCompare(b)));
}

// Sections in file order; each keeps its key/value lines in order.
function readSections(file) {
  const text = fs.readFileSync(path.join(pbsDir, file), 'utf8').replace(/^\uFEFF/, '');
  const out = [];
  let cur = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/\s+$/, '');
    const head = line.match(/^\[(.+)\]\s*(#.*)?$/);
    if (head) { cur = { sec: head[1].trim(), file, fields: [] }; out.push(cur); continue; }
    if (!cur || /^\s*#/.test(line) || !line.trim()) continue;
    const kv = line.match(/^\s*([^=]+?)\s*=\s*(.*)$/);
    if (kv) cur.fields.push([kv[1], kv[2]]);
  }
  return out;
}
const get = (s, k) => { const f = s.fields.find((x) => x[0] === k); return f ? f[1] : undefined; };

// ---- species + forms (pokemon_metrics* are separate files, not species data)
const species = [];
for (const f of pbsFiles('pokemon', [/^pokemon_forms/i, /^pokemon_metrics/i])) {
  for (const s of readSections(f)) species.push({ sec: s.sec, file: f, fields: s.fields });
}
const forms = [];
for (const f of pbsFiles('pokemon_forms')) {
  for (const s of readSections(f)) forms.push({ sec: s.sec, file: f, fields: s.fields });
}

// ---- moves, abilities, items: every section with all its fields (the dex edits and exports these too)
const sectionsOf = (base, exclude) => {
  const out = [];
  for (const f of pbsFiles(base, exclude)) for (const s of readSections(f)) out.push({ sec: s.sec, file: f, fields: s.fields });
  return out;
};
const moveSecs = sectionsOf('moves');
const abilitySecs = sectionsOf('abilities');
const itemSecs = sectionsOf('items');
const types = {};
for (const f of pbsFiles('types')) for (const s of readSections(f)) {
  if (get(s, 'IsPseudoType') === 'true') continue;
  types[s.sec] = get(s, 'Name') || s.sec;
}

// ---- icons (only copy new/changed files)
const iconSrc = path.join(gameDir, 'Graphics', 'Pokemon', 'Icons');
const iconDst = path.join(outDir, 'icons');
fs.mkdirSync(iconDst, { recursive: true });
const icons = [];
let copied = 0;
if (fs.existsSync(iconSrc)) {
  for (const f of fs.readdirSync(iconSrc)) {
    if (!/\.png$/i.test(f)) continue;
    const id = f.replace(/\.png$/i, '');
    icons.push(id);
    const src = path.join(iconSrc, f), dst = path.join(iconDst, f);
    const a = fs.statSync(src);
    if (fs.existsSync(dst) && fs.statSync(dst).size === a.size) continue;
    fs.copyFileSync(src, dst); copied++;
  }
} else {
  console.warn(`Icons folder not found (${iconSrc}); the dex will show no icons.`);
}

// ---- copy helper (only new/changed files)
function copyIfChanged(src, dst) {
  if (fs.existsSync(dst) && fs.statSync(dst).size === fs.statSync(src).size) return false;
  fs.copyFileSync(src, dst); copied++; return true;
}

// ================= Splits: trainers, wild encounters and items found on maps =================
// Level caps (same list as the Customizable Level Caps plugin); a split = everything up to and including its gym leader.
const LEVEL_CAPS = [14, 20, 26, 32, 38, 44, 50, 56, 62, 68, 72, 76, 80, 84, 88, 92, 96, 100];
const splitOfLevel = (lv) => { const i = LEVEL_CAPS.findIndex((c) => lv <= c); return i < 0 ? LEVEL_CAPS.length : i + 1; };

// ---- map names: map_metadata Name, else the [###] # comment, else MapInfos
const mapNames = {};
const mapInfo = {};                 // id -> { name, parent }
let rx = null;
try { rx = require('./rxmarshal.js'); } catch (e) { console.warn('rxmarshal.js missing; trainer locations and map items are skipped.'); }
const dataDir = path.join(gameDir, 'Data');
if (rx && fs.existsSync(path.join(dataDir, 'MapInfos.rxdata'))) {
  try {
    for (const [id, inf] of rx.load(fs.readFileSync(path.join(dataDir, 'MapInfos.rxdata')))) mapInfo[id] = { name: inf.name, parent: inf.parent_id, order: inf.order };
  } catch (e) { console.warn('Could not read MapInfos.rxdata: ' + e.message); }
}
for (const id in mapInfo) mapNames[id] = mapInfo[id].name;
for (const f of pbsFiles('map_metadata')) {
  const text = fs.readFileSync(path.join(pbsDir, f), 'utf8').replace(/^﻿/, '');
  let cur = null;
  for (const line of text.split(/\r?\n/)) {
    const h = line.match(/^\[(\d+)\]\s*(?:#\s*(.*))?$/);
    if (h) { cur = +h[1]; if (h[2] && !mapNames[cur]) mapNames[cur] = h[2].trim(); continue; }
    const n = line.match(/^Name\s*=\s*(.+)$/);
    if (n && cur != null) mapNames[cur] = n[1].trim();
  }
}

// ---- trainer types + trainers (file order = game order)
const trainerTypes = {};
for (const f of pbsFiles('trainer_types')) for (const s of readSections(f)) trainerTypes[s.sec] = get(s, 'Name') || s.sec;
const TRAINER_LEVEL_KEYS = new Set(['LoseText', 'Items']);
const trainers = [];
for (const f of pbsFiles('trainers')) for (const s of readSections(f)) {
  const [type, name, ver] = s.sec.split(',').map((x) => x.trim());
  const t = { sec: s.sec, file: f, type, typeName: trainerTypes[type] || type, name, version: +(ver || 0), items: '', mons: [], maps: [], fields: s.fields };
  for (const [k, v] of s.fields) {
    if (k === 'Pokemon') { const [sp, lv] = v.split(',').map((x) => x.trim()); t.mons.push({ sp, lv: +lv, p: {} }); }
    else if (k === 'Items') t.items = v;
    else if (!TRAINER_LEVEL_KEYS.has(k) && t.mons.length) t.mons[t.mons.length - 1].p[k] = v;
  }
  trainers.push(t);
}
// Split n ends with the n-th gym leader battle (after the 16th leader: split 17 Victory Road, then 18 Elite Four / Champion)
let splitNo = 1;
for (const t of trainers) {
  t.split = splitNo;
  if (/^LEADER/i.test(t.type) && t.version === 0) splitNo++;
}

// ---- encounters
const encounters = [];
for (const f of pbsFiles('encounters')) {
  const text = fs.readFileSync(path.join(pbsDir, f), 'utf8').replace(/^﻿/, '');
  let cur = null, meth = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').replace(/\s+$/, '');
    const h = raw.match(/^\[(\d+)(?:,(\d+))?\]\s*(?:#\s*(.*))?/);
    if (h) {
      cur = { map: +h[1], version: +(h[2] || 0), name: mapNames[+h[1]] || (h[3] || '').trim() || `Map ${h[1]}`, comment: (h[3] || '').trim(), file: f, methods: [] };
      encounters.push(cur); meth = null; continue;
    }
    if (!cur || !line.trim()) continue;
    if (/^\S/.test(line)) { const [m, d] = line.split(',').map((x) => x.trim()); meth = { method: m, density: +(d || 0), rows: [] }; cur.methods.push(meth); continue; }
    if (meth) {
      const [ch, sp, mn, mx] = line.trim().split(',').map((x) => x.trim());
      meth.rows.push([+ch, sp, +mn, +(mx || mn)]);
    }
  }
}
for (const e of encounters) {
  const mx = Math.max(0, ...e.methods.flatMap((m) => m.rows.map((r) => r[3])));
  e.split = mx ? splitOfLevel(mx) : 0;
}

// ---- map events: which trainers are fought where, and the items found / given there
// t.battle = { kind: 'double' | 'b2b' | 'alt', members: [sec...] } for trainers fought together / back to back /
// either-or ('alt': the calls sit in different branches of a conditional, e.g. Lyra or Ethan)
const battleGroups = new Map();
const bossRiftMaps = {};   // BOSS_RIFTS key -> map id (from the "BossRift:key" event)
function addBattleGroup(kind, ts) {
  const members = [...new Set(ts.map((t) => t.sec))];
  const key = kind + ':' + members.join('|');
  if (battleGroups.has(key)) return;
  battleGroups.set(key, true);
  for (const t of ts) if (!t.battle || (t.battle.kind === 'double' && kind === 'b2b' && t.battle.members.length < 2)) t.battle = { kind, members };
}
// Bosses: the boss trainer classes (same list as in src/dex/dex.js), or an ace at the split's level cap (Monty, Elder Li)
const BOSS = /^(BOSSRIFT|LEADER|RIVAL|POKEMONTRAINER|ROCKETADMIN|ROCKETEXEC|RESEARCHER|CHAMPION|ELITE)/i;
for (const t of trainers) t.boss = BOSS.test(t.type) || Math.max(0, ...t.mons.map((m) => m.lv)) >= LEVEL_CAPS[t.split - 1];
// Optional trainers: worked out from the maps (tools/optional_trainers.js)
const avoid = {};   // trainer section -> ['free' | 'blocks' | ...], one per map it's on
let tilesets = null, analyzeMap = null, keepSight = new Set();
const connected = new Set();
try {
  tilesets = rx && rx.load(fs.readFileSync(path.join(dataDir, 'Tilesets.rxdata')));
  analyzeMap = require('./optional_trainers.js').analyze;
  { const F = path.join(dataDir, '../Plugins/Cosmic Variants/108_RouteTrainers.rb'), k = fs.existsSync(F) && /KEEP_SIGHT\s*=\s*\[([^\]]*)\]/.exec(fs.readFileSync(F, 'utf8')); if (k) keepSight = new Set(k[1].split(',').map(Number)); }
  for (const l of fs.readFileSync(path.join(pbsDir, 'map_connections.txt'), 'utf8').split(/\r?\n/)) {
    const c = l.replace(/#.*/, '').split(','); if (c.length >= 6) { connected.add(+c[0]); connected.add(+c[3]); }
  }
} catch (e) { console.warn('Optional trainers skipped: ' + e.message); }
const mapItems = [];   // { map, item, qty, kind: 'ball' | 'hidden' | 'gift' }
const trainerKey = (type, name, ver) => `${type},${name}${ver ? ',' + ver : ''}`;
const trainerBySec = {};
for (const t of trainers) trainerBySec[trainerKey(t.type, t.name, t.version)] = t;
if (rx) {
  for (const f of fs.readdirSync(dataDir).filter((x) => /^Map\d+\.rxdata$/i.test(x)).sort()) {
    const mapId = +f.match(/\d+/)[0];
    let map;
    try { map = rx.load(fs.readFileSync(path.join(dataDir, f))); } catch (e) { console.warn(`Skipped ${f}: ${e.message}`); continue; }
    if (!map || !map.events) continue;
    if (tilesets && analyzeMap) {
      try { for (const r of analyzeMap(map, mapId, tilesets, connected, (s) => !!(trainerBySec[s] && trainerBySec[s].boss), keepSight)) for (const s of r.secs) (avoid[s] = avoid[s] || []).push(r.state); }
      catch (e) { console.warn(`Optional trainers: ${f} skipped (${e.message})`); }
    }
    for (const [, ev] of map.events) {
      const br = /^(?:BossRift|Behemoth):\s*(\w+)\s*$/i.exec(ev.name || '');
      if (br) bossRiftMaps[br[1].toLowerCase()] = mapId;
      const hidden = /hidden/i.test(ev.name || '');
      for (const pg of ev.pages || []) {
        let script = '';
        const open = [], paths = [];   // open conditional branches; paths = [offset in script, { branch id: side }]
        let branchId = 0;
        for (const c of pg.list || []) {
          paths.push([script.length, Object.fromEntries(open.map((b) => [b.id, b.side]))]);
          if (c.code === 411) { const b = open.find((x) => x.indent === c.indent); if (b) b.side = 1; }
          else if (c.code === 412) { const k = open.findIndex((x) => x.indent === c.indent); if (k >= 0) open.length = k; }
          else if (c.code === 111) open.push({ id: ++branchId, side: 0, indent: c.indent });
          if (c.code === 355 || c.code === 655) script += '\n' + c.parameters[0];
          else if (c.code === 111 && c.parameters[0] === 12) script += '\n' + c.parameters[1];
        }
        if (!script) continue;
        const callPaths = [];
        const calls = [];   // each TrainerBattle.start call on this page: the trainers in it
        for (const m of script.matchAll(/TrainerBattle\.start\w*\s*\(([^)]*)\)/g)) {
          const inCall = [];
          for (const p of m[1].matchAll(/:(\w+)\s*,\s*["']([^"']+)["'](?:\s*,\s*(\d+))?/g)) {
            const t = trainerBySec[trainerKey(p[1], p[2], +(p[3] || 0))];
            if (t && !t.maps.includes(mapId)) t.maps.push(mapId);
            if (t) inCall.push(t);
          }
          if (inCall.length) {
            let path = {};
            for (const [off, p] of paths) if (off <= m.index) path = p;
            calls.push(inCall); callPaths.push(path);
          }
        }
        // battle groups: 2+ trainers in one call = double battle; 2+ calls in one event page = back-to-back
        const dblRule = /setBattleRule\s*\(\s*["'](double|2v2)["']/.test(script);
        for (const c of calls) if (c.length > 1 || dblRule) addBattleGroup('double', c);
        const eitherOr = (a, b) => Object.keys(a).some((k) => k in b && a[k] !== b[k]);
        const allAlt = callPaths.every((a, x) => callPaths.every((b, y) => x === y || eitherOr(a, b)));
        if (calls.length > 1) addBattleGroup(allAlt ? 'alt' : 'b2b', calls.flat());
        for (const m of script.matchAll(/pb(ItemBall|ReceiveItem)\s*\(\s*:(\w+)\s*(?:,\s*(\d+))?/g)) {
          mapItems.push({ map: mapId, item: m[2], qty: +(m[3] || 1), kind: m[1] === 'ReceiveItem' ? 'gift' : hidden ? 'hidden' : 'ball' });
        }
      }
    }
  }
}
for (const t of trainers) if ((avoid[t.sec] || []).length && avoid[t.sec].every((x) => x === 'free')) t.optional = true;
// A map's split: its trainers, else its wild encounters, else the map it's inside (MapInfos parent)
const mapSplit = {};
for (const t of trainers) for (const m of t.maps) mapSplit[m] = Math.min(mapSplit[m] || 99, t.split);
for (const e of encounters) if (e.split && !mapSplit[e.map]) mapSplit[e.map] = e.split;
// Maps with no trainers or encounters of their own that the player passes through in a split
// (e.g. Saffron in Split 6, gates and buildings locked). Trainers/encounters there, if any, still win.
const SPLIT_FALLBACK = { 6: 6 };
const splitOfMap = (id, depth = 0) => {
  if (mapSplit[id]) return mapSplit[id];
  if (SPLIT_FALLBACK[id]) return SPLIT_FALLBACK[id];
  const inf = mapInfo[id];
  return inf && inf.parent && depth < 10 ? splitOfMap(inf.parent, depth + 1) : 0;
};
for (const i of mapItems) i.split = splitOfMap(i.map);

// ---- rift bosses (Plugins/Cosmic Variants/028_BossRifts.rb, BOSS_RIFTS), shown with the trainers.
// Only rifts placed on a map (an event named "BossRift:key") are listed.
const COSMIC = { full: ['Astral', 'UNIVERSALORB'], stellar: ['Stellar', 'STELLARORB'], nova: ['Nova', 'NOVAORB'], solar: ['Solar', 'SOLARORB'] };
// Behemoths (077_Behemoths.rb, "Behemoth:key" events) use the same table layout: no rift form, HP multiplier, a change at half HP.
for (const [bossName, bossTable, behemoth] of [['028_BossRifts.rb', 'BOSS_RIFTS = {', false], ['077_Behemoths.rb', 'BEHEMOTHS = {', true]]) {
  const bossFile = path.join(gameDir, 'Plugins', 'Cosmic Variants', bossName);
  if (!fs.existsSync(bossFile)) continue;
  const src = fs.readFileSync(bossFile, 'utf8');
  const start = src.indexOf(bossTable);
  const body = start >= 0 ? src.slice(start, src.indexOf('\n  }\n', start)) : '';
  for (const m of body.matchAll(/^\s{4}(\w+):\s*\{([\s\S]*?)^\s{4}\},?/gm)) {
    const key = m[1].toLowerCase(), b = m[2].replace(/^\s*#.*$/gm, '');
    const mapId = bossRiftMaps[key];
    if (!mapId) continue;
    const sym = (k) => { const x = b.match(new RegExp(`\\b${k}:\\s*:(\\w+)`)); return x ? x[1] : null; };
    const sp = sym('species'); if (!sp) continue;
    const cosmic = sym('cosmic') || 'full';
    const form = +((b.match(/\bform:\s*(\d+)/) || [])[1] || 0);
    let split = splitOfMap(mapId) || 1;
    // Locked until a gym leader's "<Leader> Defeated" switch (176 Falkner ... 191 Giovanni):
    // it's fought in the split after that gym, so use that split's level cap.
    const unl = +((b.match(/\bunlock_switch:\s*(\d+)/) || [])[1] || 0);
    if (unl >= 176 && unl <= 191) split = Math.max(split, unl - 175 + 1);
    const lvm = b.match(/\blevel:\s*(?:\[\s*:cap\s*,\s*(-?\d+)\s*\]|(\d+))/);
    const lv = lvm ? (lvm[2] ? +lvm[2] : (LEVEL_CAPS[split - 1] || 100) + +lvm[1]) : (LEVEL_CAPS[split - 1] || 100);
    let item = /\bitem:\s*:orb\b/.test(b) ? (COSMIC[cosmic] || COSMIC.full)[1] : sym('item');
    const moves = ((b.match(/\bmoves:\s*\[([^\]]*)\]/) || [])[1] || '').match(/\w+/g) || [];
    const spSec = species.find((x) => x.sec === sp);
    const spName = spSec ? (get(spSec, 'Name') || sp) : sp;
    const fields = [['Pokemon', `${sp},${lv}`]];
    if (form) fields.push(['Form', String(form)]);
    if (moves.length) fields.push(['Moves', moves.join(',')]);
    if (sym('ability')) fields.push(['Ability', sym('ability')]);
    if (item) fields.push(['Item', item]);
    if (sym('nature')) fields.push(['Nature', sym('nature')]);
    if (!behemoth) fields.push(['Cosmic', (COSMIC[cosmic] || COSMIC.full)[0]]);
    else {
      fields.push(['BossHP', (b.match(/\bhp:\s*([\d.]+)/) || [])[1] || '1']);
      if (sym('half_ability')) fields.push(['HalfAbility', sym('half_ability')]);
    }
    const t = { sec: `BOSSRIFT,${key}`, file: bossName, type: 'BOSSRIFT', typeName: behemoth ? 'Behemoth' : 'Rift Boss',
      name: behemoth ? spName : `${(COSMIC[cosmic] || COSMIC.full)[0]} ${spName}`, version: 0, items: '', maps: [mapId], fields, split,
      mons: [{ sp, lv, p: Object.fromEntries(fields.slice(1)) }], battle: { kind: behemoth ? 'behemoth' : 'rift', members: [`BOSSRIFT,${key}`] } };
    trainers.push(t);
  }
}
const usedMaps = new Set([...encounters.map((e) => e.map), ...mapItems.map((i) => i.map), ...trainers.flatMap((t) => t.maps)]);
const maps = {};
for (const id of usedMaps) maps[id] = { name: mapNames[id] || `Map ${id}`, split: splitOfMap(id), order: mapInfo[id] ? mapInfo[id].order : 9999 };

// ---- trainer sprites (only the trainer types that are used)
const trSrc = path.join(gameDir, 'Graphics', 'Trainers');
const trDst = path.join(outDir, 'trainers');
fs.mkdirSync(trDst, { recursive: true });
const trainerSprites = [];
for (const type of new Set(trainers.map((t) => t.type))) {
  const src = type === 'BOSSRIFT' ? path.join(__dirname, 'assets', 'BOSSRIFT.png') : path.join(trSrc, type + '.png');
  if (fs.existsSync(src)) { copyIfChanged(src, path.join(trDst, type + '.png')); trainerSprites.push(type); }
}

// ================= Custom: what's changed from official Gen 9 data, plus dex_notes.txt =================
const custom = { pokemon: {}, move: {}, ability: {}, item: {} };
const addC = (kind, id, txt) => (custom[kind][id] = custom[kind][id] || []).push(txt);
let SD = null;
try { SD = require('@pkmn/dex').Dex; } catch (e) { console.warn('@pkmn/dex not found (run npm install); the Custom lists only show dex_notes.txt.'); }
const toID = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const typeName = (t) => (types[t] || t);
// Official Gen 9 content (DLC) missing from the installed @pkmn/dex data: never listed as "new".
const OFFICIAL_EXTRA = {
  move: new Set(['HYDROSTEAM','PSYBLADE','BLOODMOON','MATCHAGOTCHA','SYRUPBOMB','IVYCUDGEL','ELECTROSHOT','TERASTARSTORM','FICKLEBEAM',
    'BURNINGBULWARK','THUNDERCLAP','MIGHTYCLEAVE','TACHYONCUTTER','HARDPRESS','DRAGONCHEER','ALLURINGVOICE','TEMPERFLARE','SUPERCELLSLAM',
    'PSYCHICNOISE','UPPERHAND','MALIGNANTCHAIN','NIHILLIGHT']),
  ability: new Set(['SUPERSWEETSYRUP','HOSPITALITY','TOXICCHAIN','MINDSEYE','EMBODYASPECT','EMBODYASPECT_1','EMBODYASPECT_2','EMBODYASPECT_3',
    'POISONPUPPETEER','TERASHIFT','TERASHELL','TERAFORMZERO','ASONECHILLINGNEIGH','ASONEGRIMNEIGH']),
};
if (SD) {
  // -- Pokémon
  const REGION = { alolan: 'alola', galarian: 'galar', hisuian: 'hisui', paldean: 'paldea', gigantamax: 'gmax', primal: 'primal' };
  const findOfficial = (baseName, formName) => {
    const base = SD.species.get(baseName);
    if (!base || !base.exists) return null;
    if (!formName) return base;
    const words = formName.toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean).map((w) => REGION[w] || w);
    let best = null, bestScore = 0;
    for (const n of (base.otherFormes || []).concat(base.cosmeticFormes || [])) {
      const sp = SD.species.get(n); if (!sp || !sp.exists) continue;
      const tokens = toID(sp.forme) ? sp.forme.toLowerCase().split('-') : [];
      if (!tokens.length) continue;
      const ok = tokens.every((tk) => words.some((w) => w === tk || (tk.length === 1 && w[0] === tk) ||
        (w.length >= 4 && tk.length >= 4 && w.slice(0, 4) === tk.slice(0, 4))));
      if (ok && tokens.length > bestScore) { best = sp; bestScore = tokens.length; }
    }
    return best;
  };
  const statKeys = ['hp', 'atk', 'def', 'spe', 'spa', 'spd'], statLbl = ['HP', 'Atk', 'Def', 'Spe', 'SpA', 'SpD'];
  const abilName = (id) => { const a = abilitySecs.find((x) => x.sec === id); return a ? (get(a, 'Name') || id) : id; };
  const speciesBy = {};
  for (const s of species) speciesBy[s.sec] = s;
  const compare = (key, sec, fields, inherit) => {
    const g = (k) => { const f = fields.find((x) => x[0] === k); return f ? f[1] : (inherit ? inherit(k) : undefined); };
    const baseName = key.base ? (get(key.base, 'Name') || key.base.sec) : (g('Name') || sec);
    const baseOff = SD.species.get(baseName);
    if (!baseOff || !baseOff.exists) return;           // newer official Pokémon the installed data doesn't have yet: nothing to compare
    let off = findOfficial(baseName, key.formName);
    if (!off) {
      if (/mega|gigantamax|primal/i.test(key.formName)) { addC('pokemon', sec, `New form (${key.formName} isn't in official Gen 9)`); return; }
      off = baseOff;                                     // cosmetic / size forms: compare with the species itself
    }
    const ty = (g('Types') || '').split(',').filter(Boolean).map((t) => t.trim());
    const oty = off.types.map((t) => t.toUpperCase());
    if (ty.join('/') !== oty.join('/')) addC('pokemon', sec, `Types: ${oty.map(typeName).join('/')} → ${ty.map(typeName).join('/')}`);
    const st = (g('BaseStats') || '').split(',').map(Number);
    statKeys.forEach((k, i) => { if (st[i] && off.baseStats[k] !== st[i]) addC('pokemon', sec, `${statLbl[i]}: ${off.baseStats[k]} → ${st[i]}`); });
    const ab = (g('Abilities') || '').split(',').filter(Boolean).map((x) => x.trim());
    const hab = (g('HiddenAbilities') || '').split(',').filter(Boolean).map((x) => x.trim());
    const oab = [off.abilities[0], off.abilities[1]].filter(Boolean), ohab = [off.abilities.H].filter(Boolean);
    const same = (a, b) => a.length === b.length && a.every((x, i) => toID(x) === toID(b[i]));
    if (!same(ab, oab)) addC('pokemon', sec, `Abilities: ${oab.join(' / ') || '—'} → ${ab.map(abilName).join(' / ') || '—'}`);
    const megaStyle = !ohab.length && hab.every((h) => ab.includes(h));   // Essentials megas repeat their ability as the hidden one
    if (!same(hab, ohab) && !megaStyle) addC('pokemon', sec, `Hidden ability: ${ohab.join(' / ') || '—'} → ${hab.map(abilName).join(' / ') || '—'}`);
  };
  for (const s of species) compare({}, s.sec, s.fields);
  for (const f of forms) {
    const [id] = f.sec.split(','); const base = speciesBy[id]; if (!base) continue;
    const fn = get(f, 'FormName'); if (!fn) continue;
    compare({ base, formName: fn }, f.sec, f.fields, (k) => get(base, k));
  }
  // -- moves
  for (const m of moveSecs) {
    const off = [SD.moves.get(m.sec.toLowerCase()), SD.moves.get(get(m, 'Name'))].find((x) => x && x.exists);
    if (!off) { if (!OFFICIAL_EXTRA.move.has(m.sec)) addC('move', m.sec, 'New move (not in official data)'); continue; }
    const pw = +(get(m, 'Power') || 0), opw = off.basePower || 0;
    const acc = +(get(m, 'Accuracy') || 0), oacc = off.accuracy === true ? 0 : off.accuracy;
    if ((get(m, 'Type') || '') !== off.type.toUpperCase()) addC('move', m.sec, `Type: ${typeName(off.type.toUpperCase())} → ${typeName(get(m, 'Type'))}`);
    if ((get(m, 'Category') || '') !== off.category) addC('move', m.sec, `Category: ${off.category} → ${get(m, 'Category')}`);
    if (pw !== 1 && !(pw <= 1 && opw <= 1) && pw !== opw) addC('move', m.sec, `Power: ${opw || '—'} → ${pw || '—'}`);
    const statusAlways = get(m, 'Category') === 'Status' && [acc, oacc].includes(0) && [acc, oacc].includes(100);
    if (acc !== oacc && !statusAlways) addC('move', m.sec, `Accuracy: ${oacc || '—'} → ${acc || '—'}`);
    if (+(get(m, 'TotalPP') || 0) !== off.pp) addC('move', m.sec, `PP: ${off.pp} → ${get(m, 'TotalPP')}`);
    if (+(get(m, 'Priority') || 0) !== (off.priority || 0)) addC('move', m.sec, `Priority: ${off.priority || 0} → ${get(m, 'Priority') || 0}`);
  }
  // -- abilities (behaviour changed in code can't be seen here: that's what dex_notes.txt is for)
  for (const a of abilitySecs) {
    const off = [SD.abilities.get(a.sec.toLowerCase()), SD.abilities.get(get(a, 'Name'))].find((x) => x && x.exists);
    if (!off && !OFFICIAL_EXTRA.ability.has(a.sec)) addC('ability', a.sec, 'New ability (not in official data)');
  }
}
// -- items: TMs past TM229 (the official count), TMs teaching a different move than the Gen 9 pack, and the Universal Megas file
const g9TMs = {};
const g9File = path.join(gameDir, 'Gen 9 backup', 'Gen 9 Content (Standalone)', 'items_Gen_9_Pack_TM.txt');
if (fs.existsSync(g9File)) {
  let cur = null;
  for (const line of fs.readFileSync(g9File, 'utf8').split(/\r?\n/)) {
    const h = line.match(/^\[(.+)\]/); if (h) { cur = h[1]; continue; }
    const m = line.match(/^Move\s*=\s*(\w+)/); if (m && cur) g9TMs[cur] = m[1];
  }
}
for (const it of itemSecs) {
  const mv = get(it, 'Move'), n = it.sec.match(/^TM(\d+)$/);
  if (n && +n[1] > 229) addC('item', it.sec, `New TM (${get(it, 'Name') || it.sec} → ${mv})`);
  else if (n && g9TMs[it.sec] && mv && g9TMs[it.sec] !== mv) addC('item', it.sec, `Teaches ${mv} (was ${g9TMs[it.sec]})`);
  if (/universal_megas/i.test(it.file)) addC('item', it.sec, 'New item (Universal Gold Mega item)');
}
// -- dex_notes.txt (your own notes: [POKEMON,ID] / [POKEMON,ID,form] / [MOVE,ID] / [ABILITY,ID] / [ITEM,ID], "Note = ..." lines)
const notes = { pokemon: {}, move: {}, ability: {}, item: {} };
const notesFile = path.join(pbsDir, 'dex_notes.txt');
if (fs.existsSync(notesFile)) {
  let cur = null;
  for (const line of fs.readFileSync(notesFile, 'utf8').replace(/^﻿/, '').split(/\r?\n/)) {
    const h = line.match(/^\[(\w+),(.+)\]/);
    if (h) { const kind = h[1].toLowerCase(); cur = notes[kind] ? [kind, h[2].trim()] : null; continue; }
    const n = line.match(/^\s*Note\s*=\s*(.*)$/);
    if (n && cur && n[1].trim()) (notes[cur[0]][cur[1]] = notes[cur[0]][cur[1]] || []).push(n[1].trim());
  }
}

// ---- item icons (Graphics/Items), same rule
const itemSrc = path.join(gameDir, 'Graphics', 'Items');
const itemDst = path.join(outDir, 'items');
fs.mkdirSync(itemDst, { recursive: true });
const itemIcons = [];
if (fs.existsSync(itemSrc)) {
  for (const f of fs.readdirSync(itemSrc)) {
    if (!/\.png$/i.test(f)) continue;
    itemIcons.push(f.replace(/\.png$/i, ''));
    const src = path.join(itemSrc, f), dst = path.join(itemDst, f);
    copyIfChanged(src, dst);
  }
} else {
  console.warn(`Item icons folder not found (${itemSrc}); the dex will show no item icons.`);
}

// ---- the Splits layout (order, labels, items, trainers made in the dex) lives in src/dex/splits.js and is edited in the dex
// (Dex Editor.cmd saves it). It's only created here the first time, from the game files; after that it's yours.
const layoutFile = path.join(outDir, 'splits.js');
if (!fs.existsSync(layoutFile)) {
  const L = { version: 1, splits: {}, customTrainers: {}, customEncounters: {}, trainerEdits: {}, encounterEdits: {}, removed: { trainers: [], encounters: [] } };
  const S = (n) => (L.splits[n] = L.splits[n] || { trainers: [], encounters: [], items: [] });
  let lastLabel = {};
  for (const t of trainers) {
    const lbl = t.maps.length ? (mapNames[t.maps[0]] || '') : '';
    if (lbl && lastLabel[t.split] !== lbl) { S(t.split).trainers.push({ t: 'label', text: lbl }); lastLabel[t.split] = lbl; }
    S(t.split).trainers.push({ t: 'trainer', sec: t.sec });
  }
  for (const e of encounters) S(e.split).encounters.push({ t: 'enc', key: `${e.map},${e.version}` });
  lastLabel = {};
  for (const i of mapItems) {
    const lbl = mapNames[i.map] || `Map ${i.map}`;
    if (lastLabel[i.split] !== lbl) { S(i.split).items.push({ t: 'label', text: lbl }); lastLabel[i.split] = lbl; }
    S(i.split).items.push({ t: 'item', item: i.item, qty: i.qty, note: i.kind === 'hidden' ? 'Hidden' : '' });
  }
  fs.writeFileSync(layoutFile, '// Universal Gold Dex splits layout. Edited in the dex (Dex Editor.cmd saves it); keep it in the repo.\nwindow.UGSPLITS = ' +
    JSON.stringify(L, null, 1) + ';\n');
  console.log('Created src/dex/splits.js (the Splits layout) from the game files.');
}

// ---- Universal Gold forms (the dex's Forms tab): numbers read from the game's settings, plus example icons
const ugForms = { cfg: {}, examples: [] };
{
  // settings live in 001_Config.rb, plus Solar's (036_Solar.rb) and the dimensions' (038_Dimensions.rb)
  const cfgSrc = ['001_Config.rb', '036_Solar.rb', '038_Dimensions.rb'].map((f) => path.join(gameDir, 'Plugins', 'Cosmic Variants', f))
    .filter((f) => fs.existsSync(f)).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
  for (const k of ['FULL_ODDS', 'STELLAR_ODDS', 'NOVA_ODDS', 'SOLAR_ODDS', 'PARTIAL_ODDS', 'PARTIAL_STELLAR_ODDS', 'PARTIAL_NOVA_ODDS',
    'PARTIAL_SOLAR_ODDS', 'CHARM_EXTRA_ROLLS', 'FIRST_ENCOUNTER_ODDS', 'TRAINER_FORM_ODDS', 'RIFT_LEVELS_UNDER',
    'AURORA_HEAL_DIV', 'HORIZON_TOLL_DIV', 'SCORCHED_HEAL_MULT']) {
    const m = cfgSrc.match(new RegExp(`^\\s*${k}\\s*=\\s*([\\d.]+)`, 'm'));
    if (m) ugForms.cfg[k] = +m[1];
  }
  // example icons: full forms from the calc's icons (src/img/icons/<Form>/<Name>.png), partials from the game
  const fdst = path.join(outDir, 'forms');
  fs.mkdirSync(fdst, { recursive: true });
  const calcIcons = path.join(__dirname, '..', 'src', 'img', 'icons');
  for (const sp of ['CHARIZARD', 'EEVEE', 'LUCARIO', 'GENGAR']) {
    const spSec = species.find((x) => x.sec === sp); if (!spSec) continue;
    const nm = get(spSec, 'Name') || sp;
    const ex = { sp, forms: [] };
    for (const f of ['Universal', 'Stellar', 'Nova', 'Solar']) {
      const src = path.join(calcIcons, f, nm + '.png');
      if (fs.existsSync(src)) { copyIfChanged(src, path.join(fdst, `${f}_${sp}.png`)); ex.forms.push(f); }
    }
    if (ex.forms.length) ugForms.examples.push(ex);
  }
  ugForms.partials = [];   // 2026-12-20: partial forms were removed from the game
}

// Items hidden from the Items tab (tools/hidden_items.txt; they stay in the game)
const hiddenFile = path.join(__dirname, 'hidden_items.txt');
const hiddenItems = fs.existsSync(hiddenFile) ? fs.readFileSync(hiddenFile, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : [];
const data = { hiddenItems, built: new Date().toISOString().slice(0, 16).replace('T', ' '), species, forms, moveSecs, abilitySecs, itemSecs,
               types, icons, itemIcons, trainerSprites, levelCaps: LEVEL_CAPS, trainers, encounters, mapItems, maps, custom, notes, trainerTypes, ugForms };
fs.writeFileSync(path.join(outDir, 'data.js'), '// Generated by tools/build_dex.js - do not edit by hand.\nwindow.UGDEX = ' + JSON.stringify(data) + ';\n');

// ---- the game's ability stars (Plugins/Cosmic Variants/031_CustomAbilityStars.rb): new + reworked abilities
{
  const starFile = path.join(gameDir, 'Plugins', 'Cosmic Variants', '031_CustomAbilityStars.rb');
  if (fs.existsSync(starFile)) {
    const ids = [...new Set([...Object.keys(custom.ability), ...Object.keys(notes.ability)])];
    const rows = [];
    for (let i = 0; i < ids.length; i += 8) rows.push('    ' + ids.slice(i, i + 8).map((x) => ':' + x).join(', ') + ',');
    const old = fs.readFileSync(starFile, 'utf8');
    const re = /(# BEGIN CUSTOM ABILITIES[^\n]*\n\s*CUSTOM = \[\n)[\s\S]*?(\n\s*\]\n\s*# END CUSTOM ABILITIES)/;
    if (re.test(old)) {
      const nw = old.replace(re, (m, a1, a2) => a1 + rows.join('\n') + a2);
      if (nw !== old) { fs.writeFileSync(starFile, nw); console.log(`Ability stars: ${ids.length} custom abilities written to the game.`); }
    }
  }
}
console.log(`Dex: ${species.length} species, ${forms.length} forms, ${moveSecs.length} moves, ${abilitySecs.length} abilities, ` +
            `${itemSecs.length} items; icons: ${icons.length} Pokémon + ${itemIcons.length} items (${copied} copied).`);
{ const o = trainers.filter((t) => t.optional); console.log(`Optional trainers (can be walked past): ${o.length} - ${o.map((t) => t.name).join(', ')}`); }
const cc = (k) => new Set(Object.keys(custom[k]).concat(Object.keys(notes[k]))).size;
console.log(`Splits: ${trainers.length} trainers (${trainers.filter((t) => t.maps.length).length} placed on maps), ${encounters.length} encounter tables, ` +
            `${mapItems.length} map items. Custom: ${cc('pokemon')} Pokémon, ${cc('move')} moves, ${cc('ability')} abilities, ${cc('item')} items.`);

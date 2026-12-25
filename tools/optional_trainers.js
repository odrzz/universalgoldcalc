// Which trainers can be walked past? Used by build_dex.js, so the OPTIONAL tag always matches the current maps.
// A trainer is optional when blocking its tile and its whole line of sight still leaves every way through the map open
// (map exits, map edges and boss battles, on foot). Trainers of a Gym (a map with a LEADER_ battle) and bosses never count
// as optional.
// 2026-12-24: route Trainers don't spot the player any more, they are talked to and ask Yes / No (the game's 108_RouteTrainers.rb: events
// named Trainer(N), except in Gyms and on its KEEP_SIGHT maps). They have no line of sight: optional unless they stand in the only way through.
// For everybody else: where the way through can't be worked out (e.g. floors joined by scripts), nothing is tagged.
'use strict';
const table = (o) => { const b = o.__bytes, xs = b.readInt32LE(4), ys = b.readInt32LE(8); return { xs, ys, at: (x, y = 0, z = 0) => { const p = 20 + 2 * (x + y * xs + z * xs * ys); return p + 2 <= b.length ? b.readInt16LE(p) : 0; } }; };
const DIRS = [[0, 1, 1, 8, 2], [-1, 0, 2, 4, 4], [1, 0, 4, 2, 6], [0, -1, 8, 1, 8]];   // dx, dy, leave bit, enter bit, RMXP direction
const WATER = new Set([5, 6, 7, 8, 9]), LEDGE = 1;

// { 'TYPE,Name[,ver]': first page with that battle }
function battlesOf(ev) {
  const ret = new Map();
  (ev.pages || []).forEach((pg, n) => {
    let s = '';
    for (const c of pg.list || []) {
      if (c.code === 355 || c.code === 655) s += '\n' + c.parameters[0];
      else if (c.code === 111 && c.parameters[0] === 12) s += '\n' + c.parameters[1];
    }
    for (const m of s.matchAll(/TrainerBattle\.start\w*\s*\(([^)]*)\)/g)) for (const t of m[1].matchAll(/:(\w+)\s*,\s*["']([^"']+)["'](?:\s*,\s*(\d+))?/g)) {
      const k = `${t[1]},${t[2]}${+(t[3] || 0) ? ',' + t[3] : ''}`;
      if (!ret.has(k)) ret.set(k, n);
    }
  });
  return ret;
}

// map, its id, the loaded Tilesets, ids of maps with connections, isBoss(sec) -> [{ secs, state: 'free' | 'blocks' | 'gym' | 'boss' | 'unknown' }]
function analyze(map, id, tilesets, connected, isBoss, keepSight = new Set()) {
  const evs = [...map.events.values()], fights = evs.map((e) => ({ e, b: battlesOf(e) })).filter((o) => o.b.size);
  if (!fights.length) return [];
  const ts = tilesets[map.tileset_id], pa = table(ts.passages), pr = table(ts.priorities), tg = table(ts.terrain_tags), t = table(map.data);
  const inside = (x, y) => x >= 0 && y >= 0 && x < t.xs && y < t.ys, key = (x, y) => x + ',' + y;
  const tag = (x, y) => { if (inside(x, y)) for (const z of [2, 1, 0]) { const i = t.at(x, y, z); if (i && tg.at(i)) return tg.at(i); } return 0; };
  const pass = (x, y, d) => {
    if (!inside(x, y) || WATER.has(tag(x, y))) return false;
    for (const z of [2, 1, 0]) { const i = t.at(x, y, z); if (!i) continue; const p = pa.at(i); if ((p & d) || (p & 15) === 15) return false; if (pr.at(i) === 0) return true; }
    return true;
  };
  const solid = new Set(), isFight = new Set(fights.map((o) => o.e));
  for (const e of evs) {
    const p = e.pages[0], g = p.graphic, stays = e.pages.length === 1 || /boulder|cuttree|smashrock/i.test(e.name);   // others may leave
    if (!isFight.has(e) && (g.character_name || g.tile_id > 0) && !p.through && stays) solid.add(key(e.x, e.y));
  }
  const near = (x, y) => [[x, y], [x, y + 1], [x - 1, y], [x + 1, y], [x, y - 1]].filter(([a, b]) => pass(a, b, 0) && !solid.has(key(a, b)));
  const spots = [];
  for (const e of evs) if (e.pages.some((p) => p.list.some((c) => c.code === 201 && c.parameters[0] === 0 && c.parameters[1] !== id))) {
    const at = near(e.x, e.y), same = spots.find((s) => Math.abs(s.x - e.x) + Math.abs(s.y - e.y) === 1);   // two tiles of one door
    if (same) { same.t.push(...at); same.x = e.x; same.y = e.y; } else spots.push({ n: 'exit ' + e.id, t: at, x: e.x, y: e.y });
  }
  if (connected.has(id)) {
    const X = [...Array(t.xs).keys()], Y = [...Array(t.ys).keys()];
    for (const [n, l] of [['N', X.map((x) => [x, 0])], ['S', X.map((x) => [x, t.ys - 1])], ['W', Y.map((y) => [0, y])], ['E', Y.map((y) => [t.xs - 1, y])]]) {
      const w = l.filter(([x, y]) => pass(x, y, 0)); if (w.length) spots.push({ n, t: w });
    }
  }
  for (const o of fights) { const k = [...o.b.keys()]; if (k.some(isBoss)) spots.push({ n: 'boss ' + k[0], t: near(o.e.x, o.e.y) }); }
  const gym = fights.some((o) => [...o.b.keys()].some((k) => /^LEADER/i.test(k)));
  const asks = (o) => /trainer\(\d+\)/i.test(o.e.name || '') && !gym && !keepSight.has(id) && ![...o.b.keys()].some((k) => /^(LEADER_|ROCKETADMIN|POKEMONTRAINER|RIVAL)/.test(k));
  const sight = (o) => {
    if (asks(o)) return [key(o.e.x, o.e.y)];
    const e = o.e, p = e.pages[[...o.b.values()][0]], m = /trainer\((\d+)\)/i.exec(e.name || ''), ret = [key(e.x, e.y)];
    if (m && p.trigger !== 0) {
      const d = DIRS.find((q) => q[4] === p.graphic.direction) || DIRS[0];
      for (let i = 1, x = e.x + d[0], y = e.y + d[1]; i <= +m[1] && pass(x, y, 0) && !solid.has(key(x, y)); i++, x += d[0], y += d[1]) ret.push(key(x, y));
    }
    return ret;
  };
  const links = (blocked) => {   // which spots can be reached from which
    const ret = new Set(), free = ([x, y]) => !blocked.has(key(x, y)) && !solid.has(key(x, y));
    for (const a of spots) {
      const q = a.t.filter(free), seen = new Set(q.map(([x, y]) => key(x, y)));
      while (q.length) {
        const [x, y] = q.pop();
        for (const [dx, dy, out, inn] of DIRS) {
          let nx = x + dx, ny = y + dy;
          if (tag(nx, ny) === LEDGE && dy >= 0) { nx += dx; ny += dy; if (!pass(nx, ny, 0)) continue; }
          else if (!pass(x, y, out) || !pass(nx, ny, inn)) continue;
          if (seen.has(key(nx, ny)) || !free([nx, ny])) continue;
          seen.add(key(nx, ny)); q.push([nx, ny]);
        }
      }
      for (const b of spots) if (a !== b && b.t.some(([x, y]) => seen.has(key(x, y)))) ret.add(a.n + '|' + b.n);
    }
    return ret;
  };
  const base = links(new Set()), through = [...base].some((l) => base.has(l.split('|').reverse().join('|')));
  const groups = new Map();
  for (const o of fights) { const k = [...o.b.keys()].join('&'); if (!groups.has(k)) groups.set(k, []); groups.get(k).push(o); }
  const cut = (tiles) => { const now = links(new Set(tiles)); return [...base].some((l) => !now.has(l)); };
  const ret = [];
  for (const list of groups.values()) {
    const secs = [...list[0].b.keys()], tiles = list.flatMap(sight);
    ret.push({ secs, tiles, state: secs.some(isBoss) ? 'boss' : gym ? 'gym' : !through && !list.every(asks) ? 'unknown' : cut(tiles) ? 'blocks' : 'free' });
  }
  // avoiding one must not force you into another
  const free = ret.filter((r) => r.state === 'free');
  if (free.length > 1 && cut(free.flatMap((r) => r.tiles))) for (const r of free) r.state = 'unknown';
  return ret.map(({ secs, state }) => ({ secs, state }));
}

module.exports = { analyze };

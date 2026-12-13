// Universal Gold Dex: Pokémon, Moves, Abilities and Items tabs, detail panel, in-browser editor and PBS export.
// Data comes from data.js (tools/build_dex.js). Edits live in this browser (localStorage) until exported.
(function () {
'use strict';
const D = window.UGDEX;
const $ = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const TYPE_COLORS = { NORMAL:'#9fa19f', FIRE:'#e62829', WATER:'#2980ef', ELECTRIC:'#fac000', GRASS:'#3fa129', ICE:'#3dcef3',
  FIGHTING:'#ff8000', POISON:'#9141cb', GROUND:'#915121', FLYING:'#81b9ef', PSYCHIC:'#ef4179', BUG:'#91a119', ROCK:'#afa981',
  GHOST:'#704170', DRAGON:'#5060e1', DARK:'#624d4e', STEEL:'#60a1b8', FAIRY:'#ef70ef', STELLAR:'#40b5a5' };
// Essentials v21 BaseStats order: HP, Attack, Defense, Speed, Sp. Atk, Sp. Def
const STAT_NAMES = ['HP', 'Atk', 'Def', 'Spe', 'SpA', 'SpD'];
// Field order Essentials writes (used when an edit adds a field the section didn't have)
const KIND_ORDER = {
  pokemon: ['Name','FormName','PokedexForm','MegaStone','MegaMove','UnmegaForm','MegaMessage','Types','BaseStats','GenderRatio',
    'GrowthRate','BaseExp','EVs','CatchRate','Happiness','Abilities','HiddenAbilities','Moves','TutorMoves','EggMoves','EggGroups',
    'HatchSteps','Incense','Offspring','Height','Weight','Color','Shape','Habitat','Category','Pokedex','Generation','Flags',
    'WildItemCommon','WildItemUncommon','WildItemRare','Evolutions'],
  move: ['Name','Type','Category','Power','Accuracy','TotalPP','Target','Priority','FunctionCode','Flags','EffectChance','Description'],
  ability: ['Name','Description','Flags'],
  item: ['Name','NamePlural','PortionName','PortionNamePlural','Pocket','Price','SellPrice','BPPrice','FieldUse','BattleUse','Flags',
    'Consumable','ShowQuantity','Move','Description'],
};
const ORDER = KIND_ORDER.pokemon;
const MAIN_KEYS = ['Name','FormName','Types','BaseStats','Abilities','HiddenAbilities','Moves','TutorMoves','EggMoves','Evolutions'];
const EVO_METHODS = ['Level','LevelBloodmoon','LevelMale','LevelFemale','LevelDay','LevelNight','LevelMorning','LevelAfternoon','LevelEvening','LevelRain',
  'LevelDarkInParty','Item','ItemMale','ItemFemale','ItemDay','ItemNight','Happiness','HappinessDay','HappinessNight','HappinessMove',
  'HappinessMoveType','HasMove','HasMoveType','HasInParty','Location','Region','Trade','TradeItem','TradeSpecies','Event','AttackGreater',
  'DefenseGreater','AtkDefEqual','Silcoon','Cascoon','Ninjask','Shedinja','Beauty','HoldItem','HoldItemDay','HoldItemNight','DayHoldItem','NightHoldItem'];
const POCKETS = { 1:'Items', 2:'Medicine', 3:'Poké Balls', 4:'TMs & HMs', 5:'Berries', 6:'Mail', 7:'Battle Items', 8:'Key Items' };
const CATS = ['Physical', 'Special', 'Status'];
const TARGETS = ['None','User','NearAlly','UserOrNearAlly','AllAllies','UserAndAllies','NearFoe','RandomNearFoe','AllNearFoes','Foe',
  'AllFoes','NearOther','AllNearOthers','Other','AllBattlers','UserSide','FoeSide','BothSides'];
const FIELD_USES = ['OnPokemon', 'Direct', 'TM', 'HM', 'TR'];
const BATTLE_USES = ['OnPokemon', 'OnMove', 'OnBattler', 'OnFoe', 'Direct'];
const NUM_KEYS = ['Power','Accuracy','TotalPP','Priority','EffectChance','Price','SellPrice','BPPrice'];
const KIND_LABEL = { pokemon: 'Pokémon', move: 'moves', ability: 'abilities', item: 'items' };

// ---------------- entries + edits ----------------
const LS = { pokemon: 'ugdex_edits_v1', move: 'ugdex_edits_move_v1', ability: 'ugdex_edits_ability_v1', item: 'ugdex_edits_item_v1',
  notes: 'ugdex_edits_notes_v1', trainer: 'ugdex_edits_trainer_v1', encounter: 'ugdex_edits_encounter_v1' };
const EDITS = {};
for (const k in LS) { try { EDITS[k] = JSON.parse(localStorage.getItem(LS[k]) || '{}') || {}; } catch (err) { EDITS[k] = {}; } }
const saveEdits = (kind) => { try { localStorage.setItem(LS[kind], JSON.stringify(EDITS[kind])); } catch (err) {} };

const BY = { pokemon: {}, move: {}, ability: {}, item: {} };
const ENT = { pokemon: [], move: [], ability: [], item: [] };
D.species.forEach((s, i) => {
  const e = { kind: 'pokemon', sec: s.sec, id: s.sec, form: 0, file: s.file, orig: s.fields, base: null, order: i };
  ENT.pokemon.push(e); BY.pokemon[s.sec] = e;
});
D.forms.forEach((s) => {
  const parts = s.sec.split(',').map((x) => x.trim());
  const id = parts[0], f = +parts[1] || 0;
  const e = { kind: 'pokemon', sec: s.sec, id, form: f, file: s.file, orig: s.fields, base: BY.pokemon[id] || null, order: 0 };
  e.order = (e.base ? e.base.order : 99999) + f / 1000;
  ENT.pokemon.push(e); BY.pokemon[s.sec] = e;
});
[['move', D.moveSecs], ['ability', D.abilitySecs], ['item', D.itemSecs]].forEach(([kind, arr]) => (arr || []).forEach((s, i) => {
  const e = { kind, sec: s.sec, id: s.sec, form: 0, file: s.file, orig: s.fields, base: null, order: i };
  ENT[kind].push(e); BY[kind][s.sec] = e;
}));
const entries = ENT.pokemon, bySec = BY.pokemon;

const fieldsOf = (e) => EDITS[e.kind][e.sec] || e.orig;
const own = (e, k) => { const f = fieldsOf(e).find((x) => x[0] === k); return f ? f[1] : undefined; };
const eff = (e, k) => { const v = own(e, k); return (v !== undefined || !e.base) ? v : own(e.base, k); };
const isEdited = (e) => !!EDITS[e.kind][e.sec];
// ---- Custom: auto-detected differences from official Gen 9 (build time) + your notes (PBS/dex_notes.txt, editable here)
const CUST = D.custom || { pokemon: {}, move: {}, ability: {}, item: {} };
const NOTES = D.notes || { pokemon: {}, move: {}, ability: {}, item: {} };
const noteKey = (e) => e.kind + ':' + e.sec;
const notesOf = (e) => (EDITS.notes[noteKey(e)] !== undefined ? EDITS.notes[noteKey(e)] : (NOTES[e.kind][e.sec] || []));
const notesEdited = (e) => EDITS.notes[noteKey(e)] !== undefined;
const autoOf = (e) => CUST[e.kind][e.sec] || [];
const CUSTOM_KINDS = ['pokemon', 'ability'];        // moves/items: no Custom view
const isCustom = (e) => CUSTOM_KINDS.includes(e.kind) && (autoOf(e).length > 0 || notesOf(e).length > 0);
function setNotes(e, arr) {
  const orig = NOTES[e.kind][e.sec] || [];
  if (JSON.stringify(arr) === JSON.stringify(orig)) delete EDITS.notes[noteKey(e)]; else EDITS.notes[noteKey(e)] = arr;
  saveEdits('notes');
}
function customHtml(e) {
  if (!isCustom(e)) return '';
  const a = autoOf(e), n = notesOf(e);
  return '<div class="custom"><h3>Changed in Universal Gold</h3>' +
    (a.length ? '<ul>' + a.map((x) => `<li>${esc(x)}</li>`).join('') + '</ul>' : '') +
    (n.length ? '<ul class="notes">' + n.map((x) => `<li>${esc(x)}</li>`).join('') + '</ul>' : '') + '</div>';
}
const list = (v) => (v ? v.split(',').map((x) => x.trim()).filter(Boolean) : []);
const pairs = (v, n) => { const a = list(v), out = []; for (let i = 0; i + n - 1 < a.length; i += n) out.push(a.slice(i, i + n)); return out; };
// Evolutions are triples, but a method with no parameter leaves an empty third value ("X,Trade,")
const evoTriples = (v) => {
  const a = (v || '').split(',').map((x) => x.trim()), out = [];
  for (let i = 0; i + 1 < a.length; i += 3) if (a[i]) out.push([a[i], a[i + 1] || '', a[i + 2] || '']);
  return out;
};

// Lookups other code reads (D.moves[id] = [name,type,cat,power,acc,pp,desc], D.abilities[id] = [name,desc], D.items[id] = name).
// Rebuilt after every move/ability/item edit so the Pokémon pages show the edited values.
function rebuildLookups() {
  D.moves = {}; D.abilities = {}; D.items = {}; D.tmOf = {};
  for (const r of ENT.move) D.moves[r.sec] = [own(r, 'Name') || r.sec, own(r, 'Type') || '', own(r, 'Category') || '',
    +(own(r, 'Power') || 0), +(own(r, 'Accuracy') || 0), +(own(r, 'TotalPP') || 0), own(r, 'Description') || ''];
  for (const r of ENT.ability) D.abilities[r.sec] = [own(r, 'Name') || r.sec, own(r, 'Description') || ''];
  for (const r of ENT.item) {
    D.items[r.sec] = own(r, 'Name') || r.sec;
    const m = own(r, 'Move'); if (m) (D.tmOf[m] = D.tmOf[m] || []).push(r.sec);
  }
  $('#dl-abil').innerHTML = Object.keys(D.abilities).map((a) => `<option value="${esc(D.abilities[a][0])}">`).join('');
  $('#dl-move').innerHTML = Object.keys(D.moves).map((m) => `<option value="${esc(D.moves[m][0])}">`).join('');
  $('#dl-item').innerHTML = Object.keys(D.items).map((i) => `<option value="${esc(i)}">`).join('');
  $('#dl-itemn').innerHTML = Object.keys(D.items).map((i) => `<option value="${esc(D.items[i])}">`).join('');
}
rebuildLookups();

// Who learns / has / holds what (forms only count when they set the field themselves, so they don't repeat their species)
let idxCache = null;
function idx() {
  if (idxCache) return idxCache;
  const mv = {}, ab = {}, it = {};
  const M = (m) => (mv[m] = mv[m] || { lv: [], tm: [], egg: [] });
  const A = (a) => (ab[a] = ab[a] || { reg: [], hid: [] });
  const I = (i) => (it[i] = it[i] || { held: [], evo: [], mega: [] });
  const has = (e, k) => !e.form || own(e, k) !== undefined;
  for (const e of entries) {
    if (has(e, 'Moves')) pairs(eff(e, 'Moves'), 2).forEach(([l, m]) => M(m).lv.push([e, +l]));
    if (has(e, 'TutorMoves')) list(eff(e, 'TutorMoves')).forEach((m) => M(m).tm.push(e));
    if (has(e, 'EggMoves')) list(eff(e, 'EggMoves')).forEach((m) => M(m).egg.push(e));
    if (has(e, 'Abilities')) list(eff(e, 'Abilities')).forEach((a) => A(a).reg.push(e));
    if (has(e, 'HiddenAbilities')) list(eff(e, 'HiddenAbilities')).forEach((a) => A(a).hid.push(e));
    [['WildItemCommon', 'common'], ['WildItemUncommon', 'uncommon'], ['WildItemRare', 'rare']].forEach(([k, l]) => {
      if (has(e, k)) list(eff(e, k)).forEach((i) => I(i).held.push([e, l]));
    });
    if (own(e, 'MegaStone')) I(own(e, 'MegaStone')).mega.push(e);
    evoTriples(own(e, 'Evolutions')).forEach(([to, meth, prm]) => { if (/Item/.test(meth) && prm) I(prm).evo.push([e, to, meth]); });
  }
  return (idxCache = { mv, ab, it });
}

// ---------------- shared bits ----------------
const iconSet = new Set(D.icons || []);
const itemIconSet = new Set(D.itemIcons || []);
function iconId(e) {
  if (e.form && iconSet.has(e.id + '_' + e.form)) return e.id + '_' + e.form;
  return iconSet.has(e.id) ? e.id : '000';
}
const icon = (e, big) => `<span class="ic${big ? ' big' : ''}"><img loading="lazy" src="icons/${encodeURIComponent(iconId(e))}.png" alt=""></span>`;
function itemIconId(r) {
  const m = own(r, 'Move'), fu = own(r, 'FieldUse');
  if (m && /^(TM|HM|TR)$/.test(fu || '') && D.moves[m] && itemIconSet.has('machine_' + D.moves[m][1])) return 'machine_' + D.moves[m][1];
  return itemIconSet.has(r.sec) ? r.sec : '000';
}
const itemIcon = (r, big) => `<span class="iic${big ? ' big' : ''}"><img loading="lazy" src="items/${encodeURIComponent(itemIconId(r))}.png" alt=""></span>`;
const typePill = (t) => `<span class="type" style="background:${TYPE_COLORS[t] || '#666'}">${esc(D.types[t] || t)}</span>`;
const catPill = (c) => (c ? `<span class="cat cat-${esc(c)}">${esc(c)}</span>` : '');
const moveName = (m) => (D.moves[m] ? D.moves[m][0] : m);
const abilName = (a) => (D.abilities[a] ? D.abilities[a][0] : a);
const specName = (id) => { const e = bySec[id]; return e ? (eff(e, 'Name') || id) : id; };
function displayName(e) {
  if (e.kind !== 'pokemon') return own(e, 'Name') || e.sec;
  const n = eff(e, 'Name') || e.id, fn = own(e, 'FormName');
  return e.form && fn ? `${n} (${fn})` : n;
}
function stats(e) {
  const s = list(eff(e, 'BaseStats')).map(Number);
  while (s.length < 6) s.push(0);
  return { hp: s[0], atk: s[1], def: s[2], spe: s[3], spa: s[4], spd: s[5], bst: s.reduce((a, b) => a + b, 0) };
}
const link = (kind, sec, text) => `<a href="#${esc(hashOf(kind, sec))}" data-go="${esc(kind + ':' + sec)}">${esc(text)}</a>`;
const chip = (e, extra) => `<a class="chip" href="#${esc(hashOf('pokemon', e.sec))}" data-go="pokemon:${esc(e.sec)}">${icon(e)}<span>${esc(displayName(e))}` +
  `${extra ? ` <small>${esc(extra)}</small>` : ''}</span></a>`;
const chips = (arr) => `<div class="chips">${arr.join('')}</div>`;
function hashOf(kind, sec) { return kind === 'pokemon' ? sec : kind + ':' + sec; }

const typeIds = Object.keys(D.types);
['#t1', '#t2', '#mt'].forEach((sel) => typeIds.forEach((t) => $(sel).insertAdjacentHTML('beforeend', `<option value="${t}">${esc(D.types[t])}</option>`)));
Object.keys(POCKETS).forEach((p) => $('#ipocket').insertAdjacentHTML('beforeend', `<option value="${p}">${esc(POCKETS[p])}</option>`));
$('#dl-spec').innerHTML = D.species.map((s) => `<option value="${esc(s.sec)}">`).join('');
$('#dl-evo').innerHTML = EVO_METHODS.map((m) => `<option value="${m}">`).join('');
$('#dl-target').innerHTML = TARGETS.map((m) => `<option value="${m}">`).join('');
$('#dl-fuse').innerHTML = FIELD_USES.map((m) => `<option value="${m}">`).join('');
$('#dl-buse').innerHTML = BATTLE_USES.map((m) => `<option value="${m}">`).join('');
$('#built').textContent = D.built;
// Finds an ID from either the ID or the display name ("Fire Punch" or "FIREPUNCH"); '?' = not found
const byName = (dict, text) => {
  const t = String(text || '').trim().toLowerCase(); if (!t) return null;
  const k = Object.keys(dict).find((id) => id.toLowerCase() === t || String(Array.isArray(dict[id]) ? dict[id][0] : dict[id]).toLowerCase() === t);
  return k || '?';
};

// ---------------- tabs + lists ----------------
let tab = 'pokemon', selected = null, editing = false;
const SORT = { pokemon: { key: 'order', dir: 1 }, move: { key: 'order', dir: 1 }, ability: { key: 'order', dir: 1 }, item: { key: 'order', dir: 1 } };
function setTab(t) {
  tab = t;
  $$('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === t));
  $$('[data-pane]').forEach((x) => x.classList.toggle('hidden', x.dataset.pane !== t));
  document.body.classList.toggle('aimode', t === 'ai');
  renderList();
  $('#detail').style.top = $('.top').offsetHeight + 'px';
}
$$('.tabs button').forEach((b) => b.addEventListener('click', () => setTab(b.dataset.tab)));

function sortRows(kind, rows, val) {
  const { key, dir } = SORT[kind];
  return rows.sort((a, b) => {
    let x, y;
    if (key === 'order') { x = a.order; y = b.order; } else { x = val(a, key); y = val(b, key); }
    return (x < y ? -1 : x > y ? 1 : a.order - b.order) * dir;
  });
}
const badge = (e) => (isEdited(e) || notesEdited(e) ? '<span class="badge">EDITED</span>' : '') + (isCustom(e) ? '<span class="cbadge" title="Changed or added in Universal Gold">UG</span>' : '');
// List rows: EDITED stays next to the name, the UG mark gets its own column so they all line up
const edBadge = (e) => (isEdited(e) || notesEdited(e) ? '<span class="badge">EDITED</span>' : '');
const ugCell = (e) => `<td class="ugc">${isCustom(e) ? '<span class="cbadge" title="Changed or added in Universal Gold">UG</span>' : ''}</td>`;
const selCls = (e) => (selected === e ? ' class="sel"' : '');

function learns(e, mv) {
  return pairs(eff(e, 'Moves'), 2).some((p) => p[1] === mv) || list(eff(e, 'TutorMoves')).includes(mv) || list(eff(e, 'EggMoves')).includes(mv);
}
function renderPokemon() {
  const q = $('#q').value.trim().toLowerCase(), t1 = $('#t1').value, t2 = $('#t2').value;
  const ab = byName(D.abilities, $('#fa').value), mv = byName(D.moves, $('#fm').value);
  const showForms = $('#fforms').checked, onlyEd = $('#fedit').checked;
  const rows = entries.filter((e) => {
    if (!showForms && e.form) return false;
    if (onlyEd && !isEdited(e) && !notesEdited(e)) return false;
    if ($('#fcust').checked && !isCustom(e)) return false;
    if (q && !displayName(e).toLowerCase().includes(q) && !e.sec.toLowerCase().includes(q)) return false;
    const ty = list(eff(e, 'Types'));
    if (t1 && !ty.includes(t1)) return false;
    if (t2 && !ty.includes(t2)) return false;
    if (ab && !list(eff(e, 'Abilities')).concat(list(eff(e, 'HiddenAbilities'))).includes(ab)) return false;
    if (mv && !learns(e, mv)) return false;
    return true;
  });
  sortRows('pokemon', rows, (e, k) => (k === 'name' ? displayName(e).toLowerCase() : stats(e)[k]));
  $('#count').textContent = `${rows.length} Pokémon`;
  $('#list tbody').innerHTML = rows.map((e) => {
    const s = stats(e), ty = list(eff(e, 'Types'));
    const ab1 = list(eff(e, 'Abilities')).map(abilName).join(' / '), hab = list(eff(e, 'HiddenAbilities')).map(abilName).join(' / ');
    return `<tr data-sec="${esc(e.sec)}"${selCls(e)}><td>${icon(e)}</td>` +
      `<td class="nm">${esc(displayName(e))}${edBadge(e)}<small>${esc(e.sec)}</small></td>${ugCell(e)}` +
      `<td>${ty.map(typePill).join('')}</td><td class="ab">${esc(ab1)}${hab ? ` <small>${esc(hab)}</small>` : ''}</td>` +
      `<td class="num">${s.hp}</td><td class="num">${s.atk}</td><td class="num">${s.def}</td><td class="num">${s.spa}</td>` +
      `<td class="num">${s.spd}</td><td class="num">${s.spe}</td><td class="num bst">${s.bst}</td></tr>`;
  }).join('');
}
function renderMoves() {
  const q = $('#mq').value.trim().toLowerCase(), ty = $('#mt').value, cat = $('#mc').value, onlyEd = $('#medit').checked;
  const rows = ENT.move.filter((r) => {
    if (onlyEd && !isEdited(r) && !notesEdited(r)) return false;
    if (q && !displayName(r).toLowerCase().includes(q) && !r.sec.toLowerCase().includes(q)) return false;
    if (ty && own(r, 'Type') !== ty) return false;
    if (cat && own(r, 'Category') !== cat) return false;
    return true;
  });
  const V = { name: (r) => displayName(r).toLowerCase(), type: (r) => own(r, 'Type') || '', cat: (r) => own(r, 'Category') || '',
    power: (r) => +(own(r, 'Power') || 0), acc: (r) => +(own(r, 'Accuracy') || 0), pp: (r) => +(own(r, 'TotalPP') || 0),
    prio: (r) => +(own(r, 'Priority') || 0) };
  sortRows('move', rows, (r, k) => V[k](r));
  $('#count').textContent = `${rows.length} moves`;
  $('#list-move tbody').innerHTML = rows.map((r) => {
    const pw = +(own(r, 'Power') || 0), ac = +(own(r, 'Accuracy') || 0), pr = +(own(r, 'Priority') || 0);
    return `<tr data-sec="${esc(r.sec)}"${selCls(r)}><td class="nm">${esc(displayName(r))}${edBadge(r)}<small>${esc(r.sec)}</small></td>${ugCell(r)}` +
      `<td>${own(r, 'Type') ? typePill(own(r, 'Type')) : ''}</td><td>${catPill(own(r, 'Category'))}</td>` +
      `<td class="num">${pw > 1 ? pw : pw === 1 ? 'Var' : '—'}</td><td class="num">${ac || '—'}</td><td class="num">${esc(own(r, 'TotalPP') || '')}</td>` +
      `<td class="num">${pr ? (pr > 0 ? '+' + pr : pr) : ''}</td><td class="desc">${esc(own(r, 'Description') || '')}</td></tr>`;
  }).join('');
}
function renderAbilities() {
  const q = $('#aq').value.trim().toLowerCase(), onlyEd = $('#aedit').checked, ix = idx().ab;
  const cnt = (r) => { const a = ix[r.sec]; return a ? new Set(a.reg.concat(a.hid)).size : 0; };
  const rows = ENT.ability.filter((r) => {
    if (onlyEd && !isEdited(r) && !notesEdited(r)) return false;
    if ($('#acust').checked && !isCustom(r)) return false;
    if (q && !displayName(r).toLowerCase().includes(q) && !r.sec.toLowerCase().includes(q) &&
        !(own(r, 'Description') || '').toLowerCase().includes(q)) return false;
    return true;
  });
  sortRows('ability', rows, (r, k) => (k === 'name' ? displayName(r).toLowerCase() : cnt(r)));
  $('#count').textContent = `${rows.length} abilities`;
  $('#list-ability tbody').innerHTML = rows.map((r) =>
    `<tr data-sec="${esc(r.sec)}"${selCls(r)}><td class="nm">${esc(displayName(r))}${edBadge(r)}<small>${esc(r.sec)}</small></td>${ugCell(r)}` +
    `<td class="desc">${esc(own(r, 'Description') || '')}</td><td class="num">${cnt(r) || '—'}</td></tr>`).join('');
}
function renderItems() {
  const q = $('#iq').value.trim().toLowerCase(), pk = $('#ipocket').value, onlyEd = $('#iedit').checked;
  const showHidden = $('#ihidden').checked, HIDDEN = new Set(D.hiddenItems || []);
  const rows = ENT.item.filter((r) => {
    if (!showHidden && HIDDEN.has(r.sec)) return false;
    if (onlyEd && !isEdited(r) && !notesEdited(r)) return false;
    if (pk && own(r, 'Pocket') !== pk) return false;
    if (q) {
      const m = own(r, 'Move');
      if (!displayName(r).toLowerCase().includes(q) && !r.sec.toLowerCase().includes(q) && !(m && moveName(m).toLowerCase().includes(q))) return false;
    }
    return true;
  });
  const V = { name: (r) => displayName(r).toLowerCase(), pocket: (r) => +(own(r, 'Pocket') || 0), price: (r) => +(own(r, 'Price') || 0) };
  sortRows('item', rows, (r, k) => V[k](r));
  $('#count').textContent = `${rows.length} items`;
  $('#list-item tbody').innerHTML = rows.map((r) => {
    const m = own(r, 'Move');
    return `<tr data-sec="${esc(r.sec)}"${selCls(r)}><td>${itemIcon(r)}</td><td class="nm">${esc(displayName(r))}${edBadge(r)}` +
      `${m ? ` <span class="teach">${esc(moveName(m))}</span>` : ''}<small>${esc(r.sec)}</small></td>${ugCell(r)}` +
      `<td>${esc(POCKETS[own(r, 'Pocket')] || own(r, 'Pocket') || '')}</td><td class="num">${+(own(r, 'Price') || 0) || '—'}</td>` +
      `<td class="desc">${esc(own(r, 'Description') || '')}</td></tr>`;
  }).join('');
}
// ---- Forms tab: what Universal Gold's rare forms are and what they do (numbers from the game's Cosmic Variants settings)
function renderForms() {
  const F = D.ugForms || { cfg: {}, examples: [], partials: [] }, c = F.cfg || {};
  const n = (k, d) => (c[k] != null ? c[k] : d);
  const pct = (x) => Math.round(Math.abs(x) * 100) + '%';
  const odds = (k, d) => `1 in ${n(k, d).toLocaleString()}`;
  const charm = (k, d) => { const r = 1 + n('CHARM_EXTRA_ROLLS', 2); return `1 in ${Math.round(n(k, d) / r).toLocaleString()}`; };
  const orb = (id) => itemLink(id);
  const fimg = (f, sp) => `<img class="fic" src="forms/${f}_${sp}.png" alt="${f}" loading="lazy">`;
  const normal = (sp) => (BY.pokemon[sp] ? icon(BY.pokemon[sp], true) : '');
  $('#count').textContent = 'Universal Gold forms';
  let h = '<div class="formsp">';
  h += '<p class="lead">Any Pokémon can turn up in one of Universal Gold\'s rare rift forms. <b>Full forms</b> (Universal, Stellar, Nova, Solar) recolor the whole Pokémon ' +
    'and each has a <b>passive</b> that\'s always on, no item needed. Holding its form\'s Orb also opens that form\'s <b>dimension</b> when it comes out in battle. ' +
    'Full forms are only found in rifts. <b>Partial forms</b> only recolor some parts and are just for looks.</p>';
  const FORMS = ['Universal', 'Stellar', 'Nova', 'Solar'];
  if (F.examples.length) {
    h += '<table class="fex"><thead><tr><th></th><th>Normal</th>' + FORMS.map((f) => `<th>${f}</th>`).join('') + '</tr></thead><tbody>' +
      F.examples.map((x) => `<tr><td>${BY.pokemon[x.sp] ? link('pokemon', x.sp, displayName(BY.pokemon[x.sp])) : esc(x.sp)}</td><td>${normal(x.sp)}</td>` +
        FORMS.map((f) => `<td>${x.forms.includes(f) ? fimg(f, x.sp) : ''}</td>`).join('') + '</tr>').join('') + '</tbody></table>';
  }
  const card = (cls, name, role, look, passive, orbId, dimName, dim) => `<div class="fcard ${cls}"><div class="fhead"><h3>${name}</h3><span class="frole">${role}</span></div>` +
    `<p class="flook">${look}</p><div class="fpass">Passive (always on)</div><p>${passive}</p>` +
    `<div class="fdim">Dimension: ${dimName}</div><p>${dim}</p><div class="forb">Opened by: ${orb(orbId)}</div></div>`;
  h += '<div class="fcards">';
  h += card('universal', 'Universal', 'Steady', 'A churning galaxy alive with stars.',
    '<b>Its stats can\'t be lowered</b> by anything except its own moves (Intimidate, Sticky Web and stat-lowering moves all fail; Close Combat still lowers its own). ' +
      'It also <b>ignores opponents\' stat boosts</b> (Attack, Defense, evasion...) when it attacks or is attacked.',
    'UNIVERSALORB', 'Gravity Well',
    'Gravity pulls everything down: <b>every Pokémon is grounded</b> (Flying types and Levitate get hit by Ground moves and hazards) and <b>no move can miss</b>.');
  h += card('stellar', 'Stellar', 'Defensive', 'Brilliant crystal, as tough as it is beautiful.',
    '<b>Super-effective hits do normal damage</b> against it. Its resistances and type immunities still work.',
    'STELLARORB', 'Crystal Lock + Aurora',
    `<b>No stat stage can change</b> (setup moves, Intimidate and stat drops all fail), and <b>every Pokémon heals 1/${n('AURORA_HEAL_DIV', 16)} of its max HP</b> at the end of each turn.`);
  h += card('nova', 'Nova', 'Offensive', 'A burst of uncontained energy.',
    '<b>Its moves are never resisted:</b> not-very-effective hits do normal damage. Type immunities still stop them.',
    'NOVAORB', 'Event Horizon',
    `<b>Anything but a Nova that switches in loses 1/${n('HORIZON_TOLL_DIV', 8)} of its max HP</b>, like an entry hazard nothing avoids (Heavy-Duty Boots and Magic Guard don\'t stop it). Switching out is free, and nobody is trapped. Pokémon sent out at the start of a battle don\'t take it.`);
  h += card('solar', 'Solar', 'Tempo', 'White-hot heat rolling in waves.',
    '<b>It moves first among moves of the same priority</b>, whatever its Speed (Trick Room included). Priority moves still go before it; two Solar Pokémon go by Speed.',
    'SOLARORB', 'Scorched',
    `<b>Priority moves fail against opponents</b> (Protect and other moves a Pokémon uses on itself still work), and <b>all healing is cut to ${pct(n('SCORCHED_HEAL_MULT', 0.5))}</b>.`);
  h += '</div>';
  h += '<div class="fnote"><b>How dimensions work:</b> a full form holding its own Orb opens its dimension automatically when it comes out. Each side can open one per battle. ' +
    'A newer dimension replaces the older one (if both open on the same turn, the slower Pokémon\'s wins). It fades while its Pokémon is on the bench, comes back when it returns, ' +
    'and collapses for good when that Pokémon faints. Rift bosses never open dimensions. The Orb does nothing for partials or other Pokémon, and Mega Evolutions can\'t hold one (they hold their Mega Stone).</div>';
  h += '<div class="fcard partial"><div class="fhead"><h3>Partial forms</h3><span class="frole">Looks only</span></div>' +
    '<p class="flook">Partial Universal, Partial Stellar, Partial Nova and Partial Solar paint only some parts of the Pokémon (a mane, wings, a shell) in that form\'s colors. ' +
    'The rest keeps its normal or shiny colors. They have <b>no passive</b>, and Orbs don\'t work on them.</p>' +
    (F.partials && F.partials.length ? '<div class="fparts">' + F.partials.map((p) => `<span class="fpart"><span class="ic big"><img src="forms/${esc(p.file)}" alt=""></span>${esc(p.label)}<small>${esc(BY.pokemon[p.sp] ? displayName(BY.pokemon[p.sp]) : p.sp)}</small></span>`).join('') + '</div>' : '') +
    '<p class="flook"><b>Essences</b> turn one of your Pokémon into that partial form. They drop after rift battles and can\'t be used on a full-form Pokémon.</p>' +
    `<div class="fess">${itemLink('UNIVERSALESSENCE')} ${itemLink('STELLARESSENCE')} ${itemLink('NOVAESSENCE')} ${itemLink('SOLARESSENCE')}</div></div>`;
  h += '<h3 class="fsub">Where to find them</h3><table class="fhow"><tbody>' + [
    ['Wild Pokémon', `Full forms never appear in the wild: they're only found in rifts. Each partial form: ${odds('PARTIAL_ODDS', 1535)} (${charm('PARTIAL_ODDS', 1535)} with the Shiny Charm).`],
    ['First encounter on a route', `While a route's Nuzlocke encounter is still open, shinies and partial forms roll at ${odds('FIRST_ENCOUNTER_ODDS', 354)} instead.`],
    ['Rifts', `Crackling tears in space on some routes. Each holds a full Universal, Stellar, Nova or Solar Pokémon at the level cap minus ${n('RIFT_LEVELS_UNDER', 2)}. ` +
      'Stepping in uses up that route\'s encounter, and what\'s inside is decided the first time you enter, so it can\'t be rerolled. Every rift battle you don\'t lose drops a random Essence.'],
    ['Rift bosses', 'Huge rifts crackling with lightning that block the way. The boss inside can\'t be caught or run from. Beat it to clear the path and get an Essence. See the Splits tab for each boss.'],
    ['Trainers', `Their Pokémon can randomly be partial forms (${odds('TRAINER_FORM_ODDS', 250)} each). Full forms only appear on certain trainers, with their Orb.`],
    ['Orbs', 'Orbs are handed out at different points during the game.'],
  ].map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('') + '</tbody></table></div>';
  $('#formsview').innerHTML = h;
}
// ---- AI tab: the Battle AI guide (Google Doc, shared to anyone with the link) shown inside the dex
const AI_DOC_ID = '1tVkug1MfgR9ixXgKNcdMCjm58iq4fgzGu0h56hAYD0Q';
function renderAI() {
  $('#count').textContent = 'How the Battle AI thinks';
  if ($('#aiview').dataset.loaded) return;
  $('#aiview').dataset.loaded = '1';
  $('#aiview').innerHTML = '<div class="aibar"><span>Universal Gold Battle AI guide</span>' +
    `<a href="https://docs.google.com/document/d/${AI_DOC_ID}/edit?usp=sharing" target="_blank" rel="noopener">Open in Google Docs ↗</a></div>` +
    `<iframe class="aidoc" src="https://docs.google.com/document/d/${AI_DOC_ID}/preview" title="Battle AI guide" loading="lazy"></iframe>`;
}
const RENDER = { pokemon: renderPokemon, move: renderMoves, ability: renderAbilities, item: renderItems, split: renderSplit, forms: renderForms, ai: renderAI };
const TABLE = { pokemon: '#list', move: '#list-move', ability: '#list-ability', item: '#list-item' };
const renderList = () => RENDER[tab]();

['#q', '#t1', '#t2', '#fa', '#fm', '#fforms', '#fedit', '#mq', '#mt', '#mc', '#medit', '#aq', '#aedit', '#iq', '#ipocket', '#iedit', '#ihidden',
  '#fcust', '#acust', '#ss']
  .forEach((s) => $(s).addEventListener('input', renderList));
$$('table.dl').forEach((table) => {
  const kind = table.dataset.kind;
  $$('th[data-sort]', table).forEach((th) => th.addEventListener('click', () => {
    const k = th.dataset.sort, st = SORT[kind];
    if (st.key === k) st.dir = -st.dir; else { st.key = k; st.dir = (k === 'name' || k === 'type' || k === 'cat' || k === 'pocket') ? 1 : -1; }
    $$('th', table).forEach((h) => h.classList.toggle('sorted', h === th));
    renderList();
  }));
  $('tbody', table).addEventListener('click', (ev) => {
    const tr = ev.target.closest('tr'); if (!tr) return;
    select(BY[kind][tr.dataset.sec]);
  });
});

// ---------------- splits: your own ordered lists of trainers, encounters and items, with labels ----------------
// The layout (order, labels, item lists, trainers/areas made in the dex, and edits waiting to be pasted into PBS) lives in
// splits.js. Run "Dex Editor.cmd" and every change saves to that file; on the published site, changes stay in the browser.
// The game files win: a trainer/area in trainers.txt / encounters.txt always shows the game's version unless you've
// edited it in the dex since, and an edit is dropped once the game matches it (or the game changes underneath it).
const TR = D.trainers || [], ENC = D.encounters || [], MITEMS = D.mapItems || [], MAPS = D.maps || {}, CAPS = D.levelCaps || [];
const trSprites = new Set(D.trainerSprites || []);
const mapName = (id) => (MAPS[id] ? MAPS[id].name : `Map ${id}`);
const METHOD = { Land: 'Grass', LandDay: 'Grass (day)', LandNight: 'Grass (night)', LandMorning: 'Grass (morning)', Cave: 'Cave',
  Water: 'Surfing', OldRod: 'Old Rod', GoodRod: 'Good Rod', SuperRod: 'Super Rod', RockSmash: 'Rock Smash', HeadbuttLow: 'Headbutt',
  HeadbuttHigh: 'Headbutt (rare)', BugContest: 'Bug Contest' };
const BOSS = /^(BOSSRIFT|LEADER|RIVAL|POKEMONTRAINER|ROCKETADMIN|ROCKETEXEC|RESEARCHER|CHAMPION|ELITE)/i;
// "RATTATA_1" or RATTATA + Form = 1 -> the dex entry
function monEntry(sp, form) {
  let id = sp, f = +(form || 0);
  const m = String(sp || '').match(/^(.+)_(\d+)$/);
  if (m && !bySec[sp]) { id = m[1]; if (!form) f = +m[2]; }
  return (f && bySec[`${id},${f}`]) || bySec[id] || null;
}
const itemLink = (id, qty) => `<a class="itm" href="#item:${esc(id)}" data-go="item:${esc(id)}">${BY.item[id] ? itemIcon(BY.item[id]) : ''}${esc(D.items[id] || id)}${qty > 1 ? ` <small>×${qty}</small>` : ''}</a>`;
// hp: a trainer Pokémon's Hidden Power type (HiddenPower = ICE; none = Dark, as with perfect IVs).
const moveChip = (m, hp) => {
  const d = D.moves[m]; let ty = d ? d[1] : '', nm = d ? d[0] : m;
  if (m === 'HIDDENPOWER' && hp !== undefined) { ty = (hp || 'DARK').toUpperCase(); nm += ' (' + ty[0] + ty.slice(1).toLowerCase() + ')'; }
  return `<a class="mvchip" style="border-color:${TYPE_COLORS[ty] || '#666'}" href="#move:${esc(m)}" data-go="move:${esc(m)}">${esc(nm)}</a>`;
};
function defaultMoves(e, lv) {
  const ms = pairs(eff(e, 'Moves'), 2).filter((p) => +p[0] <= lv).map((p) => p[1]);
  return [...new Set(ms.reverse())].slice(0, 4).reverse();
}
const clone = (x) => JSON.parse(JSON.stringify(x));
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const TR_HEAD_KEYS = ['LoseText', 'Items'];
const MON_KEYS = ['Form', 'Name', 'Moves', 'Ability', 'AbilityIndex', 'Item', 'Gender', 'Nature', 'IV', 'EV', 'Happiness', 'Shiny',
  'SuperShiny', 'Shadow', 'Ball', 'RareForm', 'SecondAbility', 'HiddenPower'];
const NATURES = ['HARDY','LONELY','BRAVE','ADAMANT','NAUGHTY','BOLD','DOCILE','RELAXED','IMPISH','LAX','TIMID','HASTY','SERIOUS','JOLLY',
  'NAIVE','MODEST','MILD','QUIET','BASHFUL','RASH','CALM','GENTLE','SASSY','CAREFUL','QUIRKY'];
const TRBY = {}; TR.forEach((t) => { TRBY[t.sec] = t; });
const ENCKEY = (e) => `${e.map},${e.version}`;
const ENCBY = {}; ENC.forEach((e) => { ENCBY[ENCKEY(e)] = e; });
const SPLIT_KEYS = Array.from({ length: CAPS.length }, (_, i) => String(i + 1)).concat(['0']);
// 18 splits: 1-16 = gyms, 17 = Victory Road, 18 = Elite Four & Champion (Red)
const SPLIT_EXTRA = { 17: 'Victory Road', 18: 'Elite Four & Champion' };
const splitName = (n) => (n === '0' ? 'Not in a split yet' : SPLIT_EXTRA[+n] ? `Split ${n}: ${SPLIT_EXTRA[+n]}` : `Split ${n}`);
function modelFromFields(fields) {
  const m = { head: [], mons: [] };
  for (const [k, v] of fields || []) {
    if (k === 'Pokemon') { const [sp, lv] = v.split(',').map((x) => x.trim()); m.mons.push({ sp, lv: +lv || 1, props: [] }); }
    else if (TR_HEAD_KEYS.includes(k) || !m.mons.length) m.head.push([k, v]);
    else m.mons[m.mons.length - 1].props.push([k, v]);
  }
  return m;
}
const trGameModel = (t) => modelFromFields(t.fields);
const encGameModel = (e) => ({ methods: e.methods.map((m) => ({ method: m.method, density: m.density, rows: m.rows.map((r) => r.slice()) })) });

// ---- the layout store
const MAYBE_EDITOR = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
let EDITOR = false, L = null, saveTimer = null;
const LS_LAYOUT = 'ugdex_layout_v1';
function blankLayout() { return { version: 1, splits: {}, customTrainers: {}, customEncounters: {}, trainerEdits: {}, encounterEdits: {}, removed: { trainers: [], encounters: [] } }; }
const PUBHASH = (() => { const s = JSON.stringify(window.UGSPLITS || {}); let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return String(h); })();
let droppedLocal = false;
function loadLayout() {
  let l = null;
  if (!MAYBE_EDITOR) {
    try {
      const st = JSON.parse(localStorage.getItem(LS_LAYOUT) || 'null');
      if (st && st.basedOn === PUBHASH) l = st.layout;
      else if (st) { localStorage.removeItem(LS_LAYOUT); droppedLocal = true; }   // the published lists changed: start from them again
    } catch (e) { l = null; }
  }
  L = Object.assign(blankLayout(), l || clone(window.UGSPLITS || {}));
  L.removed = Object.assign({ trainers: [], encounters: [] }, L.removed || {});
  if (normalize()) saveLayout(true);
}
const S = (n) => (L.splits[n] = L.splits[n] || { trainers: [], encounters: [], items: [] });
function setStatus(text, cls) { const s = $('#saveStat'); if (s) { s.textContent = text; s.className = cls || ''; } }
function saveLayout(quiet) {
  if (!EDITOR) {
    try { localStorage.setItem(LS_LAYOUT, JSON.stringify({ basedOn: PUBHASH, layout: L })); } catch (e) {}
    if (!quiet) setStatus(MAYBE_EDITOR ? 'Editor not running: saved in this browser only' : 'Saved in this browser only', 'warn');
    return;
  }
  setStatus('Saving…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    fetch('__save', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(L) })
      .then((r) => r.json()).then((j) => setStatus(j.ok ? 'Saved to splits.js ✓' : 'Save failed: ' + j.error, j.ok ? 'ok' : 'warn'))
      .catch(() => setStatus('Save failed: is Dex Editor still running?', 'warn'));
  }, 350);
}
// Game wins: drop dex copies the game now has, drop edits the game already matches or changed under; place new game entries.
function normalize() {
  let changed = false;
  // edits made with the earlier side-panel editor (kept per browser) move into the layout
  for (const k of ['trainer', 'encounter']) {
    for (const key of Object.keys(EDITS[k] || {})) {
      if (k === 'trainer' && TRBY[key] && !L.trainerEdits[key]) L.trainerEdits[key] = { base: trGameModel(TRBY[key]), model: EDITS[k][key] };
      if (k === 'encounter' && ENCBY[key] && !L.encounterEdits[key]) L.encounterEdits[key] = { base: encGameModel(ENCBY[key]), model: EDITS[k][key] };
      delete EDITS[k][key]; changed = true;
    }
    if (EDITS[k]) saveEdits(k);
  }
  for (const sec of Object.keys(L.customTrainers)) if (TRBY[sec]) { delete L.customTrainers[sec]; changed = true; }
  for (const key of Object.keys(L.customEncounters)) if (ENCBY[key]) { delete L.customEncounters[key]; changed = true; }
  for (const [sec, ed] of Object.entries(L.trainerEdits)) {
    const g = TRBY[sec] && trGameModel(TRBY[sec]);
    if (!g || same(ed.model, g) || !same(ed.base, g)) { delete L.trainerEdits[sec]; changed = true; }
  }
  for (const [key, ed] of Object.entries(L.encounterEdits)) {
    const g = ENCBY[key] && encGameModel(ENCBY[key]);
    if (!g || same(ed.model, g) || !same(ed.base, g)) { delete L.encounterEdits[key]; changed = true; }
  }
  const usedT = new Set(), usedE = new Set();
  for (const sp of Object.values(L.splits)) {
    (sp.trainers || []).forEach((r) => r.t === 'trainer' && usedT.add(r.sec));
    (sp.encounters || []).forEach((r) => r.t === 'enc' && usedE.add(r.key));
  }
  for (const t of TR) {
    if (usedT.has(t.sec) || L.removed.trainers.includes(t.sec)) continue;
    // a rematch (Bill 4...) goes right after the earlier version if that's in the layout; anything else at the end of its split
    const rows = S(String(t.split)).trainers;
    let at = -1;
    for (let v = (t.version || 0) - 1; v >= 0 && at < 0; v--) {
      const prev = `${t.type},${t.name}${v ? ',' + v : ''}`;
      at = rows.findIndex((r) => r.t === 'trainer' && r.sec === prev);
    }
    if (at >= 0) rows.splice(at + 1, 0, { t: 'trainer', sec: t.sec }); else rows.push({ t: 'trainer', sec: t.sec });
    usedT.add(t.sec); changed = true;
  }
  for (const e of ENC) if (!usedE.has(ENCKEY(e)) && !L.removed.encounters.includes(ENCKEY(e))) { S(String(e.split)).encounters.push({ t: 'enc', key: ENCKEY(e) }); changed = true; }
  return changed;
}
// ---- effective trainers / areas
function trInfo(sec) {
  const g = TRBY[sec], c = L.customTrainers[sec];
  const [type, name, ver] = sec.split(',').map((x) => x.trim());
  const i = g ? { type: g.type, name: g.name, version: g.version, typeName: g.typeName, file: g.file, maps: g.maps, battle: g.battle }
    : { type, name, version: +(ver || 0), typeName: (D.trainerTypes || {})[type] || type, file: 'trainers.txt', maps: [] };
  i.sec = sec;
  if (g) { const ed = L.trainerEdits[sec]; i.model = ed ? ed.model : trGameModel(g); i.state = ed ? 'edited' : 'game'; }
  else if (c) { i.model = c.model; i.state = 'custom'; }
  else { i.model = { head: [], mons: [] }; i.state = 'missing'; }
  return i;
}
function encInfo(key) {
  const g = ENCBY[key], c = L.customEncounters[key];
  const [kmap, ver] = /^\d/.test(key) ? key.split(',').map(Number) : [null, 0];
  const map = c && c.map != null ? c.map : kmap;
  const i = g ? { map: g.map, version: g.version, name: g.name, comment: g.comment, file: g.file } : c ? { map, version: ver || 0, name: c.name, comment: c.name, file: 'encounters.txt' } : { map, version: ver || 0, name: map ? mapName(map) : key, comment: '', file: 'encounters.txt' };
  i.key = key;
  if (g) { const ed = L.encounterEdits[key]; i.model = ed ? ed.model : encGameModel(g); i.state = ed ? 'edited' : 'game'; }
  else if (c) { i.model = c.model; i.state = 'custom'; }
  else { i.model = { methods: [] }; i.state = 'missing'; }
  return i;
}
function setTrainerModel(sec, model) {
  if (TRBY[sec]) { const g = trGameModel(TRBY[sec]); if (same(model, g)) delete L.trainerEdits[sec]; else L.trainerEdits[sec] = { base: g, model }; }
  else L.customTrainers[sec] = { model };
  saveLayout(); idxCache = null;
}
function setEncModel(key, model, name) {
  if (ENCBY[key]) { const g = encGameModel(ENCBY[key]); if (same(model, g)) delete L.encounterEdits[key]; else L.encounterEdits[key] = { base: g, model }; }
  else L.customEncounters[key] = Object.assign(L.customEncounters[key] || {}, { model, name: name || (L.customEncounters[key] || {}).name || key });
  saveLayout(); idxCache = null;
}
const allTrainerSecs = () => Object.values(L.splits).flatMap((sp) => (sp.trainers || []).filter((r) => r.t === 'trainer').map((r) => r.sec));
const allEncKeys = () => Object.values(L.splits).flatMap((sp) => (sp.encounters || []).filter((r) => r.t === 'enc').map((r) => r.key));
const propsDict = (props) => Object.fromEntries(props);
function trPbs(i) {
  const m = i.model;
  return `[${i.sec}]\n` + m.head.map(([k, v]) => `${k} = ${v}`).join('\n') + (m.head.length ? '\n' : '') +
    m.mons.map((x) => `Pokemon = ${x.sp},${x.lv}\n` + x.props.map(([k, v]) => `    ${k} = ${v}`).join('\n') + (x.props.length ? '\n' : '')).join('');
}
const encId = (i) => (i.map ? String(i.map).padStart(3, '0') : '???') + (i.version ? ',' + i.version : '');
function encPbs(i) {
  const id = encId(i);
  return `[${id}]${i.comment || i.name ? ' # ' + (i.comment || i.name) : ''}\n` + i.model.methods.map((m) => `${m.method}${m.density ? ',' + m.density : ''}\n` +
    m.rows.map((r) => `    ${r[0]},${r[1]},${r[2]}${r[3] !== r[2] ? ',' + r[3] : ''}`).join('\n') + (m.rows.length ? '\n' : '')).join('');
}
// PBS text -> sections [{sec, fields}]
function parsePbs(text) {
  const out = []; let cur = null;
  for (const raw of String(text).replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/\s+$/, '');
    const h = line.match(/^\s*\[(.+)\]\s*(?:#.*)?$/);
    if (h) { cur = { sec: h[1].split(',').map((x) => x.trim()).join(','), fields: [] }; out.push(cur); continue; }
    if (!cur || /^\s*#/.test(line) || !line.trim()) continue;
    const kv = line.match(/^\s*([^=]+?)\s*=\s*(.*)$/);
    if (kv) cur.fields.push([kv[1], kv[2]]);
  }
  return out;
}

// ---- split picker, view tabs, edit-layout toggle
let splitView = 'trainers', editLayout = false;
function leaderOf(n) {
  const r = (S(n).trainers || []).find((x) => x.t === 'trainer' && /^LEADER/i.test(x.sec.split(',')[0]));
  return r ? r.sec.split(',')[1] : '';
}
function fillSplitSelect() {
  const cur = $('#ss').value;
  $('#ss').innerHTML = SPLIT_KEYS.map((n) => `<option value="${n}">${esc(splitName(n))}${CAPS[n - 1] ? ` · cap ${CAPS[n - 1]}` : ''}${leaderOf(n) ? ' · ' + esc(leaderOf(n)) : ''}</option>`).join('');
  if (cur) $('#ss').value = cur;
}
$$('.subtabs button').forEach((b) => b.addEventListener('click', () => {
  splitView = b.dataset.view; $$('.subtabs button').forEach((x) => x.classList.toggle('on', x === b)); renderSplit();
}));
$('#editLayout').addEventListener('click', () => {
  editLayout = !editLayout;
  $('#editLayout').classList.toggle('edit', editLayout);
  $('#editLayout').textContent = editLayout ? 'Done editing' : 'Edit layout';
  renderSplit();
});

// ---- cards
// Double battles / back-to-back battles (found from the map events by build_dex.js)
function trShort(sec) { const t = TRBY[sec]; return t ? `${t.typeName} ${t.name}` : sec.split(',').slice(0, 2).join(' '); }
function battleTag(i) {
  const b = i.battle; if (!b) return '';
  if (b.kind === 'rift') return '<span class="badge rift" title="A boss rift on the map: can\'t be caught or run from. Beat it to clear the way.">RIFT BOSS</span>';
  const others = b.members.filter((s) => s !== i.sec).map(trShort);
  if (b.kind === 'double') return `<span class="badge dbl" title="Double battle${others.length ? ' with ' + esc(others.join(' & ')) : ''}">DOUBLE</span>`;
  const n = b.members.indexOf(i.sec) + 1;
  return `<span class="badge b2b" title="Back-to-back battles: ${esc(b.members.map(trShort).join(' → '))}. No healing in between.">BACK-TO-BACK ${n}/${b.members.length}</span>`;
}
function groupHead(b) {
  const names = b.members.map(trShort);
  return b.kind === 'double'
    ? `<div class="ghead"><span class="badge dbl">DOUBLE BATTLE</span> ${esc(names.join(' & '))}</div>`
    : `<div class="ghead"><span class="badge b2b">BACK-TO-BACK</span> ${esc(names.join(' → '))} <small>fought one after another, with no healing in between.</small></div>`;
}
// Universal Gold: a Pokemon holding its own Mega Stone (or knowing the Mega Move) Mega Evolves in battle,
// so its Mega form is shown after the team as an extra (7th) member. Display only: it isn't part of the
// trainer's PBS. Its ability is the Mega form's ability in the same slot (regular 1/2 or hidden).
function megaRowOf(x) {
  const p = propsDict(x.props), e = monEntry(x.sp, p.Form);
  if (!e || !p.Item) return null;
  const mvs = p.Moves ? list(p.Moves) : [];
  for (const f of entries) {
    if (f.id !== e.id || !f.form) continue;
    if (+(own(f, 'UnmegaForm') || 0) !== +(e.form || 0)) continue;
    const ms = own(f, 'MegaStone'), mm = own(f, 'MegaMove');
    if (!((ms && ms === p.Item) || (mm && mvs.includes(mm)))) continue;
    // Same ability slot on the Mega: 1st/2nd regular ability -> the Mega's 1st/2nd, Hidden -> Hidden
    const normal = list(eff(e, 'Abilities')), hidden = list(eff(e, 'HiddenAbilities'));
    let slot = +(p.AbilityIndex || 0);
    if (p.Ability && normal.includes(p.Ability)) slot = normal.indexOf(p.Ability);
    else if (p.Ability && hidden.includes(p.Ability)) slot = 2 + hidden.indexOf(p.Ability);
    const mNormal = list(eff(f, 'Abilities')), mHidden = list(eff(f, 'HiddenAbilities'));
    const megaAb = slot >= 2 ? (mHidden[slot - 2] || mHidden[0] || mNormal[0]) : (mNormal[slot] || mNormal[0]);
    const props = x.props.filter(([k]) => k !== 'Form' && (k !== 'Ability' || !megaAb));
    props.push(['Form', String(f.form)]);
    if (megaAb) props.push(['Ability', megaAb]);
    return { sp: e.id, lv: x.lv, props, mega: true };
  }
  return null;
}
function trainerCard(i) {
  const boss = BOSS.test(i.type), m = i.model, head = propsDict(m.head);
  const stateTag = i.state === 'edited' ? '<span class="badge" title="Edited in the dex: Copy as PBS and paste it into trainers.txt">EDITED</span>'
    : i.state === 'custom' ? '<span class="badge new" title="Made in the dex: Copy as PBS and paste it into trainers.txt">NEW</span>'
    : i.state === 'missing' ? '<span class="badge warn">NOT FOUND</span>' : '';
  let h = `<div class="tcard${boss ? ' boss' : ''}"><div class="tleft">` +
    (trSprites.has(i.type) ? `<span class="tspr"><img loading="lazy" src="trainers/${encodeURIComponent(i.type)}.png" alt=""></span>` : '<span class="tspr"></span>') +
    `<div class="tinfo"><b>${esc(i.typeName)} ${esc(i.name)}</b>${i.version ? ` <small>(v${i.version})</small>` : ''} ${stateTag}${battleTag(i)}` +
    `<div class="tloc">${i.state === 'custom' ? 'Made in the dex, not in trainers.txt yet' : i.state === 'missing' ? 'Not in trainers.txt any more' : i.maps.length ? i.maps.map((mm) => esc(mapName(mm))).join(', ') : 'Location not found on a map'}</div>` +
    (head.Items ? `<div class="tloc">Items: ${list(head.Items).map((x) => esc(D.items[x] || x)).join(', ')}</div>` : '') +
    (i.type === 'BOSSRIFT' ? ''
      : `<div class="tbtns"><button class="btn sm" data-edit="trainer:${esc(i.sec)}">Edit</button><button class="btn sm" data-pbs="trainer:${esc(i.sec)}">PBS</button></div>`) +
    '</div></div><div class="team">';
  for (const x of m.mons.concat(m.mons.map(megaRowOf).filter(Boolean))) {
    const p = propsDict(x.props), e = monEntry(x.sp, p.Form);
    const ab = p.Ability || (e ? list(eff(e, 'Abilities'))[+(p.AbilityIndex || 0)] || list(eff(e, 'Abilities'))[0] : '');
    const mvs = p.Moves ? list(p.Moves) : (e ? defaultMoves(e, x.lv) : []);
    const ty = e ? list(eff(e, 'Types')) : [];
    const rare = (p.RareForm ? `<span class="rare">${esc(p.RareForm)}</span>` : '') + (p.Cosmic ? ` <span class="badge cosmic ${esc(p.Cosmic.toLowerCase())}">${esc(p.Cosmic)}</span>` : '');
    h += `<div class="tmon">${e ? `<a href="#${esc(e.sec)}" data-go="pokemon:${esc(e.sec)}">${icon(e)}</a>` : ''}<div class="tmi">` +
      `<div class="tname"><b>${e ? link('pokemon', e.sec, displayName(e)) : esc(x.sp)}</b> <small>Lv ${x.lv}</small> ${x.mega ? '<span class="badge" title="Mega Evolves in battle">MEGA</span> ' : ''}${rare}</div>` +
      `<div>${ty.map(typePill).join('')}</div>` +
      `<div class="tsub">${ab ? link('ability', ab, abilName(ab)) : ''}${p.Nature ? ` · ${esc(p.Nature[0] + p.Nature.slice(1).toLowerCase())}` : ''}` +
      `${p.SecondAbility ? ` · + ${link('ability', p.SecondAbility, abilName(p.SecondAbility))}` : ''}</div>` +
      (p.Item ? `<div class="tsub">${itemLink(p.Item)}</div>` : '') +
      `<div class="mvs">${mvs.map((mv) => moveChip(mv, p.HiddenPower || '')).join('')}</div></div></div>`;
  }
  if (!m.mons.length) h += '<div class="none">No Pokémon yet. Press Edit to add some.</div>';
  return h + '</div></div>';
}
function encCard(i) {
  const tag = i.state === 'edited' ? '<span class="badge">EDITED</span>' : i.state === 'custom' ? '<span class="badge new">NEW</span>' : i.state === 'missing' ? '<span class="badge warn">NOT FOUND</span>' : '';
  let h = `<div class="ecard wide"><div class="ehead"><h4>${esc(i.name)}${i.version ? ` <small>(version ${i.version})</small>` : ''} ${tag}</h4>` +
    `<button class="btn sm" data-edit="encounter:${esc(i.key)}">Edit</button><button class="btn sm" data-pbs="encounter:${esc(i.key)}">PBS</button></div>`;
  for (const m of i.model.methods) {
    const tot = m.rows.reduce((a, r) => a + r[0], 0) || 1;
    const agg = [];
    for (const [ch, sp, mn, mx] of m.rows) {
      const a = agg.find((x) => x.sp === sp);
      if (a) { a.ch += ch; a.mn = Math.min(a.mn, mn); a.mx = Math.max(a.mx, mx); } else agg.push({ sp, ch, mn, mx });
    }
    h += `<div class="emeth">${esc(METHOD[m.method] || m.method)}</div><div class="chips">` + agg.map((a) => {
      const en = monEntry(a.sp);
      const lv = a.mn === a.mx ? `Lv ${a.mn}` : `Lv ${a.mn}–${a.mx}`;
      return en ? chip(en, `${Math.round(a.ch / tot * 100)}% · ${lv}`) : `<span class="chip"><span>${esc(a.sp)} <small>${lv}</small></span></span>`;
    }).join('') + '</div>';
  }
  if (!i.model.methods.length) h += '<div class="none">No encounters yet. Press Edit to add some.</div>';
  return h + '</div>';
}
function itemRowHtml(r) {
  if (!editLayout) return `<span class="irow">${itemLink(r.item, r.qty)}${r.note ? ` <span class="tag">${esc(r.note)}</span>` : ''}</span>`;
  return `<span class="irow ied"><input data-it="item" list="dl-itemn" value="${esc(D.items[r.item] || r.item)}" placeholder="Item">` +
    `<span>×</span><input data-it="qty" type="number" min="1" value="${esc(r.qty || 1)}" style="width:54px">` +
    `<input data-it="note" value="${esc(r.note || '')}" placeholder="Note (Hidden, gift, shop…)" style="width:170px"></span>`;
}
function rowTools(i, kind) {
  if (!editLayout) return '';
  return `<div class="rtools"><span class="grip" title="Drag to move">⠿</span><button data-act="up" title="Up">↑</button><button data-act="down" title="Down">↓</button>` +
    `<button data-act="label" title="Add a label above this">+ label</button>` +
    (splitView === 'items' ? '<button data-act="additem" title="Add an item below this">+ item</button>' : '') +
    `<select data-act="move" title="Move to another split"><option value="">Move to…</option>${SPLIT_KEYS.map((n) => `<option value="${n}">${esc(splitName(n))}</option>`).join('')}</select>` +
    `<button data-act="del" title="Remove from the list">✕</button></div>`;
}
function compactEncRow(r, idx) {
  const tools = (inner) => `<div class="srow ${r.t} compact" data-i="${idx}"><span class="grip" title="Drag to move">⠿</span>` +
    `<button class="x" data-act="up" title="Up">↑</button><button class="x" data-act="down" title="Down">↓</button>${inner}` +
    `<select data-act="move" title="Move to another split"><option value="">Move to…</option>${SPLIT_KEYS.map((n) => `<option value="${n}">${esc(splitName(n))}</option>`).join('')}</select>` +
    '<button class="x del" data-act="del" title="Remove">✕</button></div>';
  if (r.t === 'label') return tools(`<input class="clabel" data-label value="${esc(r.text || '')}" placeholder="Label, e.g. Johto routes">`);
  const i = encInfo(r.key);
  const tag = i.state === 'edited' ? '<span class="badge">EDITED</span>' : i.state === 'custom' ? '<span class="badge new">NEW</span>' : '';
  const n = i.model.methods.reduce((a, m) => a + m.rows.length, 0);
  return tools(`<span class="cname">${esc(i.name)} ${tag} <small>${i.model.methods.map((m) => esc(METHOD[m.method] || m.method)).join(', ') || 'no encounters'} · ${n} Pokémon</small></span>` +
    `<button class="btn sm" data-edit="encounter:${esc(r.key)}">Edit</button>`);
}
// items as text: "# Label", "Item name x3 - note"
function itemsToText(rows) {
  return rows.map((r) => (r.t === 'label' ? `# ${r.text || ''}` : `${D.items[r.item] || r.item}${r.qty > 1 ? ' x' + r.qty : ''}${r.note ? ' - ' + r.note : ''}`)).join('\n');
}
function textToItems(text) {
  const rows = [], bad = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim(); if (!line) continue;
    if (line.startsWith('#')) { rows.push({ t: 'label', text: line.replace(/^#+\s*/, '') }); continue; }
    const m = line.match(/^(.*?)(?:\s*[x×]\s*(\d+))?(?:\s+-\s+(.*))?$/i);
    const name = (m[1] || line).trim(), id = byName(D.items, name);
    const item = id && id !== '?' ? id : name;
    if (!D.items[item]) bad.push(name);
    rows.push({ t: 'item', item, qty: +(m[2] || 1), note: (m[3] || '').trim() });
  }
  return { rows, bad };
}
function rowHtml(r, idx) {
  if (editLayout && splitView === 'encounters') return compactEncRow(r, idx);
  const head = `<div class="srow ${r.t}" data-i="${idx}">${rowTools(idx, r.t)}`;
  if (r.t === 'label') return head + `<div class="slabel">${editLayout ? `<input data-label value="${esc(r.text || '')}" placeholder="Label, e.g. Route 1">` : esc(r.text || '')}</div></div>`;
  if (r.t === 'trainer') return head + trainerCard(trInfo(r.sec)) + '</div>';
  if (r.t === 'enc') return head + encCard(encInfo(r.key)) + '</div>';
  if (r.t === 'item') return head + itemRowHtml(r) + '</div>';
  return '';
}
function renderSplit() {
  fillSplitSelect();
  const n = $('#ss').value || '1', sp = S(n), rows = sp[splitView], box = $('#splitview');
  const cnt = { trainers: sp.trainers.filter((r) => r.t === 'trainer').length, encounters: sp.encounters.filter((r) => r.t === 'enc').length, items: sp.items.filter((r) => r.t === 'item').length };
  $('#count').textContent = `${splitName(n)}${CAPS[n - 1] ? ' · level cap ' + CAPS[n - 1] : ''} · ${cnt.trainers} trainers · ${cnt.encounters} encounter areas · ${cnt.items} items`;
  $$('.subtabs button').forEach((b) => { b.querySelector('small').textContent = cnt[b.dataset.view]; });
  if (decodeURIComponent(location.hash.slice(1)) !== 'split:' + n && tab === 'split') history.replaceState(null, '', '#split:' + n);
  const addBar = '<div class="sadd"><button class="btn" data-add="label">+ Label</button>' +
    (splitView === 'trainers' ? '<button class="btn" data-add="trainer">+ New trainer</button><button class="btn" data-add="import">Import PBS</button>' : '') +
    (splitView === 'encounters' ? '<button class="btn" data-add="area">+ New area</button>' : '') +
    (splitView === 'items' ? '<button class="btn" data-add="item">+ Item</button>' : '') + '<small class="hint">adds to the end of the list</small></div>';
  if (editLayout && splitView === 'items') {
    const listed = new Set(rows.filter((r) => r.t === 'item').map((r) => r.item));
    const missing = MITEMS.filter((x) => String(x.split) === n && !listed.has(x.item));
    box.innerHTML = '<div class="itext"><p class="hint">One item per line. <b># Route 29</b> starts a label, <b>x10</b> is the quantity, anything after <b> - </b> is a note (e.g. <i>TM032 - Hidden</i>). Saves when you click away.</p>' +
      `<textarea id="itemsText" spellcheck="false">${esc(itemsToText(rows))}</textarea><div class="warn" id="itemsWarn"></div>` +
      (missing.length ? '<div class="scan"><b>On this split\'s maps but not in your list:</b> ' + missing.map((x) =>
        `<button class="btn sm" data-scanline="${esc((D.items[x.item] || x.item) + (x.qty > 1 ? ' x' + x.qty : '') + (x.kind === 'hidden' ? ' - Hidden' : ''))}">+ ${esc(D.items[x.item] || x.item)}${x.qty > 1 ? ' ×' + x.qty : ''} <small>(${esc(mapName(x.map))})</small></button>`).join(' ') + '</div>' : '') + '</div>';
    const ta = $('#itemsText');
    ta.style.height = Math.max(300, ta.scrollHeight + 20) + 'px';
    const apply = () => {
      const { rows: nr, bad } = textToItems(ta.value);
      S(n).items = nr; saveLayout();
      $('#itemsWarn').textContent = bad.length ? 'Not found in items.txt (kept as typed): ' + bad.join(', ') : '';
      $$('.subtabs button').forEach((b) => { if (b.dataset.view === 'items') b.querySelector('small').textContent = nr.filter((r) => r.t === 'item').length; });
    };
    ta.addEventListener('change', apply);
    ta.addEventListener('input', () => { ta.style.height = Math.max(300, ta.scrollHeight + 4) + 'px'; });
    $$('[data-scanline]', box).forEach((b) => b.addEventListener('click', () => { ta.value = ta.value.replace(/\s*$/, '') + '\n' + b.dataset.scanline; apply(); b.remove(); }));
    return;
  }
  let h = `<div class="slist ${splitView}${editLayout ? ' editing' : ''}">` + (editLayout ? addBar : '');
  // trainers fought together (double / back-to-back) that sit next to each other get one box around them
  const grp = (r) => { if (!r || r.t !== 'trainer') return null; const b = (TRBY[r.sec] || {}).battle; return b ? b.kind + ':' + b.members.join('|') : null; };
  for (let k = 0; k < rows.length; k++) {
    const g = splitView === 'trainers' ? grp(rows[k]) : null;
    if (g && grp(rows[k + 1]) === g) {
      let e = k; while (grp(rows[e + 1]) === g) e++;
      h += `<div class="tgroup ${(TRBY[rows[k].sec].battle.kind)}">` + groupHead(TRBY[rows[k].sec].battle);
      for (let q = k; q <= e; q++) h += rowHtml(rows[q], q);
      h += '</div>'; k = e;
    } else h += rowHtml(rows[k], k);
  }
  if (!rows.length) h += `<p class="none">Nothing here yet.${editLayout ? '' : ' Press Edit layout to add things.'}</p>`;
  if (editLayout) {
    h += addBar;
    if (splitView === 'items') {
      const listed = new Set(rows.filter((r) => r.t === 'item').map((r) => r.item));
      const missing = MITEMS.filter((x) => String(x.split) === n && !listed.has(x.item));
      if (missing.length) h += '<div class="scan"><b>On this split\'s maps but not in your list:</b> ' + missing.map((x) =>
        `<button class="btn sm" data-scan="${esc(x.item)}|${x.qty}|${x.kind === 'hidden' ? 'Hidden' : ''}">+ ${esc(D.items[x.item] || x.item)}${x.qty > 1 ? ' ×' + x.qty : ''} <small>(${esc(mapName(x.map))})</small></button>`).join(' ') + '</div>';
    }
  }
  box.innerHTML = h + '</div>';
  $('#editLayout').classList.toggle('hidden', false);
}

// ---- list editing (clicks, inputs, drag and drop)
const curRows = () => S($('#ss').value || '1')[splitView];
function shiftRow(from, to) {
  const rows = curRows();
  if (to < 0 || to >= rows.length || from === to) return;
  const [r] = rows.splice(from, 1); rows.splice(to, 0, r);
  saveLayout(); renderSplit();
}
function removeRow(idx) {
  const rows = curRows(), r = rows[idx];
  if (r.t === 'trainer') {
    const i = trInfo(r.sec);
    if (!confirm(i.state === 'custom' ? `Delete ${i.typeName} ${i.name}? It was made in the dex and isn't in trainers.txt.` :
      `Remove ${i.typeName} ${i.name} from the dex lists? (trainers.txt isn't changed; it won't be re-added.)`)) return;
    if (i.state === 'custom') delete L.customTrainers[r.sec]; else if (!L.removed.trainers.includes(r.sec)) L.removed.trainers.push(r.sec);
  } else if (r.t === 'enc') {
    const i = encInfo(r.key);
    if (!confirm(`Remove ${i.name} from the dex lists?${i.state === 'custom' ? '' : ' (encounters.txt isn\'t changed; it won\'t be re-added.)'}`)) return;
    if (i.state === 'custom') delete L.customEncounters[r.key]; else if (!L.removed.encounters.includes(r.key)) L.removed.encounters.push(r.key);
  }
  rows.splice(idx, 1);
  saveLayout(); renderSplit();
}
function addRow(kind) {
  const rows = curRows();
  if (kind === 'label') rows.push({ t: 'label', text: '' });
  if (kind === 'item') rows.push({ t: 'item', item: '', qty: 1, note: '' });
  if (kind === 'trainer') {
    const type = (prompt('Trainer type ID (as in trainer_types.txt), e.g. YOUNGSTER or LEADER_Whitney:') || '').trim().toUpperCase().replace(/^LEADER_(\w)/i, (a, c) => 'LEADER_' + c);
    if (!type) return;
    const name = (prompt('Trainer name:') || '').trim(); if (!name) return;
    let ver = 0; while (TRBY[`${type},${name}${ver ? ',' + ver : ''}`] || L.customTrainers[`${type},${name}${ver ? ',' + ver : ''}`]) ver++;
    const sec = `${type},${name}${ver ? ',' + ver : ''}`;
    L.customTrainers[sec] = { model: { head: [['LoseText', '...']], mons: [] } };
    rows.push({ t: 'trainer', sec });
    saveLayout(); renderSplit(); openSplitEditor('trainer', sec); return;
  }
  if (kind === 'area') {
    const name = (prompt('Area name (e.g. Route 35):') || '').trim(); if (!name) return;
    const key = 'new-' + Date.now();
    L.customEncounters[key] = { name, map: null, model: { methods: [{ method: 'Land', density: 21, rows: [] }] } };
    rows.push({ t: 'enc', key });
    saveLayout(); renderSplit(); openSplitEditor('encounter', key); return;
  }
  if (kind === 'import') { openImport(); return; }
  saveLayout(); renderSplit();
  const last = $$('#splitview .srow').pop(); if (last) { const inp = last.querySelector('input'); if (inp) inp.focus(); last.scrollIntoView({ block: 'center' }); }
}
function openImport() {
  openModal('Import trainers from PBS', 'Paste one or more trainer sections from trainers.txt (each starting with its [TYPE,Name] line). New ones are added to this split; ones already in the game become edits.', ' ');
  const t = $('#mtext'); t.readOnly = false; t.value = ''; t.focus();
  $('#mcopy').classList.add('hidden'); $('#maction').classList.remove('hidden'); $('#maction').textContent = 'Import';
  $('#maction').onclick = () => {
    const secs = parsePbs(t.value).filter((s) => s.fields.some(([k]) => k === 'Pokemon') || s.fields.some(([k]) => k === 'LoseText'));
    if (!secs.length) { $('#mcopied').textContent = 'No trainer sections found.'; return; }
    const rows = curRows(), placed = new Set(allTrainerSecs());
    for (const s of secs) {
      setTrainerModel(s.sec, modelFromFields(s.fields));
      L.removed.trainers = L.removed.trainers.filter((x) => x !== s.sec);
      if (!placed.has(s.sec)) rows.push({ t: 'trainer', sec: s.sec });
    }
    saveLayout(); closeModal(); renderSplit();
    setStatus(`Imported ${secs.length} trainer${secs.length > 1 ? 's' : ''}`, 'ok');
  };
}
$('#splitview').addEventListener('click', (ev) => {
  const ed = ev.target.closest('[data-edit]');
  if (ed) { const i = ed.dataset.edit.indexOf(':'); openSplitEditor(ed.dataset.edit.slice(0, i), ed.dataset.edit.slice(i + 1)); return; }
  const pb = ev.target.closest('[data-pbs]');
  if (pb) {
    const [kind, ...rest] = pb.dataset.pbs.split(':'), key = rest.join(':');
    if (kind === 'trainer') { const i = trInfo(key); openModal(`[${i.sec}] as PBS`, `Paste this into PBS/${i.file}${i.state === 'custom' ? ' as a new section' : `, replacing the [${i.sec}] section`}, then recompile.`, trPbs(i)); }
    else { const i = encInfo(key); openModal(`${i.name} encounters as PBS`, `Paste this into PBS/${i.file}${i.state === 'custom' ? ' as a new section' : ', replacing this map\'s section'}, then recompile.${i.map ? '' : ' Replace ??? with the map\'s number first (or set Map ID in Edit).'}`, encPbs(i)); }
    return;
  }
  const add = ev.target.closest('[data-add]'); if (add) { addRow(add.dataset.add); return; }
  const scan = ev.target.closest('[data-scan]');
  if (scan) { const [item, qty, note] = scan.dataset.scan.split('|'); curRows().push({ t: 'item', item, qty: +qty || 1, note }); saveLayout(); renderSplit(); return; }
  const act = ev.target.closest('button[data-act]');
  if (act) {
    const idx = +act.closest('.srow').dataset.i;
    if (act.dataset.act === 'up') shiftRow(idx, idx - 1);
    if (act.dataset.act === 'down') shiftRow(idx, idx + 1);
    if (act.dataset.act === 'del') removeRow(idx);
    if (act.dataset.act === 'additem') {
      curRows().splice(idx + 1, 0, { t: 'item', item: '', qty: 1, note: '' }); saveLayout(); renderSplit();
      const r = $(`#splitview .srow[data-i="${idx + 1}"] input`); if (r) r.focus();
    }
    if (act.dataset.act === 'label') { curRows().splice(idx, 0, { t: 'label', text: '' }); saveLayout(); renderSplit(); const r = $(`#splitview .srow[data-i="${idx}"] input`); if (r) r.focus(); }
    return;
  }
  const a = ev.target.closest('[data-go]'); if (!a) return;
  ev.preventDefault(); go(a.dataset.go);
});
$('#splitview').addEventListener('change', (ev) => {
  const row = ev.target.closest('.srow'); if (!row) return;
  const idx = +row.dataset.i, r = curRows()[idx];
  if (ev.target.matches('[data-label]')) { r.text = ev.target.value.trim(); saveLayout(); return; }
  if (ev.target.matches('[data-it]')) {
    const k = ev.target.dataset.it, v = ev.target.value.trim();
    if (k === 'item') { const id = byName(D.items, v); r.item = id && id !== '?' ? id : v.toUpperCase().replace(/\s+/g, ''); ev.target.classList.toggle('bad', !D.items[r.item]); }
    if (k === 'qty') r.qty = Math.max(1, Math.round(+v) || 1);
    if (k === 'note') r.note = v;
    saveLayout(); return;
  }
  if (ev.target.matches('select[data-act="move"]') && ev.target.value) {
    const to = ev.target.value, [moved] = curRows().splice(idx, 1);
    S(to)[splitView].push(moved);
    saveLayout(); renderSplit(); setStatus(`Moved to the end of ${splitName(to)}`, 'ok');
  }
});
// drag and drop (by the ⠿ handle)
let dragIdx = null;
$('#splitview').addEventListener('mousedown', (ev) => { const g = ev.target.closest('.grip'); if (g) g.closest('.srow').draggable = true; });
$('#splitview').addEventListener('dragstart', (ev) => { const r = ev.target.closest('.srow'); if (!r) return; dragIdx = +r.dataset.i; r.classList.add('dragging'); ev.dataTransfer.effectAllowed = 'move'; });
$('#splitview').addEventListener('dragover', (ev) => {
  const r = ev.target.closest('.srow'); if (dragIdx === null || !r) return;
  ev.preventDefault();
  $$('#splitview .srow').forEach((x) => x.classList.remove('dropbefore', 'dropafter'));
  const rect = r.getBoundingClientRect();
  r.classList.add(ev.clientY < rect.top + rect.height / 2 ? 'dropbefore' : 'dropafter');
});
$('#splitview').addEventListener('drop', (ev) => {
  const r = ev.target.closest('.srow'); if (dragIdx === null || !r) return;
  ev.preventDefault();
  let to = +r.dataset.i + (r.classList.contains('dropafter') ? 1 : 0);
  if (to > dragIdx) to--;
  const from = dragIdx; dragIdx = null;
  shiftRow(from, to);
});
$('#splitview').addEventListener('dragend', () => {
  dragIdx = null;
  $$('#splitview .srow').forEach((x) => { x.classList.remove('dragging', 'dropbefore', 'dropafter'); x.draggable = false; });
});

// ---- side-panel editors for one trainer / one area
const nameOrId = (dict, id) => (dict[id] ? (Array.isArray(dict[id]) ? dict[id][0] : dict[id]) : id);
function setProp(props, k, v) {
  const i = props.findIndex((x) => x[0] === k);
  if (!v) { if (i >= 0) props.splice(i, 1); return; }
  if (i >= 0) { props[i][1] = v; return; }
  const rank = MON_KEYS.indexOf(k);
  let at = props.findIndex((x) => MON_KEYS.indexOf(x[0]) > rank);
  if (at < 0) at = props.length;
  props.splice(at, 0, [k, v]);
}
function trainerEditor(i) {
  const m = i.model, head = propsDict(m.head);
  const inp = (attrs, val) => `<input ${attrs} value="${esc(val == null ? '' : val)}">`;
  let h = `<div class="dhead"><div><h2>${esc(i.typeName)} ${esc(i.name)}${i.state === 'edited' ? '<span class="badge">EDITED</span>' : i.state === 'custom' ? '<span class="badge new">NEW</span>' : ''}</h2>` +
    `<div class="id">[${esc(i.sec)}] · ${i.state === 'custom' ? 'made in the dex' : 'in ' + esc(i.file)}</div></div></div>` +
    `<div class="actions"><button class="btn primary" id="sPbs">Copy as PBS</button>${i.state === 'edited' ? '<button class="btn" id="sReset">Undo my edits</button>' : ''}` +
    '<button class="btn" id="sClose">Close</button></div><div class="ed">';
  if (i.state === 'custom') {
    h += `<div class="row"><label>Trainer type</label>${inp('data-sec="type" style="width:170px"', i.type)}<span>Name</span>${inp('data-sec="name" style="width:120px"', i.name)}` +
      `<span>Version</span>${inp('data-sec="ver" type="number" min="0" style="width:50px"', i.version)}</div>`;
  }
  h += `<div class="row"><label>Lose text</label>${inp('data-h="LoseText" style="flex:1"', head.LoseText)}</div>` +
    `<div class="row"><label>Trainer items</label>${inp('data-h="Items" style="flex:1" placeholder="Item IDs, comma separated"', head.Items)}</div>`;
  m.mons.forEach((x, n) => {
    const p = propsDict(x.props), mv = list(p.Moves);
    while (mv.length < 4) mv.push('');
    const known = new Set(['Form', 'Moves', 'Ability', 'Item', 'Nature', 'RareForm', 'SecondAbility']);
    const other = x.props.filter(([k]) => !known.has(k)).map(([k, v]) => `${k} = ${v}`).join('\n');
    h += `<div class="medit" data-i="${n}"><div class="row"><b style="min-width:20px">${n + 1}.</b>` +
      `${inp('data-f="sp" list="dl-spec" placeholder="Species ID" style="width:140px"', x.sp)}` +
      `<span>Lv</span>${inp('data-f="lv" type="number" min="1" max="100" style="width:60px"', x.lv)}` +
      `<span>Form</span>${inp('data-p="Form" type="number" min="0" style="width:50px"', p.Form)}` +
      `<span class="mbtns"><button class="x" data-up="${n}" title="Move up">↑</button><button class="x" data-down="${n}" title="Move down">↓</button>` +
      `<button class="x" data-del="${n}" title="Remove">✕</button></span></div>` +
      `<div class="row"><label>Ability</label>${inp('data-p="Ability" list="dl-abil"', p.Ability ? nameOrId(D.abilities, p.Ability) : '')}` +
      `<label style="min-width:0">Item</label>${inp('data-p="Item" list="dl-item"', p.Item)}</div>` +
      `<div class="row"><label>Nature</label><select data-p="Nature"><option value="">(none)</option>${NATURES.map((nn) => `<option${nn === p.Nature ? ' selected' : ''}>${nn}</option>`).join('')}</select>` +
      `<label style="min-width:0">Rare form</label>${inp('data-p="RareForm" list="dl-rare" style="width:110px"', p.RareForm)}</div>` +
      `<div class="row"><label>Moves</label><div class="mvgrid">${mv.slice(0, 4).map((v, j) => inp(`data-mv="${j}" list="dl-move" class="mvn"`, v ? nameOrId(D.moves, v) : '')).join('')}</div></div>` +
      `<div class="row"><label>2nd ability</label>${inp('data-p="SecondAbility" list="dl-abil"', p.SecondAbility ? nameOrId(D.abilities, p.SecondAbility) : '')}</div>` +
      `<div class="row"><label>Other lines</label><textarea data-other rows="2" placeholder="Key = Value, one per line (Gender, IV, EV, Shiny…)">${esc(other)}</textarea></div></div>`;
  });
  return h + '<div class="row"><button class="btn" id="sAdd">+ Add Pokémon</button></div>' +
    '<p class="hint">Moves left empty use the level-up moves, as in the game. Names or IDs both work for abilities and moves.</p></div>';
}
function wireTrainerEditor(i) {
  const root = $('#detail');
  const read = () => {
    const m = clone(trInfo(splitEdit.key).model);
    for (const k of TR_HEAD_KEYS) {
      const v = root.querySelector(`[data-h="${k}"]`).value.trim();
      const at = m.head.findIndex((x) => x[0] === k);
      if (!v) { if (at >= 0) m.head.splice(at, 1); } else if (at >= 0) m.head[at][1] = v; else m.head.push([k, v]);
    }
    $$('.medit', root).forEach((box) => {
      const x = m.mons[+box.dataset.i];
      x.sp = box.querySelector('[data-f="sp"]').value.trim().toUpperCase() || x.sp;
      x.lv = Math.max(1, Math.min(100, Math.round(+box.querySelector('[data-f="lv"]').value) || 1));
      const val = (k) => (box.querySelector(`[data-p="${k}"]`).value || '').trim();
      setProp(x.props, 'Form', val('Form') && val('Form') !== '0' ? val('Form') : '');
      setProp(x.props, 'Ability', val('Ability') ? abilId(val('Ability')) : '');
      setProp(x.props, 'SecondAbility', val('SecondAbility') ? abilId(val('SecondAbility')) : '');
      setProp(x.props, 'Item', val('Item').toUpperCase());
      setProp(x.props, 'Nature', val('Nature'));
      setProp(x.props, 'RareForm', val('RareForm').toUpperCase());
      setProp(x.props, 'Moves', $$('[data-mv]', box).map((el) => el.value.trim()).filter(Boolean).map(moveId).join(','));
      const known = new Set(['Form', 'Moves', 'Ability', 'Item', 'Nature', 'RareForm', 'SecondAbility']);
      const other = box.querySelector('[data-other]').value.split('\n').map((l) => l.match(/^\s*([^=]+?)\s*=\s*(.*)$/)).filter(Boolean).map((r) => [r[1], r[2].trim()]);
      for (const [k] of x.props.filter(([kk]) => !known.has(kk))) if (!other.some((o) => o[0] === k)) setProp(x.props, k, '');
      for (const [k, v] of other) if (!known.has(k)) setProp(x.props, k, v);
    });
    return m;
  };
  const commit = (m, redraw) => { setTrainerModel(splitEdit.key, m); renderSplit(); if (redraw) showSplitEditor(); else refreshHead(); };
  const refreshHead = () => {
    const ni = trInfo(splitEdit.key);
    root.querySelector('h2').innerHTML = `${esc(ni.typeName)} ${esc(ni.name)}${ni.state === 'edited' ? '<span class="badge">EDITED</span>' : ni.state === 'custom' ? '<span class="badge new">NEW</span>' : ''}`;
    if (ni.state === 'edited' && !$('#sReset')) $('#sPbs').insertAdjacentHTML('afterend', '<button class="btn" id="sReset">Undo my edits</button>');
    if (ni.state !== 'edited' && $('#sReset')) $('#sReset').remove();
    wireSplitActions();
  };
  root.querySelectorAll('.ed input:not([data-sec]), .ed select, .ed textarea').forEach((el) => el.addEventListener('change', () => commit(read(), false)));
  root.querySelectorAll('[data-sec]').forEach((el) => el.addEventListener('change', () => {
    const type = root.querySelector('[data-sec="type"]').value.trim().toUpperCase().replace(/^LEADER_(\w)/i, (a, c) => 'LEADER_' + c);
    const name = root.querySelector('[data-sec="name"]').value.trim();
    const ver = Math.max(0, Math.round(+root.querySelector('[data-sec="ver"]').value) || 0);
    const old = splitEdit.key, nsec = `${type},${name}${ver ? ',' + ver : ''}`;
    if (!type || !name || nsec === old) return;
    if (TRBY[nsec] || L.customTrainers[nsec]) { alert(`[${nsec}] already exists.`); showSplitEditor(); return; }
    L.customTrainers[nsec] = L.customTrainers[old]; delete L.customTrainers[old];
    for (const sp of Object.values(L.splits)) (sp.trainers || []).forEach((r) => { if (r.t === 'trainer' && r.sec === old) r.sec = nsec; });
    splitEdit.key = nsec; saveLayout(); renderSplit(); showSplitEditor();
  }));
  root.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { const m = read(); m.mons.splice(+b.dataset.del, 1); commit(m, true); }));
  root.querySelectorAll('[data-up]').forEach((b) => b.addEventListener('click', () => { const m = read(), n = +b.dataset.up; if (n > 0) [m.mons[n - 1], m.mons[n]] = [m.mons[n], m.mons[n - 1]]; commit(m, true); }));
  root.querySelectorAll('[data-down]').forEach((b) => b.addEventListener('click', () => { const m = read(), n = +b.dataset.down; if (n < m.mons.length - 1) [m.mons[n + 1], m.mons[n]] = [m.mons[n], m.mons[n + 1]]; commit(m, true); }));
  $('#sAdd').onclick = () => { const m = read(); const lv = m.mons.length ? m.mons[m.mons.length - 1].lv : (CAPS[+($('#ss').value) - 1] || 5); m.mons.push({ sp: 'PIKACHU', lv, props: [] }); commit(m, true); };
}
function encounterEditor(i) {
  const m = i.model;
  let h = `<div class="dhead"><div><h2>${esc(i.name)} encounters${i.state === 'edited' ? '<span class="badge">EDITED</span>' : i.state === 'custom' ? '<span class="badge new">NEW</span>' : ''}</h2>` +
    `<div class="id">[${encId(i)}] · ${i.state === 'custom' ? 'made in the dex' : 'in ' + esc(i.file)}</div></div></div>` +
    `<div class="actions"><button class="btn primary" id="sPbs">Copy as PBS</button>${i.state === 'edited' ? '<button class="btn" id="sReset">Undo my edits</button>' : ''}` +
    '<button class="btn" id="sClose">Close</button></div><div class="ed">';
  if (i.state === 'custom') h += `<div class="row"><label>Area name</label><input data-aname value="${esc(i.name)}" style="flex:1"></div>` +
    `<div class="row"><label>Map ID</label><input data-amap type="number" min="1" value="${esc(i.map || '')}" style="width:90px" placeholder="optional">` +
    '<small class="hint">the [###] in encounters.txt; only needed for the PBS</small></div>';
  m.methods.forEach((me, n) => {
    const tot = me.rows.reduce((a, r) => a + (+r[0] || 0), 0);
    h += `<div class="medit" data-m="${n}"><div class="row"><label>Method</label><input data-mf="method" list="dl-encm" value="${esc(me.method)}" style="width:130px">` +
      `<span>Density</span><input data-mf="density" type="number" min="0" value="${esc(me.density || '')}" style="width:60px">` +
      `<small class="hint">chances add up to ${tot}</small><span class="mbtns"><button class="x" data-mdel="${n}" title="Remove method">✕</button></span></div>` +
      '<div class="row erow hint"><span style="width:56px">Chance</span><span style="width:150px">Species</span><span>Min</span><span>Max</span></div>' +
      me.rows.map((r, j) => `<div class="row erow" data-r="${j}"><input data-c="0" type="number" min="1" value="${esc(r[0])}" style="width:56px">` +
        `<input data-c="1" list="dl-spec" value="${esc(r[1])}" style="width:150px"><input data-c="2" type="number" min="1" max="100" value="${esc(r[2])}" style="width:52px">` +
        `<input data-c="3" type="number" min="1" max="100" value="${esc(r[3])}" style="width:52px"><button class="x" data-rdel="${n},${j}" title="Remove">✕</button></div>`).join('') +
      `<div class="row"><button class="btn" data-radd="${n}">+ Add Pokémon</button></div></div>`;
  });
  return h + '<div class="row"><button class="btn" id="sAddM">+ Add method</button></div>' +
    '<p class="hint">Species IDs; a form is written like RATTATA_1.</p></div>';
}
function wireEncounterEditor(i) {
  const root = $('#detail');
  const read = () => {
    const m = clone(encInfo(splitEdit.key).model);
    $$('.medit', root).forEach((box) => {
      const me = m.methods[+box.dataset.m];
      me.method = box.querySelector('[data-mf="method"]').value.trim() || me.method;
      me.density = Math.max(0, Math.round(+box.querySelector('[data-mf="density"]').value) || 0);
      $$('[data-r]', box).forEach((row) => {
        const r = me.rows[+row.dataset.r], c = (k) => row.querySelector(`[data-c="${k}"]`).value.trim();
        r[0] = Math.max(1, Math.round(+c(0)) || 1); r[1] = c(1).toUpperCase() || r[1];
        r[2] = Math.max(1, Math.min(100, Math.round(+c(2)) || 1)); r[3] = Math.max(r[2], Math.min(100, Math.round(+c(3)) || r[2]));
      });
    });
    return m;
  };
  const commit = (m) => {
    const nm = root.querySelector('[data-aname]'), mp = root.querySelector('[data-amap]');
    setEncModel(splitEdit.key, m, nm ? nm.value.trim() : null);
    if (mp && L.customEncounters[splitEdit.key]) { L.customEncounters[splitEdit.key].map = parseInt(mp.value, 10) || null; saveLayout(); }
    renderSplit(); showSplitEditor();
  };
  root.querySelectorAll('.ed input').forEach((el) => el.addEventListener('change', () => commit(read())));
  root.querySelectorAll('[data-rdel]').forEach((b) => b.addEventListener('click', () => { const m = read(), [n, j] = b.dataset.rdel.split(',').map(Number); m.methods[n].rows.splice(j, 1); commit(m); }));
  root.querySelectorAll('[data-radd]').forEach((b) => b.addEventListener('click', () => {
    const m = read(), me = m.methods[+b.dataset.radd], last = me.rows[me.rows.length - 1];
    me.rows.push([last ? last[0] : 10, 'PIKACHU', last ? last[2] : 5, last ? last[3] : 5]); commit(m);
  }));
  root.querySelectorAll('[data-mdel]').forEach((b) => b.addEventListener('click', () => { const m = read(); m.methods.splice(+b.dataset.mdel, 1); commit(m); }));
  $('#sAddM').onclick = () => { const m = read(); m.methods.push({ method: 'Land', density: 21, rows: [] }); commit(m); };
}
let splitEdit = null;   // { kind: 'trainer' | 'encounter', key }
function showSplitEditor() {
  const el = $('#detail');
  if (!splitEdit) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  const st = el.scrollTop;
  if (splitEdit.kind === 'trainer') { const i = trInfo(splitEdit.key); el.innerHTML = trainerEditor(i); wireTrainerEditor(i); }
  else { const i = encInfo(splitEdit.key); el.innerHTML = encounterEditor(i); wireEncounterEditor(i); }
  el.scrollTop = st;
  wireSplitActions();
}
function wireSplitActions() {
  const k = splitEdit; if (!k) return;
  const isT = k.kind === 'trainer', i = isT ? trInfo(k.key) : encInfo(k.key);
  $('#sPbs').onclick = () => openModal(isT ? `[${i.sec}] as PBS` : `${i.name} encounters as PBS`,
    `Paste this into PBS/${i.file}${i.state === 'custom' ? ' as a new section' : ' over the old section'}, then recompile.${!isT && !i.map ? ' Replace ??? with the map\'s number first (or set Map ID above).' : ''}`, isT ? trPbs(i) : encPbs(i));
  $('#sClose').onclick = closeDetail;
  const r = $('#sReset');
  if (r) r.onclick = () => {
    if (!confirm('Undo all your edits here and go back to the game\'s version?')) return;
    if (isT) delete L.trainerEdits[k.key]; else delete L.encounterEdits[k.key];
    saveLayout(); idxCache = null; renderSplit(); showSplitEditor();
  };
}
function openSplitEditor(kind, key) {
  selected = null; editing = false;
  splitEdit = { kind, key };
  showSplitEditor();
  $('#detail').scrollTop = 0;
}
// where an item sits in your lists: "Split 3 · Route 32"
function itemPlaces(id) {
  const out = [];
  for (const n of SPLIT_KEYS) {
    let label = '';
    for (const r of S(n).items) {
      if (r.t === 'label') label = r.text;
      else if (r.item === id) out.push({ split: n, label, qty: r.qty, note: r.note });
    }
  }
  return out;
}
// Pokémon page: where it can be caught and which trainers use it (your lists, with dex edits)
function whereHtml(e) {
  const ids = [e.form ? `${e.id}_${e.form}` : e.id];
  const found = [];
  for (const n of SPLIT_KEYS) for (const r of S(n).encounters) {
    if (r.t !== 'enc') continue;
    const en = encInfo(r.key);
    for (const m of en.model.methods) {
      const tot = m.rows.reduce((a, x) => a + x[0], 0) || 1;
      const rows = m.rows.filter((x) => ids.includes(x[1]) && monEntry(x[1]) === e);
      if (!rows.length) continue;
      const ch = rows.reduce((a, x) => a + x[0], 0), mn = Math.min(...rows.map((x) => x[2])), mx = Math.max(...rows.map((x) => x[3]));
      found.push(`<div class="where"><a href="#split:${n}" data-split="${n}">${esc(en.name)}</a> <small>${esc(splitName(n))} · ${esc(METHOD[m.method] || m.method)} · ${Math.round(ch / tot * 100)}% · Lv ${mn === mx ? mn : mn + '–' + mx}</small></div>`);
    }
  }
  let h = `<h3>Where to find (${found.length})</h3>` + (found.length ? found.join('') : '<div class="none">Not in any wild encounter table</div>');
  const used = [];
  for (const n of SPLIT_KEYS) for (const r of S(n).trainers) {
    if (r.t !== 'trainer') continue;
    const t = trInfo(r.sec), lv = t.model.mons.filter((x) => monEntry(x.sp, propsDict(x.props).Form) === e).map((x) => x.lv);
    if (lv.length) used.push(`<div class="where"><a href="#split:${n}" data-split="${n}">${esc(t.typeName)} ${esc(t.name)}</a> <small>${esc(splitName(n))} · Lv ${lv.join(', ')}</small></div>`);
  }
  if (used.length) h += `<h3>Used by trainers (${used.length})</h3>` + used.join('');
  return h;
}
function goSplit(n) { $('#ss').value = String(n); setTab('split'); }
document.addEventListener('click', (ev) => {
  const a = ev.target.closest('[data-split]'); if (!a) return;
  ev.preventDefault(); goSplit(a.dataset.split);
});
loadLayout();
fillSplitSelect();
if (MAYBE_EDITOR) {
  fetch('__editor').then((r) => r.json()).then((j) => {
    if (!j.ok) return;
    EDITOR = true; setStatus('Dex Editor: changes save to splits.js', 'ok');
    if (tab === 'split') renderSplit();
  }).catch(() => setStatus('Dex Editor not running: changes stay in this browser', 'warn'));
}

// ---------------- detail ----------------
function select(e) {
  if (!e) return;
  splitEdit = null;
  if (editing && selected !== e) editing = false;
  selected = e;
  if (tab !== e.kind && tab !== 'split' && tab !== 'forms' && tab !== 'ai') setTab(e.kind);
  $$(`${TABLE[e.kind]} tbody tr`).forEach((tr) => tr.classList.toggle('sel', tr.dataset.sec === e.sec));
  showDetail();
  $('#detail').scrollTop = 0;
  const h = hashOf(e.kind, e.sec);
  if (decodeURIComponent(location.hash.slice(1)) !== h) history.replaceState(null, '', '#' + encodeURIComponent(h));
}
function go(ref) {
  const i = ref.indexOf(':'), kind = ref.slice(0, i), sec = ref.slice(i + 1);
  if (BY[kind] && BY[kind][sec]) select(BY[kind][sec]);
}
$('#detail').addEventListener('click', (ev) => {
  const a = ev.target.closest('[data-go]'); if (!a) return;
  ev.preventDefault(); go(a.dataset.go);
});

function evoText(meth, prm) {
  if (meth === 'LevelBloodmoon') return `Level ${prm}, becomes Bloodmoon`;   // UG: Ursaring -> Bloodmoon Ursaluna
  if (/^Level/.test(meth)) return (meth === 'Level' ? 'Level' : meth.replace('Level', 'Level ')) + (prm ? ' ' + prm : '');
  if (/Item/.test(meth) && D.items[prm]) return `${meth} ${D.items[prm]}`;
  if (/Move$/.test(meth) && D.moves[prm]) return `${meth} ${D.moves[prm][0]}`;
  if (meth === 'TradeSpecies' || meth === 'HasInParty') return `${meth} ${specName(prm)}`;
  return prm ? `${meth} ${prm}` : meth;
}
function evoLines(e) {
  const out = [];
  for (const [to, meth, prm] of evoTriples(eff(e, 'Evolutions'))) out.push(`→ ${link('pokemon', to, specName(to))} <small>(${esc(evoText(meth, prm))})</small>`);
  if (!e.form) {
    for (const o of entries) {
      for (const [to, meth, prm] of evoTriples(own(o, 'Evolutions'))) {
        if (to === e.id) out.unshift(`← from ${link('pokemon', o.sec, displayName(o))} <small>(${esc(evoText(meth, prm))})</small>`);
      }
    }
  }
  return out;
}
function moveRow(m, lv) {
  const d = D.moves[m];
  const lvc = `<td class="n">${lv == null ? '' : esc(lv)}</td>`;
  if (!d) return `<tr>${lvc}<td>${esc(m)} <span class="warn">(unknown move)</span></td><td></td><td></td><td></td><td></td></tr>`;
  return `<tr title="${esc(d[6])}">${lvc}<td>${link('move', m, d[0])}</td><td>${d[1] ? typePill(d[1]) : ''}</td>` +
    `<td>${esc(d[2])}</td><td class="n">${d[3] || '—'}</td><td class="n">${d[4] || '—'}</td></tr>`;
}
const moveTable = (rows, lvCol) => `<table class="mv"><tr><th>${lvCol || ''}</th><th>Move</th><th>Type</th><th>Cat.</th><th>Pow</th><th>Acc</th></tr>${rows}</table>`;

function headHtml(e) {
  let pic = '', sub = '';
  if (e.kind === 'pokemon') {
    pic = icon(e, true);
    sub = `<div style="margin-top:4px">${list(eff(e, 'Types')).map(typePill).join('')}</div>`;
  } else if (e.kind === 'item') {
    pic = itemIcon(e, true);
  } else if (e.kind === 'move') {
    sub = `<div style="margin-top:4px">${own(e, 'Type') ? typePill(own(e, 'Type')) : ''}${catPill(own(e, 'Category'))}</div>`;
  }
  const inh = e.base ? ` <small>(a form: anything it doesn't set comes from ${esc(eff(e.base, 'Name'))})</small>` : '';
  return `<div class="dhead">${pic}<div><h2>${esc(displayName(e))}${badge(e)}</h2>` +
    `<div class="id">[${esc(e.sec)}] in ${esc(e.file)}${inh}</div>${sub}</div></div>` +
    `<div class="actions"><button class="btn ${editing ? 'edit' : ''}" id="bEdit">${editing ? 'Done editing' : 'Edit'}</button>` +
    `<button class="btn primary" id="bPbs">Copy as PBS</button>` +
    (isEdited(e) || notesEdited(e) ? '<button class="btn" id="bReset">Undo my edits</button>' : '') + '<button class="btn" id="bClose">Close</button></div>';
}
function showDetail() {
  const e = selected, el = $('#detail');
  if (!e) { el.classList.add('hidden'); return; }
  el.classList.remove('hidden');
  let h = headHtml(e);
  if (editing) {
    el.innerHTML = h + (e.kind === 'pokemon' ? editorHtml(e) : recEditorHtml(e));
    if (e.kind === 'pokemon') wireEditor(e); else wireRecEditor(e);
    wireActions(e); return;
  }
  h += customHtml(e) + ({ pokemon: pokemonBody, move: moveBody, ability: abilityBody, item: itemBody })[e.kind](e);
  el.innerHTML = h;
  wireActions(e);
}
function pokemonBody(e) {
  const s = stats(e);
  let h = '<h3>Base stats</h3>';
  ['hp', 'atk', 'def', 'spa', 'spd', 'spe'].forEach((k, i) => {
    const v = s[k], lbl = ['HP', 'Atk', 'Def', 'SpA', 'SpD', 'Spe'][i];
    const col = v < 50 ? '#d65a4a' : v < 80 ? '#e0a040' : v < 110 ? '#b8d040' : '#40c070';
    h += `<div class="stat"><span>${lbl}</span><b>${v}</b><span class="bar" style="width:${Math.min(100, v / 1.6)}%;background:${col}"></span></div>`;
  });
  h += `<div class="stat"><span>BST</span><b>${s.bst}</b><span></span></div>`;
  h += '<h3>Abilities</h3>';
  const abLine = (a, hid) => `<div><b>${link('ability', a, abilName(a))}</b>${hid ? ' <small>(hidden)</small>' : ''} — ${esc(D.abilities[a] ? D.abilities[a][1] : '(unknown ability)')}</div>`;
  list(eff(e, 'Abilities')).forEach((a) => { h += abLine(a, false); });
  list(eff(e, 'HiddenAbilities')).forEach((a) => { h += abLine(a, true); });
  const evo = evoLines(e);
  if (evo.length) h += '<h3>Evolution</h3>' + evo.map((x) => `<div>${x}</div>`).join('');
  const info = [['Catch rate', 'CatchRate'], ['Growth rate', 'GrowthRate'], ['Gender', 'GenderRatio'], ['EV yield', 'EVs'], ['Base exp', 'BaseExp'],
    ['Egg groups', 'EggGroups'], ['Hatch steps', 'HatchSteps'], ['Height', 'Height'], ['Weight', 'Weight'], ['Held (common)', 'WildItemCommon'],
    ['Held (uncommon)', 'WildItemUncommon'], ['Held (rare)', 'WildItemRare'], ['Mega Stone', 'MegaStone'], ['Flags', 'Flags']];
  h += '<h3>Info</h3><div class="kv">' + info.filter(([, k]) => eff(e, k)).map(([l, k]) => {
    const v = eff(e, k);
    if (/WildItem|MegaStone/.test(k)) return `<b>${l}</b><span>${list(v).map((i) => (BY.item[i] ? link('item', i, D.items[i]) : esc(i))).join(', ')}</span>`;
    return `<b>${l}</b><span>${esc(v)}</span>`;
  }).join('') + '</div>';
  const lv = pairs(eff(e, 'Moves'), 2).map((p, i) => [+p[0], p[1], i]).sort((a, b) => a[0] - b[0] || a[2] - b[2]);
  h += `<h3>Level-up moves (${lv.length})</h3>` + moveTable(lv.map((p) => moveRow(p[1], p[0] === 0 ? 'Evo' : p[0])).join(''), 'Lv');
  const tut = list(eff(e, 'TutorMoves')).sort((a, b) => moveName(a).localeCompare(moveName(b)));
  h += `<h3>TM / tutor moves (${tut.length})</h3>` + moveTable(tut.map((m) => moveRow(m)).join(''));
  const egg = list(eff(e, 'EggMoves'));
  if (egg.length) h += `<h3>Egg moves (${egg.length})</h3>` + moveTable(egg.map((m) => moveRow(m)).join(''));
  h += whereHtml(e);
  const dex = eff(e, 'Pokedex');
  if (dex) h += `<h3>Pokédex</h3><p class="dex">${esc(eff(e, 'Category') ? eff(e, 'Category') + ' Pokémon. ' : '')}${esc(dex)}</p>`;
  return h;
}
const kvBlock = (rows) => '<div class="kv">' + rows.filter((r) => r[1] !== undefined && r[1] !== '').map(([l, v, raw]) =>
  `<b>${l}</b><span>${raw ? v : esc(v)}</span>`).join('') + '</div>';
function moveBody(r) {
  const pw = +(own(r, 'Power') || 0);
  let h = `<p class="desc-big">${esc(own(r, 'Description') || '')}</p>`;
  h += kvBlock([['Power', pw > 1 ? pw : pw === 1 ? 'Varies' : '—'], ['Accuracy', +(own(r, 'Accuracy') || 0) || '—'], ['PP', own(r, 'TotalPP')],
    ['Priority', own(r, 'Priority')], ['Effect chance', own(r, 'EffectChance') ? own(r, 'EffectChance') + '%' : undefined],
    ['Target', own(r, 'Target')], ['Function code', own(r, 'FunctionCode')], ['Flags', list(own(r, 'Flags')).join(', ')],
    ['Taught by', (D.tmOf[r.sec] || []).map((i) => link('item', i, D.items[i])).join(', ') || undefined, true]]);
  const L = idx().mv[r.sec] || { lv: [], tm: [], egg: [] };
  const lv = L.lv.slice().sort((a, b) => a[0].order - b[0].order || a[1] - b[1]);
  h += `<h3>Learned by level-up (${lv.length})</h3>` + (lv.length ? chips(lv.map(([e, l]) => chip(e, l === 0 ? 'Evo' : 'Lv ' + l))) : '<div class="none">Nobody</div>');
  h += `<h3>TM / tutor (${L.tm.length})</h3>` + (L.tm.length ? chips(L.tm.map((e) => chip(e))) : '<div class="none">Nobody</div>');
  if (L.egg.length) h += `<h3>Egg move (${L.egg.length})</h3>` + chips(L.egg.map((e) => chip(e)));
  return h;
}
function abilityBody(r) {
  let h = `<p class="desc-big">${esc(own(r, 'Description') || '')}</p>`;
  if (own(r, 'Flags')) h += kvBlock([['Flags', list(own(r, 'Flags')).join(', ')]]);
  const A = idx().ab[r.sec] || { reg: [], hid: [] };
  h += `<h3>Pokémon with it (${A.reg.length})</h3>` + (A.reg.length ? chips(A.reg.map((e) => chip(e))) : '<div class="none">Nobody</div>');
  h += `<h3>As a hidden ability (${A.hid.length})</h3>` + (A.hid.length ? chips(A.hid.map((e) => chip(e))) : '<div class="none">Nobody</div>');
  return h;
}
function itemBody(r) {
  const m = own(r, 'Move');
  let h = `<p class="desc-big">${esc(own(r, 'Description') || '')}</p>`;
  const found = itemPlaces(r.sec);
  if (found.length) h += `<h3>Found at (${found.length})</h3>` + found.map((x) => `<div class="where"><a href="#split:${x.split}" data-split="${x.split}">${esc(x.label || splitName(x.split))}</a>` +
    ` <small>${esc(splitName(x.split))}${x.qty > 1 ? ' · ×' + x.qty : ''}${x.note ? ' · ' + esc(x.note) : ''}</small></div>`).join('');
  h += kvBlock([['Pocket', POCKETS[own(r, 'Pocket')] || own(r, 'Pocket')], ['Price', own(r, 'Price')], ['Sell price', own(r, 'SellPrice')],
    ['BP price', own(r, 'BPPrice')], ['Field use', own(r, 'FieldUse')], ['Battle use', own(r, 'BattleUse')], ['Consumable', own(r, 'Consumable')],
    ['Flags', list(own(r, 'Flags')).join(', ')], ['Plural', own(r, 'NamePlural')]]);
  const I = idx().it[r.sec] || { held: [], evo: [], mega: [] };
  if (m) {
    const d = D.moves[m];
    h += '<h3>Teaches</h3>' + (d ? `<div>${link('move', m, d[0])} ${d[1] ? typePill(d[1]) : ''}${catPill(d[2])} <small>Pow ${d[3] || '—'} · Acc ${d[4] || '—'}</small></div>`
      : `<div class="warn">${esc(m)} (not in moves.txt)</div>`);
    const L = (idx().mv[m] || { tm: [] }).tm;
    h += `<h3>Can learn it (${L.length})</h3>` + (L.length ? chips(L.map((e) => chip(e))) : '<div class="none">Nobody</div>');
  }
  if (I.evo.length) h += `<h3>Used to evolve (${I.evo.length})</h3>` + chips(I.evo.map(([e, to, meth]) => chip(e, '→ ' + specName(to) + (meth !== 'Item' ? ` (${meth})` : ''))));
  if (I.mega.length) h += `<h3>Mega Stone for</h3>` + chips(I.mega.map((e) => chip(e)));
  if (I.held.length) h += `<h3>Held by wild Pokémon (${I.held.length})</h3>` + chips(I.held.map(([e, l]) => chip(e, l)));
  return h;
}
function afterEdit(e) {
  if (e.kind === 'pokemon') idxCache = null; else rebuildLookups();
  renderList();
  if (editing && selected === e && $('#detail .dhead')) {      // refresh the name / EDITED badge / Undo button without touching the editor
    const tmp = document.createElement('div'); tmp.innerHTML = headHtml(e);
    $('#detail .dhead').replaceWith(tmp.querySelector('.dhead'));
    $('#detail .actions').replaceWith(tmp.querySelector('.actions'));
    wireActions(e);
  }
}
function closeDetail() {
  selected = null; editing = false; splitEdit = null;
  $$('table.dl tbody tr.sel').forEach((tr) => tr.classList.remove('sel'));
  $('#detail').classList.add('hidden');
  if (tab !== 'split' && location.hash) history.replaceState(null, '', location.pathname + location.search);
}
document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape' && !$('#modal').classList.contains('hidden')) closeModal(); else if (ev.key === 'Escape') closeDetail(); });
function wireActions(e) {
  $('#bClose').onclick = closeDetail;
  $('#bEdit').onclick = () => { editing = !editing; showDetail(); renderList(); };
  $('#bPbs').onclick = () => openModal(`[${e.sec}] as PBS`,
    `Replace the [${e.sec}] section in PBS/${e.file} with this (from its [${e.sec}] line down to the next #------- line), then recompile.` +
    (notesEdited(e) ? ` Your notes are below it: replace (or add) the [${e.kind.toUpperCase()},${e.sec}] section in PBS/dex_notes.txt with that part.` : ''),
    pbsBlock(e) + (notesEdited(e) ? '\n########## dex_notes.txt ##########\n' + notesBlock(e) : ''));
  const r = $('#bReset');
  if (r) r.onclick = () => {
    if (confirm(`Undo all your edits to ${displayName(e)}?`)) {
      delete EDITS[e.kind][e.sec]; delete EDITS.notes[noteKey(e)]; saveEdits(e.kind); saveEdits('notes'); afterEdit(e); showDetail();
    }
  };
}

// ---------------- editing ----------------
// Changes one field of e's own section, keeping every other line where it was.
function setField(e, k, v) {
  const order = KIND_ORDER[e.kind];
  const f = fieldsOf(e).map((x) => x.slice());
  const i = f.findIndex((x) => x[0] === k);
  const inherited = e.base ? own(e.base, k) : undefined;
  if (v === '' || v == null) {
    if (i >= 0) f.splice(i, 1);
  } else if (i >= 0) {
    f[i][1] = v;
  } else if (!(e.base && v === inherited)) {      // a form only needs the field if it differs from the base species
    const rank = order.indexOf(k);
    let at = rank < 0 ? -1 : f.findIndex((x) => order.indexOf(x[0]) > rank);
    if (at < 0) at = f.length;
    f.splice(at, 0, [k, v]);
  }
  if (JSON.stringify(f) === JSON.stringify(e.orig)) delete EDITS[e.kind][e.sec]; else EDITS[e.kind][e.sec] = f;
  saveEdits(e.kind);
  if (e.kind === 'pokemon') idxCache = null;
}
// --- moves / abilities / items: one input per field, in Essentials' order (plus any extra fields the section has)
function recInput(e, k) {
  const v = own(e, k) || '';
  const opts = (vals, names) => `<select data-k="${k}"><option value="">(none)</option>` + vals.map((x) =>
    `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${esc(names ? names[x] : x)}</option>`).join('') +
    (v && !vals.includes(v) ? `<option value="${esc(v)}" selected>${esc(v)}</option>` : '') + '</select>';
  if (k === 'Description') return `<textarea data-k="${k}">${esc(v)}</textarea>`;
  if (k === 'Type') return opts(typeIds, D.types);
  if (k === 'Category') return opts(CATS);
  if (k === 'Pocket') return opts(Object.keys(POCKETS), POCKETS);
  if (k === 'Move') return `<input data-k="Move" list="dl-move" value="${esc(v ? moveName(v) : '')}" placeholder="Move name or ID">`;
  const dl = { Target: 'dl-target', FieldUse: 'dl-fuse', BattleUse: 'dl-buse' }[k];
  if (dl) return `<input data-k="${k}" list="${dl}" value="${esc(v)}">`;
  if (NUM_KEYS.includes(k)) return `<input data-k="${k}" type="number" value="${esc(v)}" style="width:90px">`;
  return `<input data-k="${k}" value="${esc(v)}" style="flex:1">`;
}
function recEditorHtml(e) {
  const keys = [...new Set(KIND_ORDER[e.kind].concat(fieldsOf(e).map((x) => x[0])))];
  return '<div class="ed">' + keys.map((k) => `<div class="row${k === 'Description' ? ' wide' : ''}"><label>${esc(k)}</label>${recInput(e, k)}</div>`).join('') +
    '<div class="warn" id="recWarn"></div><p class="hint">Empty fields are left out of the PBS. Flags are comma separated.</p>' + notesEditor(e) + '</div>';
}
function notesEditor(e) {
  if (!CUSTOM_KINDS.includes(e.kind)) return '';
  return '<h3>Universal Gold notes <small style="color:var(--dim)">(PBS/dex_notes.txt, one note per line; shown in Custom)</small></h3>' +
    `<textarea id="edNotes" placeholder="What you changed, e.g. a code-only ability change">${esc(notesOf(e).join('\n'))}</textarea>`;
}
function wireNotes(e) {
  const ta = $('#edNotes'); if (!ta) return;
  ta.addEventListener('change', () => { setNotes(e, ta.value.split('\n').map((x) => x.trim()).filter(Boolean)); afterEdit(e); });
}
function wireRecEditor(e) {
  wireNotes(e);
  $$('#detail .ed [data-k]').forEach((inp) => inp.addEventListener('change', () => {
    const k = inp.dataset.k;
    let v = inp.value.trim().replace(/\s*\n\s*/g, ' ');
    const warn = $('#recWarn'); warn.textContent = '';
    if (k === 'Name' && !v) { inp.value = own(e, 'Name') || ''; warn.textContent = 'Name can\'t be empty.'; return; }
    if (k === 'Move' && v) {
      v = moveId(v);
      inp.classList.toggle('bad', !D.moves[v]);
      if (!D.moves[v]) warn.textContent = `${v} is not a move in moves.txt (still saved).`;
    }
    if (k === 'Flags') v = list(v).join(',');
    setField(e, k, v);
    afterEdit(e);
  }));
}
// --- Pokémon editor
function editorHtml(e) {
  const ty = list(eff(e, 'Types')), st = list(eff(e, 'BaseStats'));
  const ab = list(eff(e, 'Abilities')), hab = list(eff(e, 'HiddenAbilities'));
  const typeSel = (v, n) => `<select data-type="${n}"><option value="">${n ? '(none)' : '—'}</option>` +
    typeIds.map((t) => `<option value="${t}"${t === v ? ' selected' : ''}>${esc(D.types[t])}</option>`).join('') + '</select>';
  let h = '<div class="ed">';
  h += `<div class="row"><label>Name</label><input data-k="Name" value="${esc(own(e, 'Name') || '')}" placeholder="${esc(e.base ? eff(e.base, 'Name') : '')}"></div>`;
  if (e.form) h += `<div class="row"><label>Form name</label><input data-k="FormName" value="${esc(own(e, 'FormName') || '')}"></div>`;
  h += `<div class="row"><label>Types</label>${typeSel(ty[0], 0)}${typeSel(ty[1], 1)}</div>`;
  h += `<div class="row stats"><label>Base stats</label>${STAT_NAMES.map((n, i) =>
    `<span>${n} <input type="number" min="1" max="255" data-stat="${i}" value="${esc(st[i] || '')}"></span>`).join('')}</div>`;
  h += `<div class="row"><label>Abilities</label><input list="dl-abil" data-ab="0" value="${esc(ab[0] ? abilName(ab[0]) : '')}">` +
    `<input list="dl-abil" data-ab="1" value="${esc(ab[1] ? abilName(ab[1]) : '')}"></div>`;
  h += `<div class="row"><label>Hidden ability</label><input list="dl-abil" data-hab="0" value="${esc(hab[0] ? abilName(hab[0]) : '')}">` +
    `<input list="dl-abil" data-hab="1" value="${esc(hab[1] ? abilName(hab[1]) : '')}"></div>`;
  h += '<h3>Level-up moves <small style="color:var(--dim)">(kept in the order written; 0 = on evolution)</small></h3><div id="edMoves"></div>' +
    '<div class="row"><button class="btn" id="addMove">+ Add move</button><button class="btn" id="sortMoves">Sort by level</button></div>';
  h += `<h3>TM / tutor moves</h3><textarea data-list="TutorMoves" placeholder="Move names or IDs, separated by commas">${esc(list(eff(e, 'TutorMoves')).join(', '))}</textarea><div class="warn" data-warn="TutorMoves"></div>`;
  h += `<h3>Egg moves</h3><textarea data-list="EggMoves" placeholder="Move names or IDs, separated by commas">${esc(list(eff(e, 'EggMoves')).join(', '))}</textarea><div class="warn" data-warn="EggMoves"></div>`;
  h += '<h3>Evolutions</h3><div id="edEvos"></div><div class="row"><button class="btn" id="addEvo">+ Add evolution</button></div>';
  const keys = ORDER.filter((k) => !MAIN_KEYS.includes(k) && (own(e, k) !== undefined || eff(e, k) !== undefined || !e.form))
    .concat(fieldsOf(e).map((x) => x[0]).filter((k) => !ORDER.includes(k) && !MAIN_KEYS.includes(k)));
  h += '<h3>Other fields</h3>' + [...new Set(keys)].map((k) => `<div class="row"><label>${esc(k)}</label>` +
    `<input style="flex:1" data-k="${esc(k)}" value="${esc(own(e, k) || '')}" placeholder="${esc(e.base ? (own(e.base, k) || '') : '')}"></div>`).join('');
  return h + notesEditor(e) + '</div>';
}
const abilId = (text) => { const k = byName(D.abilities, text); return k === '?' ? text.trim().toUpperCase() : k; };
const moveId = (text) => { const k = byName(D.moves, text); return k && k !== '?' ? k : text.trim().toUpperCase(); };
function wireEditor(e) {
  wireNotes(e);
  const root = $('#detail .ed');
  const done = () => afterEdit(e);
  root.querySelectorAll('input[data-k]').forEach((inp) => inp.addEventListener('change', () => { setField(e, inp.dataset.k, inp.value.trim()); done(); }));
  root.querySelectorAll('select[data-type]').forEach((sel) => sel.addEventListener('change', () => {
    const v = [...root.querySelectorAll('select[data-type]')].map((x) => x.value).filter(Boolean);
    setField(e, 'Types', [...new Set(v)].join(',')); done();
  }));
  root.querySelectorAll('input[data-stat]').forEach((inp) => inp.addEventListener('change', () => {
    const v = [...root.querySelectorAll('input[data-stat]')].map((i) => String(Math.max(1, Math.min(255, Math.round(+i.value) || 1))));
    setField(e, 'BaseStats', v.join(',')); done();
  }));
  const abChange = (attr, key) => () => {
    let ok = true;
    const ids = [...root.querySelectorAll(`input[${attr}]`)].map((i) => {
      const t = i.value.trim(); if (!t) { i.classList.remove('bad'); return ''; }
      const id = abilId(t), bad = !D.abilities[id];
      i.classList.toggle('bad', bad); if (bad) ok = false;
      return id;
    }).filter(Boolean);
    if (ok) { setField(e, key, ids.join(',')); done(); }
  };
  root.querySelectorAll('input[data-ab]').forEach((i) => i.addEventListener('change', abChange('data-ab', 'Abilities')));
  root.querySelectorAll('input[data-hab]').forEach((i) => i.addEventListener('change', abChange('data-hab', 'HiddenAbilities')));
  root.querySelectorAll('textarea[data-list]').forEach((ta) => ta.addEventListener('change', () => {
    const k = ta.dataset.list;
    const ids = [...new Set(ta.value.split(',').map((x) => x.trim()).filter(Boolean).map(moveId))];
    const bad = ids.filter((m) => !D.moves[m]);
    root.querySelector(`[data-warn="${k}"]`).textContent = bad.length ? 'Not a move in moves.txt (still saved): ' + bad.join(', ') : '';
    ta.classList.toggle('bad', bad.length > 0);
    setField(e, k, ids.join(','));
    ta.value = ids.join(', ');
    done();
  }));
  // level-up moves (kept in file order unless you sort them)
  let mv = pairs(eff(e, 'Moves'), 2).map((p) => [p[0], p[1]]);
  const saveMoves = () => { setField(e, 'Moves', mv.filter((p) => p[1]).map((p) => p.join(',')).join(',')); done(); };
  const drawMoves = () => {
    const box = $('#edMoves');
    box.innerHTML = mv.map((p, i) => `<div class="row"><input class="lv" type="number" min="0" max="100" data-i="${i}" value="${esc(p[0])}">` +
      `<input class="mvn${!p[1] || D.moves[p[1]] ? '' : ' bad'}" list="dl-move" data-mi="${i}" value="${esc(D.moves[p[1]] ? D.moves[p[1]][0] : p[1])}">` +
      `<button class="x" data-del="${i}" title="Remove">✕</button></div>`).join('');
    box.querySelectorAll('[data-i]').forEach((i) => i.addEventListener('change', () => { mv[+i.dataset.i][0] = String(Math.max(0, Math.round(+i.value) || 0)); saveMoves(); }));
    box.querySelectorAll('[data-mi]').forEach((i) => i.addEventListener('change', () => {
      const id = moveId(i.value); mv[+i.dataset.mi][1] = id;
      i.classList.toggle('bad', !!id && !D.moves[id]); saveMoves();
    }));
    box.querySelectorAll('[data-del]').forEach((b) => b.addEventListener('click', () => { mv.splice(+b.dataset.del, 1); saveMoves(); drawMoves(); }));
  };
  $('#addMove').onclick = () => { mv.push(['1', '']); drawMoves(); };
  $('#sortMoves').onclick = () => {
    mv = mv.map((p, i) => [p, i]).sort((a, b) => (+a[0][0] - +b[0][0]) || (a[1] - b[1])).map((x) => x[0]);
    saveMoves(); drawMoves();
  };
  drawMoves();
  // evolutions
  let ev = evoTriples(eff(e, 'Evolutions'));
  const saveEvos = () => { setField(e, 'Evolutions', ev.filter((p) => p[0] && p[1]).map((p) => [p[0], p[1], p[2] || ''].join(',')).join(',')); done(); };
  const drawEvos = () => {
    const box = $('#edEvos');
    box.innerHTML = ev.map((p, i) => `<div class="row"><input list="dl-spec" data-ev="${i}" data-c="0" value="${esc(p[0])}" placeholder="Species ID">` +
      `<input list="dl-evo" data-ev="${i}" data-c="1" value="${esc(p[1])}" placeholder="Method" style="width:120px">` +
      `<input list="dl-item" data-ev="${i}" data-c="2" value="${esc(p[2] || '')}" placeholder="Level / item / …" style="width:130px">` +
      `<button class="x" data-evdel="${i}" title="Remove">✕</button></div>`).join('');
    box.querySelectorAll('[data-ev]').forEach((i) => i.addEventListener('change', () => { ev[+i.dataset.ev][+i.dataset.c] = i.value.trim(); saveEvos(); }));
    box.querySelectorAll('[data-evdel]').forEach((b) => b.addEventListener('click', () => { ev.splice(+b.dataset.evdel, 1); saveEvos(); drawEvos(); }));
  };
  $('#addEvo').onclick = () => { ev.push(['', 'Level', '']); drawEvos(); };
  drawEvos();
}

// ---------------- PBS export ----------------
function pbsBlock(e) { return `[${e.sec}]\n` + fieldsOf(e).map(([k, v]) => `${k} = ${v}`).join('\n') + '\n'; }
function notesBlock(e) { const n = notesOf(e); return `[${e.kind.toUpperCase()},${e.sec}]\n` + n.map((x) => `Note = ${x}`).join('\n') + (n.length ? '\n' : ''); }
$('#exportAll').onclick = () => {
  const ed = [].concat(...Object.keys(ENT).map((k) => ENT[k].filter(isEdited)));
  const ned = [].concat(...Object.keys(ENT).map((k) => ENT[k].filter(notesEdited)));
  const tred = [...new Set(allTrainerSecs())].map(trInfo).filter((i) => i.state === 'edited' || i.state === 'custom');
  const ened = [...new Set(allEncKeys())].map(encInfo).filter((i) => i.state === 'edited' || i.state === 'custom');
  if (!ed.length && !ned.length && !tred.length && !ened.length) { openModal('Export all edits', 'No edits yet. Open a Pokémon, move, ability or item, press Edit, and change something first.', ''); return; }
  const byFile = {};
  ed.forEach((e) => { (byFile[e.file] = byFile[e.file] || []).push(e); });
  const counts = Object.keys(ENT).map((k) => [k, ENT[k].filter(isEdited).length]).filter((x) => x[1]).map(([k, n]) => `${n} ${KIND_LABEL[k]}`)
    .concat(ned.length ? [`${ned.length} notes`] : [], tred.length ? [`${tred.length} trainers`] : [], ened.length ? [`${ened.length} encounter areas`] : []).join(', ');
  let txt = Object.keys(byFile).map((f) => `########## ${f} ##########\n` +
    byFile[f].map((e) => '#-------------------------------\n' + pbsBlock(e)).join('')).join('\n');
  const group = (arr, fileOf, block) => {
    const g = {}; arr.forEach((x) => { (g[fileOf(x)] = g[fileOf(x)] || []).push(x); });
    return Object.keys(g).map((f) => `########## ${f} ##########\n` + g[f].map((x) => '#-------------------------------\n' + block(x)).join('')).join('\n');
  };
  if (tred.length) txt += (txt ? '\n' : '') + group(tred, (t) => t.file, trPbs);
  if (ened.length) txt += (txt ? '\n' : '') + group(ened, (e) => e.file, encPbs);
  if (ned.length) txt += (txt ? '\n' : '') + '########## dex_notes.txt ##########\n' + ned.map((e) => '#-------------------------------\n' + notesBlock(e)).join('');
  openModal(`Export all edits (${counts})`,
    'Each block replaces the section with the same [header] in the file named above it. Your edits stay saved in this browser until you undo them.', txt);
};
function closeModal() { $('#modal').classList.add('hidden'); }
function openModal(title, note, text) {
  $('#mtext').readOnly = true; $('#maction').classList.add('hidden');
  $('#mtitle').textContent = title; $('#mnote').textContent = note; $('#mtext').value = text; $('#mcopied').textContent = '';
  $('#mcopy').classList.toggle('hidden', !text); $('#mtext').classList.toggle('hidden', !text);
  $('#modal').classList.remove('hidden');
}
$('#mclose').onclick = () => $('#modal').classList.add('hidden');
$('#modal').addEventListener('click', (ev) => { if (ev.target.id === 'modal') $('#modal').classList.add('hidden'); });
$('#mcopy').onclick = async () => {
  const t = $('#mtext');
  try { await navigator.clipboard.writeText(t.value); } catch (err) { t.select(); document.execCommand('copy'); }
  $('#mcopied').textContent = 'Copied!';
};

// ---------------- start ----------------
function fromHash() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (h === 'forms' || h === 'ai') return h;
  const sp = h.match(/^split:(\d+)$/);
  if (sp) { $('#ss').value = sp[1]; return 'split'; }
  const m = h.match(/^(move|ability|item):(.+)$/);
  return m ? BY[m[1]][m[2]] : BY.pokemon[h];
}
const start = fromHash();
const PAGE_TABS = ['split', 'forms', 'ai'];
setTab(PAGE_TABS.includes(start) ? start : start ? start.kind : 'pokemon');
if (start && !PAGE_TABS.includes(start)) select(start);
window.addEventListener('hashchange', () => { const e = fromHash(); if (PAGE_TABS.includes(e)) setTab(e); else if (e && selected !== e) select(e); });
$('#formsview').addEventListener('click', (ev) => { const a = ev.target.closest('[data-go]'); if (!a) return; ev.preventDefault(); go(a.dataset.go); });
window.addEventListener('resize', () => { $('#detail').style.top = $('.top').offsetHeight + 'px'; });
})();

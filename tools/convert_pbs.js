// convert_pbs.js
// Converts Universal Gold's Pokémon Essentials v21.1 PBS files into data for the damage calc.
//
// Usage (run from the calc folder):
//   node tools/convert_pbs.js "C:\path\to\Universal Gold\PBS"
//
// It writes two files:
//   src/js/data/sets/gen8.js        trainer sets (the "Opposing Team" list), in trainers.txt order
//   calc/src/data/species_ug.ts     base stats, types, abilities, weight for every species and form
//
// It reads these PBS files (names are taken from them, so U-turn, Farfetch'd, Gym Leader... come out right):
//   pokemon.txt, pokemon_forms.txt, trainers.txt, moves.txt, abilities.txt, items.txt, trainer_types.txt, types.txt

const fs = require('fs');
const path = require('path');

// ---------------- Settings ----------------

// Universal Gold: trainer Pokémon have perfect IVs and no EVs unless trainers.txt says otherwise.
const TRAINER_IV = 31;
const TRAINER_EV = 0;

const SETDEX_FILE = path.join('src', 'js', 'data', 'sets', 'gen8.js');
const SETDEX_VAR = 'SETDEX_SS';
const SPECIES_FILE = path.join('calc', 'src', 'data', 'species_ug.ts');

// Form names that the general rules below would get wrong (Essentials FormName -> calc suffix).
const FORM_OVERRIDES = {
  'Female': 'F', 'Male': 'M',
  'Crowned Sword': 'Crowned', 'Crowned Shield': 'Crowned',
  'Rapid Strike Style': 'Rapid-Strike', 'Ice Rider': 'Ice', 'Shadow Rider': 'Shadow',
  'Galarian Standard Mode': 'Galar', 'Galarian Zen Mode': 'Galar-Zen',
  'Paldean (Combat Breed)': 'Paldea-Combat', 'Paldean (Blaze Breed)': 'Paldea-Blaze', 'Paldean (Aqua Breed)': 'Paldea-Aqua',
  'Family of Three': 'Three', 'Low Key Form': 'Low-Key', 'Ash-Greninja': 'Ash', 'Noice Face': 'Noice',
};

// Species names the calc spells differently from Essentials (its sprites are looked up by these names).
// Forms follow automatically: Farfetch'd -> Farfetch’d also gives Farfetch’d-Galar.
const SPECIES_OVERRIDES = {
  "Farfetch'd": 'Farfetch’d',
  "Sirfetch'd": 'Sirfetch’d',
  'Nidoran♀': 'Nidoran-F',
  'Nidoran♂': 'Nidoran-M',
};

// ---------------- PBS reading ----------------

const pbsDir = process.argv[2];
if (!pbsDir || !fs.existsSync(pbsDir)) {
  console.error(pbsDir ? `PBS folder not found: ${pbsDir}` : 'Usage: node tools/convert_pbs.js "<path to PBS folder>"');
  process.exit(1);
}

const warnings = new Set();
const warn = (msg) => warnings.add(msg);

// Every "<base>.txt" plus "<base>_*.txt" (v21 lets you split PBS files), main file first.
function pbsFiles(base, exclude = []) {
  return fs.readdirSync(pbsDir)
    .filter((f) => new RegExp(`^${base}(_.*)?\\.txt$`, 'i').test(f))
    .filter((f) => !exclude.some((ex) => f.toLowerCase().startsWith(ex)))
    .sort((a, b) => (a.toLowerCase() === `${base}.txt` ? -1 : b.toLowerCase() === `${base}.txt` ? 1 : a.localeCompare(b)))
    .map((f) => path.join(pbsDir, f));
}

// A PBS file as a list of { header, lines: [[key, value], ...] }, in file order.
function parseSections(file) {
  const text = fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  const sections = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const header = line.match(/^\[(.+)\]$/);
    if (header) {
      current = { header: header[1].replace(/\s+/g, ''), lines: [] };
      sections.push(current);
      continue;
    }
    const eq = line.indexOf('=');
    if (eq < 0 || !current) continue;
    current.lines.push([line.slice(0, eq).trim(), line.slice(eq + 1).trim()]);
  }
  return sections;
}

// { ID: { Key: value } }, keeping the order IDs first appear.
function loadTable(base, exclude) {
  const table = {};
  for (const file of pbsFiles(base, exclude)) {
    for (const sec of parseSections(file)) {
      table[sec.header] = Object.assign(table[sec.header] || {}, Object.fromEntries(sec.lines));
    }
  }
  return table;
}

const speciesPBS = loadTable('pokemon', ['pokemon_forms', 'pokemon_metrics']);
const formsPBS = loadTable('pokemon_forms');
const movesPBS = loadTable('moves');
const abilitiesPBS = loadTable('abilities');
const itemsPBS = loadTable('items');
const trainerTypesPBS = loadTable('trainer_types');
const typesPBS = loadTable('types');

if (!Object.keys(speciesPBS).length) {
  console.error(`No pokemon.txt found in ${pbsDir}`);
  process.exit(1);
}
for (const [file, table] of Object.entries({ 'moves.txt': movesPBS, 'abilities.txt': abilitiesPBS, 'items.txt': itemsPBS, 'trainer_types.txt': trainerTypesPBS })) {
  if (!Object.keys(table).length) warn(`${file} not found in the PBS folder, so those names are guessed from IDs.`);
}

// "ORANBERRY" -> "Oranberry". Only used when a name is missing from the PBS.
const guess = (id) => id.toLowerCase().split('_').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

function nameOf(table, id, kind) {
  if (table[id] && table[id].Name) return table[id].Name;
  if (Object.keys(table).length) warn(`${kind} ${id} has no Name in the PBS, so it was guessed as "${guess(id)}".`);
  return guess(id);
}

const list = (v) => (v || '').split(',').map((s) => s.trim()).filter(Boolean);

function typeName(id) {
  if (id === 'QMARKS') return '???';
  return (typesPBS[id] && typesPBS[id].Name) || guess(id);
}

// ---------------- Species and forms ----------------

// Essentials FormName -> the calc's suffix ("Alolan" -> "Alola", "Mega Charizard X" -> "Mega-X").
function formSuffix(baseName, formName, isMega) {
  if (FORM_OVERRIDES[formName]) return FORM_OVERRIDES[formName];
  let words = formName.replace(/[()]/g, ' ').split(/\s+/).filter(Boolean);
  words = words.filter((w) => w.toLowerCase() !== baseName.toLowerCase());

  const regions = { Alolan: 'Alola', Galarian: 'Galar', Hisuian: 'Hisui', Paldean: 'Paldea' };
  let prefix = '';
  if (regions[words[0]]) prefix = regions[words.shift()];
  else if (words[0] === 'Mega') { prefix = 'Mega'; words.shift(); }
  else if (words[0] === 'Giga') { prefix = 'Gmax'; words.shift(); }
  else if (words[0] === 'Primal') { prefix = 'Primal'; words.shift(); }

  const filler = /^(Form|Forme|Mode|Style|Size|Cloak|Pattern|Type|Type:|Trim|Flower|Drive|Core|Plumage|Mask|Breed|Rider|Standard)$/i;
  words = words.filter((w) => !filler.test(w));
  if (isMega && !prefix && words.length === 1 && /^[XYZ]$/.test(words[0])) prefix = 'Mega';
  return [prefix, ...words].filter(Boolean).join('-');
}

function evolves(data) {
  const evo = list(data.Evolutions);
  for (let i = 0; i + 1 < evo.length; i += 3) if (evo[i + 1] !== 'None') return true;
  return false;
}

// PBS stat order is HP, Atk, Def, Spe, SpA, SpD.
function baseStats(value) {
  const v = list(value).map(Number);
  return { hp: v[0], at: v[1], df: v[2], sa: v[4], sd: v[5], sp: v[3] };
}

function abilitySlots(data) {
  const normal = list(data.Abilities);
  const hidden = list(data.HiddenAbilities);
  const slots = {};
  if (normal[0]) slots[0] = nameOf(abilitiesPBS, normal[0], 'Ability');
  if (normal[1] && normal[1] !== normal[0]) slots[1] = nameOf(abilitiesPBS, normal[1], 'Ability');
  if (hidden[0] && !normal.includes(hidden[0])) slots.H = nameOf(abilitiesPBS, hidden[0], 'Ability');
  return slots;
}

const GENDER = { Genderless: 'N', AlwaysMale: 'M', AlwaysFemale: 'F' };
const BATTLE_KEYS = ['Types', 'BaseStats', 'Abilities', 'HiddenAbilities'];

const species = {};        // calc name -> species data
const formNames = {};      // "ID,form" -> calc name, only for forms that change battle stats
const baseNames = {};      // ID -> calc name
const formNameOf = {};     // calc name -> the Essentials FormName it came from

for (const [id, data] of Object.entries(speciesPBS)) {
  const name = SPECIES_OVERRIDES[data.Name] || data.Name || guess(id);
  baseNames[id] = name;
  const entry = {
    types: list(data.Types).map(typeName),
    bs: baseStats(data.BaseStats),
    weightkg: Number(data.Weight) || 0,
  };
  if (evolves(data)) entry.nfe = true;
  if (GENDER[data.GenderRatio]) entry.gender = GENDER[data.GenderRatio];
  entry.abilities = abilitySlots(data);
  species[name] = entry;
}

for (const [key, form] of Object.entries(formsPBS)) {
  const [id, num] = key.split(',');
  const base = speciesPBS[id];
  if (!base || !num || num === '0') continue;
  // Skip look-only forms (Unown letters, Vivillon patterns...) and duplicate copies of another form.
  if (!BATTLE_KEYS.some((k) => form[k])) continue;
  if (!form.FormName && form.PokedexForm) continue;

  const baseName = baseNames[id];
  const isMega = Boolean(form.MegaStone || form.MegaMove);
  let name = `${baseName}-${form.FormName ? formSuffix(baseName, form.FormName, isMega) : num}`;
  name = SPECIES_OVERRIDES[name] || name;
  if (species[name]) {
    if (form.FormName && formNameOf[name] === form.FormName) {
      // Same FormName as an earlier form (e.g. Ogerpon's duplicate masks): reuse it.
      formNames[key] = name;
      continue;
    }
    name = `${name}-${num}`;
  }
  formNameOf[name] = form.FormName;

  const merged = Object.assign({}, base, form);
  const entry = {
    types: list(merged.Types).map(typeName),
    bs: baseStats(merged.BaseStats),
    weightkg: Number(merged.Weight) || 0,
  };
  if (!isMega && evolves(form.Evolutions !== undefined ? form : base)) entry.nfe = true;
  if (GENDER[base.GenderRatio]) entry.gender = GENDER[base.GenderRatio];
  entry.abilities = abilitySlots({
    Abilities: form.Abilities || base.Abilities,
    HiddenAbilities: form.HiddenAbilities || (form.Abilities ? '' : base.HiddenAbilities),
  });
  entry.baseSpecies = baseName;
  species[name] = entry;
  formNames[key] = name;
  (species[baseName].otherFormes = species[baseName].otherFormes || []).push(name);
}

function speciesName(id, form) {
  if (!speciesPBS[id]) {
    warn(`Species ${id} isn't in pokemon.txt, so it was guessed as "${guess(id)}".`);
    return guess(id);
  }
  return (form > 0 && formNames[`${id},${form}`]) || baseNames[id];
}

// ---------------- Trainers ----------------

function defaultAbility(id, form, abilityIndex) {
  const data = Object.assign({}, speciesPBS[id] || {}, formsPBS[`${id},${form}`] || {});
  const normal = list(data.Abilities);
  const hidden = list(data.HiddenAbilities);
  return (abilityIndex >= 2 ? hidden[abilityIndex - 2] : normal[abilityIndex || 0]) || normal[0];
}

// Essentials' default moveset: the last 4 level-up moves at or below the Pokémon's level.
function defaultMoves(id, form, level) {
  const formData = formsPBS[`${id},${form}`] || {};
  const moves = list(formData.Moves || (speciesPBS[id] || {}).Moves);
  const known = [];
  for (let i = 0; i + 1 < moves.length; i += 2) {
    if (parseInt(moves[i], 10) > level) continue;
    const at = known.indexOf(moves[i + 1]);
    if (at >= 0) known.splice(at, 1);
    known.push(moves[i + 1]);
  }
  return known.slice(-4);
}

function statSpread(value, fallback) {
  const v = value ? list(value).map(Number) : [fallback];
  const s = v.length === 1 ? Array(6).fill(v[0]) : v;
  return { hp: s[0], at: s[1], df: s[2], sa: s[4], sd: s[5], sp: s[3] };
}

const POKEMON_KEYS = new Set(['Form', 'Name', 'Moves', 'Ability', 'AbilityIndex', 'Item', 'Gender', 'Nature',
  'IV', 'EV', 'Happiness', 'Shiny', 'SuperShiny', 'Shadow', 'Ball', 'RareForm', 'SecondAbility', 'HiddenPower']);

// Universal Gold rare forms (RareForm = UNIVERSAL/STELLAR/NOVA/SOLAR; partials are only cosmetic, so they're skipped).
const RARE_FORMS = { UNIVERSAL: 'Universal', FULL: 'Universal', ASTRAL: 'Universal', STELLAR: 'Stellar', NOVA: 'Nova', SOLAR: 'Solar' };

const setdex = {};
let index = 0;
let trainerCount = 0;

// Rift bosses (BOSS_RIFTS in the game's 028_BossRifts.rb). tools/build_dex.js reads them into src/dex/data.js
// (with the level worked out from the split's cap), so they're taken from there, and slotted into the trainer
// order right after the trainer they follow in the dex's Splits list (src/dex/splits.js). Not in the list:
// after the last non-leader trainer of their split.
const bossesAfter = {};   // trainer section "TYPE,Name[,ver]" -> [boss trainer, ...]
let bossCount = 0;
// Double battles (two trainers in one TrainerBattle.start, found by build_dex.js from the map events):
// both trainers' Pokémon get one shared label, e.g. "Lass Amy & Lass May", so the calc shows them as one team.
const doubleOf = {};      // trainer section -> [member sections]
const optionalSecs = new Set();   // trainers you can walk past (build_dex.js, from the maps)
try {
  const vm = require('vm');
  const ctx = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join('src', 'dex', 'data.js'), 'utf8'), ctx);
  const splitsFile = path.join('src', 'dex', 'splits.js');
  if (fs.existsSync(splitsFile)) vm.runInNewContext(fs.readFileSync(splitsFile, 'utf8'), ctx);
  const D = ctx.window.UGDEX || {}, LAY = ctx.window.UGSPLITS || { splits: {} };
  const all = D.trainers || [], bosses = all.filter((t) => t.type === 'BOSSRIFT');
  for (const t of all) if (t.optional && !t.boss) optionalSecs.add(t.sec);
  for (const t of all) if (t.battle && t.battle.kind === 'double' && t.battle.members.length > 1) doubleOf[t.sec] = t.battle.members;
  for (const b of bosses) {
    let anchor = null;
    for (const sp of Object.values(LAY.splits || {})) {
      const rows = (sp.trainers || []).filter((r) => r.t === 'trainer');
      const k = rows.findIndex((r) => r.sec === b.sec);
      if (k >= 0) { for (let q = k - 1; q >= 0 && !anchor; q--) if (!/^BOSSRIFT,/.test(rows[q].sec)) anchor = rows[q].sec; break; }
    }
    if (!anchor && b.split > 1) {   // not placed in the dex layout: first thing in its split (right after the previous split's last trainer)
      const prev = all.filter((t) => t.type !== 'BOSSRIFT' && t.split === b.split - 1);
      if (prev.length) anchor = prev[prev.length - 1].sec;
    }
    if (!anchor) {
      const inSplit = all.filter((t) => t.split === b.split && t.type !== 'BOSSRIFT' && !/^LEADER/i.test(t.type));
      if (inSplit.length) anchor = inSplit[inSplit.length - 1].sec;
    }
    if (!anchor) {   // nothing in its split yet (e.g. fought right after a gym): after the last earlier trainer
      const before = all.filter((t) => t.type !== 'BOSSRIFT' && t.split && t.split < b.split);
      const top = Math.max(0, ...before.map((t) => t.split));
      const last = before.filter((t) => t.split === top);
      if (last.length) anchor = last[last.length - 1].sec;
    }
    if (anchor) (bossesAfter[anchor] = bossesAfter[anchor] || []).push(b);
    else warn(`Rift boss ${b.name} has no place in the trainer order, so it was left out.`);
  }
} catch (e) {
  warn(`Rift bosses skipped (build the dex first: node tools/build_dex.js): ${e.message}`);
}

for (const file of pbsFiles('trainers')) {
  for (const sec of parseSections(file)) {
    const [typeId, trainerName, versionStr] = sec.header.split(',');
    const version = parseInt(versionStr || '0', 10);
    const secKey = `${typeId},${trainerName}${version ? ',' + version : ''}`;
    const trLabel = (sk) => {
      const [ty, nm, v] = sk.split(',');
      return `${nameOf(trainerTypesPBS, ty, 'Trainer type')} ${nm}${+(v || 0) > 0 ? ` v${+v}` : ''}`; // no [brackets]: the calc uses them internally
    };
    const label = doubleOf[secKey] ? doubleOf[secKey].map(trLabel).join(' & ') : trLabel(secKey);
    trainerCount++;

    // Pokémon properties follow their "Pokemon =" line; trainer-level lines (LoseText...) are skipped.
    const team = [];
    for (const [key, value] of sec.lines) {
      if (key === 'Pokemon') {
        const [spec, lvl] = list(value);
        team.push({ spec, level: parseInt(lvl, 10), props: {} });
      } else if (POKEMON_KEYS.has(key) && team.length) {
        team[team.length - 1].props[key] = value;
      }
    }
    addTeam(label, team, optionalSecs.has(secKey));
    for (const b of bossesAfter[secKey] || []) {
      bossCount++;
      const f = Object.fromEntries(b.fields);
      const [spec, lvl] = list(f.Pokemon);
      const props = {};
      for (const k of ['Form', 'Moves', 'Ability', 'Item', 'Nature', 'IV', 'EV']) if (f[k]) props[k] = f[k];
      if (f.Cosmic) props.RareForm = f.Cosmic;
      if (f.BossHP) props.BossHP = f.BossHP;
      addTeam(f.BossHP ? `Behemoth ${b.name} x${f.BossHP} HP` : `Rift Boss ${b.name}`, [{ spec, level: parseInt(lvl, 10), props }]);
    }
  }
}

// Universal Gold: a trainer Pokemon holding its own Mega Stone (or knowing the Mega Move) also gets
// its Mega form as an extra entry after the team (a 7th member), since it Mega Evolves in battle.
// The Mega's ability: the Mega form's own ability (Essentials resets it on Mega Evolution);
// if the Mega form doesn't list abilities, the trainer's ability is kept.
function megaFormOf(id, form, itemId, moveIds) {
  for (const [key, f] of Object.entries(formsPBS)) {
    const [fid, num] = key.split(',');
    if (fid !== id || !num || num === '0') continue;
    if (parseInt(f.UnmegaForm || '0', 10) !== form) continue;
    if ((f.MegaStone && f.MegaStone === itemId) || (f.MegaMove && moveIds.includes(f.MegaMove))) {
      return { num: parseInt(num, 10), data: f };
    }
  }
  return null;
}

// The Mega keeps the same ability slot: a Pokemon with its 1st/2nd regular ability gets the Mega's
// 1st/2nd regular ability, one with its Hidden Ability gets the Mega's Hidden Ability.
function megaAbilityFor(id, form, megaData, props) {
  const cur = Object.assign({}, speciesPBS[id] || {}, form ? formsPBS[`${id},${form}`] || {} : {});
  const normal = list(cur.Abilities), hidden = list(cur.HiddenAbilities);
  let slot = props.AbilityIndex ? parseInt(props.AbilityIndex, 10) : 0;
  if (props.Ability) {
    if (normal.includes(props.Ability)) slot = normal.indexOf(props.Ability);
    else if (hidden.includes(props.Ability)) slot = 2 + hidden.indexOf(props.Ability);
  }
  const mNormal = list(megaData.Abilities), mHidden = list(megaData.HiddenAbilities);
  if (slot >= 2) return mHidden[slot - 2] || mHidden[0] || mNormal[0];
  return mNormal[slot] || mNormal[0];
}

function addTeam(label, team, optional) {
    const megas = [];
    for (const mon of team) {
      if (!mon.isMega) {
        let mid = mon.spec, mform = parseInt(mon.props.Form || '0', 10);
        const mi = mid.match(/^(.+)_(\d+)$/);
        if (mi && !speciesPBS[mid]) { mid = mi[1]; if (!mon.props.Form) mform = parseInt(mi[2], 10); }
        const mMoves = mon.props.Moves ? list(mon.props.Moves) : [];
        const mega = megaFormOf(mid, mform, mon.props.Item, mMoves);
        if (mega) {
          const props = Object.assign({}, mon.props, { Form: String(mega.num) });
          const megaAbility = megaAbilityFor(mid, mform, mega.data, mon.props);
          if (megaAbility) props.Ability = megaAbility;
          megas.push({ spec: mid, level: mon.level, props, isMega: true });
        }
      }
    }
    for (const mon of team.concat(megas)) {
      // Species can be written GRIMER_1 instead of using a Form line.
      let id = mon.spec;
      let form = parseInt(mon.props.Form || '0', 10);
      const inline = id.match(/^(.+)_(\d+)$/);
      if (inline && !speciesPBS[id]) {
        id = inline[1];
        if (!mon.props.Form) form = parseInt(inline[2], 10);
      }

      const abilityId = mon.props.Ability ||
        defaultAbility(id, form, mon.props.AbilityIndex ? parseInt(mon.props.AbilityIndex, 10) : 0);
      const moveIds = mon.props.Moves ? list(mon.props.Moves) : defaultMoves(id, form, mon.level);
      if (!mon.props.Moves) warn(`${label}'s ${id} has no Moves line, so its level-up moves were used.`);
      if (!mon.props.Nature) warn(`${label}'s ${id} has no Nature line, so the calc's default nature is used.`);

      const set = { level: mon.level };
      if (abilityId) set.ability = nameOf(abilitiesPBS, abilityId, 'Ability');
      set.moves = moveIds.map((m) => nameOf(movesPBS, m, 'Move'));
      // Hidden Power: UG stores the type per Pokémon (HiddenPower = ICE); without it, perfect IVs give Dark.
      const hpType = (mon.props.HiddenPower || 'DARK').trim().toUpperCase();
      set.moves = set.moves.map((m, i) => (String(moveIds[i]).trim().toUpperCase() === 'HIDDENPOWER')
        ? 'Hidden Power ' + hpType.charAt(0) + hpType.slice(1).toLowerCase() : m);
      if (mon.props.Nature) set.nature = guess(mon.props.Nature);
      if (mon.props.Item) set.item = nameOf(itemsPBS, mon.props.Item, 'Item');
      const rare = RARE_FORMS[(mon.props.RareForm || '').trim().toUpperCase()];
      if (rare) set.rareForm = rare;
      if (rare === 'Universal' && mon.props.SecondAbility) set.ability2 = nameOf(abilitiesPBS, mon.props.SecondAbility, 'Ability');
      set.ivs = statSpread(mon.props.IV, TRAINER_IV);
      set.evs = statSpread(mon.props.EV, TRAINER_EV);
      if (optional) set.optional = true;
      if (parseFloat(mon.props.BossHP) > 1) set.bossHP = parseFloat(mon.props.BossHP);
      set.index = index++;

      const spName = speciesName(id, form);
      setdex[spName] = setdex[spName] || {};
      let setName = label;
      for (let n = 2; setdex[spName][setName]; n++) setName = `${label} (${n})`;
      setdex[spName][setName] = set;
    }
}

// ---------------- Write files ----------------

for (const file of [SETDEX_FILE, SPECIES_FILE]) {
  if (!fs.existsSync(path.dirname(file))) {
    console.error(`Folder ${path.dirname(file)} not found. Run this from your calc folder (universalgoldcalc).`);
    process.exit(1);
  }
}

const setLines = Object.keys(setdex).sort().map((sp) => `${JSON.stringify(sp)}:${JSON.stringify(setdex[sp])}`);
fs.writeFileSync(SETDEX_FILE, `var ${SETDEX_VAR} = {${setLines.join(',\n')}};\n`);

// ---------------- Moves ----------------
// Each move gets the fields that matter for damage. In the calc these are merged over the stock move,
// so stock-only details are kept. The "extra" fields are only
// used for brand-new moves the calc doesn't know, since the stock data already handles those mechanics.

const FLAG_FIELDS = { Contact: 'makesContact', Punching: 'isPunch', Biting: 'isBite', Bomb: 'isBullet',
  Sound: 'isSound', Pulse: 'isPulse', Slicing: 'isSlicing', Wind: 'isWind' };
const TARGETS = { AllNearFoes: 'allAdjacentFoes', AllNearOthers: 'allAdjacent' };

function moveExtras(code) {
  const extra = {};
  if (/^HitTwoToFiveTimes/.test(code)) extra.multihit = [2, 5];
  else if (/^HitTwoTimes/.test(code)) extra.multihit = 2;
  else if (/^HitThreeTimes/.test(code)) extra.multihit = 3;
  else if (/^HitTenTimes/.test(code)) extra.multihit = 10;
  if (/^RecoilQuarterOfDamageDealt/.test(code)) extra.recoil = [1, 4];
  else if (/^RecoilThirdOfDamageDealt/.test(code)) extra.recoil = [33, 100];
  else if (/^RecoilHalfOfDamageDealt/.test(code)) extra.recoil = [1, 2];
  if (/^HealUserByHalfOfDamageDone/.test(code)) extra.drain = [1, 2];
  else if (/^HealUserByThreeQuartersOfDamageDone/.test(code)) extra.drain = [3, 4];
  if (/AlwaysCriticalHit/.test(code)) extra.willCrit = true;
  return extra;
}

const moves = {};
for (const [id, m] of Object.entries(movesPBS)) {
  const flags = list(m.Flags);
  const entry = {
    // The calc has no Stellar type: Stellar moves (Tera Shield) are typeless here
    type: typeName(m.Type) === 'Stellar' ? '???' : typeName(m.Type),
    category: m.Category || 'Status',
    bp: Number(m.Power) || 0,
    priority: Number(m.Priority) || 0,
    // Shown next to the damage: the AI's last tie-break is the move with more PP left
    pp: Number(m.TotalPP) || 0,
  };
  for (const [flag, field] of Object.entries(FLAG_FIELDS)) entry[field] = flags.includes(flag);
  if (TARGETS[m.Target]) entry.target = TARGETS[m.Target];
  // Universal Gold: Sheer Force boosts exactly the moves with an effect chance in moves.txt, as in battle
  if (entry.category !== 'Status') entry.secondaries = Number(m.EffectChance) > 0 ? true : null;
  // Universal Gold: moves that ignore the target's defensive stat changes (Hydrosnipe, like Sacred Sword)
  if (m.FunctionCode === 'IgnoreTargetDefSpDefEvaStatStages') entry.ignoreDefensive = true;
  // Universal Gold moves that reuse a Z-Move / G-Max name are ordinary moves here
  if (/^UG/.test(m.FunctionCode || '')) { entry.isZ = false; entry.isMax = false; }
  const extra = moveExtras(m.FunctionCode || '');
  if (Object.keys(extra).length) entry.extra = extra;
  moves[nameOf(movesPBS, id, 'Move')] = entry;
}

// Items hidden in the dex/calc (tools/hidden_items.txt) are left out of the item list
const hiddenItemsFile = path.join(__dirname, 'hidden_items.txt');
const hiddenItemIds = new Set(fs.existsSync(hiddenItemsFile) ? fs.readFileSync(hiddenItemsFile, 'utf8').split(/\r?\n/).map((l) => l.trim()).filter((l) => l && !l.startsWith('#')) : []);
const itemNames = [...new Set(Object.keys(itemsPBS).filter((id) => !hiddenItemIds.has(id)).map((id) => nameOf(itemsPBS, id, 'Item')))].sort();

// Every ability name: all of abilities.txt plus any used by species or trainers.
const abilityNames = new Set(Object.keys(abilitiesPBS).map((id) => nameOf(abilitiesPBS, id, 'Ability')));
for (const data of Object.values(species)) Object.values(data.abilities).forEach((a) => abilityNames.add(a));
for (const sets of Object.values(setdex)) Object.values(sets).forEach((s) => s.ability && abilityNames.add(s.ability));

const speciesLines = Object.entries(species).map(([name, data]) => `  ${JSON.stringify(name)}: ${JSON.stringify(data)},`);
fs.writeFileSync(SPECIES_FILE,
  '// Generated by tools/convert_pbs.js from Universal Gold\'s PBS files. Don\'t edit by hand: rerun the script.\n' +
  'export const UG_SPECIES: {[name: string]: any} = {\n' + speciesLines.join('\n') + '\n};\n\n' +
  `export const UG_ABILITIES: string[] = ${JSON.stringify([...abilityNames].sort())};\n\n` +
  `export const UG_ITEMS: string[] = ${JSON.stringify(itemNames)};\n\n` +
  `export const UG_HIDDEN_ITEMS: string[] = ${JSON.stringify([...hiddenItemIds].filter((id) => itemsPBS[id]).map((id) => nameOf(itemsPBS, id, 'Item')).sort())};\n\n` +
  'export const UG_MOVES: {[name: string]: any} = {\n' +
  Object.entries(moves).map(([name, data]) => `  ${JSON.stringify(name)}: ${JSON.stringify(data)},`).join('\n') + '\n};\n\n' +
  '// Merges UG_MOVES over a generation\'s move table (used from moves.ts).\n' +
  'export function applyUGMoves(table: {[name: string]: any}) {\n' +
  '  for (const name of Object.keys(UG_MOVES)) {\n' +
  '    const {extra, ...core} = UG_MOVES[name];\n' +
  '    table[name] = table[name] ? Object.assign({}, table[name], core) : Object.assign({}, core, extra);\n' +
  '  }\n' +
  '}\n');

// Which Essentials icon file goes with each calc form name, for tools/copy_icons.ps1.
const iconMap = {};
for (const [key, name] of Object.entries(formNames)) {
  if (!iconMap[name]) iconMap[name] = key.replace(',', '_');
}
fs.writeFileSync(path.join(__dirname, 'icon_map.json'), JSON.stringify(iconMap, null, 1));

// The same for every calc name, base species included, for the rare-form icons
// (Graphics/Pokemon/Cosmic/<Full|Stellar|Nova>/Icons), also used by tools/copy_icons.ps1.
const formIconMap = {};
for (const [id, name] of Object.entries(baseNames)) formIconMap[name] = id;
for (const [key, name] of Object.entries(formNames)) {
  if (!formIconMap[name]) formIconMap[name] = key.replace(',', '_');
}
fs.writeFileSync(path.join(__dirname, 'form_icon_map.json'), JSON.stringify(formIconMap, null, 1));

console.log(`Wrote ${index} Pokémon from ${trainerCount} trainers${bossCount ? ` and ${bossCount} rift boss${bossCount > 1 ? 'es' : ''}` : ''} to ${SETDEX_FILE}`);
console.log(`Wrote ${Object.keys(species).length} species and forms to ${SPECIES_FILE}`);
if (warnings.size) {
  console.log(`\n${warnings.size} warning(s):`);
  [...warnings].slice(0, 40).forEach((w) => console.log(`  - ${w}`));
  if (warnings.size > 40) console.log(`  ...and ${warnings.size - 40} more.`);
}

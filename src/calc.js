import { POKEMON_DATA } from "../data/pokemon.js";

export const DEFAULT_EXAMPLE =
  "Pivots > Route 1: Caterpie, Kangaskhan | Route 2: Shedinja, Qwilfish, Duskull, Delcatty | Route 22: Gulpin, Sealeo, Horsea | Viridian Forest: Metang, Gardevoir, Tropius, Croconaw, Jumpluff";

/**
 * Normalize a Pokémon name for forgiving lookup.
 */
export function normalizeName(raw) {
  return String(raw || "")
    .toLowerCase()
    .replace(/♀/g, "f")
    .replace(/♂/g, "m")
    .replace(/['’`.:-]/g, "")
    .replace(/\s+/g, "")
    .trim();
}

// Build lookup map + aliases
const BY_NORM = new Map();
for (const mon of POKEMON_DATA) {
  BY_NORM.set(normalizeName(mon.name), mon);
}

// Common shorthand & chat aliases
const ALIASES = {
  nidoranf: "nidoranf",
  nidoranfemale: "nidoranf",
  nidoranm: "nidoranm",
  nidoranmale: "nidoranm",
  mrmime: "mrmime",
  mimejr: "mimejr",
  farfetchd: "farfetchd",
  hooh: "hooh",
  porygon2: "porygon2",
  porygonz: "porygonz",
  deoxysnormal: "deoxys",
  deoxysattack: "deoxys",
  deoxysdefense: "deoxys",
  deoxysspeed: "deoxys",
  wormadamplant: "wormadam",
  wormadamsandy: "wormadam",
  wormadamtrash: "wormadam",
  giratinaaltered: "giratina",
  giratinaorigin: "giratina",
  shayminland: "shaymin",
  shayminsky: "shaymin",
  rotomheat: "rotom",
  rotomwash: "rotom",
  rotomfrost: "rotom",
  rotomfan: "rotom",
  rotommow: "rotom",
};

for (const [alias, target] of Object.entries(ALIASES)) {
  const found = BY_NORM.get(target);
  if (found) BY_NORM.set(alias, found);
}

export function findPokemon(name) {
  const norm = normalizeName(name);
  if (!norm) return null;
  return BY_NORM.get(norm) || null;
}

/**
 * Simple Levenshtein distance for typo suggestions.
 */
function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev = new Array(n + 1);
  let curr = new Array(n + 1);
  for (let j = 0; j <= n; j++) prev[j] = j;
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    [prev, curr] = [curr, prev];
  }
  return prev[n];
}

export function suggestPokemon(rawName, limit = 3) {
  const norm = normalizeName(rawName);
  if (!norm) return [];
  const scored = [];
  for (const mon of POKEMON_DATA) {
    const target = normalizeName(mon.name);
    let dist = levenshtein(norm, target);
    if (target.startsWith(norm) || norm.startsWith(target)) {
      dist = Math.max(0, dist - 2);
    }
    scored.push({ mon, dist });
  }
  scored.sort((a, b) => a.dist - b.dist || a.mon.id - b.mon.id);
  return scored
    .filter((s) => s.dist <= Math.max(3, Math.floor(norm.length * 0.45)))
    .slice(0, limit)
    .map((s) => s.mon);
}

/**
 * Exact Generation 3 (pret/pokefirered atk23_getexp) & Gen 4 wild solo integer EXP formula.
 *
 * exp = max(1, floor((baseExp * level) / 7))
 */
export function calcExp(baseExp, level) {
  const lv = Math.max(1, Math.min(100, Math.floor(level)));
  return Math.max(1, Math.floor((baseExp * lv) / 7));
}

/**
 * Gen 3 total EXP required to reach a given level for each growth rate.
 * Matches pret/pokefirered src/data/pokemon/experience_tables.h.
 */
export function expForLevel(level, growthRate = "medium_fast") {
  const n = Math.max(1, Math.min(100, Math.floor(level)));
  if (n <= 1) return 0;
  const n3 = n * n * n;

  switch (growthRate) {
    case "fast":
      return Math.floor((4 * n3) / 5);
    case "medium_fast":
      return n3;
    case "medium_slow":
      return Math.max(
        0,
        Math.floor((6 * n3) / 5) - 15 * n * n + 100 * n - 140
      );
    case "slow":
      return Math.floor((5 * n3) / 4);
    case "erratic":
      if (n <= 50) return Math.floor((n3 * (100 - n)) / 50);
      if (n <= 68) return Math.floor((n3 * (150 - n)) / 100);
      if (n <= 98) return Math.floor((n3 * Math.floor((1911 - 10 * n) / 3)) / 500);
      return Math.floor((n3 * (160 - n)) / 100);
    case "fluctuating":
      if (n <= 15) return Math.floor((n3 * (Math.floor((n + 1) / 3) + 24)) / 50);
      if (n <= 36) return Math.floor((n3 * (n + 14)) / 50);
      return Math.floor((n3 * (Math.floor(n / 2) + 32)) / 50);
    default:
      return n3;
  }
}

export function simulateLevelGain(startLevel, gainedExp, growthRate = "medium_fast") {
  const startLv = Math.max(1, Math.min(100, Math.floor(startLevel)));
  const startTotal = expForLevel(startLv, growthRate);
  const newTotal = startTotal + Math.max(0, Math.floor(gainedExp));

  let endLv = startLv;
  while (endLv < 100 && expForLevel(endLv + 1, growthRate) <= newTotal) {
    endLv++;
  }

  const currFloor = expForLevel(endLv, growthRate);
  const nextFloor = endLv < 100 ? expForLevel(endLv + 1, growthRate) : currFloor;
  const intoLevel = newTotal - currFloor;
  const neededForNext = endLv < 100 ? nextFloor - currFloor : 0;
  const remaining = endLv < 100 ? nextFloor - newTotal : 0;
  const pct =
    endLv >= 100 || neededForNext <= 0
      ? 100
      : Math.min(100, Math.round((intoLevel / neededForNext) * 100));

  return {
    startLv,
    endLv,
    levelsGained: endLv - startLv,
    gainedExp,
    intoLevel,
    neededForNext,
    remaining,
    pct,
  };
}

export const GROWTH_LABELS = {
  erratic: "Erratic (600k)",
  fast: "Fast (800k)",
  medium_fast: "Medium Fast (1M)",
  medium_slow: "Medium Slow (1.05M)",
  slow: "Slow (1.25M)",
  fluctuating: "Fluctuating (1.64M)",
};

/**
 * Parse a pivot string such as:
 * "Pivots > Route 1: Caterpie, Kangaskhan | Route 2: Shedinja, Qwilfish | ..."
 * Also handles newlines, semicolons, chat username prefixes, or a bare list of mons.
 */
export function parsePivotInput(rawInput) {
  const text = String(rawInput || "").trim();
  if (!text) {
    return { routes: [], entries: [], unknown: [] };
  }

  // Strip optional leading prefix like "User: Pivots >" or "Pivots >" or "Early Pivots:"
  let cleaned = text
    .replace(/^.*?\bpivots?\s*[>:-]\s*/i, "")
    .trim();

  // Split into route segments by |, ;, or newline
  const rawSegments = cleaned
    .split(/\s*[|;\r\n]+\s*/)
    .map((s) => s.trim())
    .filter(Boolean);

  const routes = [];
  const entries = [];
  const unknown = [];
  let routeOrder = 0;

  for (const seg of rawSegments) {
    let routeName = "Pivots";
    let monListStr = seg;

    // Check for "Route Name: Mon1, Mon2" (only split on first colon if left side isn't a bare mon)
    const colonIdx = seg.indexOf(":");
    if (colonIdx !== -1) {
      const left = seg.slice(0, colonIdx).trim();
      const right = seg.slice(colonIdx + 1).trim();
      if (left && right) {
        routeName = left;
        monListStr = right;
      }
    }

    const rawMons = monListStr
      .split(/\s*,\s*/)
      .map((s) => s.replace(/\s*\(.*?\)\s*/g, "").trim()) // strip optional "(Lv 5)" or notes
      .filter(Boolean);

    if (rawMons.length === 0) continue;

    let routeObj = routes.find(
      (r) => r.name.toLowerCase() === routeName.toLowerCase()
    );
    if (!routeObj) {
      routeObj = {
        name: routeName,
        index: routeOrder++,
        entries: [],
      };
      routes.push(routeObj);
    }

    for (const rawMon of rawMons) {
      const mon = findPokemon(rawMon);
      if (mon) {
        const entry = {
          uid: `${routeObj.index}-${mon.id}-${entries.length}`,
          route: routeObj.name,
          routeIndex: routeObj.index,
          rawName: rawMon,
          pokemon: mon,
        };
        entries.push(entry);
        routeObj.entries.push(entry);
      } else {
        unknown.push({
          raw: rawMon,
          route: routeObj.name,
          suggestions: suggestPokemon(rawMon, 3),
        });
      }
    }
  }

  // Filter out routes that ended up with zero valid entries
  const validRoutes = routes.filter((r) => r.entries.length > 0);
  return { routes: validRoutes, entries, unknown };
}

/**
 * Sprite URL from PokeAPI Sprites (Gen 3 FireRed/LeafGreen for #1-386, Gen 4 Platinum for #387-493,
 * with automatic fallback to standard pixel sprite in UI).
 */
export function getSpriteUrl(pokemon) {
  return `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/${pokemon.id}.png`;
}

export { POKEMON_DATA };

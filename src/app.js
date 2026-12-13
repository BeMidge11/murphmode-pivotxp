import {
  DEFAULT_EXAMPLE,
  POKEMON_DATA,
  calcExp,
  findPokemon,
  getSpriteUrl,
  parsePivotInput,
  simulateLevelGain,
} from "./calc.js";

const FALLBACK_SPRITE =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 36 36'%3E%3Ccircle cx='18' cy='18' r='13' fill='none' stroke='%2364748b' stroke-width='2'/%3E%3Cpath d='M5 18h26' stroke='%2364748b' stroke-width='2'/%3E%3Ccircle cx='18' cy='18' r='4' fill='%2310b981'/%3E%3C/svg%3E";

const state = {
  input: DEFAULT_EXAMPLE,
  minLevel: 3,
  maxLevel: 9,
  viewMode: "ranked", // "ranked" | "grouped"
  routeFilter: "ALL",
  sortKey: "baseExp", // "baseExp" | "name" | "route" | "bst" | "lv:N"
  sortDir: "desc", // "asc" | "desc"
  tally: [], // [{ key, uid, mon, route, level }]
  starterLevel: 5,
  growthRate: "medium_fast",
};

const els = {
  pivotInput: document.getElementById("pivotInput"),
  unknownBar: document.getElementById("unknownBar"),
  minLevel: document.getElementById("minLevel"),
  maxLevel: document.getElementById("maxLevel"),
  presetBtns: Array.from(document.querySelectorAll(".pill-btn[data-min]")),
  btnPaste: document.getElementById("btnPaste"),
  btnExample: document.getElementById("btnExample"),
  btnShare: document.getElementById("btnShare"),
  btnClear: document.getElementById("btnClear"),
  btnFormula: document.getElementById("btnFormula"),
  formulaDrawer: document.getElementById("formulaDrawer"),
  btnTheme: document.getElementById("btnTheme"),
  highlightsSection: document.getElementById("highlightsSection"),
  viewRanked: document.getElementById("viewRanked"),
  viewGrouped: document.getElementById("viewGrouped"),
  routeFilters: document.getElementById("routeFilters"),
  btnCopySummary: document.getElementById("btnCopySummary"),
  xpTable: document.getElementById("xpTable"),
  xpTableHead: document.getElementById("xpTableHead"),
  xpTableBody: document.getElementById("xpTableBody"),
  emptyState: document.getElementById("emptyState"),
  btnEmptyExample: document.getElementById("btnEmptyExample"),
  tallyChips: document.getElementById("tallyChips"),
  btnAutoBestRoute: document.getElementById("btnAutoBestRoute"),
  btnClearTally: document.getElementById("btnClearTally"),
  starterSearch: document.getElementById("starterSearch"),
  starterList: document.getElementById("starterList"),
  growthRateSelect: document.getElementById("growthRateSelect"),
  starterLevel: document.getElementById("starterLevel"),
  simOutput: document.getElementById("simOutput"),
  toast: document.getElementById("toast"),
};

let parsedCache = { routes: [], entries: [], unknown: [] };
let toastTimer = null;

function esc(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function showToast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove("show");
  }, 2200);
}

function getLevels() {
  let lo = Math.max(1, Math.min(100, parseInt(state.minLevel, 10) || 3));
  let hi = Math.max(1, Math.min(100, parseInt(state.maxLevel, 10) || 9));
  if (lo > hi) [lo, hi] = [hi, lo];
  if (hi - lo > 19) hi = lo + 19; // cap at 20 columns for clean UI
  const levels = [];
  for (let lv = lo; lv <= hi; lv++) levels.push(lv);
  return levels;
}

function routeColorClass(routeIndex) {
  return `route-c${routeIndex % 6}`;
}

function typeClass(t) {
  return `t-${t.toLowerCase()}`;
}

function heatStyle(val, minVal, maxVal) {
  if (maxVal <= minVal) {
    return "rgba(16, 185, 129, 0.22)";
  }
  const ratio = Math.max(0, Math.min(1, (val - minVal) / (maxVal - minVal)));
  // Subtle emerald ramp so top yields pop without sacrificing readability
  const isLight = document.documentElement.getAttribute("data-theme") === "light";
  const alpha = isLight ? 0.04 + ratio * 0.26 : 0.04 + ratio * 0.34;
  return `rgba(16, 185, 129, ${alpha.toFixed(3)})`;
}

function computeEntriesWithXp(entries, levels) {
  return entries.map((entry) => {
    const xpByLevel = {};
    let sum = 0;
    for (const lv of levels) {
      const xp = calcExp(entry.pokemon.baseExp, lv);
      xpByLevel[lv] = xp;
      sum += xp;
    }
    const avgXp = levels.length ? sum / levels.length : 0;
    const minXp = xpByLevel[levels[0]] ?? 0;
    const maxXp = xpByLevel[levels[levels.length - 1]] ?? 0;
    return {
      ...entry,
      xpByLevel,
      avgXp,
      minXp,
      maxXp,
    };
  });
}

function sortRows(rows) {
  const dir = state.sortDir === "asc" ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (state.sortKey === "name") {
      return a.pokemon.name.localeCompare(b.pokemon.name) * dir;
    }
    if (state.sortKey === "route") {
      const rCmp = (a.routeIndex - b.routeIndex) * dir;
      return rCmp !== 0 ? rCmp : b.pokemon.baseExp - a.pokemon.baseExp;
    }
    if (state.sortKey === "bst") {
      const d = (a.pokemon.bst - b.pokemon.bst) * dir;
      return d !== 0 ? d : b.pokemon.baseExp - a.pokemon.baseExp;
    }
    if (state.sortKey.startsWith("lv:")) {
      const lv = Number(state.sortKey.slice(3));
      const d = ((a.xpByLevel[lv] || 0) - (b.xpByLevel[lv] || 0)) * dir;
      return d !== 0 ? d : b.pokemon.baseExp - a.pokemon.baseExp;
    }
    // Default: baseExp
    const d = (a.pokemon.baseExp - b.pokemon.baseExp) * dir;
    return d !== 0 ? d : a.pokemon.name.localeCompare(b.pokemon.name);
  });
}

function renderUnknownBar(unknown) {
  if (!unknown.length) {
    els.unknownBar.classList.add("hidden");
    els.unknownBar.innerHTML = "";
    return;
  }

  els.unknownBar.classList.remove("hidden");
  const itemsHtml = unknown
    .map((u, idx) => {
      const fixes = u.suggestions
        .map(
          (mon) =>
            `<button class="fix-btn" type="button" data-unknown-idx="${idx}" data-fix="${esc(
              mon.name
            )}">Use ${esc(mon.name)}</button>`
        )
        .join("");
      return `
        <span class="unknown-item">
          <span>Unknown:</span>
          <span class="unknown-raw">${esc(u.raw)}</span>
          ${fixes || '<span style="color:var(--text-dim)">(no close match)</span>'}
        </span>
      `;
    })
    .join("");

  els.unknownBar.innerHTML = itemsHtml;

  els.unknownBar.querySelectorAll(".fix-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const u = unknown[Number(btn.dataset.unknownIdx)];
      const replacement = btn.dataset.fix;
      if (!u || !replacement) return;
      // Replace first exact occurrence of the unknown token in textarea
      const escapedRaw = u.raw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(`(?<![A-Za-z0-9])${escapedRaw}(?![A-Za-z0-9])`, "i");
      state.input = state.input.replace(re, replacement);
      els.pivotInput.value = state.input;
      renderAll();
      showToast(`Replaced "${u.raw}" with ${replacement}`);
    });
  });
}

function renderHighlights(allRows, routes, levels) {
  if (!allRows.length) {
    els.highlightsSection.innerHTML = "";
    els.highlightsSection.classList.add("hidden");
    return;
  }

  els.highlightsSection.classList.remove("hidden");

  const ranked = [...allRows].sort(
    (a, b) => b.pokemon.baseExp - a.pokemon.baseExp || a.routeIndex - b.routeIndex
  );
  const top = ranked[0];
  const runnerUp = ranked[1];
  const overallAvg =
    allRows.reduce((acc, r) => acc + r.avgXp, 0) / allRows.length;
  const pctAboveAvg =
    overallAvg > 0 ? Math.round(((top.avgXp - overallAvg) / overallAvg) * 100) : 0;

  const loLv = levels[0];
  const hiLv = levels[levels.length - 1];
  const levelLabel = loLv === hiLv ? `Lv ${loLv}` : `Lv ${loLv}–${hiLv}`;

  const typesHtml = top.pokemon.types
    .map((t) => `<span class="type-pill ${typeClass(t)}">${esc(t)}</span>`)
    .join("");

  const winnerHtml = `
    <div class="winner-card">
      <div class="winner-top">
        <span class="crown-badge">★ #1 Best Free XP</span>
        <span class="route-badge ${routeColorClass(top.routeIndex)}">${esc(top.route)}</span>
      </div>
      <div class="winner-main">
        <img class="winner-sprite" src="${getSpriteUrl(top.pokemon)}" alt="${esc(
          top.pokemon.name
        )}" onerror="this.onerror=null;this.src='${FALLBACK_SPRITE}'" />
        <div>
          <h2 class="winner-name">${esc(top.pokemon.name)}</h2>
          <div class="winner-meta">
            ${typesHtml}
            <span class="bst-tag">BST ${top.pokemon.bst}</span>
          </div>
        </div>
      </div>
      <div class="winner-stats">
        <div class="stat-box">
          <span class="micro-label">Base EXP</span>
          <div class="stat-val">${top.pokemon.baseExp}</div>
        </div>
        <div class="stat-box">
          <span class="micro-label">${levelLabel} Yield</span>
          <div class="stat-val accent">${
            loLv === hiLv ? `${top.minXp}` : `${top.minXp}–${top.maxXp}`
          }</div>
        </div>
        <div class="stat-box">
          <span class="micro-label">vs Pivot Avg</span>
          <div class="stat-val">+${pctAboveAvg}%</div>
        </div>
      </div>
      ${
        runnerUp
          ? `<div style="font-size:0.76rem;color:var(--text-muted)">Next best: <strong style="color:var(--text)">${esc(
              runnerUp.pokemon.name
            )}</strong> (${esc(runnerUp.route)}, Base ${runnerUp.pokemon.baseExp}, ${
              runnerUp.minXp
            }–${runnerUp.maxXp} XP)</div>`
          : ""
      }
    </div>
  `;

  const routeCardsHtml = routes
    .map((route) => {
      const routeRows = allRows.filter((r) => r.routeIndex === route.index);
      if (!routeRows.length) return "";
      routeRows.sort((a, b) => b.pokemon.baseExp - a.pokemon.baseExp);
      const best = routeRows[0];
      const routeAvg = Math.round(
        routeRows.reduce((s, r) => s + r.avgXp, 0) / routeRows.length
      );
      const isActive = state.routeFilter === route.name;

      return `
        <button class="route-pick-card ${isActive ? "active-filter" : ""}" type="button" data-route-pick="${esc(
          route.name
        )}" title="Click to filter by ${esc(route.name)}">
          <div class="route-pick-head">
            <span class="route-badge ${routeColorClass(route.index)}">${esc(route.name)}</span>
            <span class="route-count">${routeRows.length} mon${routeRows.length === 1 ? "" : "s"}</span>
          </div>
          <div class="route-pick-mon">
            <img src="${getSpriteUrl(best.pokemon)}" alt="${esc(
              best.pokemon.name
            )}" onerror="this.onerror=null;this.src='${FALLBACK_SPRITE}'" />
            <div>
              <div class="route-pick-mon-name">${esc(best.pokemon.name)}</div>
              <div class="route-pick-range">${
                loLv === hiLv ? `${best.minXp} XP` : `${best.minXp}–${best.maxXp} XP`
              }</div>
            </div>
          </div>
          <div class="route-pick-foot">
            <span>Base ${best.pokemon.baseExp}</span>
            <span>Route avg ~${routeAvg} XP</span>
          </div>
        </button>
      `;
    })
    .join("");

  els.highlightsSection.innerHTML = `
    ${winnerHtml}
    <div class="route-picks-grid">${routeCardsHtml}</div>
  `;

  els.highlightsSection.querySelectorAll(".route-pick-card").forEach((card) => {
    card.addEventListener("click", () => {
      const routeName = card.dataset.routePick;
      state.routeFilter = state.routeFilter === routeName ? "ALL" : routeName;
      renderAll();
    });
  });
}

function renderRouteFilters(routes, totalCount) {
  if (routes.length <= 1) {
    els.routeFilters.innerHTML = "";
    return;
  }

  const pills = [
    `<button class="filter-pill ${state.routeFilter === "ALL" ? "active" : ""}" type="button" data-filter="ALL">All (${totalCount})</button>`,
    ...routes.map(
      (r) =>
        `<button class="filter-pill ${
          state.routeFilter === r.name ? "active" : ""
        }" type="button" data-filter="${esc(r.name)}">${esc(r.name)} (${
          r.entries.length
        })</button>`
    ),
  ];

  els.routeFilters.innerHTML = pills.join("");
  els.routeFilters.querySelectorAll(".filter-pill").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.routeFilter = btn.dataset.filter;
      renderAll();
    });
  });
}

function sortIndicator(key) {
  if (state.sortKey !== key) return "";
  return `<span class="sort-ind">${state.sortDir === "desc" ? "↓" : "↑"}</span>`;
}

function renderTable(allRows, routes, levels) {
  if (!allRows.length) {
    els.xpTable.classList.add("hidden");
    els.emptyState.classList.remove("hidden");
    return;
  }

  els.xpTable.classList.remove("hidden");
  els.emptyState.classList.add("hidden");

  // Validate route filter still exists
  if (
    state.routeFilter !== "ALL" &&
    !routes.some((r) => r.name === state.routeFilter)
  ) {
    state.routeFilter = "ALL";
  }

  const filtered =
    state.routeFilter === "ALL"
      ? allRows
      : allRows.filter((r) => r.route === state.routeFilter);

  // Compute global min/max XP for consistent heat shading across visible table
  let minXp = Infinity;
  let maxXp = -Infinity;
  for (const row of filtered) {
    for (const lv of levels) {
      const v = row.xpByLevel[lv];
      if (v < minXp) minXp = v;
      if (v > maxXp) maxXp = v;
    }
  }

  // Selected tally keys set
  const selectedKeys = new Set(state.tally.map((t) => t.key));

  // Header
  const levelHeaders = levels
    .map(
      (lv) =>
        `<th class="lv-col sortable" data-sort="lv:${lv}" title="Sort by Lv ${lv} XP">Lv ${lv}${sortIndicator(
          `lv:${lv}`
        )}</th>`
    )
    .join("");

  els.xpTableHead.innerHTML = `
    <tr>
      <th class="rank-cell">#</th>
      <th class="sortable" data-sort="name">Pokémon${sortIndicator("name")}</th>
      <th class="sortable" data-sort="route">Route${sortIndicator("route")}</th>
      <th class="num sortable" data-sort="baseExp">Base${sortIndicator("baseExp")}</th>
      ${levelHeaders}
      <th class="num">Avg</th>
    </tr>
  `;

  els.xpTableHead.querySelectorAll("th.sortable").forEach((th) => {
    th.addEventListener("click", () => {
      const key = th.dataset.sort;
      if (state.sortKey === key) {
        state.sortDir = state.sortDir === "desc" ? "asc" : "desc";
      } else {
        state.sortKey = key;
        state.sortDir = key === "name" || key === "route" ? "asc" : "desc";
      }
      renderAll();
    });
  });

  // Compute global rank by Base EXP (1-based)
  const sortedByExp = [...allRows].sort(
    (a, b) => b.pokemon.baseExp - a.pokemon.baseExp || a.routeIndex - b.routeIndex
  );
  const rankMap = new Map();
  sortedByExp.forEach((r, i) => rankMap.set(r.uid, i + 1));

  const renderMonRow = (row, displayRank, isBestInGroup = false) => {
    const typesHtml = row.pokemon.types
      .map((t) => `<span class="type-pill ${typeClass(t)}">${esc(t)}</span>`)
      .join("");

    const shedinjaTag =
      row.pokemon.id === 292
        ? `<span class="special-tag" title="Shedinja always has 1 HP (Wonder Guard)">1 HP</span>`
        : "";

    const rankClass =
      displayRank === 1
        ? "rank-1"
        : displayRank <= 3
        ? `rank-${displayRank}`
        : "";

    const xpCells = levels
      .map((lv) => {
        const val = row.xpByLevel[lv];
        const bg = heatStyle(val, minXp, maxXp);
        const key = `${row.uid}@${lv}`;
        const sel = selectedKeys.has(key) ? "selected" : "";
        return `
          <td class="xp-cell">
            <button
              class="xp-btn ${sel}"
              type="button"
              style="--heat-bg:${bg}"
              data-uid="${esc(row.uid)}"
              data-lv="${lv}"
              title="Add/remove ${esc(row.pokemon.name)} Lv ${lv} (${val} XP) in Free XP Tally"
            >${val}</button>
          </td>
        `;
      })
      .join("");

    return `
      <tr class="mon-row ${isBestInGroup || displayRank === 1 ? "top-pick-row" : ""}">
        <td class="rank-cell ${rankClass}">${displayRank}</td>
        <td>
          <div class="mon-cell">
            <img class="mon-sprite" src="${getSpriteUrl(row.pokemon)}" alt="${esc(
              row.pokemon.name
            )}" loading="lazy" onerror="this.onerror=null;this.src='${FALLBACK_SPRITE}'" />
            <div class="mon-info">
              <div class="mon-name-row">
                <span class="mon-name">${esc(row.pokemon.name)}</span>
                ${shedinjaTag}
              </div>
              <div class="mon-sub-row">
                ${typesHtml}
                <span class="bst-tag">BST ${row.pokemon.bst}</span>
              </div>
            </div>
          </div>
        </td>
        <td>
          <span class="route-badge ${routeColorClass(row.routeIndex)}">${esc(row.route)}</span>
        </td>
        <td class="num base-cell">${row.pokemon.baseExp}</td>
        ${xpCells}
        <td class="num avg-cell">${Math.round(row.avgXp)}</td>
      </tr>
    `;
  };

  const colSpan = 5 + levels.length;

  if (state.viewMode === "grouped") {
    const visibleRoutes =
      state.routeFilter === "ALL"
        ? routes
        : routes.filter((r) => r.name === state.routeFilter);

    const htmlParts = [];
    for (const route of visibleRoutes) {
      const groupRows = sortRows(
        filtered.filter((r) => r.routeIndex === route.index)
      );
      if (!groupRows.length) continue;

      const bestInRoute = [...groupRows].sort(
        (a, b) => b.pokemon.baseExp - a.pokemon.baseExp
      )[0];
      const routeAvg = Math.round(
        groupRows.reduce((s, r) => s + r.avgXp, 0) / groupRows.length
      );

      htmlParts.push(`
        <tr class="group-row">
          <td colspan="${colSpan}">
            <div class="group-row-inner">
              <span class="route-badge ${routeColorClass(route.index)}">${esc(route.name)}</span>
              <span class="group-stats">
                Best: <strong>${esc(bestInRoute.pokemon.name)}</strong> (${bestInRoute.minXp}–${bestInRoute.maxXp} XP) · Route Avg: ~${routeAvg} XP
              </span>
            </div>
          </td>
        </tr>
      `);

      groupRows.forEach((row, idx) => {
        htmlParts.push(
          renderMonRow(
            row,
            idx + 1,
            row.uid === bestInRoute.uid
          )
        );
      });
    }
    els.xpTableBody.innerHTML = htmlParts.join("");
  } else {
    const sorted = sortRows(filtered);
    els.xpTableBody.innerHTML = sorted
      .map((row) => renderMonRow(row, rankMap.get(row.uid)))
      .join("");
  }

  // Bind clickable XP cells for tally
  const byUid = new Map(allRows.map((r) => [r.uid, r]));
  els.xpTableBody.querySelectorAll(".xp-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const uid = btn.dataset.uid;
      const lv = Number(btn.dataset.lv);
      const row = byUid.get(uid);
      if (!row) return;

      const key = `${uid}@${lv}`;
      const existingIdx = state.tally.findIndex((t) => t.key === key);
      if (existingIdx !== -1) {
        state.tally.splice(existingIdx, 1);
      } else {
        state.tally.push({
          key,
          uid,
          mon: row.pokemon,
          route: row.route,
          level: lv,
        });
      }
      renderAll();
    });
  });
}

function renderTally() {
  let totalXp = 0;

  if (!state.tally.length) {
    els.tallyChips.innerHTML =
      '<span class="tally-placeholder">No kills selected yet — click any Lv cell in the table to add it here.</span>';
  } else {
    const chipsHtml = state.tally
      .map((item, idx) => {
        const xp = calcExp(item.mon.baseExp, item.level);
        totalXp += xp;
        return `
          <span class="tally-chip">
            <span>${esc(item.mon.name)} Lv ${item.level}</span>
            <span class="tally-chip-xp">+${xp}</span>
            <button class="tally-chip-remove" type="button" data-remove-idx="${idx}" aria-label="Remove ${esc(
              item.mon.name
            )}">&times;</button>
          </span>
        `;
      })
      .join("");
    els.tallyChips.innerHTML = chipsHtml;

    els.tallyChips.querySelectorAll(".tally-chip-remove").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.dataset.removeIdx);
        state.tally.splice(idx, 1);
        renderAll();
      });
    });
  }

  const sim = simulateLevelGain(state.starterLevel, totalXp, state.growthRate);
  const lvUpText =
    sim.levelsGained > 0
      ? `<span class="sim-level-up">Lv ${sim.startLv} → Lv ${sim.endLv} (+${sim.levelsGained} Lv!)</span>`
      : `<span>Lv ${sim.startLv} (${sim.pct}% to Lv ${Math.min(100, sim.startLv + 1)})</span>`;

  const subtext =
    sim.endLv >= 100
      ? "Max Level (Lv 100) reached."
      : `${sim.intoLevel} / ${sim.neededForNext} XP into Lv ${sim.endLv} · ${sim.remaining} XP to Lv ${sim.endLv + 1}`;

  els.simOutput.innerHTML = `
    <div class="sim-summary-row">
      <span class="sim-total-xp">+${totalXp.toLocaleString()} XP</span>
      <span class="sim-level-res">${lvUpText}</span>
    </div>
    <div class="xp-bar-track" aria-hidden="true">
      <div class="xp-bar-fill" style="width:${sim.pct}%"></div>
    </div>
    <div class="sim-subtext">${subtext}</div>
  `;
}

function syncControlsUI() {
  els.viewRanked.classList.toggle("active", state.viewMode === "ranked");
  els.viewGrouped.classList.toggle("active", state.viewMode === "grouped");

  els.presetBtns.forEach((btn) => {
    const active =
      Number(btn.dataset.min) === Number(state.minLevel) &&
      Number(btn.dataset.max) === Number(state.maxLevel);
    btn.classList.toggle("active", active);
  });
}

function renderAll() {
  syncControlsUI();
  parsedCache = parsePivotInput(state.input);
  const levels = getLevels();
  const allRows = computeEntriesWithXp(parsedCache.entries, levels);

  renderUnknownBar(parsedCache.unknown);
  renderHighlights(allRows, parsedCache.routes, levels);
  renderRouteFilters(parsedCache.routes, allRows.length);
  renderTable(allRows, parsedCache.routes, levels);
  renderTally();
}

function buildCopySummary() {
  const levels = getLevels();
  const allRows = computeEntriesWithXp(parsedCache.entries, levels);
  if (!allRows.length) return "";

  const sorted = [...allRows].sort(
    (a, b) => b.pokemon.baseExp - a.pokemon.baseExp
  );

  const header = `Pivot XP (Wild Solo, Lv ${levels[0]}-${levels[levels.length - 1]})`;
  const lines = sorted.map((r, i) => {
    const vals = levels.map((lv) => r.xpByLevel[lv]).join("/");
    return `${i + 1}. ${r.pokemon.name} (${r.route}) [Base ${r.pokemon.baseExp}]: ${vals}`;
  });
  return [header, ...lines].join("\n");
}

function loadFromUrlHash() {
  const params = new URLSearchParams(window.location.hash.replace(/^#/, ""));
  const p = params.get("p");
  if (p) {
    state.input = p;
  }
  const min = parseInt(params.get("min"), 10);
  const max = parseInt(params.get("max"), 10);
  if (!Number.isNaN(min) && min >= 1 && min <= 100) state.minLevel = min;
  if (!Number.isNaN(max) && max >= 1 && max <= 100) state.maxLevel = max;
}

function populateStarterDatalist() {
  const frag = document.createDocumentFragment();
  for (const mon of POKEMON_DATA) {
    const opt = document.createElement("option");
    opt.value = mon.name;
    frag.appendChild(opt);
  }
  els.starterList.appendChild(frag);
}

function initEvents() {
  els.pivotInput.addEventListener("input", () => {
    state.input = els.pivotInput.value;
    state.tally = [];
    renderAll();
  });

  els.minLevel.addEventListener("input", () => {
    state.minLevel = parseInt(els.minLevel.value, 10) || 1;
    renderAll();
  });

  els.maxLevel.addEventListener("input", () => {
    state.maxLevel = parseInt(els.maxLevel.value, 10) || 9;
    renderAll();
  });

  els.presetBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      state.minLevel = Number(btn.dataset.min);
      state.maxLevel = Number(btn.dataset.max);
      els.minLevel.value = String(state.minLevel);
      els.maxLevel.value = String(state.maxLevel);
      renderAll();
    });
  });

  els.viewRanked.addEventListener("click", () => {
    state.viewMode = "ranked";
    renderAll();
  });

  els.viewGrouped.addEventListener("click", () => {
    state.viewMode = "grouped";
    renderAll();
  });

  els.btnPaste.addEventListener("click", async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip && clip.trim()) {
        state.input = clip.trim();
        els.pivotInput.value = state.input;
        state.tally = [];
        state.routeFilter = "ALL";
        renderAll();
        showToast("Pasted pivots from clipboard!");
      } else {
        showToast("Clipboard is empty.");
      }
    } catch {
      els.pivotInput.focus();
      showToast("Use Ctrl+V to paste into the box.");
    }
  });

  const loadExample = () => {
    state.input = DEFAULT_EXAMPLE;
    els.pivotInput.value = state.input;
    state.minLevel = 3;
    state.maxLevel = 9;
    els.minLevel.value = "3";
    els.maxLevel.value = "9";
    state.routeFilter = "ALL";
    state.tally = [];
    renderAll();
    showToast("Loaded example pivots.");
  };

  els.btnExample.addEventListener("click", loadExample);
  els.btnEmptyExample.addEventListener("click", loadExample);

  els.btnClear.addEventListener("click", () => {
    state.input = "";
    els.pivotInput.value = "";
    state.tally = [];
    state.routeFilter = "ALL";
    renderAll();
    els.pivotInput.focus();
  });

  els.btnShare.addEventListener("click", async () => {
    const params = new URLSearchParams();
    params.set("p", state.input.trim());
    params.set("min", String(state.minLevel));
    params.set("max", String(state.maxLevel));
    const url = `${window.location.origin}${window.location.pathname}#${params.toString()}`;
    window.history.replaceState(null, "", `#${params.toString()}`);
    try {
      await navigator.clipboard.writeText(url);
      showToast("Shareable link copied to clipboard!");
    } catch {
      showToast("Updated URL hash — copy from address bar.");
    }
  });

  els.btnCopySummary.addEventListener("click", async () => {
    const text = buildCopySummary();
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      showToast("Copied ranked XP summary!");
    } catch {
      showToast("Could not access clipboard.");
    }
  });

  els.btnFormula.addEventListener("click", () => {
    const isHidden = els.formulaDrawer.classList.toggle("hidden");
    els.btnFormula.setAttribute("aria-expanded", String(!isHidden));
  });

  els.btnTheme.addEventListener("click", () => {
    const curr = document.documentElement.getAttribute("data-theme");
    const next = curr === "light" ? "dark" : "light";
    document.documentElement.setAttribute("data-theme", next);
    els.btnTheme.textContent = next === "light" ? "Dark Mode" : "Light Mode";
    try {
      localStorage.setItem("pivotxp-theme", next);
    } catch {}
    renderAll();
  });

  els.btnAutoBestRoute.addEventListener("click", () => {
    const levels = getLevels();
    const midLv = levels[Math.floor(levels.length / 2)] || 5;
    state.tally = [];
    for (const route of parsedCache.routes) {
      if (!route.entries.length) continue;
      const best = [...route.entries].sort(
        (a, b) => b.pokemon.baseExp - a.pokemon.baseExp
      )[0];
      state.tally.push({
        key: `${best.uid}@${midLv}`,
        uid: best.uid,
        mon: best.pokemon,
        route: best.route,
        level: midLv,
      });
    }
    renderAll();
    showToast(`Added best mon from each route at Lv ${midLv}.`);
  });

  els.btnClearTally.addEventListener("click", () => {
    state.tally = [];
    renderAll();
  });

  els.starterSearch.addEventListener("input", () => {
    const mon = findPokemon(els.starterSearch.value);
    if (mon) {
      state.growthRate = mon.growth;
      els.growthRateSelect.value = mon.growth;
      renderTally();
    }
  });

  els.growthRateSelect.addEventListener("change", () => {
    state.growthRate = els.growthRateSelect.value;
    renderTally();
  });

  els.starterLevel.addEventListener("input", () => {
    state.starterLevel = Math.max(
      1,
      Math.min(99, parseInt(els.starterLevel.value, 10) || 5)
    );
    renderTally();
  });
}

function initTheme() {
  try {
    const saved = localStorage.getItem("pivotxp-theme");
    if (saved === "light" || saved === "dark") {
      document.documentElement.setAttribute("data-theme", saved);
      els.btnTheme.textContent = saved === "light" ? "Dark Mode" : "Light Mode";
    }
  } catch {}
}

function boot() {
  initTheme();
  populateStarterDatalist();
  loadFromUrlHash();
  els.pivotInput.value = state.input;
  els.minLevel.value = String(state.minLevel);
  els.maxLevel.value = String(state.maxLevel);
  els.starterLevel.value = String(state.starterLevel);
  els.growthRateSelect.value = state.growthRate;
  initEvents();
  renderAll();
}

boot();

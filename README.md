# Murphmode Pivot XP Calc

A fast, zero-build static web app (GitHub Pages ready) for calculating exact **Generation 3 & 4 wild solo Pokémon XP yields** from IronMON / Murphmode pivot strings — helping you instantly pick which pivot Pokémon gives the most free XP across **Levels 3–9** (or any custom level range).

## Example Input

```text
Pivots > Route 1: Caterpie, Kangaskhan | Route 2: Shedinja, Qwilfish, Duskull, Delcatty | Route 22: Gulpin, Sealeo, Horsea | Viridian Forest: Metang, Gardevoir, Tropius, Croconaw, Jumpluff
```

## Features

- **Exact Gen 3 / 4 Wild Solo Integer Math**: Mirrors `pret/pokefirered`'s `atk23_getexp`:
  - `exp = max(1, floor((baseExp * level) / 7))`
  - Wild battles only, solo (no Lucky Egg, no Traded bonus, no EXP split).
- **Default Lv 3–9 Range**: Covers early routes up through Lv 9 in Viridian Forest, with quick presets (`3–9`, `3–8`, `2–5`, `2–9`) or custom min/max levels.
- **Verified Pokédex Data**: All 386 Gen 1–3 species extracted directly from `pret/pokefirered`, plus #387–493 from `pret/pokeplatinum`.
- **Decision Dashboard**: Highlights the **#1 overall free XP pick** plus the **best pick per route** with one-click route filtering.
- **Ranked & Route-Grouped Views**: Sort by Base EXP, specific level yield, Pokémon name, or route, with heat-mapped XP cells.
- **Forgiving Pivot Parser**: Accepts `Pivots > ...`, pipe/newline/semicolon separators, punctuation variants (`Mr. Mime`, `Farfetch'd`, `Nidoran-F`), and offers 1-click typo fixes.
- **Free XP Tally & Level-Up Check**: Click any XP cell to sum single or multi-kill XP and check exact level-up progress for your starter's growth rate.
- **Shareable URLs & Copy Summary**: Share a seed's pivots via `#p=...` hash or copy a compact ranked summary for Twitch/Discord.

## Deploy to GitHub Pages

No build step or dependencies are required:

1. Create a new GitHub repository and push this folder (`index.html`, `styles.css`, `src/`, `data/`, `.nojekyll`).
2. In your GitHub repo, open **Settings → Pages**.
3. Under **Build and deployment → Source**, select **Deploy from a branch**, choose `main` and `/ (root)`, then click **Save**.
4. Your app will be live at `https://<your-username>.github.io/<repo-name>/`.

## Run Locally

Because the app uses ES modules (`type="module"`), serve it with any static server:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000`.

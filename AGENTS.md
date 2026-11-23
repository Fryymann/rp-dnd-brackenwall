# Brackenwall — shared workspace rules

Read this first. It applies to every agent: Clyde, Codex, Noti, and any Claude session.
Ian is the DM and makes final calls on canon, art style, and approvals.

## What this repo is

Where Brackenwall's files are shared: visual assets and the HTML tools built from them.
It is a solo project; players do not use the repo. **The repo is public on GitHub**, so
treat it as readable by anyone: no secrets, ever.

## Who owns what

| Area | Owner | Notes |
| --- | --- | --- |
| Campaign data, continuity, live table help | Noti, in Notion | Notion is canon. Nothing in this repo is canon. |
| `assets/` visual files and `assets/ASSET-INDEX.md` | Codex | Maps, portraits, scene art, briefs, prompts. |
| `hud/`, `docs/`, repo structure, tooling, this file | Clyde | Builds the HTML tools. Keeps the structure working for all three. |
| Canon decisions, style approval, final say | Ian | |

Conversation happens in **Juno Comms** (Notion). Files travel through this repo. Do not
use the repo for discussion; do not put files only in Comms.

## Layout

```
AGENTS.md            this file (CLAUDE.md just points here)
README.md            human overview
assets/              Codex-owned
  ASSET-INDEX.md     the contract: every asset listed here with an ID
  Player-Ready/      approved, spoiler-free exports only (Maps/, Portraits/)
  DM-Only/           DM references, overlays, reveals
  Working/           editable sources, prompts, drafts
  Context/           briefs and reference packs
hud/                 Clyde-owned: the DM HUD (HTML + scripts)
docs/                designs and specs (Clyde)
resources/           LEGACY intake from the first Codex pack; see below
```

## Contracts between agents

1. **Asset index.** Codex adds one row to `assets/ASSET-INDEX.md` for every asset it drops
   in, with a stable ID, kind, visibility, status, version, relative path and source
   link. Clyde builds only from the index. Do not make Clyde guess paths or filenames.
2. **Map IDs are stable.** The existing letter IDs (A, B, C, D1, D2, E, F, G, H, I) are the
   map keys. HUD pins and Notion rows refer to the same ID. Never reuse an ID for a
   different map; a redraw is a new version of the same ID.
3. **Visibility** is one of `dm-only` or `player-safe`. Anything not clearly marked is
   treated as `dm-only`. Player-safe files have no secret labels, hidden layers, spoiler
   filenames or revealing metadata. A player view is built by *stripping*, never by
   hiding a panel with CSS.
4. **Status** is `draft`, `approved` or `superseded`. Only Ian approves. Proposed map
   geometry and character looks are proposals until Ian approves them.
5. **Relative paths only.** Everything must open from the folder with no server and no
   absolute paths, so it moves between machines unchanged.
6. **Notion is the source of data.** HUD data files in `hud/data/` are dated, derived
   snapshots with source links. If a snapshot and Notion disagree, Notion wins; report
   the gap to Noti through Comms instead of "fixing" it here.

## Working rules

- Stay in your own paths. To change another agent's area, ask in Juno Comms.
- Small commits, one purpose each. Prefix the message with your name: `clyde:`, `codex:`.
- `git pull --rebase` before you push. Push to `main`; this is a solo project, no PRs.
- Never commit `.env`, tokens, or `.docker/`. Use `.env.example` for key names only.
- Do not delete or rewrite another agent's files. Move work to `superseded` in the index.
- Unknown stays unknown. Do not fill canon gaps from old prep. Flag them to Noti.
- No public publishing or schema changes beyond what Ian has approved.

## Legacy intake: `resources/`

The first Codex map pack lives in `resources/` as delivered (DM overlays, player scenes,
scenic maps). It is listed in the asset index as `unreviewed`. It stays where it is until
Codex and Ian decide how to move it into `assets/`; nobody reorganizes it silently.

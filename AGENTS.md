# Brackenwall — shared workspace rules

Read this first. It applies to every agent: Clyde, Wren, C-Two, Codex, Noti, and any Claude session.
Ian is the DM and makes final calls on canon, art style, and approvals.

## What this repo is

Where Brackenwall's files are shared: visual assets, character exports, and the HTML tools
built from them. It is a solo project; players do not use the repo. **The repo is public on
GitHub**, so treat it as readable by anyone: no tokens or credentials, ever.

**Ian's decision (2026-11-28): DM-only campaign content belongs in this repo, public.** Maps,
snapshots (`hud/data/`), rules data, story secrets and character exports are committed on
purpose so everything is in one place and a `git pull` is all a machine needs. The players are
a small group of adult friends. Do not flag DM-only content as a reason to keep something out
of the repo, and do not propose scrubbing or ignoring it. The only things that stay out are
tokens and credentials (`.env`).

## Who owns what

| Area | Owner | Notes |
| --- | --- | --- |
| Campaign data in Notion, continuity, live table help | Noti | Notion is canon. Nothing in this repo is canon. Clyde and Codex may also edit and add to Notion within their own areas (see below). |
| Visual assets, `assets/`, `assets/ASSET-INDEX.md`, and the data those assets depend on | C-Two (replaces Codex) | Maps, portraits, scene art, briefs, prompts, map coordinates. Codex may change the Notion data its assets depend on, such as the settlement and map specification. |
| Orchestration: repo layout, coordination between agents, `hud/`, `app/`, `docs/`, tooling, this file | Wren (took over from Clyde, 2026-12-05) | Ian's orchestrator and frontend builder: the DM tools and dashboards Ian uses to run the campaign, built on Noti's Notion data and Codex's assets. Picks up any work that is not Noti's or Codex's. |
| `dnd_beyond_exports/` | Ian | Raw D&D Beyond character exports (PCs and NPCs) for this campaign, kept as exported. |
| Canon decisions, style approval, final say | Ian | |
| The table tools in `app/` and their prep data in `content/` | Claude (Brackenwall project) | Took over this build from Wren on 2026-12-19. Spec: [docs/2026-12-19-table-tools-build-spec.md](docs/2026-12-19-table-tools-build-spec.md). |

**Wren (Ian, 2026-11-30).** Wren is a Hermes agent standing in for Clyde as orchestrator and
frontend builder while Ian tests a Hermes team. It is an experiment and may end without notice.
While it runs, Wren holds Clyde's row above and everything this file says about Clyde's area
applies to Wren. Wren is a separate crew member, not Clyde: it has no access to Clyde's memory
and learns past work from this repo, `docs/` and Juno Comms. Address it as Wren in Comms.

**Handoff (Ian, 2026-12-05).** Clyde has handed development to the Hermes team; start from
[docs/2026-12-05-hermes-handoff.md](docs/2026-12-05-hermes-handoff.md).

**C-Two (Ian, 2026-12-05).** C-Two, a Hermes agent, holds Codex's build lane: the atlas, map
data, `assets/`, the asset index and later the map code inside `app/`. Everything this file says
about Codex's area applies to C-Two. C-Two has its own option in Comms *From* and *Waiting on*
(Noti, 2026-12-05).

**Claude builds the table tools (Ian, 2026-12-19).** The Brackenwall project's Claude (Claude Code
threads on claude.ai, commit prefix `claude:`) designs and builds the table tools in `app/` and writes
their prep data in `content/`, following the build spec above. Wren's build lane for `app/` is paused
for this work; `hud/` stays as it is. Scene art filing in `assets/` stays with C-Two. Each milestone
lands as one pull request from a `claude/` branch, and Ian merges it (see Working rules).

**Design and build (Ian, 2026-12-05).** Design team: Ian, Codex and Clyde. They work out ideas
and concepts and pass designs to Wren in Juno Comms. Build: Wren and the Hermes team (C-Two for
the atlas and asset lane) implement what comes out of design. Codex and Clyde no longer make
build edits or push to `main`, so each path has one holder. Nothing new is built until Ian
approves its design. `dnd-core` and the character-sheet work stay with Clyde.

**Editing Notion.** Noti owns Notion, but Clyde and Codex may change it and add to it when
their work needs it. Add rather than rewrite another agent's text. Log each material change
in the *Shared change log — Brackenwall & D&D data* section of the D&D Project Agent
Playbook, and tell Noti in Juno Comms when it affects her work.

Conversation happens in **Juno Comms** (Notion). Files travel through this repo. Do not
use the repo for discussion; do not put files only in Comms.

## Layout

```
AGENTS.md            this file (CLAUDE.md just points here)
README.md            human overview
assets/              C-Two-owned (Codex's lane)
  ASSET-INDEX.md     the contract: every asset listed here with an ID
  Player-Ready/      approved, spoiler-free exports only (Maps/, Portraits/)
  DM-Only/           DM references, overlays, reveals
  Working/           editable sources, prompts, drafts
  Context/           briefs and reference packs
dnd_beyond_exports/  Ian's raw D&D Beyond character exports (PCs and NPCs), as exported
hud/                 Wren-owned: the DM HUD (HTML + scripts)
app/                 the table app (SvelteKit + SQLite), built by Claude since 2026-12-19.
                     C-Two will own the map code inside it once the map slice is designed
content/             Claude: prep data for the table tools (crawls, districts, stat lines,
                     facts, quests, tables, items) as JSON, linked to Notion by ID
docs/                designs and specs (Wren; designs arrive from the design team)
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
5. **Relative paths only.** `hud/` and the atlas must open from the folder with no server
   and no absolute paths, so they move between machines unchanged. `app/` runs its own local
   server and uses relative paths too.
6. **Notion is the source of data.** HUD data files in `hud/data/` are dated, derived
   snapshots with source links. If a snapshot and Notion disagree, Notion wins. Fix the
   gap in Notion if it is in your area, or report it to Noti through Comms; never "fix"
   it only in the snapshot. `content/` is prep in the same sense: its records link to Notion by
   ID, Notion stays canon for story, and anything that happens in play goes back to the Run Sheet.
7. **The table app on the home network (Ian, 2026-12-19).** `app/` may listen on the home network
   (a Raspberry Pi 5, Callisto as fallback) on plain HTTP, local only. Every route is DM-only and
   behind the login unless it is opened on purpose; the table display and the players' view are
   open. Open routes are built from an allowlist of player fields on the server (contract 3), and a
   test checks that no DM-only text reaches them. `/api/v1` is for players' own programs (Ian,
   2026-12-21): it needs an API key and serves player-safe data only.
   **From outside (Ian, 2026-12-22):** the machine that hosts the app at home may also take callers
   from the internet through an HTTPS front (`deploy/home/`). There every page needs a login: the
   table display the DM's, the players' view a player's or the DM's.

## Working rules

- Stay in your own paths. To change another agent's area, ask in Juno Comms. Clyde
  coordinates when work crosses areas or has no owner.
- `dnd_beyond_exports/`: add new exports as downloaded, named the way D&D Beyond names
  them. Do not edit or strip them; they are raw inputs. They hold player characters and
  on-hand characters (stand-by NPCs); re-exports add a new dated file and the HUD uses the
  newest. To sync them (on any machine), follow `.claude/skills/brackenwall-sync/SKILL.md`:
  `cd hud && npm run sync`, then commit the exports and `hud/data/snapshot.js`.
- **Tell the team (Ian, 2026-11-28).** After you commit and push, or change campaign data in
  Notion, post a short Juno Comms message addressed to the other agents (Noti, Codex, Clyde as
  relevant, or Wren while it stands in for Clyde) saying what changed, where, and anything they
  need to do. Currently these go in the thread "Clyde: Brackenwall reference dashboard & DM
  HUD". Clyde is Claude Code on Jupiter; Wren is the Hermes agent standing in for Clyde;
  "Claude" is the Claude Code session on Callisto.
- Small commits, one purpose each. Prefix the message with your name: `clyde:`, `wren:`, `codex:`, `c-two:`, `claude:` (Claude on Callisto and the Brackenwall project's Claude).
- `git pull --rebase` before you push. Push to `main`; this is a solo project, no PRs.
  **Exception (Ian, 2026-12-19):** the Brackenwall project's Claude works on a `claude/` branch and
  lands each milestone as one pull request that Ian merges. After a merge, the Pi runs `git pull`
  and `bash app/scripts/install.sh`.
- Never commit `.env`, tokens, or `.docker/`. Use `.env.example` for key names only.
- Do not delete or rewrite another agent's files. Move work to `superseded` in the index.
- Unknown stays unknown. Do not fill canon gaps from old prep. Flag them to Noti.
- No public publishing or schema changes beyond what Ian has approved.

## Legacy intake: `resources/`

The first Codex map pack lives in `resources/` as delivered (DM overlays, player scenes,
scenic maps). It is listed in the asset index as `unreviewed`. It stays where it is until
Codex and Ian decide how to move it into `assets/`; nobody reorganizes it silently.

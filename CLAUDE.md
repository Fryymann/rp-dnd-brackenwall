Read and follow [AGENTS.md](AGENTS.md). It is the single source of rules for this repo.

Claude-specific notes:
- Clyde is Ian's orchestrator and frontend builder: repo layout, coordination between
  agents, the DM tools and dashboards (`hud/`), `docs/`, and any work Noti and Codex don't
  cover. Design first: nothing in `hud/` is built
  until Ian approves `docs/2026-11-22-dm-hud-design.md`.
- Never print or embed the Notion token from `.env`.
- On Callisto, this repo is used by Claude (crew name "Claude", not Clyde). When Ian drops new
  or re-exported D&D Beyond characters into `dnd_beyond_exports/`, use the `brackenwall-sync`
  project skill (`.claude/skills/brackenwall-sync/SKILL.md`).

# HUD: Investigation by zone — design

Status: FIRST PASS BUILT (2026-11-28). West Quay end to end, plus the Stephen and Carters' Hall
cross-links. The other locations and chambers reuse the same pattern and are not written yet.
Requested by Ian, 2026-11-28. Extends the Encounters panel (key 7); there is no second tracker.

## What it does

- **Live bar** above both Encounters views: the pinned scene, Combat active or ended, the pending
  turn, **Resume** and **Unpin**. West Quay Exchange (BW-N31-01) is pinned at night, combat active,
  Ryan pending, as Ian reported.
- **Investigation view:** pick a location. Each shows its zone color, an opening beat, people and
  what they know, clues and where they point, and a Day / Night toggle.
- **Record the outcome** without rewriting the prep: a short *What happened* box, and three things
  tracked separately: **entrance found**, **clue found**, **connection understood**.
- **City cards view** is the old Encounters panel unchanged (Noti's City Encounters and the d12).

## Rules the code enforces (all tested in `hud/test/zones.test.js`)

- Day / Night is a **view only**. It keeps beats, flags and combat state, and never touches the clock.
- **Resume** opens the live scene at night and resets nothing.
- Beats start **unresolved**. Searching and questioning are separate from finding the slip.
- **Finding the slip marks the clue found only.** The connection ("the slip's mark matched to the
  burial papers") is its own box; it cannot be ticked until the clue is found, and un-finding clears it.
- Stephen's lead stays **Open**. "Mark lead cleared" is disabled until both checks (dated booking,
  independent yard witness) are ticked, and un-ticking a check reopens it.
- Every pin is a Codex Building ID from `A-v4-street-atlas.coords.json`, and the ring coordinates are
  checked against it. Two places have no building pin: the warehouse is map **J**, and the
  **river landing** has none yet (shown as "no pin assigned"; ask Codex).

## Zones

| Color | Meaning | Locations |
| --- | --- | --- |
| amber | pickup sites | North Drawhouse BW-N17-01, South Drawhouse BW-S47-10 (not built yet) |
| blue | transfer | warehouse (map J), river landing (no pin), Eastgate Carters' Hall BW-N40-02 |
| red | holding and evidence | West Quay Exchange BW-N31-01 |
| gray | Stephen's Well Lane lead | BW-S42-09 |
| violet outline, ⤓ badge | ritual chamber beneath the site | the six approved outer sites |

## Ritual sites

The six are the outer sites Ian approved on 2026-11-28 (Mystery Spine): West Quay, Library, Carters'
Hall, Woodgate Aid House, Well Lane Cistern, South Market Shelter. Each has a **Surface** card and a
**Below** card, selectable in any order from the list or the ring. Only West Quay's Below card is
written. The others say so, and their Surface lines come from the Mystery Spine's proximity beats.
The chamber details and the ring-and-spoke overlay are `vis: 'dm-only'` in the data, so a future
player view strips them. Chambers are not joined by walkable tunnels.

## Provenance

`hud/data/zones.js` is hand-written prep, not canon (Notion is canon). Every item carries a source tag
shown in the UI: **Ian** (his instruction), a **Notion page** (Run Sheet, Mystery Spine, NPC Cards,
Settlement), or **Proposed** (drafted here, not adopted). The proposals worth Ian's attention: the
wounded contact's questioning prompts, West Quay's way down (a sealed cellar of the older tally
house), and what the West Quay chamber reveals (the abducted are held below a public site).

## Where notes save — and the options if you want them to last longer

**Built: this browser only** (`localStorage`, key `bw.investigation`). It holds the pinned scene,
Day / Night, beats, clue and connection flags, Stephen's checks, and *What happened*. It writes
nothing to Notion, adds no write path, and cannot move the clock. It is per-Chrome and is lost if the
browser data is cleared.

If you want persistent encounter notes, three places they could save. **None is built.**

| Option | Saves to | New write path? | Trade-off |
| --- | --- | --- | --- |
| A. Keep local | this Chrome | none | Simple and safe. Not shared with Noti or another machine. |
| B. Notion "Encounter Log" | a new database under DM Headquarters, one row per outcome (location, what happened, three flags, in-world day as text) | **yes**: a third HUD write, limited to that database like Collateral Damage | Canon-visible to Noti. Needs your approval and a Notion schema addition. |
| C. Repo log | a dated markdown file in `docs/`, appended by Claude when you say what happened | none in the HUD | Public repo. Manual. No UI. |

## Not built yet (reuse the West Quay pattern)

North and South Drawhouses, the warehouse, the river landing, Day / Night for Carters' Hall and
Stephen, and Below cards for the other five chambers. Each needs Ian's content decisions first.

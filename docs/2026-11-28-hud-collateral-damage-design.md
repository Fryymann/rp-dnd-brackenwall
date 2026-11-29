# HUD: Collateral Damage tracker — design

Status: APPROVED (Ian, 2026-11-28). Database created and HUD panel built 2026-11-28.
Requested by Ian, 2026-11-28: "track collateral damage done by the party".

## Decisions from Ian (2026-11-28)

- The record lives in **a Notion database** (canon, visible to Noti), not HUD local storage.
- Each entry captures: **what was damaged and where**, **cost in gold**, **who caused it**, and a
  **consequence level**.

## The problem

Fights at the table wreck things: roofs burn, stalls break, bystanders get hurt. Today that
lives in Ian's head or a loose note, so nothing adds it up and the town's reaction cannot be
tied to what the party actually did.

## Proposed database: "Brackenwall — Collateral Damage" (under DM Headquarters)

One row per incident.

| Property | Type | Meaning |
| --- | --- | --- |
| Name | title | Short description, e.g. "Warehouse J roof burned" |
| Location | select / relation | Map ID (A, B, C, D1, D2, E, F, G, H, I, J, K) or a Notion place page |
| Cost (gp) | number | Repair or restitution value |
| Caused by | multi-select | Each PC, plus "Party" and "NPC ally" |
| Severity | select | Minor, Moderate, Major, Catastrophic (see below) |
| When | text | In-world day or time, free text like the campaign clock (built as text, not a date, because in-world dates are prose) |
| Status | select | Unresolved, Paid, Covered up, Forgiven |
| Witnesses | text | Who saw it. Optional. |

- The **page body** holds any detail: what happened, who is angry, loose ends.
- **Status** matters more than the cost: unpaid damage is what turns into a consequence.

## Severity and consequence level (PROPOSAL — Ian decides)

The thresholds are a starting point, not canon.

| Severity | Typical | Suggested consequence |
| --- | --- | --- |
| Minor | under 25 gp, a stall or a window | Grumbling, a bill |
| Moderate | 25–200 gp, a room or a shopfront | Watch notices, a fine, shop prices up |
| Major | 200–1,000 gp, a building | Faction complaint, watch pressure, a summons |
| Catastrophic | over 1,000 gp or a death among bystanders | Arrest, banishment, a faction turns hostile |

The HUD shows a running **unresolved total** and a **heat meter** from unresolved rows, for
example Minor = 1, Moderate = 2, Major = 4, Catastrophic = 8, with bands at 0–3 quiet,
4–7 watched, 8–11 pressured, 12+ hunted. Both the weights and the band names are Ian's call.

## HUD: Damage panel (key 0, or next free key)

- **Header:** unresolved total (gp), incident count, heat band.
- **List** newest first, with chips to filter by Status and by Caused by, and a per-PC subtotal
  so Ian can see who is doing the wrecking.
- **Add incident** form: name, location, cost, who, severity (suggested from cost, overridable),
  status. It is the HUD's second Notion write after the clock.
- **Mark paid / covered up / forgiven** changes Status in one click.
- **Writes use the clock pattern:** check for changes in Notion first, write, read back, and
  show "Saved" only after the read-back succeeds.
- If the database is missing or unreadable the panel says so; other panels are unaffected.

## Non-goals

No player-facing view. No automatic damage detection from combat. No linking incidents to
encounter cards (Location covers it). No deleting rows from the HUD (set Status instead).

## Needs from others

- **Ian:** approve this design, the severity cut-offs, and the heat weights and band names.
- **Noti or Clyde:** create the database with these properties under DM Headquarters and share
  it with the "brackenwall" integration. Log the addition in the Shared change log in the
  Playbook and post the database link in the HUD thread in Juno Comms.

## Build outline (after approval and database creation)

1. `lib/damage.js`: row to incident, severity-from-cost, totals, heat, per-PC subtotals, and
   the write payload. Tested with fakes, like `clock.js`.
2. Incidents in `buildSnapshot` and Refresh.
3. `ui-damage.js` panel with the add form and status actions, then a check in Chrome and a
   Comms note to Noti.

## Built (2026-11-28)

- Database `427fe8ecae8f819c9677f56de0f73d2e` (data source `427fe8ec-ae8f-81ab-b55b-000bceb65d20`) under
  One-shot — DM Headquarters. Location is a select of the map IDs A–K plus Other. "Caused by" starts with
  Merriweather, Barklar, Party and NPC ally; new names typed into Notion appear on the form.
- Panel key is `0`. Severity cut-offs and heat weights are in `hud/lib/damage.js` (proposals, Ian's call).
- The HUD's writes are limited to two client methods, `createDamageRow` and `updateDamageRow`. The
  second checks the page is in this database first. Everything else is still refused.
- Verified against live Notion: add, set Status with read-back, and load all worked.

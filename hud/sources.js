// Which Notion pages the HUD reads, and which heading sections make up each panel.
// Heading matching is case-insensitive and by prefix. Edit here when a page heading is renamed;
// the snapshot script reports any slice it cannot find.
(function (root, factory) {
  const isNode = typeof module === 'object' && module.exports;
  const api = factory();
  if (isNode) module.exports = api; else root.BW = Object.assign(root.BW || {}, api);
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const sources = {
    clockDbUrl: 'https://app.notion.com/p/426fe8ecae8f81bca242f6cb9d6a9a29',
    // D&D Beyond character IDs of the player characters. Every other export in dnd_beyond_exports/
    // is an on-hand character (stand-by NPCs and helpers). Add a PC's ID here when they export one.
    playerCharacterIds: [
      '173864588', // Merriweather the Socially Oblivious (Ryan)
      '174113810', // Barklar, Josh's level 5 Tiefling druid; D&D Beyond copy "Copy of Hollenjo's Character"
    ],
    // Noti's "Brackenwall — Custom Cards" database. null until it exists; the Cards panel says so.
    cards: { db: 'd32fe8ecae8f829f8851016226970702', title: 'Brackenwall — Custom Cards' },
    // Collateral Damage tracker (Ian approved 2026-11-28). The HUD reads it, adds rows and changes Status.
    damage: { db: '427fe8ecae8f819c9677f56de0f73d2e', title: 'Brackenwall — Collateral Damage' },
    // Wild Shape (Barklar). House rule: beasts of CR 1/2 or lower with no fly or swim speed.
    // extraForms are allowed anyway, by bestiary name. Black Bear swims (30 ft.); Ian added it 2026-11-28.
    wildShape: { druid: 'Barklar', extraForms: ['Black Bear'] },
    encounters: { db: '57efe8ecae8f83a99efe813a39edecd1', title: 'Brackenwall — City Encounters' },
    rules: {
      spells: { db: '448fe8ecae8f82cdb21f81d5168a8f54', title: 'Spells — Unified Library (Pilot)' },
      items: { db: '425fe8ecae8f81219220e0ae2e363de6', title: 'Open5e Items' },
      bestiary: { db: '425fe8ecae8f81939e8ffc2c6ac8171a', title: 'Open5e Bestiary' },
    },
    pages: [
      { key: 'runSheet', id: 'b1efe8ecae8f82b3a9ef01ffdbe9c484', title: 'Run Sheet — The Town Beneath the Festival' },
      { key: 'npc', id: '4adfe8ecae8f83dea8b981bb912bc074', title: 'Brackenwall — NPC Cards' },
      { key: 'mystery', id: '577fe8ecae8f8252bf1601ea94fe2330', title: 'Mystery Spine — The Hermit & the Mayor' },
      { key: 'story', id: '40dfe8ecae8f8243b0d08177dfc40b82', title: 'Brackenwall — The Story So Far' },
      { key: 'campaign', id: '3b5fe8ecae8f824082e881582e5ae422', title: 'Campaign — Brackenwall' },
      { key: 'settlement', id: 'ac2fe8ecae8f835d94ff011e1aa493a7', title: 'Brackenwall — Settlement Data & Map Specification' },
    ],
    panels: {
      resume: [
        { group: 'Where play stopped', slices: [
          { page: 'runSheet', heading: 'What happened' },
          { page: 'runSheet', heading: 'Resume checklist' },
        ] },
      ],
      time: { page: 'runSheet', heading: 'CURRENT PLAYED STATE' },
      party: [
        { group: 'From Notion', slices: [
          { page: 'campaign', heading: 'Overview' },
          { page: 'npc', heading: 'Edrin Hale' },
        ] },
      ],
      people: { page: 'npc', level: 2, exclude: ['Cast at a glance', 'Shared social numbers', 'Use with Claude'] },
      places: [
        { group: 'Places', slices: [
          { page: 'settlement', heading: '5 — Existing locations' },
          { page: 'mystery', heading: 'Approved outer sites' },
          { page: 'runSheet', heading: 'Geography continuity' },
        ] },
      ],
      // Table columns that name a place: each row of such a table becomes its own Places card.
      placeNameColumns: ['Established location / relationship', 'Public site'],
      clues: [
        { group: 'Played: evidence and what the party knows', slices: [
          { page: 'runSheet', heading: 'Evidence and knowledge boundary' },
        ] },
        { group: 'DM-only truth — not proven to the players', dmOnly: true, slices: [
          { page: 'mystery', heading: 'Ian’s premise' },
          { page: 'mystery', heading: 'The mayor’s scheme' },
          { page: 'mystery', heading: 'Optional clue network' },
          { page: 'mystery', heading: 'Discovery rules' },
        ] },
      ],
      history: [
        { group: 'Confirmed — what has happened', slices: [{ page: 'story', whole: true }] },
        { group: 'Prep — not yet played', prep: true, slices: [{ page: 'runSheet', heading: 'Warehouse and workshop' }] },
      ],
    },
    // Known source conflicts to flag in a panel: { panel, match, note }. None open now
    // (Steven → Stephen was fixed in NPC Cards by Noti, 2026-11-28).
    conflicts: [],
  };
  return { sources };
});

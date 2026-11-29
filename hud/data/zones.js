// Investigation zones for the Encounters panel. Hand-written prep, NOT canon: Notion is canon.
// Every item carries a source tag in `src`:
//   'ian'          Ian's instruction in the HUD session of 2026-11-28 (live scene, zones, Stephen's lead)
//   'notion:<key>' text taken from a Notion page already in the snapshot (runSheet, mystery, npc, settlement)
//   'proposed'     drafted here as a starting point; Ian has not adopted it
// Items about the ritual chamber, the way down and the ring overlay are `vis: 'dm-only'`: a player
// view is built by stripping them (AGENTS.md contract 3), never by hiding them with CSS.
// Pins are Codex's Building IDs from assets/DM-Only/A-v4-street-atlas.coords.json. Never invent one:
// test/zones.test.js checks every pin and coordinate against that file.
window.BW_ZONES = {
  version: 1,
  updated: '2026-11-28',

  zones: {
    amber: { label: 'Pickup sites', note: 'North and South Drawhouses', color: '#d9a441' },
    blue: { label: 'Transfer', note: 'warehouse, river landing, Carters’ Hall', color: '#5b9bd5' },
    red: { label: 'Holding and evidence', note: 'West Quay', color: '#d9534f' },
    gray: { label: 'Stephen’s Well Lane lead', note: 'BW-S42-09', color: '#9a9a9a' },
    ritual: { label: 'Ritual chamber beneath the site', note: 'violet outline and ⤓ badge', color: '#9b6bd6' },
  },

  // Ring-and-spoke overlay (DM-only). Pixel positions are copied from the coords file (same canvas).
  ring: {
    vis: 'dm-only',
    canvas: { w: 1580, h: 1060 },
    square: { id: 'BW-B02', name: 'Festival Square', x: 722.4, y: 533.4 },
    // In ring order, clockwise from the northwest.
    sites: ['BW-N31-01', 'BW-N04-02', 'BW-N40-02', 'BW-S39-03', 'BW-S55-05', 'BW-S32-01'],
    pins: {
      'BW-N31-01': { x: 337.08, y: 344.38 }, 'BW-N04-02': { x: 577.75, y: 185.94 }, 'BW-N40-02': { x: 1060.61, y: 326.22 },
      'BW-S39-03': { x: 1016.43, y: 722.43 }, 'BW-S55-05': { x: 678.34, y: 844.95 }, 'BW-S32-01': { x: 378.54, y: 722.13 },
    },
    note: 'Six outer sites form a ring with spokes to the square (Mystery Spine, “Ritual walls”). Walls of force follow the ring and spokes at activation. Chambers are not joined by walkable tunnels.',
    src: 'notion:mystery',
  },

  // The scene to resume. Ian's report, 2026-11-28.
  live: {
    location: 'BW-N31-01',
    view: 'night',
    combat: { active: true, pending: 'Ryan' },
    summary: 'Outside at night, only hours after the warehouse fight. The party is using the cart to pose as workers again. Combat is still active and Ryan’s turn is pending. They are trying to secure a wounded contact while unidentified shooters are in play.',
    src: 'ian',
  },

  locations: {
    // ------------------------------------------------------------------ West Quay: built end to end
    'BW-N31-01': {
      name: 'West Quay Exchange', street: 'Chandler Street', zone: 'red', status: 'built',
      ritual: { position: 'Northwest' },
      crossLinks: ['BW-N40-02', 'BW-S42-09'],
      views: {
        day: {
          opening: { text: 'Chandler Street smells of fish and wet rope. Small crews crowd the public price board while a clerk chalks fresh numbers and someone argues about yesterday’s price.', src: 'proposed' },
          npcs: [
            { name: 'Quay clerk', knows: 'Remembers a driver collecting cargo after checking the public board. Did not see the contents or the driver’s employer.', src: 'notion:runSheet' },
            { name: 'A frightened crew', knows: 'Deliveries were rerouted through Garrick’s business. They have an ordinary explanation for it and do not know of any kidnapping.', src: 'notion:mystery' },
          ],
          clues: ['clerkDriver', 'reroute'],
          notes: [{ text: 'Optional dockside dispute: City Encounters cards A1 and A2 are filed at this location.', src: 'notion:encounters' }],
        },
        night: {
          opening: { text: 'Outside, at night, hours after the warehouse fight. The party is using the cart to pose as workers again. Combat is still going. Shots come from unidentified shooters while a wounded contact lies exposed.', src: 'ian' },
          npcs: [
            { name: 'Wounded contact', knows: 'Not decided. Ian has not said who he is or what he knows. Proposed prompts when questioned: who changes the pickups, what wagon 4 is, why the Carters’ Hall came up.', src: 'proposed' },
            { name: 'Unidentified shooters', knows: 'Identity, number and employer are not decided. They are a threat in play, not a source of information.', src: 'ian' },
          ],
          clues: ['slip'],
          notes: [],
        },
      },
      // Live-scene beats. Each is unresolved until Ian marks it. None has happened.
      beats: [
        { id: 'search', label: 'Search the wounded contact', src: 'ian' },
        { id: 'question', label: 'Question the wounded contact', src: 'ian' },
        { id: 'slip', label: 'Find the planned shift slip', clue: 'slip', src: 'ian' },
      ],
      clues: {
        slip: {
          name: 'Planned shift slip',
          found: 'Found on or near the contact: a slip listing a planned shift.',
          understood: 'Connection understood: the slip’s mark is matched to the burial papers the party holds, tying the crews to the necromancy.',
          detail: 'What the mark is has not been decided. Finding the slip does not by itself prove the necromancy link.',
          points: [
            { label: 'The party’s burial papers (lists of century-old burials)', kind: 'evidence', src: 'notion:runSheet' },
            { label: 'Carters’ Hall booking for wagon 4', to: 'BW-N40-02', src: 'proposed' },
          ],
          src: 'ian',
        },
        clerkDriver: {
          name: 'A driver who collected cargo after checking the board',
          found: 'The clerk remembers the driver.',
          understood: 'Connection understood: the driver is tied to a wagon 4 booking or to Garrick’s business.',
          detail: 'A lead to someone to question. It is not proof merely because it is suspicious.',
          points: [{ label: 'Carters’ Hall booking for wagon 4', to: 'BW-N40-02', src: 'notion:runSheet' }],
          src: 'notion:runSheet',
        },
        reroute: {
          name: 'Deliveries rerouted through Garrick’s business',
          found: 'The crew describes the rerouting and the freight patterns.',
          understood: 'Connection understood: the rerouting is shown to be cover for abductions, not only for access.',
          detail: 'The records show access, not kidnapping by themselves.',
          points: [{ label: 'Garrick’s business records', kind: 'evidence', src: 'notion:mystery' }],
          src: 'notion:mystery',
        },
      },
      // Ritual chamber beneath the site. DM-only. Only West Quay is written so far.
      surface: {
        vis: 'dm-only',
        text: 'A rebuilt tally house with public price boards, where small crews compare prices and trade catch and cargo. Voss rebuilt it from an older tally house. Residents remember the work and trust him for it.',
        src: 'notion:mystery',
      },
      below: {
        vis: 'dm-only',
        position: 'Northwest on the ring',
        known: [
          { text: 'Ian’s plan: three living captives are held deep underground beneath each outer site (18 in all) until the final sacrifice.', src: 'notion:mystery' },
          { text: 'A raised ancestor from an old town family takes part at an outer point. Which ancestor, and where, is open.', src: 'notion:mystery' },
          { text: 'The chambers are not joined by walkable tunnels. The catacomb layout is open.', src: 'ian' },
        ],
        wayDown: { text: 'Not decided. Proposal: a sealed cellar of the older tally house that the Exchange was built over.', src: 'proposed' },
        reveals: { text: 'One piece of the rite: the abducted are held below a public site, not only in Garrick’s warehouse and workshop. It does not show the ring, the square or Voss.', src: 'proposed' },
        notRequired: 'No chamber is a required step. The party can stop the rite without visiting this one.',
        src: 'notion:mystery',
      },
    },

    // ------------------------------------------------------------------ Carters' Hall: cross-link only
    'BW-N40-02': {
      name: 'Eastgate Carters’ Hall', street: 'Chandler Street', zone: 'blue', status: 'cross-link',
      ritual: { position: 'Northeast' },
      crossLinks: ['BW-N31-01', 'BW-S42-09'],
      views: {
        day: {
          opening: { text: 'A covered meeting place for freight bookings, job notices and shared rides, beside an older cart yard.', src: 'notion:settlement' },
          npcs: [
            { name: 'Dispatcher', knows: 'Recalls moving a booking for wagon 4 after a customer changed collection time. The booking was placed through Garrick’s business. Saw no cargo and cannot identify a kidnapper.', src: 'notion:runSheet' },
            { name: 'Yard witness', knows: 'An independent witness in the cart yard who can say which job a wagon 4 booking belonged to, and when. Who they are is not decided.', src: 'ian' },
          ],
          clues: ['booking', 'yardWitness'],
          notes: [],
        },
        night: { opening: null, npcs: [], clues: [], notes: [{ text: 'Night view not prepped yet.', src: 'proposed' }] },
      },
      beats: [],
      clues: {
        booking: {
          name: 'Dated booking for wagon 4',
          found: 'The party reads the booking notice and its date.',
          understood: 'Connection understood: the date is compared with the abduction run.',
          detail: 'The booking date separates Stephen’s older job from the abduction run.',
          points: [
            { label: 'Stephen’s older wagon 4 job', to: 'BW-S42-09', src: 'ian' },
            { label: 'Garrick’s business, which placed the booking', kind: 'evidence', src: 'notion:runSheet' },
          ],
          src: 'notion:runSheet',
        },
        yardWitness: {
          name: 'Independent yard witness',
          found: 'The party finds and talks to a witness who saw the wagon.',
          understood: 'Connection understood: the witness’s account is matched to a date.',
          detail: 'Independent of the dispatcher and of Stephen.',
          points: [{ label: 'Stephen’s older wagon 4 job', to: 'BW-S42-09', src: 'ian' }],
          src: 'ian',
        },
      },
      surface: {
        vis: 'dm-only',
        text: 'Voss helped roof an older cart yard so carters and miners could arrange loads, find work and share rides. A driver may remember an unusual booking or route tied to Garrick’s operation.',
        src: 'notion:mystery',
      },
      below: null,
    },

    // ------------------------------------------------------------------ Stephen's lead: cross-link only
    'BW-S42-09': {
      name: 'Stephen’s house', street: 'Well Lane', zone: 'gray', status: 'cross-link',
      ritual: null,
      crossLinks: ['BW-N40-02', 'BW-N31-01'],
      views: {
        day: { opening: { text: 'An ordinary residence on Well Lane, south bank. The party does not know the address unless a source tells them. Stephen need not be home.', src: 'notion:npc' }, npcs: [], clues: [], notes: [] },
        night: { opening: null, npcs: [], clues: [], notes: [{ text: 'Night view not prepped yet.', src: 'proposed' }] },
      },
      beats: [],
      clues: {},
      // Side-by-side card. The lead stays open until the players actually check.
      lead: {
        title: 'Proposed lead: an older wagon 4 job',
        status: 'Open. Not cleared until the players check it.',
        why: [
          { text: 'A real local bully with his own crew. Not a regular servant of Garrick or Voss.', src: 'notion:npc' },
          { text: 'Ian is considering that Garrick hired him once or twice for ordinary contract work. If adopted, a payment or a remembered meeting would look like a link.', src: 'notion:npc' },
          { text: 'Proposed lead: an older wagon 4 job, which the party could mistake for the abduction run.', src: 'ian' },
        ],
        verify: [
          { id: 'booking', text: 'Dated booking at Carters’ Hall (BW-N40-02): its date is earlier than the abduction run.', to: 'BW-N40-02', src: 'ian' },
          { id: 'witness', text: 'Independent yard witness at the Carters’ Hall yard who places the job on that earlier date.', to: 'BW-N40-02', src: 'ian' },
        ],
        caution: 'Neither check proves or disproves anything about the ritual. Stephen’s unrelated actions remain his own.',
        src: 'ian',
      },
      surface: null,
      below: null,
    },

    // ------------------------------------------------------------------ Not built yet (pins exist)
    'BW-N17-01': { name: 'North Drawhouse', street: 'Terrace Lane', zone: 'amber', status: 'planned', ritual: null, crossLinks: [] },
    'BW-S47-10': { name: 'South Drawhouse', street: 'Well Lane', zone: 'amber', status: 'planned', ritual: null, crossLinks: [] },
    // The warehouse is map J (a scene map), not a building pin.
    J: { name: 'Warehouse', street: 'Map J', zone: 'blue', status: 'planned', ritual: null, crossLinks: [], pin: 'map' },
    // Ian named a river landing as a transfer zone, but no pin has been assigned to it. Ask Codex.
    'river-landing': { name: 'River landing', street: 'no pin assigned yet', zone: 'blue', status: 'planned', ritual: null, crossLinks: [], pin: null },
  },

  // The other five ritual sites. Surface lines are from the Mystery Spine "Optional proximity beats".
  // Their Below cards are not written yet; selectable in any order.
  otherSites: {
    'BW-N04-02': { name: 'Brackenwall Public Library', position: 'North', surface: 'Civic improvement records and locals’ stories show Voss genuinely worked alongside residents. Comparing renovation dates may suggest an unusual pattern without labeling it a ritual.', src: 'notion:mystery' },
    'BW-S39-03': { name: 'Woodgate Aid House', position: 'Southeast', surface: 'Injured travelers need help after trouble on the road. A witness may recognize a cart or describe a delivery, but not automatically identify its unseen organizer.', src: 'notion:mystery' },
    'BW-S55-05': { name: 'Well Lane Cistern', position: 'South', surface: 'Neighbors dispute access during maintenance. Resolving it reveals another practical public work and possible access to a worker who remembers a contractor or alteration.', src: 'notion:mystery' },
    'BW-S32-01': { name: 'South Market Shelter', position: 'Southwest', surface: 'Merchants are grateful for a place to trade in bad weather. A rumor of Garrick’s unusual purchases or a threatened witness offers a lead to verify.', src: 'notion:mystery' },
  },
};

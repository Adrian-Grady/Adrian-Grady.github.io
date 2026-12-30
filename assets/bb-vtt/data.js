/*
 * Canonical snapshot of Blades & Blasters data for the Tier 1 VTT demo.
 * Source: https://github.com/blades-and-blasters/blades-and-blasters.github.io
 *   - client/src/lib/game-data/rules.ts
 *   - client/src/lib/game-data/enemies.ts
 */
(function (root) {
  "use strict";

  const CONDITIONS = [
    { name: "Restrained", description: "Speed is 0 and cannot benefit from speed bonuses. Attacks against the creature have Advantage; its attacks and Dexterity saving throws have Disadvantage." },
    { name: "Grappled", description: "Speed is 0 and cannot benefit from speed bonuses. Ends if the grappler is incapacitated or the target leaves the grappler’s reach." },
    { name: "Incapacitated", description: "The creature cannot take Actions, Bonus Actions or Reactions." },
    { name: "Invisible", description: "Cannot be seen without a suitable sense or special ability; noise and tracks can reveal its location. Its attacks have Advantage and attacks against it have Disadvantage." },
    { name: "Hidden", description: "Unseen and unheard by a creature that has not detected you. Attacks against an unaware target have Advantage; attacks against you by creatures unable to see you have Disadvantage. Attacking reveals your location." },
    { name: "Blinded", description: "Cannot see and automatically fails checks requiring sight. Its attacks have Disadvantage; attacks against it have Advantage." },
    { name: "Unconscious", description: "Incapacitated, unable to move or speak, unaware of surroundings; drops held objects and falls Prone. Automatically fails Strength and Dexterity saving throws. Attacks against it have Advantage; hits from within 5ft are Critical Hits." },
    { name: "Prone", description: "Melee attacks against the creature have Advantage. Its own attacks have Disadvantage; other attacks against it from beyond 5ft have Disadvantage. Crawling costs twice normal movement; standing costs 10ft of movement (B&B-specific)." },
    { name: "Burning", description: "Take ongoing damage as specified by the source. Reapplying Burning refreshes its duration without adding another damage instance; use the stronger active damage effect. Removal follows the applying effect." },
    { name: "Disoriented", description: "A Disoriented creature may either move willingly or take an Action on its turn, but not both. It cannot take Bonus Actions or Reactions. Forced movement is unaffected." },
    { name: "Frozen", description: "The target's movement speed becomes 0 and it cannot take Reactions." },
    { name: "Slowed", description: "The target has −2 AC and cannot take Bonus Actions." },
    { name: "Stunned", description: "The target cannot take Actions, Bonus Actions, Reactions, or movement. Attacks against it automatically hit." },
    { name: "Frightened", description: "A Frightened creature has Disadvantage on ability checks and attack rolls while the source of its fear is within line of sight, and it cannot willingly move closer to the source of its fear." },
    { name: "Jammed", description: "The affected target's electronic systems are disabled. Jammed Blasters and Lightsabers cannot be used to attack. Jammed Vibroweapons and Electroweapons may still attack, but deal half damage. A Jammed Droid, vehicle, Gadget, or electronic system cannot use electronic actions or abilities until the condition ends." },
  ];

  const CONDITION_SHORT = {
    Restrained: "RST",
    Grappled: "GRP",
    Incapacitated: "INC",
    Invisible: "INV",
    Hidden: "HID",
    Blinded: "BLD",
    Unconscious: "UNC",
    Prone: "PRN",
    Burning: "BRN",
    Disoriented: "DIS",
    Frozen: "FRZ",
    Slowed: "SLW",
    Stunned: "STN",
    Frightened: "FRT",
    Jammed: "JMD",
  };

  const TERRAIN_TIERS = {
    fragile: { label: "Fragile", threshold: 5, examples: "windows, furniture", color: "#93c5fd" },
    light: { label: "Light", threshold: 10, examples: "wooden doors, crates", color: "#fcd34d" },
    standard: { label: "Standard", threshold: 20, examples: "barricades, metal doors", color: "#fb923c" },
    reinforced: { label: "Reinforced", threshold: 30, examples: "durasteel walls, bulkheads", color: "#94a3b8" },
    fortified: { label: "Fortified", threshold: 50, examples: "bunker walls, blast doors", color: "#64748b" },
  };

  const FACTION_COLORS = {
    "Droid Forces": "#d97706",
    "Clones": "#2563eb",
    "Galactic Empire": "#475569",
    "Rebel Alliance": "#dc2626",
    "Force Users": "#7c3aed",
    "Criminals": "#059669",
    "Beasts": "#854d0e",
    "Security Forces": "#0891b2",
    "PC": "#0ea5e9",
  };

  const SIZE_TO_CELLS = {
    Tiny: 1,
    Small: 1,
    Medium: 1,
    Large: 2,
    Huge: 3,
    Gargantuan: 4,
  };

  const ENEMIES = [
    {
      id: "b1-battle-droid", encounterPoints: 8, name: "B1 Battle Droid", faction: "Droid Forces", size: "Medium",
      ac: 12, hp: 8, speed: "30ft", traits: ["Droid"],
      actions: [
        { name: "Blaster Rifle", type: "action", description: "Ranged Weapon Attack. +3 to hit, 150/600ft range, 1d8+1 damage." },
      ],
      tactics: "B1 Droids form firing lines and concentrate on one target. They rarely seek cover unless commanded.",
    },
    {
      id: "b2-super-battle-droid", encounterPoints: 22, name: "B2 Super Battle Droid", faction: "Droid Forces", size: "Medium",
      ac: 15, hp: 28, speed: "25ft", traits: ["Droid"],
      actions: [
        { name: "Arm Cannon", type: "action", description: "Ranged Weapon Attack. +4 to hit, 100/400ft range, 1d10+3 damage." },
        { name: "Wrist Rocket", type: "action", description: "Choose a point within 60 feet. Creatures within 10 feet make a DC 12 Dexterity save, taking 2d6 damage on failure or half on success. Once per combat." },
      ],
      tactics: "B2s advance directly towards targets, firing all the while. Against clustered targets, they will fire their wrist rockets.",
    },
    {
      id: "bx-commando-droid", encounterPoints: 45, name: "BX Commando Droid", faction: "Droid Forces", size: "Medium",
      ac: 17, hp: 52, speed: "40ft", traits: ["Droid", "Commando"],
      actions: [
        { name: "Blaster Carbine", type: "action", description: "Ranged Weapon Attack. 60/240ft, +6 to hit, 1d6+4 damage." },
        { name: "Vibrosword", type: "action", description: "Melee Weapon Attack. 5ft range, +6 to hit, 1d8+4 damage. Vibrocutter." },
        { name: "Dodge", type: "reaction", description: "Gain +3 AC against an incoming attack that would hit. If this causes it to miss, move 5ft." },
      ],
      tactics: "Commando Droids strike from surprise and freely mix melee and ranged combat.",
    },
    {
      id: "droideka", encounterPoints: 55, name: "Droideka", faction: "Droid Forces", size: "Large",
      ac: 15, hp: 42, shields: 20, speed: "20ft", traits: ["Droid"],
      actions: [
        { name: "Deflector Shield", type: "passive", description: "Begins combat with 20 Shields. If not damaged for 2 turns, regenerates 1d8 Shields per turn, up to a maximum of 20." },
        { name: "Twin Blasters", type: "action", description: "Ranged Weapon Attack. +6 to hit, range 100/400 feet. Hit: 1d10+4 damage." },
        { name: "Wheel Mode", type: "bonus", description: "Speed becomes 60ft and AC becomes 17 until next turn, cannot attack or use Reactions; attacks bypass Shields." },
      ],
      tactics: "Droidekas roll into advantageous positions, deploy their shields, and hold narrow approaches with concentrated fire.",
    },
    {
      id: "dwarf-spider-droid", encounterPoints: 40, name: "Dwarf Spider Droid", faction: "Droid Forces", size: "Large",
      ac: 16, hp: 60, speed: "25ft", traits: ["Droid"],
      actions: [
        { name: "Blaster Cannon", type: "action", description: "Ranged Weapon Attack. +6 to hit, range 150/600 feet. Hit: 1d10+4 damage. Blast 5." },
        { name: "Stomp", type: "action", description: "Melee Weapon Attack. +6 to hit, reach 5 feet. Hit: 2d6+4 damage. DC 14 Strength save or Slowed." },
      ],
      tactics: "Spider Droids occupy open ground and fire into clustered enemies.",
    },
    {
      id: "clone-trooper", encounterPoints: 20, name: "Clone Trooper", faction: "Clones", size: "Medium",
      ac: 15, hp: 22, speed: "30ft", traits: ["Clone"],
      actions: [
        { name: "Blaster Rifle", type: "action", description: "Ranged Weapon Attack. +4 to hit, range 150/600 feet. Hit: 1d8+2 damage." },
        { name: "Thermal Detonator", type: "action", description: "Once per combat. Explodes after 1 turn for 4d6 damage in a 10ft radius." },
      ],
      tactics: "Capable of advanced tactics, cover, flanking, and using thermal detonators to displace enemies.",
    },
    {
      id: "clone-heavy-gunner", encounterPoints: 30, name: "Clone Heavy Gunner", faction: "Clones", size: "Medium",
      ac: 16, hp: 35, speed: "25ft", traits: ["Clone"],
      actions: [
        { name: "Blaster Cannon", type: "action", description: "Ranged Weapon Attack. +5 to hit, range 150/600 feet. Hit: 1d10+3 damage." },
        { name: "Suppressing Fire", type: "passive", description: "Targeted enemies must make a DC 14 Wisdom save or lose half their movement for one turn." },
      ],
      tactics: "Heavy Gunners deal heavy damage and suppress enemies, setting up grenades and flanking.",
    },
    {
      id: "arc-trooper", encounterPoints: 60, name: "ARC Trooper", faction: "Clones", size: "Medium",
      ac: 17, hp: 60, speed: "35ft", traits: ["Clone", "Commando"],
      actions: [
        { name: "Blaster Rifle", type: "action", description: "Ranged Weapon Attack. 150/600 feet, +6 to hit, 1d8+4 damage." },
        { name: "Ion Charge", type: "action", description: "Once per combat. Within 30ft, DC 14 Con save — 2d8 damage and Jammed on failure, half on success." },
        { name: "Extra Attack", type: "passive", description: "May attack twice per action." },
      ],
      tactics: "ARC Troopers excel at sabotage, smoke/recon, and high-priority flanking.",
    },
    {
      id: "stormtrooper", encounterPoints: 20, name: "Stormtrooper", faction: "Galactic Empire", size: "Medium",
      ac: 15, hp: 24, speed: "30ft", traits: ["Imperial"],
      actions: [
        { name: "Blaster Rifle", type: "action", description: "Ranged Weapon Attack. +4 to hit, range 150/600ft. Hit: 1d8+2 damage." },
        { name: "Vibroknife", type: "action", description: "Melee Weapon Attack. +4 to hit, reach 5ft. Hit: 1d6+2 damage. Vibrocutter." },
      ],
      tactics: "Stormtroopers use Cover, concentrate fire, and switch to Vibroknives in close quarters.",
    },
    {
      id: "rebel-ambusher", encounterPoints: 20, name: "Rebel Ambusher", faction: "Rebel Alliance", size: "Medium",
      ac: 13, hp: 18, speed: "35ft", traits: ["Guerrilla Warfare"],
      actions: [
        { name: "Shard Cannon", type: "action", description: "Ranged Weapon Attack. +5 to hit, range 20/50ft. Hit: 1d10+3 damage." },
        { name: "Vibroknife", type: "action", description: "Melee Weapon Attack. +5 to hit, reach 5ft. Hit: 1d6+3 damage. Vibrocutter." },
      ],
      tactics: "Conceal near enemy routes, strike at close range, and Disengage before retaliation.",
    },
    {
      id: "rebel-pathfinder", encounterPoints: 15, name: "Rebel Pathfinder", faction: "Rebel Alliance", size: "Medium",
      ac: 13, hp: 16, speed: "40ft", traits: ["Guerrilla Warfare"],
      actions: [
        { name: "Blaster Carbine", type: "action", description: "Ranged Weapon Attack. +5 to hit, range 60/240ft. Hit: 1d6+3 damage." },
        { name: "Forward Observation", type: "bonus", description: "Once per combat. Next allied Rebel ranged attack against target within 120ft gains +2 to hit." },
      ],
      tactics: "Locate patrols, mark targets, and guide allied cells through difficult terrain.",
    },
    {
      id: "sith-assassin", encounterPoints: 180, name: "Sith Assassin", faction: "Force Users", size: "Medium",
      ac: 18, hp: 110, speed: "40ft", traits: ["Sith", "Boss", "Fast"],
      actions: [
        { name: "Lightsaber", type: "action", description: "Melee Weapon Attack. +9 to hit, reach 5 feet. Hit: 1d8+5 damage. Melting." },
        { name: "Force Shroud", type: "action", description: "Become Invisible for 1 minute until attacking or using another ability. Once per combat." },
        { name: "Mark for Death", type: "bonus", description: "Advantage on first attack against marked target; Disadvantage against others." },
      ],
      tactics: "Open from stealth, pressure marked targets with two Fast turns, and reserve Force Shroud to reposition.",
    },
    {
      id: "jedi-knight-enemy", encounterPoints: 150, name: "Jedi Knight", faction: "Force Users", size: "Medium",
      ac: 18, hp: 110, speed: "35ft", traits: ["Jedi", "Boss", "Fast"],
      actions: [
        { name: "Lightsaber", type: "action", description: "Melee Weapon Attack. +9 to hit, reach 5 feet. Hit: 1d8+5 damage. Melting." },
        { name: "Force Shove", type: "action", description: "Two uses per combat. Within 30ft, DC 16 Strength save — 4d6 damage and pushed 15ft on failure." },
        { name: "Saber Ward", type: "reaction", description: "Roll 1d20+8 vs incoming Blaster attack to negate and reflect (+9 to hit, 1d8+5 damage)." },
      ],
      tactics: "Vanguard protector keeping allies inside Inspiring Presence (+1 attack, +2 saves within 60ft).",
    },
    {
      id: "gangster", encounterPoints: 12, name: "Gangster", faction: "Criminals", size: "Medium",
      ac: 13, hp: 14, speed: "30ft", traits: ["Dirty Fighter"],
      actions: [
        { name: "Blaster Pistol", type: "action", description: "Ranged Weapon Attack. +4 to hit, 60/240ft range. Hit: 1d6+2 damage." },
      ],
      tactics: "Gangsters rely on numbers, crossfire, and Dirty Fighter tricks.",
    },
    {
      id: "womp-rat", encounterPoints: 5, name: "Womp Rat", faction: "Beasts", size: "Small",
      ac: 11, hp: 6, speed: "35ft", traits: ["Beast"],
      actions: [
        { name: "Bite", type: "action", description: "Melee Weapon Attack. +3 to hit, 5ft reach. Hit: 1d4+1 damage." },
        { name: "Pack Tactics", type: "passive", description: "Advantage on attacks against targets another Womp Rat attacked this round." },
      ],
      tactics: "Swarm isolated targets relying on numbers and Pack Tactics.",
    },
    {
      id: "security-guard", encounterPoints: 20, name: "Security Guard", faction: "Security Forces", size: "Medium",
      ac: 13, hp: 18, speed: "30ft", traits: ["Overwatch"],
      actions: [
        { name: "Blaster Pistol", type: "action", description: "Ranged Weapon Attack. +4 to hit, 60/240ft range. Hit: 1d8+2 damage." },
        { name: "Stun Baton", type: "action", description: "Melee Weapon Attack. +4 to hit, 5ft reach. Hit: 1d6+2 damage." },
      ],
      tactics: "Hold cover and use Overwatch over patrol corridors.",
    },
  ];

  function createSampleScene() {
    return {
      version: 1,
      id: "hangar-bay-demo",
      name: "Hangar Bay 4 — Skirmish Demo",
      gridCols: 16,
      gridRows: 10,
      gridOpacity: 0.35,
      gridOffsetX: 0,
      gridOffsetY: 0,
      mapId: null,
      round: 1,
      activeTokenId: "t-arc",
      tokens: [
        {
          id: "t-arc", kind: "pc", sourceId: "arc-trooper", name: "ARC-1 (Vanguard)", faction: "Clones",
          x: 2, y: 4, sizeCells: 1, color: "#2563eb", ac: 17, hp: 60, maxHp: 60, shields: 10, maxShields: 10,
          speed: "35ft", conditions: [], initiative: 19, notes: "Sample squad leader (click to inspect, drag to move).",
        },
        {
          id: "t-clone-1", kind: "pc", sourceId: "clone-trooper", name: "Clone #1", faction: "Clones",
          x: 2, y: 2, sizeCells: 1, color: "#3b82f6", ac: 15, hp: 22, maxHp: 22, shields: 0, maxShields: 0,
          speed: "30ft", conditions: [], initiative: 15, notes: "",
        },
        {
          id: "t-clone-2", kind: "pc", sourceId: "clone-heavy-gunner", name: "Heavy #1", faction: "Clones",
          x: 1, y: 6, sizeCells: 1, color: "#1d4ed8", ac: 16, hp: 35, maxHp: 35, shields: 0, maxShields: 0,
          speed: "25ft", conditions: [], initiative: 12, notes: "Holding cover behind the standard barricade.",
        },
        {
          id: "t-droideka", kind: "enemy", sourceId: "droideka", name: "Droideka", faction: "Droid Forces",
          x: 10, y: 4, sizeCells: 2, color: "#b45309", ac: 15, hp: 42, maxHp: 42, shields: 20, maxShields: 20,
          speed: "20ft", conditions: [], initiative: 17, notes: "Deflector shield online (20 Shields).",
        },
        {
          id: "t-b2", kind: "enemy", sourceId: "b2-super-battle-droid", name: "B2 #1", faction: "Droid Forces",
          x: 12, y: 2, sizeCells: 1, color: "#d97706", ac: 15, hp: 28, maxHp: 28, shields: 0, maxShields: 0,
          speed: "25ft", conditions: ["Slowed"], initiative: 11, notes: "Hit by suppressing fire (-2 AC active).",
        },
        {
          id: "t-b1-1", kind: "enemy", sourceId: "b1-battle-droid", name: "B1 #1", faction: "Droid Forces",
          x: 13, y: 6, sizeCells: 1, color: "#f59e0b", ac: 12, hp: 8, maxHp: 8, shields: 0, maxShields: 0,
          speed: "30ft", conditions: [], initiative: 9, notes: "",
        },
        {
          id: "t-b1-2", kind: "enemy", sourceId: "b1-battle-droid", name: "B1 #2", faction: "Droid Forces",
          x: 13, y: 7, sizeCells: 1, color: "#f59e0b", ac: 12, hp: 5, maxHp: 8, shields: 0, maxShields: 0,
          speed: "30ft", conditions: ["Burning"], initiative: 7, notes: "",
        },
      ],
      terrain: [
        { id: "tr-1", x: 5, y: 2, tier: "light", state: "healthy", label: "Cargo Crate" },
        { id: "tr-2", x: 5, y: 3, tier: "light", state: "damaged", label: "Cracked Crate" },
        { id: "tr-3", x: 5, y: 6, tier: "standard", state: "healthy", label: "Barricade" },
        { id: "tr-4", x: 8, y: 4, tier: "reinforced", state: "healthy", label: "Bulkhead" },
        { id: "tr-5", x: 8, y: 5, tier: "reinforced", state: "healthy", label: "Bulkhead" },
        { id: "tr-6", x: 11, y: 7, tier: "fragile", state: "destroyed", label: "Console" },
      ],
      fogCells: ["14,0", "15,0", "14,1", "15,1"],
      diceLog: [
        { id: "d-0", time: "Init", label: "Demo Ready", detail: "Hangar Bay 4 loaded (16×10 grid, 5ft squares). Drag tokens, switch tools, or upload a map!", total: "—" },
      ],
    };
  }

  root.BBVTTData = {
    CONDITIONS,
    CONDITION_SHORT,
    TERRAIN_TIERS,
    FACTION_COLORS,
    SIZE_TO_CELLS,
    ENEMIES,
    createSampleScene,
  };
})(typeof window !== "undefined" ? window : this);

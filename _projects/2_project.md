---
layout: page
title: Blades & Blasters VTT
description: Tier 1 browser battlemap prototype for my custom sci-fi TTRPG, with destructible terrain, canonical stats, and IndexedDB map storage.
img: assets/img/bb-vtt-thumb.png
importance: 2
category: work
permalink: /projects/bb-vtt/
---

<link rel="stylesheet" href="{{ '/assets/bb-vtt/vtt.css' | relative_url }}?v={{ site.time | date: '%s' }}">

An interactive **Tier 1 (local / GM-screen) Virtual Tabletop prototype** for [**Blades & Blasters**](https://blades-and-blasters.github.io/), a sci-fi tabletop RPG I've been developing. It runs 100% client-side with zero backend — small scene state auto-saves to `localStorage` (`bb.vtt.v1`) while uploaded battlemap images persist as binary `Blob`s in **IndexedDB** (`bb-vtt-maps`).

**Links:** [Blades & Blasters Rulebook & Tools](https://blades-and-blasters.github.io/) &middot; [Website Repo](https://github.com/blades-and-blasters/blades-and-blasters.github.io) &middot; [Combat Lab Repo](https://github.com/Adrian-Grady/Blades_and_blaster_combat_lab)

<div data-bbvtt></div>

<script src="{{ '/assets/bb-vtt/data.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
<script src="{{ '/assets/bb-vtt/mapDb.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>
<script src="{{ '/assets/bb-vtt/vtt.js' | relative_url }}?v={{ site.time | date: '%s' }}"></script>

---

### Features in this Tier 1 prototype

- **HTML5 Canvas battlemap:** Pan (drag empty space or middle-click), zoom (scroll wheel), snap-to-grid token dragging (`1×1` and `2×2` Large tokens like the Droideka), HP & Shield bars, condition badges, active-turn halo, and a 5ft-square **Ruler** tool.
- **Canonical *Blades & Blasters* data:** 16 units across all 8 factions pulled straight from `enemies.ts` (including EP costs, AC, HP, Shields, tactics, and one-click regex-parsed attack/damage rolls) plus all **15 canonical conditions** from `rules.ts` (hover any chip for its rule text; toggling **Slowed** displays effective `AC − 2`).
- **Destructible terrain & cover:** Place `Fragile (5)`, `Light (10)`, `Standard (20)`, `Reinforced (30)`, and `Fortified (50)` cover tiles and test single-hit damage (with an **Explosive ×2** toggle) using B&B's non-accumulating Environmental Destruction rule (`Healthy` → `Damaged` → `Destroyed`).
- **Fog of war & table tools:** Paint/erase cell fog, switch between **GM View** and opaque **Player View**, collapse sidebars with **Present** mode for screen-sharing, track initiative & rounds, undo changes, and export/import scenes as JSON.
- **Split browser persistence:** JSON state saves to `localStorage` while uploaded map images are stored in **IndexedDB** so large maps don't hit `localStorage`'s ~5 MB string quota.

### Files

- Canonical data snapshot: `assets/bb-vtt/data.js`
- IndexedDB map storage: `assets/bb-vtt/mapDb.js`
- Canvas engine, store & UI: `assets/bb-vtt/vtt.js`, `assets/bb-vtt/vtt.css`

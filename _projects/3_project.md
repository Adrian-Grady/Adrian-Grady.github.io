---
layout: page
title: Blades & Blasters Combat Lab
description: Python Monte Carlo combat simulator and Tkinter desktop app for balancing Blades & Blasters (v0.3.85) across all 8 factions.
img: assets/img/bb-combat-lab-thumb.png
importance: 3
category: work
permalink: /projects/bb-combat-lab/
---

A pure-Python Monte Carlo combat simulator and **Tkinter desktop GUI** for [**Blades & Blasters**](https://blades-and-blasters.github.io/) (`v0.3.85`), built to stress-test encounter balance, enemy abilities, and multi-encounter resource attrition across a full adventuring day.

**Links:** [GitHub Repository](https://github.com/Adrian-Grady/Blades_and_blaster_combat_lab) &middot; [Blades & Blasters Rulebook & Tools](https://blades-and-blasters.github.io/) &middot; [Browser VTT Prototype]({{ '/projects/bb-vtt/' | relative_url }})

---

### What it includes

- **Full `v0.3.85` enemy & faction ruleset:** 70 enemies across all 8 factions (`Beasts`, `Criminals`, `Security Forces`, `Clones`, `Droid Forces`, `Galactic Empire`, `Rebel Alliance`, `Force Users`), with dedicated handlers for active abilities, reactions, arcs, grabs, suppression zones, `Overwatch`, `Burning`, `Electrotag`, and expanded Force abilities and Gadgets.
- **Website encounter generator port:** Matches the rulebook site's exact `±10%` EP-band encounter generator (`encounter_generator.py`) alongside preset and custom party/enemy builders.
- **Multi-encounter Day Attrition runner:** Models 1–10 sequential encounters with persistent HP, downs/deaths, exhaustion, Bacta, Hit Dice, supplies, FP/EC/Energy, gadget charges, and `none` / `short` / `long` rests.
- **Native desktop GUI (`combat_lab_gui.py`):** Zero external dependencies (Python 3.10+ stdlib + `tkinter`/`ttk`). Inspect KPIs, stage-by-stage attrition tables, filterable combat event traces, and export CSV or trace JSON.
- **Tested reproducibility:** Preserves frozen `v0.3.30` baseline data alongside `v0.3.85`, verified with `179` unit tests across rules hooks, faction mechanics, generator parity, and day-attrition curves under Windows `cp1252`.

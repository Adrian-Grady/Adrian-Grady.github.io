/*
 * Blades & Blasters — Tier 1 VTT Prototype (standalone client-side demo)
 * Reducer-driven state store + HTML5 Canvas battlemap + localStorage + IndexedDB maps.
 */
(function () {
  "use strict";

  const DATA = window.BBVTTData;
  const MAP_DB = window.BBVTTMapDb;
  if (!DATA) return;

  const STORAGE_KEY = "bb.vtt.v1";
  const CELL_PX = 64;
  const TERRAIN_STATES = ["healthy", "damaged", "destroyed"];

  const enemyById = new Map(DATA.ENEMIES.map((e) => [e.id, e]));
  const conditionByName = new Map(DATA.CONDITIONS.map((c) => [c.name, c]));

  function uid(prefix) {
    return `${prefix}-${Math.random().toString(36).slice(2, 8)}-${Date.now().toString(36).slice(-4)}`;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function formatSizeBytes(bytes) {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function rollDie(sides) {
    return 1 + Math.floor(Math.random() * sides);
  }

  function parseDiceExpr(expr) {
    const clean = String(expr || "").replace(/\s+/g, "").toLowerCase();
    const m = clean.match(/^(\d*)d(\d+)([+-]\d+)?$/);
    if (!m) {
      const mod = parseInt(clean, 10);
      if (!Number.isNaN(mod)) return { count: 1, sides: 20, mod };
      return null;
    }
    const count = Math.max(1, Math.min(50, parseInt(m[1] || "1", 10)));
    const sides = Math.max(2, Math.min(1000, parseInt(m[2], 10)));
    const mod = m[3] ? parseInt(m[3], 10) : 0;
    return { count, sides, mod };
  }

  function parseActionRolls(description) {
    const rolls = [];
    const hitMatch = description.match(/([+-]\d+)\s*to\s*hit/i);
    if (hitMatch) {
      rolls.push({ kind: "attack", label: `Hit ${hitMatch[1]}`, mod: parseInt(hitMatch[1], 10) });
    }
    const dmgMatch = description.match(/(\d+d\d+(?:\s*[+-]\s*\d+)?)\s*damage/i);
    if (dmgMatch) {
      const expr = dmgMatch[1].replace(/\s+/g, "");
      rolls.push({ kind: "damage", label: `Dmg ${expr}`, expr });
    }
    return rolls;
  }

  function safeLoadScene() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return DATA.createSampleScene();
      const parsed = JSON.parse(raw);
      if (!parsed || !Array.isArray(parsed.tokens) || !parsed.gridCols || !parsed.gridRows) {
        return DATA.createSampleScene();
      }
      return parsed;
    } catch {
      return DATA.createSampleScene();
    }
  }

  function safeSaveScene(scene) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(scene));
      return true;
    } catch {
      return false;
    }
  }

  function initVtt(root) {
    let scene = safeLoadScene();
    let undoStack = [];
    let tool = "select"; // select | ruler | terrain | fog
    let playerView = false;
    let presentMode = false;
    let selectedTokenId = scene.activeTokenId || (scene.tokens[0] && scene.tokens[0].id) || null;
    let selectedTerrainId = null;
    let diceMode = "normal"; // normal | adv | disadv
    let terrainBrushTier = "standard";
    let terrainDestroyMsg = "";

    // Camera state
    let cam = { x: 0, y: 0, zoom: 1 };
    let hasFittedOnce = false;

    // Uploaded map image (from IndexedDB)
    let mapImage = null;
    let mapObjectUrl = null;
    let mapStatusText = "Built-in Hangar";

    // Pointer interaction state
    let dragState = null;
    let rulerLine = null;
    let rafId = null;

    // Build DOM skeleton
    root.innerHTML = `
      <div class="bbvtt-shell">
        <div class="bbvtt-toolbar">
          <div class="bbvtt-group">
            <button type="button" class="bbvtt-btn active" data-tool="select">Select</button>
            <button type="button" class="bbvtt-btn" data-tool="ruler">Ruler</button>
            <button type="button" class="bbvtt-btn" data-tool="terrain">Terrain</button>
            <button type="button" class="bbvtt-btn" data-tool="fog">Fog</button>
            <span class="bbvtt-sep"></span>
            <button type="button" class="bbvtt-btn" data-action="spawn">+ Spawn</button>
            <button type="button" class="bbvtt-btn" data-action="undo" disabled>Undo</button>
          </div>
          <div class="bbvtt-group">
            <label class="bbvtt-btn" style="margin:0;cursor:pointer;">
              Upload Map
              <input type="file" accept="image/*" data-action="upload-map" hidden />
            </label>
            <button type="button" class="bbvtt-btn" data-action="clear-map" hidden>Clear Map</button>
            <span class="bbvtt-pill" data-el="map-status">Built-in Hangar</span>
            <span class="bbvtt-sep"></span>
            <button type="button" class="bbvtt-btn" data-action="toggle-view">GM View</button>
            <button type="button" class="bbvtt-btn" data-action="toggle-present">Present</button>
            <button type="button" class="bbvtt-btn" data-action="export">Export</button>
            <label class="bbvtt-btn" style="margin:0;cursor:pointer;">
              Import
              <input type="file" accept="application/json,.json" data-action="import" hidden />
            </label>
            <button type="button" class="bbvtt-btn danger" data-action="reset">Reset</button>
          </div>
        </div>

        <div class="bbvtt-main">
          <aside class="bbvtt-side bbvtt-left">
            <div class="bbvtt-section-head">
              <span>Initiative · Round <span data-el="round">1</span></span>
              <span>
                <button type="button" class="bbvtt-btn" style="padding:0.15rem 0.38rem;font-size:0.7rem;" data-action="roll-init" title="Roll d20 initiative for all tokens">Roll</button>
                <button type="button" class="bbvtt-btn" style="padding:0.15rem 0.42rem;font-size:0.7rem;" data-action="next-turn">Next</button>
              </span>
            </div>
            <div class="bbvtt-init-list" data-el="init-list"></div>

            <div class="bbvtt-section-head" style="margin-top:0.3rem;">
              <span>Dice Roller</span>
            </div>
            <div class="bbvtt-dice-modes">
              <button type="button" class="bbvtt-btn" data-dice-mode="adv">Adv</button>
              <button type="button" class="bbvtt-btn active" data-dice-mode="normal">Norm</button>
              <button type="button" class="bbvtt-btn" data-dice-mode="disadv">Disadv</button>
            </div>
            <div class="bbvtt-dice-grid">
              <button type="button" class="bbvtt-btn" data-roll-die="20">d20</button>
              <button type="button" class="bbvtt-btn" data-roll-die="12">d12</button>
              <button type="button" class="bbvtt-btn" data-roll-die="10">d10</button>
              <button type="button" class="bbvtt-btn" data-roll-die="8">d8</button>
              <button type="button" class="bbvtt-btn" data-roll-die="6">d6</button>
              <button type="button" class="bbvtt-btn" data-roll-die="4">d4</button>
            </div>
            <form class="bbvtt-dice-form" data-el="dice-form">
              <input type="text" class="bbvtt-input" placeholder="e.g. 2d6+3" />
              <button type="submit" class="bbvtt-btn">Roll</button>
            </form>

            <div class="bbvtt-section-head" style="margin-top:0.2rem;">
              <span>Log</span>
              <button type="button" class="bbvtt-btn" style="padding:0.1rem 0.35rem;font-size:0.68rem;" data-action="clear-log">Clear</button>
            </div>
            <div class="bbvtt-log" data-el="log"></div>
          </aside>

          <div class="bbvtt-canvas-wrap" data-el="canvas-wrap">
            <canvas class="bbvtt-canvas" data-el="canvas"></canvas>
            <div class="bbvtt-canvas-hud">
              <button type="button" class="bbvtt-hud-chip" data-action="fit">Fit View</button>
              <span class="bbvtt-hud-chip" data-el="grid-readout">16×10 · 5ft sq</span>
              <span class="bbvtt-hud-chip" data-el="tool-hint">Drag token to move · drag empty space to pan · scroll to zoom</span>
            </div>
          </div>

          <aside class="bbvtt-side bbvtt-right" data-el="inspector"></aside>
        </div>
      </div>

      <div class="bbvtt-modal-backdrop" data-el="spawn-modal" hidden>
        <div class="bbvtt-modal">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <h4>Spawn Unit</h4>
            <button type="button" class="bbvtt-btn" data-action="close-modal">Close</button>
          </div>
          <div style="display:grid;grid-template-columns:1fr 74px 92px;gap:0.4rem;">
            <select class="bbvtt-select" data-el="spawn-faction">
              <option value="ALL">All Factions</option>
            </select>
            <input type="number" class="bbvtt-input" data-el="spawn-qty" min="1" max="8" value="1" title="Quantity" />
            <select class="bbvtt-select" data-el="spawn-kind">
              <option value="enemy">Enemy</option>
              <option value="pc">PC / Ally</option>
            </select>
          </div>
          <div class="bbvtt-spawn-list" data-el="spawn-list"></div>
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
            <button type="button" class="bbvtt-btn" data-action="spawn-custom">+ Blank Custom Token</button>
            <button type="button" class="bbvtt-btn active" data-action="spawn-confirm">Add Selected</button>
          </div>
        </div>
      </div>
    `;

    const shellEl = root.querySelector(".bbvtt-shell");
    const canvasWrap = root.querySelector('[data-el="canvas-wrap"]');
    const canvas = root.querySelector('[data-el="canvas"]');
    const ctx = canvas.getContext("2d");
    const initListEl = root.querySelector('[data-el="init-list"]');
    const roundEl = root.querySelector('[data-el="round"]');
    const logEl = root.querySelector('[data-el="log"]');
    const inspectorEl = root.querySelector('[data-el="inspector"]');
    const mapStatusEl = root.querySelector('[data-el="map-status"]');
    const clearMapBtn = root.querySelector('[data-action="clear-map"]');
    const undoBtn = root.querySelector('[data-action="undo"]');
    const viewBtn = root.querySelector('[data-action="toggle-view"]');
    const presentBtn = root.querySelector('[data-action="toggle-present"]');
    const toolHintEl = root.querySelector('[data-el="tool-hint"]');
    const gridReadoutEl = root.querySelector('[data-el="grid-readout"]');
    const diceForm = root.querySelector('[data-el="dice-form"]');
    const spawnModal = root.querySelector('[data-el="spawn-modal"]');
    const spawnFactionEl = root.querySelector('[data-el="spawn-faction"]');
    const spawnQtyEl = root.querySelector('[data-el="spawn-qty"]');
    const spawnKindEl = root.querySelector('[data-el="spawn-kind"]');
    const spawnListEl = root.querySelector('[data-el="spawn-list"]');

    // Populate faction dropdown
    const factions = Array.from(new Set(DATA.ENEMIES.map((e) => e.faction)));
    for (const f of factions) {
      const opt = document.createElement("option");
      opt.value = f;
      opt.textContent = f;
      spawnFactionEl.appendChild(opt);
    }
    let spawnSelectedId = DATA.ENEMIES[0].id;

    function pushUndo() {
      undoStack.push(clone(scene));
      if (undoStack.length > 30) undoStack.shift();
      undoBtn.disabled = undoStack.length === 0;
    }

    function persist() {
      safeSaveScene(scene);
    }

    function addLog(label, detail, total) {
      const now = new Date();
      const time = now.toTimeString().slice(0, 5);
      scene.diceLog.unshift({ id: uid("d"), time, label, detail, total: String(total) });
      if (scene.diceLog.length > 40) scene.diceLog.length = 40;
      persist();
      renderLog();
    }

    function rollD20(mod, label) {
      const r1 = rollDie(20);
      const r2 = rollDie(20);
      let kept = r1;
      let detail = `[${r1}]`;
      if (diceMode === "adv") {
        kept = Math.max(r1, r2);
        detail = `Adv [${r1}, ${r2}] → ${kept}`;
      } else if (diceMode === "disadv") {
        kept = Math.min(r1, r2);
        detail = `Disadv [${r1}, ${r2}] → ${kept}`;
      }
      const total = kept + mod;
      const modStr = mod === 0 ? "" : mod > 0 ? ` + ${mod}` : ` − ${Math.abs(mod)}`;
      const critTag = kept === 20 ? " (CRIT!)" : kept === 1 ? " (Nat 1)" : "";
      addLog(label, `${detail}${modStr}${critTag}`, total);
    }

    function rollExpr(expr, label) {
      const parsed = parseDiceExpr(expr);
      if (!parsed) return false;
      const rolls = [];
      let sum = 0;
      for (let i = 0; i < parsed.count; i++) {
        const v = rollDie(parsed.sides);
        rolls.push(v);
        sum += v;
      }
      const total = sum + parsed.mod;
      const modStr = parsed.mod === 0 ? "" : parsed.mod > 0 ? ` + ${parsed.mod}` : ` − ${Math.abs(parsed.mod)}`;
      addLog(label, `[${rolls.join(", ")}]${modStr}`, total);
      return true;
    }

    // -------------------------------------------------------------------------
    // IndexedDB map loading / saving
    // -------------------------------------------------------------------------
    function revokeMapUrl() {
      if (mapObjectUrl) {
        URL.revokeObjectURL(mapObjectUrl);
        mapObjectUrl = null;
      }
      mapImage = null;
    }

    async function loadStoredMap() {
      revokeMapUrl();
      if (!scene.mapId || !MAP_DB) {
        mapStatusText = "Built-in Hangar";
        mapStatusEl.textContent = mapStatusText;
        clearMapBtn.hidden = true;
        scheduleDraw();
        return;
      }
      try {
        const blob = await MAP_DB.loadMap(scene.mapId);
        if (!blob) {
          mapStatusText = "Map missing (re-upload)";
          mapStatusEl.textContent = mapStatusText;
          clearMapBtn.hidden = false;
          scheduleDraw();
          return;
        }
        const url = URL.createObjectURL(blob);
        const img = new Image();
        img.onload = () => {
          mapImage = img;
          mapObjectUrl = url;
          mapStatusText = `IndexedDB · ${formatSizeBytes(blob.size)}`;
          mapStatusEl.textContent = mapStatusText;
          clearMapBtn.hidden = false;
          scheduleDraw();
        };
        img.onerror = () => {
          URL.revokeObjectURL(url);
          mapStatusText = "Map failed to decode";
          mapStatusEl.textContent = mapStatusText;
        };
        img.src = url;
      } catch {
        mapStatusText = "IndexedDB unavailable";
        mapStatusEl.textContent = mapStatusText;
      }
    }

    // -------------------------------------------------------------------------
    // Canvas coordinates & rendering
    // -------------------------------------------------------------------------
    function resizeCanvas() {
      const rect = canvasWrap.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!hasFittedOnce && rect.width > 0 && rect.height > 0) {
        fitView();
        hasFittedOnce = true;
      }
      scheduleDraw();
    }

    function fitView() {
      const rect = canvasWrap.getBoundingClientRect();
      const boardW = scene.gridCols * CELL_PX;
      const boardH = scene.gridRows * CELL_PX;
      const pad = 28;
      const zoom = Math.min((rect.width - pad) / boardW, (rect.height - pad) / boardH, 1.35);
      cam.zoom = Math.max(0.35, zoom);
      cam.x = (rect.width - boardW * cam.zoom) / 2;
      cam.y = (rect.height - boardH * cam.zoom) / 2;
      scheduleDraw();
    }

    function screenToWorld(sx, sy) {
      return {
        x: (sx - cam.x) / cam.zoom,
        y: (sy - cam.y) / cam.zoom,
      };
    }

    function screenToCell(sx, sy) {
      const w = screenToWorld(sx, sy);
      return {
        cx: Math.floor(w.x / CELL_PX),
        cy: Math.floor(w.y / CELL_PX),
      };
    }

    function getTokenAt(wx, wy) {
      for (let i = scene.tokens.length - 1; i >= 0; i--) {
        const t = scene.tokens[i];
        const left = t.x * CELL_PX;
        const top = t.y * CELL_PX;
        const size = (t.sizeCells || 1) * CELL_PX;
        if (wx >= left && wx <= left + size && wy >= top && wy <= top + size) {
          return t;
        }
      }
      return null;
    }

    function getTerrainAt(cx, cy) {
      return scene.terrain.find((tr) => tr.x === cx && tr.y === cy) || null;
    }

    function scheduleDraw() {
      if (rafId !== null) return;
      rafId = requestAnimationFrame(() => {
        rafId = null;
        draw();
      });
    }

    function drawHangarFloor(boardW, boardH) {
      ctx.fillStyle = "#1e2530";
      ctx.fillRect(0, 0, boardW, boardH);

      // Alternating deck plating
      for (let y = 0; y < scene.gridRows; y++) {
        for (let x = 0; x < scene.gridCols; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? "#242c39" : "#202733";
          ctx.fillRect(x * CELL_PX, y * CELL_PX, CELL_PX, CELL_PX);
        }
      }

      // Subtle landing bay center markings
      ctx.save();
      ctx.strokeStyle = "rgba(245, 158, 11, 0.25)";
      ctx.lineWidth = 3;
      ctx.setLineDash([12, 8]);
      ctx.strokeRect(CELL_PX * 3 + 8, CELL_PX * 1 + 8, (scene.gridCols - 6) * CELL_PX - 16, (scene.gridRows - 2) * CELL_PX - 16);
      ctx.restore();

      // Entry zone strips
      ctx.fillStyle = "rgba(59, 130, 246, 0.08)";
      ctx.fillRect(0, 0, CELL_PX * 3, boardH);
      ctx.fillStyle = "rgba(217, 119, 6, 0.08)";
      ctx.fillRect((scene.gridCols - 4) * CELL_PX, 0, CELL_PX * 4, boardH);
    }

    function draw() {
      const rect = canvasWrap.getBoundingClientRect();
      ctx.clearRect(0, 0, rect.width, rect.height);
      ctx.fillStyle = "#141820";
      ctx.fillRect(0, 0, rect.width, rect.height);

      const boardW = scene.gridCols * CELL_PX;
      const boardH = scene.gridRows * CELL_PX;

      ctx.save();
      ctx.translate(cam.x, cam.y);
      ctx.scale(cam.zoom, cam.zoom);

      // 1. Background map or procedural hangar floor
      if (mapImage) {
        ctx.drawImage(mapImage, 0, 0, boardW, boardH);
      } else {
        drawHangarFloor(boardW, boardH);
      }

      // 2. Grid lines
      ctx.strokeStyle = `rgba(226, 232, 240, ${scene.gridOpacity})`;
      ctx.lineWidth = 1 / cam.zoom;
      ctx.beginPath();
      for (let x = 0; x <= scene.gridCols; x++) {
        ctx.moveTo(x * CELL_PX, 0);
        ctx.lineTo(x * CELL_PX, boardH);
      }
      for (let y = 0; y <= scene.gridRows; y++) {
        ctx.moveTo(0, y * CELL_PX);
        ctx.lineTo(boardW, y * CELL_PX);
      }
      ctx.stroke();

      // Border
      ctx.strokeStyle = "rgba(226, 232, 240, 0.55)";
      ctx.lineWidth = 2 / cam.zoom;
      ctx.strokeRect(0, 0, boardW, boardH);

      // 3. Destructible terrain tiles
      for (const tr of scene.terrain) {
        const meta = DATA.TERRAIN_TIERS[tr.tier] || DATA.TERRAIN_TIERS.standard;
        const x = tr.x * CELL_PX + 4;
        const y = tr.y * CELL_PX + 4;
        const s = CELL_PX - 8;

        if (tr.state === "destroyed") {
          ctx.fillStyle = "rgba(100, 116, 139, 0.18)";
          ctx.fillRect(x, y, s, s);
          ctx.strokeStyle = "rgba(148, 163, 184, 0.45)";
          ctx.lineWidth = 1.5;
          ctx.setLineDash([5, 4]);
          ctx.strokeRect(x, y, s, s);
          ctx.setLineDash([]);
          ctx.strokeStyle = "rgba(220, 38, 38, 0.6)";
          ctx.beginPath();
          ctx.moveTo(x + 8, y + 8);
          ctx.lineTo(x + s - 8, y + s - 8);
          ctx.moveTo(x + s - 8, y + 8);
          ctx.lineTo(x + 8, y + s - 8);
          ctx.stroke();
        } else {
          ctx.fillStyle = tr.state === "damaged" ? "rgba(245, 158, 11, 0.28)" : "rgba(15, 23, 42, 0.5)";
          ctx.fillRect(x, y, s, s);
          ctx.strokeStyle = tr.state === "damaged" ? "#f59e0b" : meta.color;
          ctx.lineWidth = tr.id === selectedTerrainId ? 3.5 : 2.2;
          ctx.strokeRect(x, y, s, s);
        }

        ctx.fillStyle = tr.state === "destroyed" ? "#94a3b8" : "#f8fafc";
        ctx.font = "bold 10px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(tr.label || meta.label, x + s / 2, y + s / 2 - 5);
        ctx.font = "9px ui-monospace, monospace";
        ctx.fillStyle = tr.state === "damaged" ? "#fde68a" : "#cbd5e1";
        ctx.fillText(`T${meta.threshold} · ${tr.state[0].toUpperCase()}`, x + s / 2, y + s / 2 + 8);
      }

      // 4. Tokens
      for (const t of scene.tokens) {
        const sizeCells = t.sizeCells || 1;
        const px = t.x * CELL_PX;
        const py = t.y * CELL_PX;
        const total = sizeCells * CELL_PX;
        const cx = px + total / 2;
        const cy = py + total / 2;
        const radius = total * 0.4;
        const defeated = t.hp <= 0;

        // Active turn halo
        if (t.id === scene.activeTokenId && !defeated) {
          ctx.beginPath();
          ctx.arc(cx, cy, radius + 6, 0, Math.PI * 2);
          ctx.strokeStyle = "#22c55e";
          ctx.lineWidth = 3;
          ctx.stroke();
        }

        // Selected ring
        if (t.id === selectedTokenId) {
          ctx.beginPath();
          ctx.arc(cx, cy, radius + 3.5, 0, Math.PI * 2);
          ctx.strokeStyle = "#facc15";
          ctx.lineWidth = 2.5;
          ctx.stroke();
        }

        // Body
        ctx.save();
        if (defeated) ctx.globalAlpha = 0.42;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.fillStyle = t.color || "#64748b";
        ctx.fill();
        ctx.lineWidth = 2.5;
        ctx.strokeStyle = t.kind === "pc" ? "#e0f2fe" : "#0f172a";
        ctx.stroke();

        // Initials (strip symbols like # and parentheses for crisp badges)
        const parts = t.name
          .replace(/[()#]/g, " ")
          .replace(/-/g, " ")
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        let label = "U";
        if (parts.length === 1) {
          label = parts[0].slice(0, 2).toUpperCase();
        } else if (parts.length >= 2) {
          label = (parts[0][0] + parts[1][0]).toUpperCase();
        }
        ctx.fillStyle = "#ffffff";
        ctx.font = `bold ${Math.round(radius * 0.62)}px system-ui, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, cx, cy - 1);
        ctx.restore();

        // HP bar
        const barW = total - 14;
        const barH = 5;
        const barX = px + 7;
        const barY = py + total - 9;
        const hpRatio = t.maxHp > 0 ? Math.max(0, Math.min(1, t.hp / t.maxHp)) : 0;
        ctx.fillStyle = "rgba(0,0,0,0.75)";
        ctx.fillRect(barX, barY, barW, barH);
        ctx.fillStyle = hpRatio > 0.5 ? "#22c55e" : hpRatio > 0.25 ? "#f59e0b" : "#ef4444";
        ctx.fillRect(barX, barY, barW * hpRatio, barH);

        // Shield bar (above HP if token has shields)
        if (t.maxShields > 0) {
          const shRatio = Math.max(0, Math.min(1, t.shields / t.maxShields));
          ctx.fillStyle = "rgba(0,0,0,0.75)";
          ctx.fillRect(barX, barY - 6, barW, 4);
          ctx.fillStyle = "#38bdf8";
          ctx.fillRect(barX, barY - 6, barW * shRatio, 4);
        }

        // Condition pips (top-left of token)
        if (t.conditions && t.conditions.length > 0) {
          const show = t.conditions.slice(0, 2);
          show.forEach((cn, idx) => {
            const short = DATA.CONDITION_SHORT[cn] || cn.slice(0, 3).toUpperCase();
            const bx = px + 4 + idx * 26;
            const by = py + 4;
            ctx.fillStyle = "#b91c1c";
            ctx.fillRect(bx, by, 24, 12);
            ctx.fillStyle = "#fff";
            ctx.font = "bold 8px ui-monospace, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(short, bx + 12, by + 6.5);
          });
          if (t.conditions.length > 2) {
            ctx.fillStyle = "#111827";
            ctx.fillRect(px + 56, py + 4, 14, 12);
            ctx.fillStyle = "#fde68a";
            ctx.font = "bold 8px ui-monospace, monospace";
            ctx.fillText(`+${t.conditions.length - 2}`, px + 63, py + 10.5);
          }
        }
      }

      // 5. Fog of war
      if (scene.fogCells && scene.fogCells.length > 0) {
        ctx.fillStyle = playerView ? "rgba(5, 8, 14, 0.99)" : "rgba(5, 8, 14, 0.56)";
        for (const key of scene.fogCells) {
          const [fx, fy] = key.split(",").map(Number);
          if (fx >= 0 && fx < scene.gridCols && fy >= 0 && fy < scene.gridRows) {
            ctx.fillRect(fx * CELL_PX, fy * CELL_PX, CELL_PX, CELL_PX);
          }
        }
      }

      // 6. Distance ruler overlay
      if (rulerLine) {
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 3 / cam.zoom;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.moveTo(rulerLine.x1, rulerLine.y1);
        ctx.lineTo(rulerLine.x2, rulerLine.y2);
        ctx.stroke();
        ctx.setLineDash([]);

        const dx = Math.abs(Math.floor(rulerLine.x2 / CELL_PX) - Math.floor(rulerLine.x1 / CELL_PX));
        const dy = Math.abs(Math.floor(rulerLine.y2 / CELL_PX) - Math.floor(rulerLine.y1 / CELL_PX));
        const squares = Math.max(dx, dy);
        const ft = squares * 5;
        const midX = (rulerLine.x1 + rulerLine.x2) / 2;
        const midY = (rulerLine.y1 + rulerLine.y2) / 2;
        const text = `${ft} ft (${squares} sq)`;
        ctx.font = "bold 12px system-ui, sans-serif";
        const tw = ctx.measureText(text).width + 14;
        ctx.fillStyle = "rgba(15, 23, 42, 0.9)";
        ctx.fillRect(midX - tw / 2, midY - 12, tw, 24);
        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 1.5;
        ctx.strokeRect(midX - tw / 2, midY - 12, tw, 24);
        ctx.fillStyle = "#f8fafc";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(text, midX, midY);
      }

      ctx.restore();
    }

    // -------------------------------------------------------------------------
    // UI rendering
    // -------------------------------------------------------------------------
    function renderInitiative() {
      roundEl.textContent = String(scene.round || 1);
      const sorted = [...scene.tokens].sort((a, b) => (b.initiative ?? -999) - (a.initiative ?? -999));
      initListEl.innerHTML = "";

      for (const t of sorted) {
        const row = document.createElement("div");
        row.className = "bbvtt-init-row";
        if (t.id === selectedTokenId) row.classList.add("selected");
        if (t.id === scene.activeTokenId) row.classList.add("active-turn");
        if (t.hp <= 0) row.classList.add("defeated");

        const inp = document.createElement("input");
        inp.type = "number";
        inp.className = "bbvtt-init-val";
        inp.value = t.initiative === null || t.initiative === undefined ? "" : String(t.initiative);
        inp.placeholder = "—";
        inp.addEventListener("click", (e) => e.stopPropagation());
        inp.addEventListener("change", () => {
          pushUndo();
          t.initiative = inp.value === "" ? null : parseInt(inp.value, 10);
          persist();
          renderInitiative();
        });

        const dot = document.createElement("span");
        dot.className = "bbvtt-dot";
        dot.style.background = t.color || "#64748b";

        const name = document.createElement("span");
        name.className = "bbvtt-init-name";
        name.textContent = t.name;

        const hp = document.createElement("span");
        hp.className = "bbvtt-init-hp";
        hp.textContent = `${t.hp}/${t.maxHp}`;

        row.append(inp, dot, name, hp);
        row.addEventListener("click", () => {
          selectedTokenId = t.id;
          selectedTerrainId = null;
          renderAll();
        });
        initListEl.appendChild(row);
      }
    }

    function renderLog() {
      logEl.innerHTML = "";
      for (const entry of scene.diceLog) {
        const div = document.createElement("div");
        div.className = "bbvtt-log-entry";
        div.innerHTML = `
          <div class="bbvtt-log-top">
            <span>${escapeHtml(entry.label)}</span>
            <span class="bbvtt-log-total">${escapeHtml(entry.total)}</span>
          </div>
          <div class="bbvtt-log-detail">${escapeHtml(entry.detail)}</div>
        `;
        logEl.appendChild(div);
      }
      logEl.scrollTop = 0;
    }

    function escapeHtml(s) {
      return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    }

    function renderInspector() {
      inspectorEl.innerHTML = "";

      if (selectedTerrainId) {
        const tr = scene.terrain.find((x) => x.id === selectedTerrainId);
        if (tr) {
          renderTerrainInspector(tr);
          return;
        }
      }

      const token = scene.tokens.find((t) => t.id === selectedTokenId);
      if (!token) {
        inspectorEl.innerHTML = `
          <div class="bbvtt-section-head"><span>Inspector</span></div>
          <div class="bbvtt-card">
            <div class="bbvtt-muted">Select a token or terrain tile on the map to view stats, apply damage, toggle the 15 canonical conditions, or roll enemy attacks.</div>
            <div class="bbvtt-stat-row" style="margin-top:0.2rem;">
              <div class="bbvtt-stat-box">
                <div class="bbvtt-stat-label">Cols</div>
                <input type="number" class="bbvtt-input" style="text-align:center;margin-top:0.2rem;" min="6" max="40" value="${scene.gridCols}" data-el="cfg-cols" />
              </div>
              <div class="bbvtt-stat-box">
                <div class="bbvtt-stat-label">Rows</div>
                <input type="number" class="bbvtt-input" style="text-align:center;margin-top:0.2rem;" min="6" max="30" value="${scene.gridRows}" data-el="cfg-rows" />
              </div>
              <div class="bbvtt-stat-box">
                <div class="bbvtt-stat-label">Fog</div>
                <div class="bbvtt-stat-value">${scene.fogCells.length}</div>
              </div>
            </div>
            <button type="button" class="bbvtt-btn" data-action="clear-fog">Clear All Fog</button>
          </div>
          <div class="bbvtt-card">
            <div class="bbvtt-section-head"><span>Terrain Brush</span></div>
            <select class="bbvtt-select" data-el="brush-tier">
              ${Object.entries(DATA.TERRAIN_TIERS)
                .map(([k, v]) => `<option value="${k}" ${k === terrainBrushTier ? "selected" : ""}>${v.label} (T${v.threshold}) — ${v.examples}</option>`)
                .join("")}
            </select>
            <div class="bbvtt-muted">Switch to the <strong>Terrain</strong> tool and click any cell to place or edit destructible cover.</div>
          </div>
        `;
        inspectorEl.querySelector('[data-el="cfg-cols"]').addEventListener("change", (e) => {
          pushUndo();
          scene.gridCols = Math.max(6, Math.min(40, parseInt(e.target.value, 10) || 16));
          gridReadoutEl.textContent = `${scene.gridCols}×${scene.gridRows} · 5ft sq`;
          persist();
          fitView();
        });
        inspectorEl.querySelector('[data-el="cfg-rows"]').addEventListener("change", (e) => {
          pushUndo();
          scene.gridRows = Math.max(6, Math.min(30, parseInt(e.target.value, 10) || 10));
          gridReadoutEl.textContent = `${scene.gridCols}×${scene.gridRows} · 5ft sq`;
          persist();
          fitView();
        });
        inspectorEl.querySelector('[data-action="clear-fog"]').addEventListener("click", () => {
          pushUndo();
          scene.fogCells = [];
          persist();
          renderAll();
        });
        inspectorEl.querySelector('[data-el="brush-tier"]').addEventListener("change", (e) => {
          terrainBrushTier = e.target.value;
        });
        return;
      }

      const isSlowed = token.conditions.includes("Slowed");
      const effAc = isSlowed ? token.ac - 2 : token.ac;
      const src = token.sourceId ? enemyById.get(token.sourceId) : null;

      inspectorEl.innerHTML = `
        <div class="bbvtt-section-head">
          <span>${escapeHtml(token.kind.toUpperCase())} Inspector</span>
          <span style="display:flex;gap:0.25rem;">
            <button type="button" class="bbvtt-btn" style="padding:0.12rem 0.35rem;font-size:0.68rem;" data-action="dup-token">Dup</button>
            <button type="button" class="bbvtt-btn danger" style="padding:0.12rem 0.35rem;font-size:0.68rem;" data-action="del-token">Del</button>
          </span>
        </div>

        <div class="bbvtt-card">
          <input type="text" class="bbvtt-input" style="font-weight:700;" data-el="tok-name" value="${escapeHtml(token.name)}" />
          <div class="bbvtt-stat-row">
            <div class="bbvtt-stat-box">
              <div class="bbvtt-stat-label">AC</div>
              <div class="bbvtt-stat-value">${effAc}</div>
              ${isSlowed ? `<div class="bbvtt-stat-note">Slowed (−2)</div>` : ""}
            </div>
            <div class="bbvtt-stat-box">
              <div class="bbvtt-stat-label">Speed</div>
              <div class="bbvtt-stat-value" style="font-size:0.82rem;">${escapeHtml(token.speed)}</div>
            </div>
            <div class="bbvtt-stat-box">
              <div class="bbvtt-stat-label">Size</div>
              <div class="bbvtt-stat-value" style="font-size:0.82rem;">${token.sizeCells}×${token.sizeCells}</div>
            </div>
          </div>

          <div class="bbvtt-bar-row">
            <label>HP</label>
            <button type="button" class="bbvtt-btn" style="padding:0.15rem 0.35rem;" data-hp="-5">-5</button>
            <button type="button" class="bbvtt-btn" style="padding:0.15rem 0.35rem;" data-hp="-1">-1</button>
            <input type="number" data-el="tok-hp" value="${token.hp}" />
            <span class="bbvtt-muted">/${token.maxHp}</span>
            <button type="button" class="bbvtt-btn" style="padding:0.15rem 0.35rem;" data-hp="5">+5</button>
          </div>

          <div class="bbvtt-bar-row">
            <label>Shield</label>
            <button type="button" class="bbvtt-btn" style="padding:0.15rem 0.35rem;" data-sh="-5">-5</button>
            <input type="number" data-el="tok-sh" value="${token.shields}" />
            <span class="bbvtt-muted">/${token.maxShields}</span>
            <button type="button" class="bbvtt-btn" style="padding:0.15rem 0.35rem;" data-sh="5">+5</button>
          </div>

          <form style="display:flex;gap:0.3rem;" data-el="dmg-form">
            <input type="number" min="1" class="bbvtt-input" placeholder="Apply dmg (shields first)" />
            <button type="submit" class="bbvtt-btn danger">Hit</button>
          </form>
        </div>

        <div class="bbvtt-card">
          <div class="bbvtt-section-head"><span>Conditions (15 canonical)</span></div>
          <div class="bbvtt-cond-grid" data-el="cond-grid"></div>
        </div>

        ${
          src
            ? `
        <div class="bbvtt-card">
          <div class="bbvtt-section-head"><span>${escapeHtml(src.name)} Actions</span><span class="bbvtt-muted">EP ${src.encounterPoints ?? "—"}</span></div>
          <div data-el="actions-list"></div>
          <div class="bbvtt-muted" style="border-top:1px solid var(--vtt-border);padding-top:0.35rem;"><strong>Tactics:</strong> ${escapeHtml(src.tactics)}</div>
        </div>`
            : ""
        }

        <div class="bbvtt-card">
          <div class="bbvtt-section-head"><span>Notes</span></div>
          <textarea class="bbvtt-textarea" data-el="tok-notes" placeholder="GM notes...">${escapeHtml(token.notes || "")}</textarea>
        </div>
      `;

      // Bind token controls
      inspectorEl.querySelector('[data-el="tok-name"]').addEventListener("change", (e) => {
        pushUndo();
        token.name = e.target.value.trim() || "Token";
        persist();
        renderInitiative();
        scheduleDraw();
      });

      inspectorEl.querySelector('[data-el="tok-hp"]').addEventListener("change", (e) => {
        pushUndo();
        token.hp = Math.max(0, parseInt(e.target.value, 10) || 0);
        persist();
        renderAll();
      });

      inspectorEl.querySelector('[data-el="tok-sh"]').addEventListener("change", (e) => {
        pushUndo();
        token.shields = Math.max(0, parseInt(e.target.value, 10) || 0);
        persist();
        renderAll();
      });

      inspectorEl.querySelectorAll("[data-hp]").forEach((btn) => {
        btn.addEventListener("click", () => {
          pushUndo();
          const delta = parseInt(btn.dataset.hp, 10);
          token.hp = Math.max(0, Math.min(token.maxHp, token.hp + delta));
          persist();
          renderAll();
        });
      });

      inspectorEl.querySelectorAll("[data-sh]").forEach((btn) => {
        btn.addEventListener("click", () => {
          pushUndo();
          const delta = parseInt(btn.dataset.sh, 10);
          token.shields = Math.max(0, Math.min(Math.max(token.maxShields, token.shields + delta), token.shields + delta));
          if (token.shields > token.maxShields) token.maxShields = token.shields;
          persist();
          renderAll();
        });
      });

      inspectorEl.querySelector('[data-el="dmg-form"]').addEventListener("submit", (e) => {
        e.preventDefault();
        const val = parseInt(e.currentTarget.querySelector("input").value, 10);
        if (!val || val <= 0) return;
        pushUndo();
        let rem = val;
        const absorbed = Math.min(token.shields, rem);
        token.shields -= absorbed;
        rem -= absorbed;
        token.hp = Math.max(0, token.hp - rem);
        addLog(
          `Damage → ${token.name}`,
          absorbed > 0 ? `${absorbed} absorbed by Shields, ${rem} to HP` : `${rem} to HP`,
          `-${val}`
        );
        persist();
        renderAll();
      });

      const condGrid = inspectorEl.querySelector('[data-el="cond-grid"]');
      for (const c of DATA.CONDITIONS) {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "bbvtt-cond-chip" + (token.conditions.includes(c.name) ? " on" : "");
        chip.textContent = c.name;
        chip.title = c.description;
        chip.addEventListener("click", () => {
          pushUndo();
          const idx = token.conditions.indexOf(c.name);
          if (idx >= 0) token.conditions.splice(idx, 1);
          else token.conditions.push(c.name);
          persist();
          renderAll();
        });
        condGrid.appendChild(chip);
      }

      if (src) {
        const actionsList = inspectorEl.querySelector('[data-el="actions-list"]');
        for (const act of src.actions) {
          const item = document.createElement("div");
          item.className = "bbvtt-action-item";
          item.innerHTML = `
            <div class="bbvtt-action-head">
              <strong>${escapeHtml(act.name)}</strong>
              <span class="bbvtt-action-type">${escapeHtml(act.type)}</span>
            </div>
            <div class="bbvtt-muted">${escapeHtml(act.description)}</div>
          `;
          const parsedRolls = parseActionRolls(act.description);
          if (parsedRolls.length > 0) {
            const rollRow = document.createElement("div");
            rollRow.className = "bbvtt-action-rolls";
            for (const r of parsedRolls) {
              const btn = document.createElement("button");
              btn.type = "button";
              btn.className = "bbvtt-btn";
              btn.style.padding = "0.18rem 0.45rem";
              btn.style.fontSize = "0.72rem";
              btn.textContent = r.label;
              btn.addEventListener("click", () => {
                if (r.kind === "attack") rollD20(r.mod, `${token.name}: ${act.name}`);
                else rollExpr(r.expr, `${token.name}: ${act.name} dmg`);
              });
              rollRow.appendChild(btn);
            }
            item.appendChild(rollRow);
          }
          actionsList.appendChild(item);
        }
      }

      inspectorEl.querySelector('[data-el="tok-notes"]').addEventListener("change", (e) => {
        token.notes = e.target.value;
        persist();
      });

      inspectorEl.querySelector('[data-action="dup-token"]').addEventListener("click", () => {
        pushUndo();
        const copy = clone(token);
        copy.id = uid("t");
        copy.name = token.name + " (copy)";
        copy.x = Math.min(scene.gridCols - (copy.sizeCells || 1), token.x + 1);
        scene.tokens.push(copy);
        selectedTokenId = copy.id;
        persist();
        renderAll();
      });

      inspectorEl.querySelector('[data-action="del-token"]').addEventListener("click", () => {
        pushUndo();
        scene.tokens = scene.tokens.filter((t) => t.id !== token.id);
        if (scene.activeTokenId === token.id) scene.activeTokenId = null;
        selectedTokenId = null;
        persist();
        renderAll();
      });
    }

    function renderTerrainInspector(tr) {
      const meta = DATA.TERRAIN_TIERS[tr.tier] || DATA.TERRAIN_TIERS.standard;
      inspectorEl.innerHTML = `
        <div class="bbvtt-section-head">
          <span>Destructible Terrain</span>
          <button type="button" class="bbvtt-btn danger" style="padding:0.12rem 0.35rem;font-size:0.68rem;" data-action="del-terrain">Del</button>
        </div>
        <div class="bbvtt-card">
          <input type="text" class="bbvtt-input" data-el="tr-label" value="${escapeHtml(tr.label || "")}" placeholder="Label (e.g. Crate, Bulkhead)" />
          <select class="bbvtt-select" data-el="tr-tier">
            ${Object.entries(DATA.TERRAIN_TIERS)
              .map(([k, v]) => `<option value="${k}" ${k === tr.tier ? "selected" : ""}>${v.label} — Threshold ${v.threshold} (${v.examples})</option>`)
              .join("")}
          </select>
          <select class="bbvtt-select" data-el="tr-state">
            ${TERRAIN_STATES.map((s) => `<option value="${s}" ${s === tr.state ? "selected" : ""}>${s[0].toUpperCase() + s.slice(1)}</option>`).join("")}
          </select>
          <div class="bbvtt-muted">Threshold: <strong>${meta.threshold}</strong> (2× = ${meta.threshold * 2}). Damage does not accumulate between hits.</div>
          <form style="display:flex;flex-direction:column;gap:0.35rem;" data-el="tr-dmg-form">
            <div style="display:flex;gap:0.3rem;">
              <input type="number" min="1" class="bbvtt-input" placeholder="Single-hit damage" />
              <button type="submit" class="bbvtt-btn danger">Test Hit</button>
            </div>
            <label style="display:flex;align-items:center;gap:0.35rem;font-size:0.76rem;margin:0;cursor:pointer;">
              <input type="checkbox" /> Explosive (×2 to physical cover)
            </label>
          </form>
          ${terrainDestroyMsg ? `<div class="bbvtt-result-banner">${escapeHtml(terrainDestroyMsg)}</div>` : ""}
        </div>
      `;

      inspectorEl.querySelector('[data-el="tr-label"]').addEventListener("change", (e) => {
        pushUndo();
        tr.label = e.target.value.trim();
        persist();
        scheduleDraw();
      });

      inspectorEl.querySelector('[data-el="tr-tier"]').addEventListener("change", (e) => {
        pushUndo();
        tr.tier = e.target.value;
        terrainDestroyMsg = "";
        persist();
        renderAll();
      });

      inspectorEl.querySelector('[data-el="tr-state"]').addEventListener("change", (e) => {
        pushUndo();
        tr.state = e.target.value;
        terrainDestroyMsg = "";
        persist();
        renderAll();
      });

      inspectorEl.querySelector('[data-el="tr-dmg-form"]').addEventListener("submit", (e) => {
        e.preventDefault();
        const raw = parseInt(e.currentTarget.querySelector('input[type="number"]').value, 10);
        if (!raw || raw <= 0) return;
        const explosive = e.currentTarget.querySelector('input[type="checkbox"]').checked;
        const effective = explosive ? raw * 2 : raw;
        const t = meta.threshold;
        const curIdx = TERRAIN_STATES.indexOf(tr.state);
        let steps = 0;
        if (effective >= t * 2) steps = 2;
        else if (effective >= t) steps = 1;

        pushUndo();
        const nextIdx = Math.min(2, curIdx + steps);
        const prev = tr.state;
        tr.state = TERRAIN_STATES[nextIdx];
        terrainDestroyMsg =
          steps === 0
            ? `${effective} dmg < threshold ${t}: no structural effect.`
            : `${effective} dmg vs T${t}: ${prev} → ${tr.state} (+${steps} step${steps > 1 ? "s" : ""}).`;
        addLog(`Terrain: ${tr.label || meta.label}`, terrainDestroyMsg, `${effective} dmg`);
        persist();
        renderAll();
      });

      inspectorEl.querySelector('[data-action="del-terrain"]').addEventListener("click", () => {
        pushUndo();
        scene.terrain = scene.terrain.filter((x) => x.id !== tr.id);
        selectedTerrainId = null;
        terrainDestroyMsg = "";
        persist();
        renderAll();
      });
    }

    function renderAll() {
      undoBtn.disabled = undoStack.length === 0;
      gridReadoutEl.textContent = `${scene.gridCols}×${scene.gridRows} · 5ft sq`;
      renderInitiative();
      renderLog();
      renderInspector();
      scheduleDraw();
    }

    // -------------------------------------------------------------------------
    // Spawn modal
    // -------------------------------------------------------------------------
    function renderSpawnList() {
      const f = spawnFactionEl.value;
      const list = f === "ALL" ? DATA.ENEMIES : DATA.ENEMIES.filter((e) => e.faction === f);
      spawnListEl.innerHTML = "";
      if (!list.some((e) => e.id === spawnSelectedId) && list[0]) spawnSelectedId = list[0].id;

      for (const e of list) {
        const div = document.createElement("div");
        div.className = "bbvtt-spawn-item" + (e.id === spawnSelectedId ? " selected" : "");
        div.innerHTML = `
          <div>
            <strong>${escapeHtml(e.name)}</strong>
            <div class="bbvtt-muted">${escapeHtml(e.faction)} · ${escapeHtml(e.size)} · AC ${e.ac} · HP ${e.hp}${e.shields ? ` · Sh ${e.shields}` : ""}</div>
          </div>
          <span class="bbvtt-pill">EP ${e.encounterPoints ?? "—"}</span>
        `;
        div.addEventListener("click", () => {
          spawnSelectedId = e.id;
          renderSpawnList();
        });
        spawnListEl.appendChild(div);
      }
    }

    function findOpenCell(sizeCells) {
      for (let y = 0; y <= scene.gridRows - sizeCells; y++) {
        for (let x = 0; x <= scene.gridCols - sizeCells; x++) {
          const occupied = scene.tokens.some((t) => {
            const s = t.sizeCells || 1;
            return x < t.x + s && x + sizeCells > t.x && y < t.y + s && y + sizeCells > t.y;
          });
          if (!occupied) return { x, y };
        }
      }
      return { x: 0, y: 0 };
    }

    // -------------------------------------------------------------------------
    // Canvas pointer events
    // -------------------------------------------------------------------------
    canvas.addEventListener("pointerdown", (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const w = screenToWorld(sx, sy);
      const { cx, cy } = screenToCell(sx, sy);

      if (e.button === 1) {
        dragState = { type: "pan", startX: sx, startY: sy, origCamX: cam.x, origCamY: cam.y };
        canvas.setPointerCapture(e.pointerId);
        return;
      }

      if (tool === "ruler") {
        rulerLine = { x1: w.x, y1: w.y, x2: w.x, y2: w.y };
        dragState = { type: "ruler" };
        canvas.setPointerCapture(e.pointerId);
        scheduleDraw();
        return;
      }

      if (tool === "fog") {
        if (cx >= 0 && cx < scene.gridCols && cy >= 0 && cy < scene.gridRows) {
          pushUndo();
          const key = `${cx},${cy}`;
          const has = scene.fogCells.includes(key);
          const mode = has ? "erase" : "paint";
          dragState = { type: "fog", mode, visited: new Set([key]) };
          if (mode === "paint") scene.fogCells.push(key);
          else scene.fogCells = scene.fogCells.filter((k) => k !== key);
          canvas.setPointerCapture(e.pointerId);
          scheduleDraw();
        }
        return;
      }

      if (tool === "terrain") {
        if (cx >= 0 && cx < scene.gridCols && cy >= 0 && cy < scene.gridRows) {
          const existing = getTerrainAt(cx, cy);
          if (existing) {
            selectedTerrainId = existing.id;
            selectedTokenId = null;
          } else {
            pushUndo();
            const meta = DATA.TERRAIN_TIERS[terrainBrushTier];
            const created = { id: uid("tr"), x: cx, y: cy, tier: terrainBrushTier, state: "healthy", label: meta.label };
            scene.terrain.push(created);
            selectedTerrainId = created.id;
            selectedTokenId = null;
          }
          terrainDestroyMsg = "";
          persist();
          renderAll();
        }
        return;
      }

      // Select tool
      const hitToken = getTokenAt(w.x, w.y);
      if (hitToken) {
        selectedTokenId = hitToken.id;
        selectedTerrainId = null;
        dragState = {
          type: "token",
          token: hitToken,
          origX: hitToken.x,
          origY: hitToken.y,
          offsetX: w.x - hitToken.x * CELL_PX,
          offsetY: w.y - hitToken.y * CELL_PX,
          moved: false,
        };
        canvas.setPointerCapture(e.pointerId);
        renderAll();
        return;
      }

      const hitTerrain = getTerrainAt(cx, cy);
      if (hitTerrain) {
        selectedTerrainId = hitTerrain.id;
        selectedTokenId = null;
        terrainDestroyMsg = "";
        renderAll();
        return;
      }

      // Empty background → pan
      selectedTokenId = null;
      selectedTerrainId = null;
      dragState = { type: "pan", startX: sx, startY: sy, origCamX: cam.x, origCamY: cam.y };
      canvas.setPointerCapture(e.pointerId);
      renderAll();
    });

    canvas.addEventListener("pointermove", (e) => {
      if (!dragState) return;
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const w = screenToWorld(sx, sy);

      if (dragState.type === "pan") {
        cam.x = dragState.origCamX + (sx - dragState.startX);
        cam.y = dragState.origCamY + (sy - dragState.startY);
        scheduleDraw();
      } else if (dragState.type === "ruler") {
        rulerLine.x2 = w.x;
        rulerLine.y2 = w.y;
        scheduleDraw();
      } else if (dragState.type === "fog") {
        const { cx, cy } = screenToCell(sx, sy);
        if (cx >= 0 && cx < scene.gridCols && cy >= 0 && cy < scene.gridRows) {
          const key = `${cx},${cy}`;
          if (!dragState.visited.has(key)) {
            dragState.visited.add(key);
            if (dragState.mode === "paint" && !scene.fogCells.includes(key)) scene.fogCells.push(key);
            if (dragState.mode === "erase") scene.fogCells = scene.fogCells.filter((k) => k !== key);
            scheduleDraw();
          }
        }
      } else if (dragState.type === "token") {
        const t = dragState.token;
        const sizeCells = t.sizeCells || 1;
        const nx = Math.max(0, Math.min(scene.gridCols - sizeCells, Math.round((w.x - dragState.offsetX) / CELL_PX)));
        const ny = Math.max(0, Math.min(scene.gridRows - sizeCells, Math.round((w.y - dragState.offsetY) / CELL_PX)));
        if (nx !== t.x || ny !== t.y) {
          if (!dragState.moved) {
            pushUndo();
            dragState.moved = true;
          }
          t.x = nx;
          t.y = ny;
          scheduleDraw();
        }
      }
    });

    function endDrag() {
      if (!dragState) return;
      if (dragState.type === "token" && dragState.moved) persist();
      if (dragState.type === "fog") persist();
      dragState = null;
      undoBtn.disabled = undoStack.length === 0;
    }

    canvas.addEventListener("pointerup", endDrag);
    canvas.addEventListener("pointercancel", endDrag);

    canvas.addEventListener(
      "wheel",
      (e) => {
        e.preventDefault();
        const rect = canvas.getBoundingClientRect();
        const sx = e.clientX - rect.left;
        const sy = e.clientY - rect.top;
        const factor = e.deltaY < 0 ? 1.12 : 0.89;
        const nextZoom = Math.max(0.35, Math.min(3.0, cam.zoom * factor));
        const ratio = nextZoom / cam.zoom;
        cam.x = sx - (sx - cam.x) * ratio;
        cam.y = sy - (sy - cam.y) * ratio;
        cam.zoom = nextZoom;
        scheduleDraw();
      },
      { passive: false }
    );

    // -------------------------------------------------------------------------
    // Toolbar & control bindings
    // -------------------------------------------------------------------------
    const toolHints = {
      select: "Drag token to move · drag empty space to pan · scroll to zoom",
      ruler: "Drag across the grid to measure distance in 5ft squares",
      terrain: "Click empty cell to place destructible cover · click tile to inspect",
      fog: "Click or drag cells to toggle fog of war",
    };

    root.querySelectorAll("[data-tool]").forEach((btn) => {
      btn.addEventListener("click", () => {
        tool = btn.dataset.tool;
        if (tool !== "ruler") rulerLine = null;
        root.querySelectorAll("[data-tool]").forEach((b) => b.classList.toggle("active", b === btn));
        toolHintEl.textContent = toolHints[tool] || "";
        scheduleDraw();
      });
    });

    root.querySelectorAll("[data-dice-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        diceMode = btn.dataset.diceMode;
        root.querySelectorAll("[data-dice-mode]").forEach((b) => b.classList.toggle("active", b === btn));
      });
    });

    root.querySelectorAll("[data-roll-die]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const sides = parseInt(btn.dataset.rollDie, 10);
        if (sides === 20) rollD20(0, "d20");
        else rollExpr(`1d${sides}`, `1d${sides}`);
      });
    });

    diceForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const inp = diceForm.querySelector("input");
      const raw = inp.value.trim();
      if (!raw) return;
      if (rollExpr(raw, raw)) inp.value = "";
    });

    root.querySelector('[data-action="clear-log"]').addEventListener("click", () => {
      scene.diceLog = [];
      persist();
      renderLog();
    });

    root.querySelector('[data-action="fit"]').addEventListener("click", fitView);

    root.querySelector('[data-action="undo"]').addEventListener("click", () => {
      if (undoStack.length === 0) return;
      scene = undoStack.pop();
      persist();
      renderAll();
    });

    root.querySelector('[data-action="next-turn"]').addEventListener("click", () => {
      const alive = [...scene.tokens]
        .filter((t) => t.hp > 0)
        .sort((a, b) => (b.initiative ?? -999) - (a.initiative ?? -999));
      if (alive.length === 0) return;
      const idx = alive.findIndex((t) => t.id === scene.activeTokenId);
      if (idx === -1) scene.activeTokenId = alive[0].id;
      else if (idx + 1 >= alive.length) {
        scene.activeTokenId = alive[0].id;
        scene.round = (scene.round || 1) + 1;
      } else {
        scene.activeTokenId = alive[idx + 1].id;
      }
      selectedTokenId = scene.activeTokenId;
      selectedTerrainId = null;
      persist();
      renderAll();
    });

    root.querySelector('[data-action="roll-init"]').addEventListener("click", () => {
      pushUndo();
      for (const t of scene.tokens) {
        t.initiative = rollDie(20);
      }
      const sorted = [...scene.tokens].sort((a, b) => (b.initiative ?? 0) - (a.initiative ?? 0));
      scene.round = 1;
      scene.activeTokenId = sorted[0] ? sorted[0].id : null;
      addLog("Initiative", "Rolled d20 for all tokens", `Round 1`);
      persist();
      renderAll();
    });

    viewBtn.addEventListener("click", () => {
      playerView = !playerView;
      viewBtn.textContent = playerView ? "Player View" : "GM View";
      viewBtn.classList.toggle("active", playerView);
      scheduleDraw();
    });

    presentBtn.addEventListener("click", () => {
      presentMode = !presentMode;
      shellEl.classList.toggle("present-mode", presentMode);
      presentBtn.classList.toggle("active", presentMode);
      setTimeout(() => {
        resizeCanvas();
        fitView();
      }, 30);
    });

    root.querySelector('[data-action="upload-map"]').addEventListener("change", async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file || !MAP_DB) return;
      const mapId = uid("map");
      try {
        await MAP_DB.saveMap(mapId, file);
        if (scene.mapId) MAP_DB.deleteMap(scene.mapId).catch(() => {});
        scene.mapId = mapId;
        persist();
        await loadStoredMap();
        addLog("Map Saved", `${file.name} (${formatSizeBytes(file.size)}) stored in IndexedDB`, "OK");
      } catch (err) {
        addLog("Map Error", err && err.message ? err.message : "Could not save to IndexedDB", "ERR");
      }
    });

    clearMapBtn.addEventListener("click", async () => {
      const oldId = scene.mapId;
      scene.mapId = null;
      persist();
      if (oldId && MAP_DB) MAP_DB.deleteMap(oldId).catch(() => {});
      await loadStoredMap();
    });

    root.querySelector('[data-action="export"]').addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(scene, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "bb-vtt-scene.json";
      a.click();
      URL.revokeObjectURL(url);
    });

    root.querySelector('[data-action="import"]').addEventListener("change", (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = "";
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = JSON.parse(String(reader.result));
          if (!parsed || !Array.isArray(parsed.tokens)) throw new Error("Invalid scene file.");
          pushUndo();
          scene = parsed;
          selectedTokenId = scene.tokens[0] ? scene.tokens[0].id : null;
          selectedTerrainId = null;
          persist();
          loadStoredMap();
          renderAll();
          fitView();
        } catch (err) {
          addLog("Import Error", err && err.message ? err.message : "Invalid JSON", "ERR");
        }
      };
      reader.readAsText(file);
    });

    root.querySelector('[data-action="reset"]').addEventListener("click", async () => {
      const oldId = scene.mapId;
      pushUndo();
      scene = DATA.createSampleScene();
      selectedTokenId = scene.activeTokenId;
      selectedTerrainId = null;
      terrainDestroyMsg = "";
      persist();
      if (oldId && MAP_DB) MAP_DB.deleteMap(oldId).catch(() => {});
      await loadStoredMap();
      renderAll();
      fitView();
    });

    // Spawn modal events
    root.querySelector('[data-action="spawn"]').addEventListener("click", () => {
      renderSpawnList();
      spawnModal.hidden = false;
    });
    root.querySelector('[data-action="close-modal"]').addEventListener("click", () => {
      spawnModal.hidden = true;
    });
    spawnModal.addEventListener("click", (e) => {
      if (e.target === spawnModal) spawnModal.hidden = true;
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !spawnModal.hidden) spawnModal.hidden = true;
    });
    spawnFactionEl.addEventListener("change", renderSpawnList);

    root.querySelector('[data-action="spawn-confirm"]').addEventListener("click", () => {
      const enemy = enemyById.get(spawnSelectedId);
      if (!enemy) return;
      const qty = Math.max(1, Math.min(8, parseInt(spawnQtyEl.value, 10) || 1));
      const kind = spawnKindEl.value;
      const sizeCells = DATA.SIZE_TO_CELLS[enemy.size] || 1;
      const color = DATA.FACTION_COLORS[enemy.faction] || "#64748b";

      pushUndo();
      let lastId = null;
      for (let i = 0; i < qty; i++) {
        const pos = findOpenCell(sizeCells);
        const tok = {
          id: uid("t"),
          kind,
          sourceId: enemy.id,
          name: qty > 1 ? `${enemy.name} #${i + 1}` : enemy.name,
          faction: enemy.faction,
          x: pos.x,
          y: pos.y,
          sizeCells,
          color,
          ac: enemy.ac,
          hp: enemy.hp,
          maxHp: enemy.hp,
          shields: enemy.shields || 0,
          maxShields: enemy.shields || 0,
          speed: enemy.speed,
          conditions: [],
          initiative: null,
          notes: "",
        };
        scene.tokens.push(tok);
        lastId = tok.id;
      }
      selectedTokenId = lastId;
      selectedTerrainId = null;
      spawnModal.hidden = true;
      persist();
      renderAll();
    });

    root.querySelector('[data-action="spawn-custom"]').addEventListener("click", () => {
      pushUndo();
      const pos = findOpenCell(1);
      const tok = {
        id: uid("t"),
        kind: spawnKindEl.value,
        name: "Custom Unit",
        x: pos.x,
        y: pos.y,
        sizeCells: 1,
        color: spawnKindEl.value === "pc" ? "#0ea5e9" : "#64748b",
        ac: 14,
        hp: 20,
        maxHp: 20,
        shields: 0,
        maxShields: 0,
        speed: "30ft",
        conditions: [],
        initiative: null,
        notes: "",
      };
      scene.tokens.push(tok);
      selectedTokenId = tok.id;
      selectedTerrainId = null;
      spawnModal.hidden = true;
      persist();
      renderAll();
    });

    window.addEventListener("resize", resizeCanvas);
    resizeCanvas();
    loadStoredMap();
    renderAll();
  }

  document.addEventListener("DOMContentLoaded", () => {
    document.querySelectorAll("[data-bbvtt]").forEach(initVtt);
  });
})();

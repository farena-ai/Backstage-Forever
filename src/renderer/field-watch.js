(function (root) {
  "use strict";

  const prefix = "bf-field-watch-v1:";
  const maxMaterials = 20;
  const categories = { quests: "Quest turn-ins", trainers: "Class trainers in your zone", gathering: "Gathering spots for my saved skills" };
  const items = value => Array.isArray(value) ? value : [];
  const idNumber = value => Number.isSafeInteger(value) && value > 0;
  const validOwner = id => typeof id === "string" && id.length > 0 && id.length <= 256;
  const buildPatch = build => typeof build === "string" ? /^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,8}$/.exec(build)?.[1] : undefined;
  const label = (value, fallback) => typeof value === "string" && value.trim() ? value.trim().slice(0, 120) : fallback;
  const coordinates = point => [point?.x, point?.y].every(n => Number.isFinite(n) && n >= 0 && n <= 1);
  const dateOnly = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(Date.parse(value));
  const savedDate = value => typeof value === "string" && Number.isFinite(Date.parse(value)) && Date.parse(value) <= Date.now();
  const esc = value => String(value ?? "").replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);

  function materialRecord(value) {
    if (!idNumber(value?.itemId)) return null;
    const patch = buildPatch(value.build);
    const build = patch ? value.build : null;
    const sources = new Map();
    for (const source of build ? items(value.sources).slice(0, 9) : []) {
      if (!idNumber(source?.mapId) || !dateOnly(source.observedOn) || buildPatch(source.referenceBuild) !== patch) continue;
      const name = label(source.name, null);
      if (!name) continue;
      const row = { mapId: source.mapId, name, observedOn: source.observedOn, referenceBuild: source.referenceBuild };
      sources.set(JSON.stringify(row), row);
    }
    return { itemId: value.itemId, name: label(value.name, `Item ${value.itemId}`), build, sources: [...sources.values()] };
  }

  function observedMaterial(row, build) {
    const sources = items(row?.acquisition?.sources).slice(0, 3)
      .filter(source => source?.kind === "gathered-object-loot" && source.qualification === "qualified-historical")
      .flatMap(source => items(source.positions).slice(0, 3).filter(coordinates).map(point => ({
        mapId: point.mapId, name: source.referenceName, observedOn: source.observedOn, referenceBuild: source.clientBuild,
      })));
    return materialRecord({ ...row, build, sources });
  }

  function trainingRecord(value) {
    const className = label(value?.className, null);
    if (!className || !["Alliance", "Horde"].includes(value.faction) || !buildPatch(value.referenceBuild) ||
        !idNumber(value.level) || value.level > 255) return null;
    return { className, faction: value.faction, referenceBuild: value.referenceBuild, level: value.level };
  }

  function normalize(settings) {
    const materials = new Map();
    for (const item of items(settings?.materials).slice(0, maxMaterials)) {
      const material = materialRecord(item);
      if (material) materials.set(material.itemId, material);
    }
    const training = trainingRecord(settings?.training);
    return { quests: settings?.quests === true, trainers: settings?.trainers === true,
      gathering: settings?.gathering === true, materials: [...materials.values()], ...(training ? { training } : {}) };
  }

  function createStore(storage) {
    function read(id) {
      if (validOwner(id)) {
        try { return normalize(JSON.parse(storage.getItem(prefix + id))); } catch {}
      }
      return normalize(null);
    }

    function remove(id) {
      try {
        if (validOwner(id)) storage.removeItem(prefix + id);
        else if (id === undefined) {
          for (let index = storage.length - 1; index >= 0; index--) {
            const key = storage.key(index);
            if (key?.startsWith(prefix)) storage.removeItem(key);
          }
        }
        return true;
      } catch { return false; }
    }

    function write(id, data) {
      if (!data.quests && !data.trainers && !data.gathering && !data.materials.length && !data.training) return remove(id);
      try {
        storage.setItem(prefix + id, JSON.stringify(data));
        return true;
      } catch { return false; }
    }

    function setCategory(id, kind, enabled) {
      if (!validOwner(id) || !Object.hasOwn(categories, kind)) return false;
      return write(id, { ...read(id), [kind]: enabled === true });
    }

    function updateMaterial(id, candidate, enabled) {
      const material = materialRecord(candidate);
      if (!validOwner(id) || !material) return false;
      const current = read(id);
      const exists = current.materials.some(row => row.itemId === material.itemId);
      if (enabled && !exists && current.materials.length >= maxMaterials) return false;
      const remaining = current.materials.filter(row => row.itemId !== material.itemId);
      return write(id, { ...current, materials: enabled ? [...remaining, material] : remaining });
    }

    function setTraining(id, candidate) {
      const training = trainingRecord(candidate);
      if (!validOwner(id) || (!training && candidate !== null)) return false;
      return write(id, { ...read(id), training });
    }

    return { read, setCategory, updateMaterial, remove,
      setTraining,
      setMaterial: (id, row, build, enabled) => updateMaterial(id, observedMaterial(row, build), enabled) };
  }

  function evaluate(settings, { profileId, advice, zone, pending = false, opportunities = false, liveSignal, liveProfileId, liveMapId } = {}) {
    if (pending || !validOwner(profileId) || advice?.profileId !== profileId || advice.status !== "ok") return [];
    const { character, log } = advice;
    const rows = new Map(), dated = savedDate(character?.savedAt);
    const ownsLive = (liveSignal === undefined || liveSignal === "live") && (liveProfileId === undefined || liveProfileId === profileId);
    if (!opportunities && settings.quests && log?.known === true && (log.live === true ? ownsLive : dated)) {
      for (const quest of items(log.ready).slice(0, 35)) {
        if (!idNumber(quest?.id)) continue;
        const key = `quest:${quest.id}`;
        rows.set(key, { key, title: label(quest.title, `Quest ${quest.id}`), questId: quest.id,
          evidence: log.live === true ? "live-quest-log" : "saved-quest-log", observedAt: log.live === true ? null : character.savedAt });
      }
    }

    const mapId = character?.position?.mapId;
    const training = settings.training;
    if (training && liveSignal === "live" && liveProfileId === profileId && character?.live === true &&
        idNumber(mapId) && liveMapId === mapId && character.className === training.className &&
        character.faction === training.faction && buildPatch(character.clientBuild) === buildPatch(training.referenceBuild) &&
        buildPatch(advice.training?.referenceBuild) === buildPatch(training.referenceBuild) &&
        Number.isSafeInteger(character.liveLevel) && character.liveLevel >= training.level) {
      const trainer = advice.training.watchedTrainer;
      const map = trainer?.mapId === mapId && idNumber(trainer.npcId) && coordinates(trainer) && label(trainer.name, null)
        ? { x: trainer.x, y: trainer.y, mapId, npcId: trainer.npcId, label: label(trainer.name), sub: "Class trainer reference" }
        : null;
      const key = `training:${training.level}`;
      rows.set(key, { key, title: `Level ${training.level} class training`, evidence: "live-training-level", ...(map ? { map } : {}) });
    }
    const currentZone = ownsLive && character?.live === true && zone?.live === true && (liveMapId === undefined || liveMapId === mapId);
    if (zone?.profileId !== profileId || !idNumber(mapId) || zone.mapId !== mapId || (!currentZone && (!dated || character.live || zone.live))) return [...rows.values()];
    const zoneEvidence = currentZone ? "live-zone" : "last-saved-zone";
    const zoneName = label(zone.name, `Map ${mapId}`);
    if (settings.trainers && ["Alliance", "Horde"].includes(character?.faction)) {
      for (const trainer of items(zone.classTrainers).slice(0, 4)) {
        if (!idNumber(trainer?.npcId) || !coordinates(trainer) || !label(trainer.label, null)) continue;
        const key = `trainer:${trainer.npcId}`;
        const title = label(trainer.label);
        rows.set(key, { key, title, evidence: "trainer-reference", zoneEvidence, zoneName, mapId,
          map: { mapId, x: trainer.x, y: trainer.y, npcId: trainer.npcId, label: title, sub: "Class trainer reference" } });
      }
    }
    for (const material of settings.materials) {
      if (!material.build || buildPatch(material.build) !== buildPatch(character.clientBuild)) continue;
      const sources = material.sources.filter(source => source.mapId === mapId)
        .map(({ name, observedOn, referenceBuild }) => ({ name, observedOn, referenceBuild }));
      if (!sources.length) continue;
      const key = `material:${material.itemId}`;
      rows.set(key, { key, title: material.name, evidence: "historical-gathering", zoneEvidence, zoneName, sources });
    }
    if (settings.gathering && dated) {
      const ranked = items(zone.gathering).filter(spot => coordinates(spot) && label(spot.label, null) && typeof spot.eligible === "boolean" &&
        Number.isInteger(spot.rank) && spot.rank >= 0 && Number.isInteger(spot.needed) &&
        (spot.build ? dateOnly(spot.lastSeen) && buildPatch(spot.build) === buildPatch(character.clientBuild) : spot.source === "Efficient Games, CC BY 4.0"));
      let count = 0;
      for (const spot of ranked.sort((a, b) => Number(b.eligible) - Number(a.eligible))) {
        const key = `gathering:${spot.label}`;
        if (rows.has(key)) continue;
        rows.set(key, { key, title: spot.label, evidence: "historical-skill", zoneEvidence, zoneName,
          observedAt: spot.lastSeen, build: spot.build, rank: spot.rank, needed: spot.needed, eligible: spot.eligible });
        if (++count >= 4) break;
      }
    }
    return [...rows.values()];
  }

  if (typeof module === "object" && module.exports) {
    module.exports = { createStore, evaluate };
    return;
  }

  const store = createStore({
    get length() { return root.localStorage.length; },
    key: index => root.localStorage.key(index),
    getItem: key => root.localStorage.getItem(key),
    setItem: (key, value) => root.localStorage.setItem(key, value),
    removeItem: key => root.localStorage.removeItem(key),
  });
  const views = new WeakMap();
  const slot = () => '<div data-field-watch></div>';
  const keyAttr = key => ` data-field-watch-control="${esc(key)}"`;

  function resultRow(row) {
    if (row.evidence === "live-training-level") {
      return `<li><strong>${esc(row.title)}</strong><br><small>Live level reached. Check which class skills are available in WoW.</small>${row.map
        ? ` <button type="button" data-field-watch-map="${esc(row.key)}"${keyAttr(row.key)}>Show on map</button>` : ""}</li>`;
    }
    if (row.questId) {
      const evidence = row.evidence === "live-quest-log" ? "Ready in your live quest log"
        : `Ready in your last saved quest log · ${new Date(row.observedAt).toLocaleString()}`;
      return `<li><strong>${esc(row.title)}</strong><br><small>${esc(evidence)}</small> <button type="button" data-quest-open="${row.questId}"${keyAttr(row.key)}>Open quest</button></li>`;
    }
    const zone = `${row.zoneEvidence === "live-zone" ? "Live zone" : "Last saved zone"} · ${row.zoneName}`;
    if (row.map) return `<li><strong>${esc(row.title)}</strong><br><small>Class trainer reference · ${esc(zone)} · Confirm services in WoW.</small> <button type="button" data-field-watch-map="${esc(row.key)}"${keyAttr(row.key)}>Show on map</button></li>`;
    if (row.evidence === "historical-skill") {
      const source = row.observedAt ? `Seen ${row.observedAt} on ${row.build}` : "Bundled Forever reference · Observation date unavailable";
      return `<li><strong>${esc(row.title)}</strong><br><small>${esc(zone)} · ${esc(source)} · Saved skill ${esc(row.rank)} ${row.eligible ? "meets" : "is below"} ${esc(row.needed)}. Current availability is unknown.</small></li>`;
    }
    const sources = row.sources.map(source => `${source.name} (${source.observedOn}, build ${source.referenceBuild})`).join(" · ");
    return `<li><strong>${esc(row.title)}</strong><br><small>Historical gathering reference · ${esc(zone)} · ${esc(sources)}. Current nodes and access are unknown.</small></li>`;
  }

  function nextTraining(advice) {
    const { character, training } = advice || {};
    if (!idNumber(character?.level) || !(training?.nextAt > character.level) || training.className !== character.className ||
        buildPatch(training.referenceBuild) !== buildPatch(character.clientBuild)) return null;
    return trainingRecord({ className: training.className, faction: character.faction,
      level: training.nextAt, referenceBuild: training.referenceBuild });
  }

  function panel(settings, rows, error, opportunities, training) {
    const selected = (!opportunities && settings.quests) || settings.trainers || settings.gathering || settings.materials.length > 0 || settings.training;
    const controls = Object.entries(categories).filter(([kind]) => !opportunities || kind !== "quests").map(([kind, name]) => `<label class="check-label"><input type="checkbox" data-field-watch-category="${kind}"${keyAttr(kind)}${settings[kind] ? " checked" : ""}>${esc(name)}</label>`).join("");
    const materials = settings.materials.map(({ itemId, name }) => `<li>${esc(name)} <button type="button" data-field-watch-remove="${itemId}"${keyAttr(`remove:${itemId}`)} aria-label="Stop watching ${esc(name)}">Remove</button></li>`).join("");
    const trainer = settings.training ? `<p>Watching for class training at level ${settings.training.level}. <button type="button" class="subtle" data-field-watch-training="clear"${keyAttr("trainer-level")}>Stop watching</button></p>`
      : training ? `<p><button type="button" class="subtle" data-field-watch-training="set"${keyAttr("trainer-level")}>Tell me when I reach level ${training.level}</button> <small>Next recorded class training level</small></p>` : "";
    return `<details class="${opportunities ? "nearby-watches" : "now-card"}" data-field-watch-panel><summary${keyAttr("summary")}>${opportunities ? "Nearby Watches" : "Field Watch"}${rows.length ? ` · ${rows.length} ${rows.length === 1 ? "match" : "matches"}` : ""}</summary>
      <p>Choose what to watch for this character. Watches are stored on this device.</p>
      ${controls}${trainer}${materials ? `<h3>Watched materials</h3><ul>${materials}</ul>` : ""}
      <p><button type="button" class="subtle" data-nav="preparation"${keyAttr("workshop")}>Choose materials in Workshop</button></p>
      ${error ? `<p role="status">${esc(error)}</p>` : ""}
      ${rows.length ? `<ul>${rows.map(resultRow).join("")}</ul>` : selected ? "<p>No matches in the available game or reference data.</p>" : ""}
    </details>`;
  }

  function actionable(view, node) {
    return node.isConnected && !view.context.pending && validOwner(view.context.profileId) &&
      !root.characterSelectionPending?.() && root.document.querySelector("#active-character")?.value === view.context.profileId;
  }

  function bindPanel(node, view) {
    function update(saved) {
      view.error = saved ? "" : "This watch couldn’t be saved on this device.";
      paint(node, view.context);
    }

    node.addEventListener("change", event => {
      const input = event.target.closest("[data-field-watch-category]");
      if (!input || !actionable(view, node)) return;
      const checked = input.checked;
      const saved = store.setCategory(view.context.profileId, input.dataset.fieldWatchCategory, checked);
      if (!saved) input.checked = !checked;
      update(saved);
    });
    node.addEventListener("click", event => {
      const control = event.target.closest("[data-field-watch-remove], [data-field-watch-map], [data-field-watch-training]");
      if (!control || !actionable(view, node)) return;
      if (control.dataset.fieldWatchTraining) {
        const candidate = control.dataset.fieldWatchTraining === "set" ? nextTraining(view.context.advice) : null;
        if (!candidate && control.dataset.fieldWatchTraining !== "clear") return;
        update(store.setTraining(view.context.profileId, candidate));
      } else if (control.dataset.fieldWatchRemove) {
        update(store.updateMaterial(view.context.profileId, { itemId: Number(control.dataset.fieldWatchRemove) }, false));
      } else {
        const map = view.rows.find(row => row.key === control.dataset.fieldWatchMap)?.map;
        if (map && root.WorldMapView?.focus({ ...map, advisorProfile: view.context.profileId })) root.document.querySelector('[data-nav="world-map"]')?.click();
      }
    });
  }

  function paint(node, context) {
    if (!node) return;
    let view = views.get(node);
    if (!view) {
      view = { context, error: "", markup: null, rows: [] };
      views.set(node, view);
      bindPanel(node, view);
    }
    const sameOwner = view.context.profileId === context.profileId;
    if (!sameOwner) view.error = "";
    view.context = context;
    const settings = store.read(context.profileId);
    view.rows = evaluate(settings, context);
    const hasCharacter = validOwner(context.profileId) && !context.pending && context.advice?.profileId === context.profileId && context.advice.status !== "no-character";
    const markup = hasCharacter ? panel(settings, view.rows, view.error, context.opportunities, nextTraining(context.advice)) : "";
    if (markup === view.markup && (!markup || node.firstElementChild)) return;
    const open = sameOwner && node.querySelector("details")?.open;
    const active = root.document.activeElement;
    const focused = node.contains(active) && active.dataset.fieldWatchControl;
    node.innerHTML = view.markup = markup;
    const details = node.querySelector("details");
    if (details) details.open = open || false;
    if (focused) {
      const control = Array.from(node.querySelectorAll("[data-field-watch-control]")).find(el => el.dataset.fieldWatchControl === focused);
      (control || details?.querySelector("summary"))?.focus({ preventScroll: true });
    }
  }

  function materialControl(profileId, row, build) {
    const material = observedMaterial(row, build);
    if (!validOwner(profileId) || !material) return "";
    const watched = store.read(profileId).materials.some(item => item.itemId === material.itemId);
    const control = esc(JSON.stringify({ profileId, material }));
    return `<div><button type="button" class="subtle" data-field-watch-material="${control}" data-preparation-control="watch:${material.itemId}" aria-pressed="${watched}" aria-label="Watch ${esc(material.name)}">Watch material</button><small data-field-watch-material-status role="status"></small></div>`;
  }

  function bindWorkshop(node, activeProfileId) {
    node.addEventListener("click", event => {
      const button = event.target.closest("[data-field-watch-material]");
      if (!button || !button.isConnected) return;
      let selection;
      try { selection = JSON.parse(button.dataset.fieldWatchMaterial); } catch { return; }
      const id = activeProfileId();
      if (!validOwner(id) || id !== selection.profileId) return;
      const settings = store.read(id);
      const watched = settings.materials.some(item => item.itemId === selection.material?.itemId);
      const saved = store.updateMaterial(id, selection.material, !watched);
      if (saved) button.setAttribute("aria-pressed", String(!watched));
      const status = button.parentElement.querySelector("[data-field-watch-material-status]");
      if (status) status.textContent = saved ? (watched ? "Watch removed." : "Added to Field Watch on Now.") :
        (!watched && settings.materials.length >= maxMaterials ? `Remove a material first. Field Watch holds ${maxMaterials}.` : "This watch couldn’t be saved on this device.");
    });
  }

  root.FieldWatch = { slot, paint, materialControl, bindWorkshop, remove: store.remove,
    watchesGathering: id => store.read(id).gathering,
    needsZone: id => { const settings = store.read(id); return settings.trainers || settings.gathering || settings.materials.length > 0; } };
})(globalThis);

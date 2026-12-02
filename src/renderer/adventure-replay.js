"use strict";

window.AdventureReplay = (() => {
  const reduced = () => Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  const categories = { visit: "Recorded visit", quest: "Confirmed turn-in", encounter: "Recorded group encounter victory", first: "Character milestone", level: "Recorded level" };
  let playback = null;

  function stop() {
    if (playback) clearTimeout(playback.timer);
    playback = null;
  }

  function markup(profile) {
    if (profile?.source?.kind !== "wow-addon") return "";
    return `<section class="jr-card jr-replay" data-adventure-replay data-faction="${profile.faction === "Alliance" ? "alliance" : profile.faction === "Horde" ? "horde" : "neutral"}"><h2>Adventure replay</h2><p>Replay visits and confirmed milestones from this character’s local journal.</p><details class="jr-chapters" hidden><summary>Chapters of your adventure</summary><div class="jr-chapter-grid" data-replay-chapters></div></details><div data-replay-stage hidden></div><div data-replay-empty hidden><p>Play with Keep my trail enabled or save recent milestones in WoW to begin the replay.</p><button type="button" data-nav="world-map">Open World Map</button></div><div class="jr-replay-controls" data-replay-controls hidden><button type="button" data-replay-action="previous">Previous</button><button type="button" data-replay-action="play"${reduced() ? " hidden" : ""}>Play</button><button type="button" data-replay-action="next">Next</button><button type="button" data-replay-action="map" hidden>Open saved stop on World Map</button><span data-replay-count aria-live="polite"></span></div></section>`;
  }

  function mount(root, profile, owns) {
    stop();
    const card = root.querySelector("[data-adventure-replay]");
    if (!card || !owns()) return;
    const rows = AdventureReplayModel.buildReplay(profile, window.LivingAtlas);
    const stage = card.querySelector("[data-replay-stage]");
    const controls = card.querySelector("[data-replay-controls]");
    if (!rows.length) { card.querySelector("[data-replay-empty]").hidden = false; return; }
    stage.hidden = controls.hidden = false;
    const action = name => card.querySelector(`[data-replay-action="${name}"]`);
    const session = playback = { index: 0, timer: null, playing: false };
    const valid = () => playback === session && card.isConnected && owns();
    const chapterList = card.querySelector("[data-replay-chapters]");
    if (chapterList) {
      const groups = AdventureReplayModel.buildChapters(rows, at => new Date(at).toLocaleDateString(undefined, { dateStyle: "medium" }));
      const buttons = groups.map(chapter => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.replayChapter = String(chapter.first);
        const image = document.createElement("img");
        image.src = (chapter.mapId && ZoneArt.url(chapter.mapId)) || "art/heroes/journey.webp";
        image.alt = "";
        image.loading = "lazy";
        const heading = document.createElement("strong");
        heading.textContent = chapter.date;
        const summary = document.createElement("small");
        const counts = [[chapter.visits, "visit", "visits"], [chapter.levels, "level logged", "levels logged"],
          [chapter.turnIns, "turn-in", "turn-ins"], [chapter.encounters, "encounter", "encounters"]];
        summary.textContent = counts.filter(([count]) => count).map(([count, one, many]) => `${count} ${count === 1 ? one : many}`).join(" · ") || "Recorded milestones";
        button.append(image, heading, summary);
        return button;
      });
      chapterList.replaceChildren(...buttons);
      chapterList.parentElement.hidden = !buttons.length;
    }
    const display = () => {
      if (!valid()) { if (playback === session) stop(); return; }
      const row = rows[session.index];
      const title = row.label || ZoneArt.nameFor(row.mapId) || `Map ${row.mapId}`;
      const art = row.mapId ? ZoneArt.url(row.mapId) : null;
      const scene = document.createElement("div");
      scene.className = "jr-replay-scene";
      const image = document.createElement("img");
      image.src = art || "art/heroes/journey.webp";
      image.alt = "";
      const detail = document.createElement("div");
      const heading = document.createElement("h3");
      const summary = document.createElement("p");
      const crest = PageHero.classCrest(String(profile.className || "").toLowerCase());
      if (crest) {
        const icon = document.createElement("img"); icon.className = "jr-replay-crest"; icon.src = crest; icon.alt = "";
        detail.append(icon);
      }
      heading.textContent = title;
      summary.textContent = `${categories[row.kind]} · ${new Date(row.at).toLocaleString()}${row.gap ? " · New segment after a gap in observations" : ""}`;
      detail.append(heading, summary);
      scene.append(image, detail);
      if (row.trail?.length) {
        const map = document.createElement("canvas");
        map.width = 180; map.height = 124; map.className = "jr-replay-map";
        map.setAttribute("role", "img"); map.setAttribute("aria-label", "Recorded path within this zone");
        const ctx = map.getContext("2d");
        if (ctx) {
          const px = x => 8 + 164 * x, py = y => 8 + 108 * y;
          ctx.strokeStyle = "#9eaa865e"; ctx.strokeRect(8, 8, 164, 108);
          ctx.strokeStyle = "#fae1a3"; ctx.lineWidth = 2; ctx.setLineDash([3, 3]); ctx.beginPath();
          row.trail.forEach(([x, y], index) => index ? ctx.lineTo(px(x), py(y)) : ctx.moveTo(px(x), py(y)));
          ctx.stroke();
          const [x, y] = row.trail.at(-1);
          ctx.fillStyle = "#fae1a3"; ctx.beginPath(); ctx.arc(px(x), py(y), 4, 0, 2 * Math.PI); ctx.fill();
        }
        scene.append(map);
      }
      stage.replaceChildren(scene);
      card.querySelector("[data-replay-count]").textContent = `${session.index + 1} of ${rows.length}`;
      action("previous").disabled = session.index === 0;
      action("next").disabled = session.index === rows.length - 1;
      action("play").textContent = session.playing ? "Pause" : session.index === rows.length - 1 ? "Replay" : "Play";
      action("map").hidden = !row.point;
    };
    function schedule() {
      clearTimeout(session.timer);
      if (!session.playing || reduced()) return;
      session.timer = setTimeout(() => {
        if (!valid()) { if (playback === session) stop(); return; }
        if (document.hidden || reduced() || session.index >= rows.length - 1) session.playing = false;
        else session.index++;
        display(); schedule();
      }, 2200);
    }
    card.addEventListener("click", e => {
      const chapter = e.target.closest("[data-replay-chapter]");
      if (chapter && valid()) {
        session.index = Number(chapter.dataset.replayChapter);
        session.playing = false;
        display();
        schedule();
        return;
      }
      const button = e.target.closest("[data-replay-action]");
      if (!button || !valid()) return;
      const selected = button.dataset.replayAction;
      if (selected === "map") {
        const row = rows[session.index];
        if (row.point && WorldMapView.focus({
          ...row.point,
          kind: "recorded-trail",
          label: ZoneArt.nameFor(row.mapId) || "Recorded stop",
          source: "Your saved trail",
          goal: { title: "Your recorded stop" },
        })) {
          stop();
          document.querySelector('[data-nav="world-map"]')?.click();
        }
        return;
      }
      if (selected === "play" && !reduced()) {
        if (session.index === rows.length - 1) session.index = 0;
        session.playing = !session.playing;
      } else {
        session.playing = false;
        if (selected === "previous") session.index = Math.max(0, session.index - 1);
        if (selected === "next") session.index = Math.min(rows.length - 1, session.index + 1);
      }
      display(); schedule();
    });
    display();
  }
  return { markup, mount, stop };
})();

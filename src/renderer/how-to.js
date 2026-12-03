"use strict";
window.HowToView = (() => {
  const { categories, topics, findTopics } = window.HowToContent;
  const journalView = { query: "", category: "", selectedId: topics[0].id };
  const setupView = { query: "", category: "setup", selectedId: topics[0].id };

  function page({ setup = false, returnLabel = "Back to setup" } = {}) {
    return `<div class="how-to" data-how-to ${setup ? "data-how-to-setup" : ""}>
      ${PageHero.render({ art: "field-guide", compact: true, eyebrow: "Help", title: "How-To",
        subtitle: "Find step-by-step instructions for Backstage Forever.",
        aside: setup ? `<button type="button" data-command="close-setup-how-to">${returnLabel}</button>` : "" })}
      <div class="how-to-layout">
        <section class="how-to-index" aria-label="Find a guide">
          <label for="how-to-search">Search the guide</label>
          <input id="how-to-search" type="search" maxlength="120" placeholder="Try /reload or Questie">
          <label for="how-to-category">Category</label>
          <select id="how-to-category"><option value="">All topics</option>
            ${categories.map(item => `<option value="${item.id}">${item.label.replaceAll("&", "&amp;")}</option>`).join("")}</select>
          <p data-how-to-count role="status"></p>
          <ul data-how-to-topics aria-label="Guide topics"></ul>
        </section>
        <article class="how-to-article" data-how-to-article aria-label="Instructions"></article>
      </div>
    </div>`;
  }

  function mount(host, esc) {
    if (!host) return;
    const setup = host.hasAttribute("data-how-to-setup");
    const view = setup ? setupView : journalView;
    const search = host.querySelector("#how-to-search");
    const filter = host.querySelector("#how-to-category");
    const count = host.querySelector("[data-how-to-count]");
    const list = host.querySelector("[data-how-to-topics]");
    const article = host.querySelector("[data-how-to-article]");
    search.value = view.query;
    filter.value = view.category;

    function paintArticle(entry) {
      if (!entry) {
        article.innerHTML = '<h2>No matching instructions</h2><p>Try a different word or choose All topics.</p><button type="button" data-how-to-clear>Show all topics</button>';
        return;
      }
      const group = categories.find(item => item.id === entry.category);
      const destination = PlayerNavigation.current(entry.route);
      const label = destination.pageLabel === destination.label ? destination.label : destination.pageLabel;
      article.innerHTML = `<p class="how-to-category">${esc(group.label)}</p>
        <h2 id="how-to-topic-heading" tabindex="-1">${esc(entry.title)}</h2>
        <ol>${entry.steps.map(step => `<li>${esc(step)}</li>`).join("")}</ol>
        ${entry.note ? `<p class="how-to-note">${esc(entry.note)}</p>` : ""}
        ${setup || entry.route === "how-to" ? "" : `<button type="button" class="primary" data-how-to-destination data-nav="${esc(entry.route)}">Open ${esc(label)}</button>`}`;
    }

    function paint() {
      const matches = findTopics(view.query, view.category);
      const entry = matches.find(item => item.id === view.selectedId) || matches[0];
      const total = matches.length;
      if (entry) view.selectedId = entry.id;
      const summary = `${total} ${total === 1 ? "topic" : "topics"}`;
      if (count.textContent !== summary) count.textContent = summary;
      list.innerHTML = matches.map(item => `<li><button type="button" data-how-to-topic="${esc(item.id)}"
        data-shell-control="how-to:${esc(item.id)}" ${item === entry ? 'aria-current="true"' : ""}>${esc(item.title)}</button></li>`).join("");
      paintArticle(entry);
    }

    search.addEventListener("input", () => {
      view.query = search.value;
      view.selectedId = null;
      list.scrollTop = 0;
      paint();
    });
    filter.addEventListener("change", () => {
      view.category = filter.value;
      view.selectedId = null;
      list.scrollTop = 0;
      paint();
    });
    list.addEventListener("click", event => {
      const id = event.target.closest("[data-how-to-topic]")?.dataset.howToTopic;
      const entry = topics.find(item => item.id === id);
      if (!entry) return;
      view.selectedId = id;
      list.querySelector("[aria-current]")?.removeAttribute("aria-current");
      event.target.closest("button").setAttribute("aria-current", "true");
      paintArticle(entry);
      article.querySelector("h2")?.focus();
    });
    article.addEventListener("click", event => {
      if (!event.target.closest("[data-how-to-clear]")) return;
      search.value = view.query = "";
      filter.value = view.category = "";
      view.selectedId = null;
      paint();
      search.focus();
    });
    paint();
  }

  return { page, mount };
})();

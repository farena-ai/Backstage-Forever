window.PracticeLabView = (() => {
  'use strict';
  const { drills, lessons, createAttempt, choose, retry } = window.BFPracticeLab;
  function markup(standalone) {
    const heading = standalone ? 'h1' : 'h2';
    const drillHeading = standalone ? 'h2' : 'h3';
    return `<div class="practice-lab" data-practice-lab>
      <header>
        <p class="practice-lab-kicker">Class &amp; Role Academy</p>
        <${heading} id="practice-lab-title" tabindex="-1">Practice Lab</${heading}>
        <p class="practice-lab-muted">Try one decision at a time. These fictional drills use no live game data and do not measure your in-game performance.</p>
      </header>
      <section id="rehearsal-reference" class="practice-lab-panel" aria-labelledby="rehearsal-reference-title" hidden>
        <${drillHeading} id="rehearsal-reference-title">Encounter reference</${drillHeading}>
        <p class="practice-lab-muted" id="rehearsal-scope"></p>
        <ul id="rehearsal-encounters"></ul>
      </section>
      <div class="practice-lab-panel">
        <label for="drill-picker">Choose a drill</label>
        <select id="drill-picker"></select>
        <section id="drill-lesson" aria-labelledby="drill-lesson-title" hidden></section>
        <section aria-labelledby="drill-title">
          <p class="practice-lab-kicker practice-lab-badge">Simulated scenario</p>
          <${drillHeading} id="drill-title" tabindex="-1"></${drillHeading}>
          <p id="drill-prompt"></p>
          <div id="drill-options" role="group" aria-label="Choose an action" aria-describedby="drill-prompt"></div>
        </section>
        <section id="drill-result" aria-labelledby="result-title" hidden>
          <h3 id="result-title" tabindex="-1" aria-describedby="result-feedback result-improvement">Simulated result</h3>
          <p id="result-feedback"></p>
          <p id="result-improvement"><strong>One thing to practice:</strong> <span></span></p>
          <button id="drill-retry" type="button">Retry drill</button>
        </section>
      </div>
      ${standalone ? '' : `<button id="fieldbook-return" type="button" data-fieldbook-instance="dm" data-fieldbook-drill="opener" hidden>Back to Deadmines Fieldbook</button>
      <button id="rehearsal-return" type="button" hidden>Back to Instance Atlas</button>`}
    </div>`;
  }

  function renderRehearsal(host, rehearsal) {
    host.querySelector('#practice-lab-title').textContent = `Rehearse ${rehearsal.instanceName}`;
    host.querySelector('#rehearsal-reference').hidden = false;
    host.querySelector('#rehearsal-scope').textContent = `${rehearsal.roleLabel} · Offline practice. The drill cannot act in the game.${rehearsal.encounters.length ? '' : ' No reviewed encounters are listed for this dungeon.'}`;
    host.querySelector('#rehearsal-encounters').replaceChildren(...rehearsal.encounters.map(encounter => {
      const row = document.createElement('li');
      const name = document.createElement('strong');
      const evidence = document.createElement('span');
      name.textContent = encounter.name;
      evidence.className = 'practice-lab-muted';
      if (encounter.evidence === 'forever-hotfix') {
        const { instance, date } = encounter.source;
        evidence.textContent = `Blizzard Forever hotfix · ${instance} · ${date}. Client build applicability unverified.`;
      } else {
        evidence.textContent = encounter.evidence === 'classic-reference'
          ? 'Reviewed Classic reference. Forever mechanics unverified.' : 'No reviewed encounter material.';
      }
      row.append(name, evidence);
      if (encounter.cue) row.append(encounter.cue);
      if (encounter.evidence === 'forever-hotfix') {
        const link = document.createElement('button');
        link.type = 'button';
        link.dataset.link = 'forever-hotfixes';
        link.textContent = 'Read Blizzard’s hotfix notes';
        row.append(link);
      }
      return row;
    }));
  }

  function mount(host, { standalone = false, previous = null, fieldbook = null, rehearsal = null, returnToRehearsal = null } = {}) {
    // Shell paints replace #app. Keep this in-memory exercise only while its route stays mounted.
    const rehearsalKey = rehearsal ? `${rehearsal.instanceId}:${rehearsal.role}` : '';
    const reuse = previous && previous.dataset.rehearsalKey === rehearsalKey;
    if (reuse) host.append(previous);
    else {
      // Fixed markup; drill copy is set separately through textContent.
      host.innerHTML = markup(standalone);
      host.firstElementChild.dataset.rehearsalKey = rehearsalKey;
      bind(host.firstElementChild, fieldbook?.drillId ?? rehearsal?.drillId);
      if (rehearsal) renderRehearsal(host, rehearsal);
    }
    if (standalone) return;
    const back = host.querySelector('#fieldbook-return');
    const rehearsalBack = host.querySelector('#rehearsal-return');
    const picker = host.querySelector('#drill-picker');
    back.hidden = !fieldbook;
    rehearsalBack.hidden = !rehearsal || !returnToRehearsal;
    rehearsalBack.onclick = rehearsalBack.hidden ? null : () => {
      if (!rehearsalBack.hidden && rehearsalBack.isConnected) returnToRehearsal();
    };
    picker.disabled = Boolean(fieldbook || rehearsal);
    back.onclick = fieldbook ? () => {
      if (!back.hidden && back.isConnected && picker.value === back.dataset.fieldbookDrill)
        fieldbook.returnToPlan(back.dataset.fieldbookInstance, back.dataset.fieldbookDrill);
    } : null;
    if (!reuse) {
      const heading = host.querySelector(fieldbook ? '#drill-title' : '#practice-lab-title');
      heading.focus();
      if (fieldbook || rehearsal) heading.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
  }

  function bind(host, initialDrill) {
    const byId = id => host.querySelector(`#${id}`);
    const picker = byId('drill-picker');
    const options = byId('drill-options');
    const result = byId('drill-result');
    let attempt;

    function renderDrill() {
      const { drill } = attempt;
      const lesson = Object.hasOwn(lessons, drill.id) ? lessons[drill.id] : null;
      const lessonRegion = byId('drill-lesson');
      lessonRegion.hidden = !lesson;
      lessonRegion.replaceChildren();
      if (lesson) {
        const { title, scope, ...sections } = lesson;
        const heading = document.createElement(host.querySelector('#drill-title').localName);
        heading.id = 'drill-lesson-title';
        heading.textContent = title;
        lessonRegion.append(heading, ...[scope, ...Object.values(sections)].map((text, index) => {
          const paragraph = document.createElement('p');
          if (index === 0) paragraph.className = 'practice-lab-muted';
          paragraph.textContent = text;
          return paragraph;
        }));
      }
      result.hidden = true;
      byId('result-feedback').textContent = '';
      byId('result-improvement').querySelector('span').textContent = '';
      byId('drill-title').textContent = drill.title;
      byId('drill-prompt').textContent = drill.prompt;
      options.replaceChildren(...drill.options.map(option => {
        const button = document.createElement('button');
        button.type = 'button';
        button.id = `practice-action-${option.id}`;
        button.textContent = option.label;
        button.addEventListener('click', () => {
          const next = choose(attempt, option.id);
          if (next === attempt) return;
          attempt = next;
          const { feedback, improvement } = attempt.result;
          byId('result-feedback').textContent = feedback;
          byId('result-improvement').querySelector('span').textContent = improvement;
          result.hidden = false;
          byId('result-title').focus();
          for (const control of options.children) control.disabled = true;
          button.classList.add('chosen');
        });
        return button;
      }));
    }

    for (const drill of drills) picker.add(new Option(drill.title, drill.id));
    picker.value = createAttempt(initialDrill) ? initialDrill : drills[0].id;
    picker.addEventListener('change', () => {
      const next = createAttempt(picker.value);
      if (!next) return;
      attempt = next;
      renderDrill();
    });
    byId('drill-retry').addEventListener('click', () => {
      attempt = retry(attempt);
      renderDrill();
      options.firstElementChild.focus();
    });
    attempt = createAttempt(picker.value);
    renderDrill();
  }

  const standalone = document.querySelector('[data-practice-standalone]');
  if (standalone) mount(standalone, { standalone: true });
  return { mount };
})();

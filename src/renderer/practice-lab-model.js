;(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./academy-tank-pack.js'), require('./academy-healer-pack.js'));
  else root.BFPracticeLab = factory(root.BFAcademyTankPack, root.BFAcademyHealerPack);
})(globalThis, function (tank, healer) {
  'use strict';

  function drill(id, title, prompt, improvement, options) {
    return Object.freeze({ id, title, prompt, improvement, evidence: 'simulated', options: Object.freeze(
      options.map(([id, label, feedback, preferred = false]) => Object.freeze({ id, label, feedback, preferred }))
    ) });
  }

  const drills = Object.freeze([
    drill('opener', 'Plan an opener',
      'Your group has agreed to start on the tank’s signal. The target is not engaged, but you have time to get into position.',
      'Use the time before the signal to pick your target and get into position.', [
        ['start', 'Attack before the signal', 'You begin the exercise before the rest of the group is ready.'],
        ['ready', 'Get into position and wait for the signal', 'You are ready to act when the group starts together.', true],
        ['wait', 'Wait for the signal before moving into position', 'You respect the signal, but spend the opening moments getting into position.']
      ]),
    drill('resource', 'Spend or save?',
      'You have 5 practice energy. An optional action costs 3 now; your planned next action costs 4. You will not regain energy between actions.',
      'Before spending, check what the next planned action costs.', [
        ['spend-now', 'Spend 3 energy now', 'You spend the reserve and cannot afford the planned action on the next beat.'],
        ['hold', 'Save the energy for the next action', 'You keep enough energy for the planned action.', true]
      ]),
    drill('defensive', 'Time a defensive',
      'A heavy hit is two beats away. A practice guard reduces damage only on the beat you use it.',
      'Match the guard’s active window to the expected hit.', [
        ['early', 'Use the guard now', 'The guard expires before the heavy hit.'],
        ['impact', 'Use the guard on the beat the hit lands', 'The guard is active when the heavy hit lands.', true],
        ['late', 'Use the guard after the hit', 'The heavy hit lands before the guard is active.']
      ]),
    drill('triage', 'Choose a heal target',
      'One ally is at 45% health and safe for the next beat. Another is at 60% and about to take a hit for 70% of their maximum health. Your one practice heal restores 20 percentage points before the hit.',
      'Check incoming danger as well as current health when choosing whom to heal.', [
        ['lowest', 'Heal the ally at 45%', 'The safer ally recovers, but the incoming hit still exceeds the other ally’s health.'],
        ['incoming', 'Heal the ally about to take the hit', 'The incoming hit leaves the healed ally at 10% health.', true]
      ]),
    tank.drill, healer.drill
  ]);

  const lessons = Object.freeze({ [tank.drill.id]: tank.lesson, [healer.drill.id]: healer.lesson });
  const roles = Object.freeze([
    Object.freeze({ id: 'tank', label: 'Tank', drillId: tank.drill.id }),
    Object.freeze({ id: 'healer', label: 'Healer', drillId: healer.drill.id }),
    Object.freeze({ id: 'damage', label: 'Damage', drillId: 'opener' }),
  ]);

  // Limited Classic reference cues corroborated in docs/DUNGEON-FIELDBOOK.md.
  const deadminesCues = new Map([
    ['Mr. Smite', 'Expect a group stun as Smite changes weapons. Deal with the guards first.'],
    ['Captain Greenskin', 'Plan how to control the guards before pulling the captain.'],
    ['Edwin VanCleef', 'Agree who will pick up or control the hidden guards before the pull.'],
  ]);

  function reviewedCue(instanceId, bossName) {
    return (instanceId === 'dm' ? deadminesCues.get(bossName) : null) ?? null;
  }

  // Each hotfix names the dungeon and encounter. The only numbered join below uses
  // the exact encounter name also present in the bundled Forever roster for map 2959.
  const hotfixes = new Map([
    ['dm', { name: 'Sneed', instance: 'The Deadmines', date: '2026-11-13',
      cue: 'Sneed ejects when his Shredder reaches zero health, even if the Shredder is stunned.' }],
    ['mara', { name: 'Princess Theradras', instance: 'Maraudon', date: '2026-11-06',
      cue: 'Zaetar’s Spirit appears after Princess Theradras is defeated.' }],
    ['forever-2959', { name: 'Shade of the Archmage', instance: 'City of Dalaran', date: '2026-11-19', observed: true,
      cue: 'Blizzard fixed the Shade’s immediate despawn when combat begins.' }],
  ]);

  function createRehearsal(entry, roleId) {
    const role = roles.find(entry => entry.id === roleId);
    if (!role || entry?.kind !== 'dungeon' || !entry.id || !entry.name) return null;
    const hotfix = hotfixes.get(entry.id);
    const encounters = new Map();
    for (const [bosses, fromReference] of [[entry.bosses, true], [entry.observedOnly, false]]) {
      for (const { name, observedInForever } of bosses || []) {
        if (!name || encounters.has(name)) continue;
        if (fromReference && hotfix?.name === name && (!hotfix.observed || (entry.foreverOriginal && observedInForever))) {
          const { instance, date, cue } = hotfix;
          encounters.set(name, Object.freeze({ name, evidence: 'forever-hotfix', cue, source: Object.freeze({ instance, date }) }));
          continue;
        }
        const cue = fromReference ? reviewedCue(entry.id, name) : null;
        encounters.set(name, Object.freeze({ name, evidence: cue ? 'classic-reference' : 'unsupported', cue }));
      }
    }
    return Object.freeze({ instanceId: entry.id, instanceName: entry.name, role: role.id, roleLabel: role.label,
      drillId: role.drillId, encounters: Object.freeze([...encounters.values()]) });
  }

  function createAttempt(drillId) {
    const scenario = drills.find(entry => entry.id === drillId);
    return scenario ? Object.freeze({ drill: scenario, result: null }) : null;
  }

  function choose(attempt, optionId) {
    if (!attempt || attempt.result) return attempt;
    const option = attempt.drill.options.find(entry => entry.id === optionId);
    if (!option) return attempt;
    return Object.freeze({ ...attempt, result: Object.freeze({
      evidence: attempt.drill.evidence, preferred: option.preferred,
      feedback: option.feedback, improvement: attempt.drill.improvement
    }) });
  }

  function retry(attempt) {
    return createAttempt(attempt?.drill.id);
  }

  return Object.freeze({ drills, lessons, createAttempt, choose, retry, roles, reviewedCue, createRehearsal });
});

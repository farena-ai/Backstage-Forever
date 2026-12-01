const { test } = require('node:test');
const assert = require('node:assert/strict');
const { drills, createAttempt, choose, retry, createRehearsal } = require('../src/renderer/practice-lab-model.js');

test('the lab preserves the original drills and appends the two simulated role exercises', () => {
  assert.deepEqual(drills.map(({ id }) => id), ['opener', 'resource', 'defensive', 'triage', 'tank-first-pull', 'healer-mana-triage']);
  for (const drill of drills) {
    assert.equal(drill.evidence, 'simulated');
    assert.ok(drill.prompt && drill.improvement);
    assert.equal(drill.options.filter(option => option.preferred).length, 1);
    assert.equal(new Set(drill.options.map(option => option.id)).size, drill.options.length);
    assert.ok(drill.options.every(option => option.label && option.feedback));
  }
});

for (const [role, pack] of [['tank', require('../src/renderer/academy-tank-pack.js')], ['healer', require('../src/renderer/academy-healer-pack.js')]]) {
  test(`the ${role} curriculum uses the shared Lab attempt lifecycle`, () => {
    const attempt = createAttempt(pack.drill.id);
    assert.equal(attempt?.drill, pack.drill);
    for (const option of pack.drill.options) {
      const answered = choose(attempt, option.id);
      assert.deepEqual(answered.result, { evidence: 'simulated', preferred: option.preferred,
        feedback: option.feedback, improvement: pack.drill.improvement });
      assert.deepEqual(retry(answered), attempt);
    }
  });
}

test('a choice reveals its modeled consequence and one improvement, never a live score', () => {
  const attempt = createAttempt('resource');
  assert.equal(attempt.result, null);
  const result = choose(attempt, 'spend-now').result;
  assert.deepEqual(result, {
    evidence: 'simulated', preferred: false,
    feedback: 'You spend the reserve and cannot afford the planned action on the next beat.',
    improvement: 'Before spending, check what the next planned action costs.'
  });
  assert.equal(attempt.result, null);
  assert.equal(choose(attempt, 'hold').result.preferred, true);
});

test('retry clears the current drill result without unlocking the previous attempt', () => {
  const answered = choose(createAttempt('resource'), 'spend-now');
  assert.equal(choose(answered, 'hold'), answered);
  const fresh = retry(answered);
  assert.deepEqual(fresh, createAttempt('resource'));
  assert.equal(choose(fresh, 'hold').result.preferred, true);
  assert.equal(answered.result.preferred, false);
});

test('unknown drill or option cannot produce feedback', () => {
  assert.equal(createAttempt('constructor'), null);
  const attempt = createAttempt('opener');
  assert.equal(choose(attempt, 'constructor'), attempt);
  assert.equal(choose(null, 'hold'), null);
});

const deadmines = {
  id: 'dm', name: 'The Deadmines', kind: 'dungeon',
  bosses: [{ name: 'Mr. Smite', observedInForever: true }, { name: 'Sneed' }],
  observedOnly: [{ name: 'A Forever encounter', tip: 'Unreviewed tip' }],
};

test('a Deadmines rehearsal pairs the selected role drill with reviewed Classic evidence', () => {
  const rehearsal = createRehearsal(deadmines, 'healer');
  assert.equal(rehearsal.instanceName, 'The Deadmines');
  assert.equal(rehearsal.roleLabel, 'Healer');
  assert.equal(createAttempt(rehearsal.drillId).drill.evidence, 'simulated');
  assert.deepEqual(rehearsal.encounters, [
    { name: 'Mr. Smite', evidence: 'classic-reference', cue: 'Expect a group stun as Smite changes weapons. Deal with the guards first.' },
    { name: 'Sneed', evidence: 'forever-hotfix', cue: 'Sneed ejects when his Shredder reaches zero health, even if the Shredder is stunned.',
      source: { instance: 'The Deadmines', date: '2026-11-13' } },
    { name: 'A Forever encounter', evidence: 'unsupported', cue: null },
  ]);
  assert.equal(createRehearsal(deadmines, 'tank').drillId, 'tank-first-pull');
  assert.equal(createRehearsal(deadmines, 'damage').drillId, 'opener');
});

test('the bundled Atlas resolves exact official hotfix cues across the three simulated role drills', () => {
  const { buildAtlas, loadEncounters } = require('../src/core/dungeon-atlas.cjs');
  const { entries } = buildAtlas({ encounters: loadEncounters() });
  for (const [id, name, source, cue] of [
    ['dm', 'Sneed', { instance: 'The Deadmines', date: '2026-11-13' }, /ejects.*zero health.*stunned/],
    ['mara', 'Princess Theradras', { instance: 'Maraudon', date: '2026-11-06' }, /Zaetar’s Spirit appears after Princess Theradras is defeated/],
    ['forever-2959', 'Shade of the Archmage', { instance: 'City of Dalaran', date: '2026-11-19' }, /immediate despawn when combat begins/],
  ]) {
    const entry = entries.find(row => row.id === id);
    for (const role of ['tank', 'healer', 'damage']) {
      const plan = createRehearsal(entry, role);
      const row = plan.encounters.find(row => row.name === name);
      assert.equal(row.evidence, 'forever-hotfix', name);
      assert.deepEqual(row.source, source);
      assert.match(row.cue, cue);
      assert.equal(createAttempt(plan.drillId).drill.evidence, 'simulated');
    }
  }
  const elsewhere = { id: 'forever-2970', kind: 'dungeon', name: 'Unreviewed', foreverOriginal: true,
    bosses: [{ name: 'Shade of the Archmage', observedInForever: true }, { name: 'Deathless Guardians', observedInForever: true }] };
  assert.ok(createRehearsal(elsewhere, 'tank').encounters.every(row => row.evidence === 'unsupported'));
  const nearName = { ...elsewhere, id: 'forever-2959', bosses: [{ name: 'Shade of the Archmages', observedInForever: true }] };
  assert.ok(createRehearsal(nearName, 'tank').encounters.every(row => row.evidence === 'unsupported'));
  const noObservation = { ...nearName, bosses: [{ name: 'Shade of the Archmage' }] };
  assert.ok(createRehearsal(noObservation, 'tank').encounters.every(row => row.evidence === 'unsupported'));
});

test('a rehearsal refuses to transfer evidence across instances or promote a community observation', () => {
  const otherDungeon = { ...deadmines, id: 'wc' };
  assert.ok(createRehearsal(otherDungeon, 'tank').encounters.every(row => row.evidence === 'unsupported' && row.cue === null));
  const communityOnly = { ...deadmines, bosses: [], observedOnly: [{ name: 'Mr. Smite' }] };
  assert.deepEqual(createRehearsal(communityOnly, 'damage').encounters, [{ name: 'Mr. Smite', evidence: 'unsupported', cue: null }]);
  assert.equal(createRehearsal(deadmines, 'constructor'), null);
  assert.equal(createRehearsal({ ...deadmines, kind: 'raid' }, 'damage'), null);
});

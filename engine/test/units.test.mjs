import test from 'node:test';
import assert from 'node:assert/strict';
import { probeSet, generateProbes } from '../lib/probes.mjs';
import { evaluate, similarity, permutationP, normalize } from '../lib/stats.mjs';
import { hunterTree } from '../lib/merkle.mjs';

test('probe sets are deterministic and hashed', () => {
  const a = probeSet('seed-1', 300), b = probeSet('seed-1', 300), c = probeSet('seed-2', 300);
  assert.equal(a.hash, b.hash);
  assert.notEqual(a.hash, c.hash);
  assert.equal(a.set.probes.length, 300);
  assert.equal(new Set(a.set.probes.map(p => p.prompt)).size > 250, true);
});

test('generated expected answers are correct', () => {
  for (const p of generateProbes('check', 200)) {
    if (p.kind === 'multiply') { const [, x, y] = p.prompt.match(/Compute (\d+) × (\d+)/); assert.equal(p.expected, String(+x * +y)); }
    if (p.kind === 'json') assert.doesNotThrow(() => JSON.parse(p.expected));
  }
});

test('normalize ignores case, trailing dot, code fences, think blocks', () => {
  assert.equal(normalize('```\nParis.\n```'), 'paris');
  assert.equal(normalize('<think>hmm</think> 42'), '42');
  assert.equal(similarity('Tokyo', 'tokyo.').exact, 1);
});

test('permutation p is high for noise, low for a real gap', () => {
  const noise = Array.from({ length: 200 }, (_, i) => (i % 2 ? 0.01 : -0.01));
  const gap = Array.from({ length: 200 }, (_, i) => 0.3 + (i % 3) * 0.01);
  assert.ok(permutationP(noise, 5000) > 0.3);
  assert.ok(permutationP(gap, 5000) < 0.001);
});

function rows(n, wrongRate, hunters = ['0xa', '0xb', '0xc']) {
  const ps = generateProbes('eval', n);
  return ps.map((p, i) => ({
    probeId: p.id, expected: p.expected,
    target: { text: (i * 7919) % 100 < wrongRate * 100 ? 'something else entirely' : p.expected, hunter: hunters[i % hunters.length] },
    ref1: { text: p.expected }, ref2: { text: i % 10 === 0 ? `The answer is ${p.expected}` : p.expected },
  }));
}

test('honest target → match; dishonest target with enough evidence → mismatch', () => {
  assert.equal(evaluate(rows(250, 0)).status, 'match');
  const bad = evaluate(rows(250, 0.4));
  assert.equal(bad.status, 'mismatch');
  assert.equal(bad.flagged, true);
  assert.ok(bad.scoreE6 > 0);
});

test('a gap without 200 probes or 3 hunters is never a flag', () => {
  assert.equal(evaluate(rows(120, 0.4)).status, 'inconclusive');
  assert.equal(evaluate(rows(250, 0.4, ['0xa', '0xb'])).status, 'inconclusive');
  assert.equal(evaluate(rows(250, 0.4, ['house'])).status, 'inconclusive');
  assert.equal(evaluate(rows(10, 0.4)).status, 'pending');
});

test('hunter tree splits the pool pro rata and never over-pays', () => {
  const t = hunterTree(new Map([['0x' + '1'.repeat(40), 3], ['0x' + '2'.repeat(40), 1]]), 1000n);
  const amounts = Object.values(t.proofs).map(p => BigInt(p.amount));
  assert.equal(amounts.reduce((s, x) => s + x, 0n) <= 1000n, true);
  assert.equal(t.proofs['0x' + '1'.repeat(40)].amount, '750');
});

test('reasoning-model answers: empty content is an error, think blocks are stripped', async () => {
  const { parse } = await import('../lib/llm.mjs');
  const empty = parse({ ok: true, status: 200, latencyMs: 5, json: { choices: [{ message: { content: '' }, finish_reason: 'length' }] } });
  assert.equal(empty.ok, false);
  assert.match(empty.error, /empty answer/);
  const think = parse({ ok: true, status: 200, latencyMs: 5, json: { choices: [{ message: { content: '<think>2+2</think> 4' }, finish_reason: 'stop' }], usage: { prompt_tokens: 9, completion_tokens: 3, cost: 0.00001 } } });
  assert.equal(think.ok, true);
  assert.equal(think.text, '4');
  assert.equal(think.usage.cost, 0.00001);
});

test('embedding test separates different answers and not identical ones', async () => {
  const { embeddingP } = await import('../lib/stats.mjs');
  const same = Array.from({ length: 60 }, (_, i) => [`answer ${i}`, `answer ${i}`]);
  const diff = Array.from({ length: 60 }, (_, i) => [`I am not sure, maybe ${i}`, `${i * 7}`]);
  assert.ok(embeddingP(same, 1000).p > 0.5);
  assert.ok(embeddingP(diff, 1000).p < 0.01);
});

test('a call result never overwrites the model under test', async () => {
  const { parse } = await import('../lib/llm.mjs');
  const failed = parse({ ok: false, status: 404, latencyMs: 3, json: { error: { message: 'no endpoint' } } });
  const ok = parse({ ok: true, status: 200, latencyMs: 3, json: { model: 'vendor/other-name', choices: [{ message: { content: '42' }, finish_reason: 'stop' }] } });
  assert.equal('model' in failed, false);
  assert.equal('model' in ok, false);
  assert.equal(ok.servedModel, 'vendor/other-name');
  const rec = { model: 'moonshotai/kimi-k3', ...failed };
  assert.equal(rec.model, 'moonshotai/kimi-k3');
});

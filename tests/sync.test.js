const test = require('node:test');
const assert = require('node:assert/strict');
const { startScheduler } = require('../src/sync');

test('executa imediatamente e volta a executar após o intervalo', { timeout: 2000 }, async () => {
  let count = 0;
  let secondRun;
  const second = new Promise((resolve) => { secondRun = resolve; });
  const scheduler = startScheduler({ intervalMs: 10, task: () => {
    count++;
    if (count === 2) secondRun();
  } });
  try {
    await second;
  } finally { await scheduler.stop(); }
  assert.equal(count, 2);
});

test('uma falha é comunicada e não impede a execução seguinte', { timeout: 2000 }, async () => {
  const errors = [];
  let count = 0;
  let recovered;
  const recovery = new Promise((resolve) => { recovered = resolve; });
  const scheduler = startScheduler({ intervalMs: 10,
    onError: (error) => errors.push(error.message), task: () => {
      if (++count === 1) throw new Error('Falha temporária.');
      recovered();
    } });
  try { await recovery; } finally { await scheduler.stop(); }
  assert.deepEqual(errors, ['Falha temporária.']);
  assert.equal(count, 2);
});

test('não sobrepõe tarefas e espera pela execução atual ao parar', { timeout: 2000 }, async () => {
  let release;
  let started;
  let count = 0;
  const gate = new Promise((resolve) => { release = resolve; });
  const beginning = new Promise((resolve) => { started = resolve; });
  const scheduler = startScheduler({ intervalMs: 5, task: () => {
    count++; started(); return gate;
  } });
  await beginning;
  await new Promise((resolve) => setTimeout(resolve, 20));
  let stopped = false;
  const stopping = scheduler.stop().then(() => { stopped = true; });
  try {
    await new Promise((resolve) => setImmediate(resolve));
    assert.equal(stopped, false);
    assert.equal(count, 1);
  } finally { release(); await stopping; }
  assert.equal(stopped, true);
});

test('rejeita intervalos inválidos antes de agendar uma tarefa', () => {
  for (const intervalMs of [0, -1, 1.5, NaN, Infinity, 2147483648]) {
    assert.throws(() => startScheduler({ intervalMs, task: () => {} }), TypeError);
  }
});

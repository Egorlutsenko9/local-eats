const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const backend = path.resolve(__dirname, '../..');
const source = path.join(backend, 'src/modules/orders/domain/policies/delivery-offer.ts');
const original = fs.readFileSync(source, 'utf8');
const mutations = [
  ['threshold', 'subtotalCents >= FREE_DELIVERY_THRESHOLD_CENTS', 'subtotalCents > FREE_DELIVERY_THRESHOLD_CENTS'],
  ['total', 'totalCents: subtotalCents + deliveryFeeCents', 'totalCents: subtotalCents - deliveryFeeCents'],
];
const results = [];
try {
  for (const [name, before, after] of mutations) {
    if (!original.includes(before)) throw new Error(`Mutation anchor missing: ${name}`);
    fs.writeFileSync(source, original.replace(before, after));
    const run = spawnSync(process.execPath, ['node_modules/jest/bin/jest.js', '--config', 'lab3/jest.config.cjs', '--runInBand', '--runTestsByPath', 'lab3/tests/delivery-offer.spec.ts'], { cwd: backend, encoding: 'utf8' });
    const output = `${run.stdout}\n${run.stderr}`;
    fs.writeFileSync(path.join(backend, `lab3/evidence/mutation-${name}.txt`), output);
    const killed = run.status === 1 && /Expected:/.test(output) && /Received:/.test(output);
    results.push({ name, exitCode: run.status, killed });
    if (!killed) throw new Error(`Mutation survived or failed to execute: ${name}`);
  }
} finally {
  fs.writeFileSync(source, original);
  fs.writeFileSync(path.join(backend, 'lab3/evidence/mutations.json'), JSON.stringify(results, null, 2));
}
console.log(JSON.stringify(results, null, 2));

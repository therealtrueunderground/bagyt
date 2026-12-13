/**
 * Diagnostic, not a release benchmark: Node worker_threads does not model
 * a browser's scheduler, GPU, WebView, actual Project analysis or Tauri IPC.
 * Run: node tests/perf/worker-transfer.mjs
 * No dependencies, files, network, production data or product imports.
 */
import { strict as assert } from 'node:assert';
import { once } from 'node:events';
import { performance } from 'node:perf_hooks';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';

const sizes = [16 * 1024, 256 * 1024, 4 * 1024 * 1024];
const strategies = ['clone', 'transfer-owned', 'copy-then-transfer'];
const warmup = 15;
const repeats = 60;

if (isMainThread) {
  const worker = new Worker(new URL(import.meta.url));
  const rows = [];
  try {
    await once(worker, 'online');
    for (const bytes of sizes) {
      const source = new Uint8Array(bytes).fill(7).buffer;
      const samples = strategies.map(() => []);
      // Interleave methods, rotate first place, no concurrent messages.
      for (let i = 0; i < warmup + repeats; i++) {
        for (let k = 0; k < strategies.length; k++) {
          const index = (i + k) % strategies.length;
          const mode = strategies[index];
          // The middle case assumes the producer already owns a spare buffer.
          // Its preparation is deliberately NOT part of the timed handoff.
          const owned = mode === 'transfer-owned' ? source.slice(0) : source;
          const t0 = performance.now();
          const payload = mode === 'copy-then-transfer' ? source.slice(0) : owned;
          const reply = once(worker, 'message');
          worker.postMessage(payload, mode === 'clone' ? [] : [payload]);
          const [[length, boundarySum]] = await reply;
          const elapsed = performance.now() - t0;
          assert.equal(length, bytes);
          assert.equal(boundarySum, 14);
          assert.equal(payload.byteLength, mode === 'clone' ? bytes : 0);
          assert.equal(source.byteLength, bytes);
          if (i >= warmup) samples[index].push(elapsed);
        }
      }
      for (const [index, mode] of strategies.entries()) {
        const sorted = samples[index].sort((a, b) => a - b);
        assert.equal(sorted.length, repeats);
        const percentile = p => +sorted[Math.ceil(repeats * p) - 1].toFixed(4);
        rows.push({ bytes, mode, p50ms: percentile(0.5), p95ms: percentile(0.95) });
      }
    }
  } finally {
    await worker.terminate();
  }
  console.log(JSON.stringify({
    diagnostic: 'node-only/one-way-buffer-plus-small-ack',
    node: process.version, platform: process.platform, arch: process.arch,
    warmup, repeats, rows,
  }, null, 2));
} else {
  parentPort.on('message', buffer => {
    const view = new Uint8Array(buffer);
    parentPort.postMessage([view.byteLength, view[0] + view[view.length - 1]]);
  });
}

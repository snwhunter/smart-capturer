import test from 'node:test';
import assert from 'node:assert/strict';
import { sortCapture } from '../sorter.mjs';
const id = 'capture-image-123';
const result = { source: 'gemini', category: 'Receipt', title: 'A receipt', context: 'Guess', tags: ['receipt'], confidence: .9, extracted: {}, destination_hint: 'Receipts' };
function fixture(t, kind = 'image', source = 'gemini') {
  const record = { kind, domain: 'fleet', context_locked: true, title: 'Tacoma', category: 'Fleet', context: 'Oil change', tags: ['truck'], original_text: 'note' };
  const file = { dataUrl: 'data:image/jpeg;base64,AAA=' };
  const store = {
    configured: true,
    readCapture: t.mock.fn(async () => ({ record, file: { modifiedTime: 'v1' } })),
    readCaptureImage: t.mock.fn(async () => file),
    updateCapture: t.mock.fn(async () => record)
  };
  const analyzer = { configured: true, analyze: t.mock.fn(async () => ({ ...result, source })) };
  return { store, analyzer, file };
}
test('sorter reads saved image without changing anything by default', async t => {
  const { store, analyzer, file } = fixture(t);
  const out = await sortCapture({ store, analyzer, id });
  assert.deepEqual(analyzer.analyze.mock.calls[0].arguments[0].file, file);
  assert.equal(store.updateCapture.mock.callCount(), 0);
  assert.equal(out.classification.title, 'Tacoma');
  assert.deepEqual(out.classification.tags, ['truck', 'receipt']);
});
test('separate sorter applies metadata only on request', async t => {
  const { store, analyzer } = fixture(t, 'data');
  await sortCapture({ store, analyzer, id, apply: true });
  const [, patch, version] = store.updateCapture.mock.calls[0].arguments;
  assert.equal(version, 'v1');
  for (const key of ['domain', 'destination', 'workflow_status', 'original_text', 'files']) assert.ok(!(key in patch));
  assert.equal(patch.processing_status, 'complete');
});
test('sorter provider failure leaves capture unchanged', async t => {
  const { store, analyzer } = fixture(t, 'data', 'fallback-after-error');
  await assert.rejects(sortCapture({ store, analyzer, id, apply: true }), /unchanged/);
  assert.equal(store.updateCapture.mock.callCount(), 0);
});

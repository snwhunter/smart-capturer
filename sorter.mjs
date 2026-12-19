import { fileURLToPath } from 'node:url';
import { createAnalyzer } from './ai.mjs';
import { createDriveStore } from './drive.mjs';

export async function sortCapture({ store, analyzer, id, apply = false }) {
  if (!/^[a-zA-Z0-9-]{10,120}$/.test(id)) throw new Error('Invalid capture ID');
  if (!store.configured) throw new Error('Configure the inbox Drive folder and OAuth credentials');
  if (!analyzer.configured) throw new Error('Configure an enabled AI provider for the sorter');
  const saved = await store.readCapture(id);
  if (!saved) throw new Error('Capture not found in the selected inbox');
  const capture = saved.record;
  if (capture.workflow_status === 'sorted') throw new Error('Capture is already sorted');

  let file;
  if (capture.kind === 'image') file = await store.readCaptureImage(id);
  else if (!['link', 'data'].includes(capture.kind)) throw new Error('Unsupported capture kind');
  const result = await analyzer.analyze({ kind: capture.kind, text: capture.original_text || '', file }, {});
  if (!['gemini', 'openai'].includes(result.source)) throw new Error('AI unavailable; inbox item unchanged');

  const locked = capture.context_locked || capture.review_status === 'validated';
  const patch = {
    category: (locked && capture.category) || result.category,
    title: (locked && capture.title) || result.title,
    context: (locked && capture.context) || result.context,
    tags: [...new Set([...(Array.isArray(capture.tags) ? capture.tags : []), ...result.tags])],
    confidence: result.confidence,
    destination_hint: result.destination_hint,
    extracted: result.extracted,
    analysis_source: result.source,
    analyzed_at: new Date().toISOString(),
    recognition_status: 'recognized',
    processing_status: 'complete',
    message: 'Classification ready for review; original remains in the inbox'
  };
  if (apply && !await store.updateCapture(id, patch, saved.file.modifiedTime)) {
    throw new Error('Capture changed while classifying; rerun against the latest record');
  }
  return { id, applied: apply, classification: patch };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const [scope, id, ...flags] = process.argv.slice(2);
    if (!['personal', 'work'].includes(scope) || !id || flags.length > 1 || flags.some(flag => flag !== '--apply')) {
      throw new Error('Usage: node sorter.mjs personal|work CAPTURE_ID [--apply]');
    }
    const env = { ...process.env, DRIVE_FOLDER_ID: scope === 'work' ? process.env.WORK_DRIVE_FOLDER_ID || '' : process.env.DRIVE_FOLDER_ID || '' };
    const result = await sortCapture({ store: createDriveStore({ env }), analyzer: createAnalyzer({ env }), id, apply: flags.includes('--apply') });
    // Do not log extracted capture content to hosted job logs.
    console.log(JSON.stringify({ id: result.id, applied: result.applied, provider: result.classification.analysis_source }));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

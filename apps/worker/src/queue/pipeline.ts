import type { D1Database } from '@cloudflare/workers-types';
import type { QueueMessage } from '@smart-doc/shared';
import type { AppBindings } from '../types';
import { ensureTables } from '../db/init';
import { validateHandler } from './handlers/validate.handler';
import { preprocessHandler } from './handlers/preprocess.handler';
import { ocrHandler } from './handlers/ocr.handler';
import { extractionHandler } from './handlers/extraction.handler';
import { confidenceHandler } from './handlers/confidence.handler';
import { persistenceHandler } from './handlers/persistence.handler';
import { failedHandler } from './handlers/failed.handler';

async function logProcessing(
  db: D1Database,
  documentId: string,
  stage: string,
  status: string,
  message?: string,
): Promise<void> {
  try {
    await db.prepare(
      `INSERT INTO processing_logs (id, document_id, stage, status, message, created_at)
       VALUES (?, ?, ?, ?, ?, datetime('now'))`,
    ).bind(crypto.randomUUID(), documentId, stage, status, message || null).run();
  } catch {
    console.error('Failed to write processing log');
  }
}

async function runStage<T>(
  name: string,
  fn: () => Promise<T>,
  log: (stage: string, status: string, msg?: string) => Promise<void>,
): Promise<T> {
  console.log(`STAGE_START: ${name}`);
  await log(name, 'started');
  try {
    const result = await fn();
    await log(name, 'completed');
    console.log(`STAGE_COMPLETE: ${name}`);
    return result;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`STAGE_FAILED: ${name} — ${msg}`);
    await log(name, 'failed', msg);
    throw err;
  }
}

async function setDocumentFailed(
  db: D1Database,
  documentId: string,
  errorMessage: string,
): Promise<void> {
  try {
    await db.prepare(
      `UPDATE documents SET status = 'failed', error_message = ?, updated_at = datetime('now') WHERE id = ?`,
    ).bind(errorMessage, documentId).run();
    console.log('AFTER_STATUS_COMPLETED', JSON.stringify({
      documentId,
      status: 'failed',
      error: errorMessage,
    }));
  } catch (dbErr) {
    console.error('FATAL: Could not update document status to failed:', dbErr);
  }
}

export async function processDocument(
  message: QueueMessage,
  env: AppBindings['Bindings'],
): Promise<void> {
  const { documentId } = message;
  const log = (stage: string, status: string, msg?: string) =>
    logProcessing(env.DB, documentId, stage, status, msg);

  try {
    await ensureTables(env.DB);
    await log('queue_received', 'started');

    const validation = await runStage('validation', () => validateHandler(message, env), log);
    const preprocessed = await runStage('preprocessing', () => preprocessHandler(validation, env), log);
    const ocrResult = await runStage('ocr', () => ocrHandler(preprocessed, env), log);
    const extractionResult = await runStage('extraction', () => extractionHandler(ocrResult, env), log);

    console.log('BEFORE_SAVE_RESULT', JSON.stringify({
      documentId,
      extractionProvider: extractionResult.provider,
      extractionTime: extractionResult.processingTime,
    }));

    const scoredResult = await runStage('confidence_scoring', () => confidenceHandler(extractionResult, env), log);
    await runStage('persistence', () => persistenceHandler(documentId, scoredResult, env.DB), log);

    console.log('AFTER_SAVE_RESULT', JSON.stringify({ documentId }));

    await log('complete', 'completed', 'Pipeline finished');
  } catch (error) {
    const errorMessage = error instanceof Error ? error.message : 'Unknown error';
    console.error('PROCESS_DOCUMENT_ERROR', JSON.stringify({
      documentId,
      error: errorMessage,
      stack: error instanceof Error ? error.stack : undefined,
    }));

    try {
      await failedHandler(message, env, errorMessage);
    } catch (fhErr) {
      console.error('failedHandler also failed:', fhErr);
    }

    await setDocumentFailed(env.DB, documentId, errorMessage);

    try {
      await log('pipeline', 'failed', errorMessage);
    } catch {
      // ignore log failures at this point
    }
  }
}

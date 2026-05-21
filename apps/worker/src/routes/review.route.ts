import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { extractionUpdateSchema } from '@smart-doc/shared';
import { success, error } from '../utils/response';
import type { AppBindings } from '../types';

export const reviewRouter = new Hono<AppBindings>();

reviewRouter.get('/:documentId', async (c) => {
  const { documentId } = c.req.param();

  const extraction = await c.env.DB.prepare(
    `SELECT id, document_id AS documentId, raw_ocr_text AS rawOcrText, structured_data AS structuredData,
            confidence_scores AS confidenceScores, provider, processing_time AS processingTime,
            status, error_message AS errorMessage, created_at AS createdAt, updated_at AS updatedAt
     FROM extractions WHERE document_id = ? ORDER BY created_at DESC LIMIT 1`,
  ).bind(documentId).first<{
    id: string;
    documentId: string;
    rawOcrText: string | null;
    structuredData: string | null;
    confidenceScores: string | null;
    provider: string;
    processingTime: number;
    status: string;
    errorMessage: string | null;
    createdAt: string;
    updatedAt: string;
  }>();

  if (!extraction) {
    return error('NOT_FOUND', 'No extraction found for this document', 404);
  }

  return success({
    ...extraction,
    structuredData: extraction.structuredData ? JSON.parse(extraction.structuredData) : null,
    confidenceScores: extraction.confidenceScores ? JSON.parse(extraction.confidenceScores) : null,
  });
});

reviewRouter.put('/:documentId', zValidator('json', extractionUpdateSchema, (result, c) => {
  if (!result.success) {
    console.error('[Validation Error]', JSON.stringify(result.error.issues));
    return c.json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; '),
        details: result.error.issues,
      },
    }, 400);
  }
}), async (c) => {
  const { documentId } = c.req.param();
  const data = c.req.valid('json');

  console.log('[Review Update] documentId:', documentId, 'payload keys:', Object.keys(data).join(','));

  const existing = await c.env.DB.prepare(
    'SELECT id FROM extractions WHERE document_id = ? ORDER BY created_at DESC LIMIT 1',
  ).bind(documentId).first<{ id: string }>();

  if (!existing) {
    return error('NOT_FOUND', 'No extraction found for this document', 404);
  }

  await c.env.DB.prepare(
    `UPDATE extractions
     SET structured_data = ?, updated_at = datetime('now')
     WHERE id = ?`,
  ).bind(JSON.stringify(data), existing.id).run();

  await c.env.DB.prepare(
    "UPDATE documents SET status = 'completed', updated_at = datetime('now') WHERE id = ?",
  ).bind(documentId).run();

  await c.env.DB.prepare(
    `INSERT INTO audit_logs (id, document_id, action, user_id, details, created_at)
     VALUES (?, ?, 'review_update', ?, ?, datetime('now'))`,
  ).bind(crypto.randomUUID(), documentId, c.get('userId') || 'anonymous', JSON.stringify(data)).run();

  const updated = await c.env.DB.prepare(
    'SELECT * FROM extractions WHERE id = ?',
  ).bind(existing.id).first();

  return success(updated);
});

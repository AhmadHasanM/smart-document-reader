import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { paginationSchema } from '@smart-doc/shared';
import { success, paginated, error } from '../utils/response';
import { processDocument } from '../queue/pipeline';
import type { AppBindings } from '../types';

export const documentRouter = new Hono<AppBindings>();

documentRouter.get('/', zValidator('query', paginationSchema), async (c) => {
  const { page, limit, status, search, startDate, endDate } = c.req.valid('query');
  const offset = (page - 1) * limit;

  let query = `SELECT id, user_id AS userId, filename, file_type AS fileType, file_size AS fileSize,
      storage_key AS storageKey, document_type AS documentType, status, confidence,
      confidence_level AS confidenceLevel, page_count AS pageCount, error_message AS errorMessage,
      metadata, created_at AS createdAt, updated_at AS updatedAt
      FROM documents WHERE 1=1`;
  let countQuery = 'SELECT COUNT(*) as total FROM documents WHERE 1=1';
  const params: unknown[] = [];
  const countParams: unknown[] = [];

  if (status) {
    query += ' AND status = ?';
    countQuery += ' AND status = ?';
    params.push(status);
    countParams.push(status);
  }

  if (search) {
    query += ' AND filename LIKE ?';
    countQuery += ' AND filename LIKE ?';
    params.push(`%${search}%`);
    countParams.push(`%${search}%`);
  }

  if (startDate) {
    query += ' AND created_at >= ?';
    countQuery += ' AND created_at >= ?';
    params.push(startDate);
    countParams.push(startDate);
  }

  if (endDate) {
    query += ' AND created_at <= ?';
    countQuery += ' AND created_at <= ?';
    params.push(endDate + ' 23:59:59');
    countParams.push(endDate + ' 23:59:59');
  }

  query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
  params.push(limit, offset);

  const [documents, countResult] = await Promise.all([
    c.env.DB.prepare(query).bind(...params).all(),
    c.env.DB.prepare(countQuery).bind(...countParams).first<{ total: number }>(),
  ]);

  return paginated(documents.results, countResult?.total || 0, page, limit);
});

documentRouter.get('/:id', async (c) => {
  const { id } = c.req.param();
  const document = await c.env.DB.prepare(
    `SELECT id, user_id AS userId, filename, file_type AS fileType, file_size AS fileSize,
            storage_key AS storageKey, document_type AS documentType, status, confidence,
            confidence_level AS confidenceLevel, page_count AS pageCount, error_message AS errorMessage,
            metadata, created_at AS createdAt, updated_at AS updatedAt
     FROM documents WHERE id = ?`,
  ).bind(id).first();

  if (!document) {
    return error('NOT_FOUND', 'Document not found', 404);
  }

  return success(document);
});

documentRouter.get('/:id/extraction', async (c) => {
  const { id } = c.req.param();

  const extraction = await c.env.DB.prepare(
    `SELECT id, document_id AS documentId, raw_ocr_text AS rawOcrText, structured_data AS structuredData,
            confidence_scores AS confidenceScores, provider, processing_time AS processingTime,
            status, error_message AS errorMessage, created_at AS createdAt, updated_at AS updatedAt
     FROM extractions WHERE document_id = ? ORDER BY created_at DESC LIMIT 1`,
  ).bind(id).first<{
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
    const doc = await c.env.DB.prepare(
      'SELECT id, status FROM documents WHERE id = ?',
    ).bind(id).first<{ id: string; status: string }>();

    if (doc && (doc.status === 'pending' || doc.status === 'processing')) {
      return success<null>(null);
    }

    return error('NOT_FOUND', 'No extraction found for this document', 404);
  }

  return success({
    ...extraction,
    structuredData: extraction.structuredData ? JSON.parse(extraction.structuredData) : null,
    confidenceScores: extraction.confidenceScores ? JSON.parse(extraction.confidenceScores) : null,
  });
});

documentRouter.delete('/:id', async (c) => {
  const { id } = c.req.param();

  const document = await c.env.DB.prepare(
    'SELECT storage_key AS storageKey FROM documents WHERE id = ?',
  ).bind(id).first<{ storageKey: string }>();

  if (!document) {
    return error('NOT_FOUND', 'Document not found', 404);
  }

  await Promise.all([
    c.env.DOCUMENTS.delete(document.storageKey),
    c.env.DB.prepare('DELETE FROM documents WHERE id = ?').bind(id).run(),
  ]);

  return success({ deleted: true });
});

documentRouter.get('/:id/status', async (c) => {
  const { id } = c.req.param();
  const doc = await c.env.DB.prepare(
    'SELECT id, status, confidence, error_message FROM documents WHERE id = ?',
  ).bind(id).first<{ id: string; status: string; confidence: number | null; error_message: string | null }>();

  if (!doc) {
    return error('NOT_FOUND', 'Document not found', 404);
  }

  return success({
    documentId: doc.id,
    status: doc.status,
    progress: doc.status === 'completed' ? 100 : doc.status === 'processing' ? 50 : 0,
    confidence: doc.confidence,
    errorMessage: doc.error_message,
  });
});

documentRouter.post('/:id/process', async (c) => {
  const { id } = c.req.param();

  const doc = await c.env.DB.prepare(
    'SELECT id, storage_key AS storageKey, file_type AS fileType FROM documents WHERE id = ?',
  ).bind(id).first<{ id: string; storageKey: string; fileType: string }>();

  if (!doc) {
    return error('NOT_FOUND', 'Document not found', 404);
  }

  await c.env.DB.prepare(
    "UPDATE documents SET status = 'processing', updated_at = datetime('now') WHERE id = ?",
  ).bind(id).run();

  const queueMessage = {
    documentId: id,
    userId: c.get('userId') || 'anonymous',
    storageKey: doc.storageKey,
    fileType: doc.fileType,
    attempts: 0,
    maxAttempts: 3,
    createdAt: new Date().toISOString(),
  };

  console.log('Triggering processDocument for:', id);
  c.executionCtx.waitUntil(
    processDocument(queueMessage, c.env).catch((err) => {
      console.error('WAITUNTIL_ERROR', JSON.stringify({
        documentId: id,
        error: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack : undefined,
      }));
    }),
  );

  return success({ queued: true, documentId: id });
});

documentRouter.post('/:id/process-direct', async (c) => {
  const { id } = c.req.param();

  const doc = await c.env.DB.prepare(
    'SELECT id, storage_key AS storageKey, file_type AS fileType FROM documents WHERE id = ?',
  ).bind(id).first<{ id: string; storageKey: string; fileType: string }>();

  if (!doc) {
    return error('NOT_FOUND', 'Document not found', 404);
  }

  await c.env.DB.prepare(
    "UPDATE documents SET status = 'processing', updated_at = datetime('now') WHERE id = ?",
  ).bind(id).run();

  try {
    await processDocument(
      {
        documentId: id,
        userId: c.get('userId') || 'anonymous',
        storageKey: doc.storageKey,
        fileType: doc.fileType,
        attempts: 0,
        maxAttempts: 3,
        createdAt: new Date().toISOString(),
      },
      c.env,
    );

    return success({ processed: true, documentId: id });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : 'Unknown error';
    await c.env.DB.prepare(
      "UPDATE documents SET status = 'failed', error_message = ?, updated_at = datetime('now') WHERE id = ?",
    ).bind(errorMessage, id).run();
    return error('PROCESSING_FAILED', errorMessage, 500);
  }
});

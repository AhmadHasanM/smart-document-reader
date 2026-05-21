import { Hono } from 'hono';
import { zValidator } from '@hono/zod-validator';
import { uploadRequestSchema } from '@smart-doc/shared';
import { success, error } from '../utils/response';
import { ensureTables } from '../db/init';
import type { AppBindings } from '../types';

export const uploadRouter = new Hono<AppBindings>();

uploadRouter.post('/request', zValidator('json', uploadRequestSchema), async (c) => {
  try {
    console.log('UPLOAD_REQUEST_START', JSON.stringify({
      filename: c.req.valid('json').filename,
      fileType: c.req.valid('json').fileType,
      fileSize: c.req.valid('json').fileSize,
    }));
    console.log('R2_BINDING_EXISTS', !!c.env.DOCUMENTS);
    console.log('DB_BINDING_EXISTS', !!c.env.DB);

    const { filename, fileType, fileSize } = c.req.valid('json');

    await ensureTables(c.env.DB);

    const documentId = crypto.randomUUID();
    const storageKey = `uploads/${documentId}/${filename}`;

    let uploadUrl: string;

    console.log('GENERATING_UPLOAD_URL', JSON.stringify({ storageKey }));
    if (typeof (c.env.DOCUMENTS as any).createSignedUrl === 'function') {
      uploadUrl = await (c.env.DOCUMENTS as any).createSignedUrl(storageKey, {
        expiry: 3600,
        method: 'PUT',
      });
    } else {
      uploadUrl = `${new URL(c.req.url).origin}/upload/${documentId}/file`;
    }

    console.log('INSERTING_DOCUMENT', JSON.stringify({ documentId, storageKey }));
    await c.env.DB.prepare(
      `INSERT INTO documents (id, filename, file_type, file_size, storage_key, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'pending', datetime('now'), datetime('now'))`,
    ).bind(documentId, filename, fileType, fileSize, storageKey).run();
    console.log('DOCUMENT_INSERTED', JSON.stringify({ documentId }));

    return success({
      documentId,
      uploadUrl,
      expiresAt: new Date(Date.now() + 3600000).toISOString(),
    }, 201);
  } catch (err) {
    console.error('UPLOAD_REQUEST_ERROR', JSON.stringify({
      error: err instanceof Error ? err.message : String(err),
      stack: err instanceof Error ? err.stack : null,
    }));
    return c.json({
      success: false,
      error: {
        code: 'UPLOAD_REQUEST_FAILED',
        message: err instanceof Error ? err.message : String(err),
        stack: err instanceof Error ? err.stack : null,
      },
    }, 500);
  }
});

uploadRouter.put('/:documentId/file', async (c) => {
  const { documentId } = c.req.param();

  const doc = await c.env.DB.prepare(
    'SELECT id, storage_key FROM documents WHERE id = ?',
  ).bind(documentId).first<{ id: string; storage_key: string }>();

  if (!doc) {
    return error('NOT_FOUND', 'Document not found', 404);
  }

  const blob = await c.req.blob();
  console.log('Uploaded to R2 with key:', doc.storage_key);
  await c.env.DOCUMENTS.put(doc.storage_key, blob, {
    httpMetadata: { contentType: blob.type },
  });

  return success({ uploaded: true });
});

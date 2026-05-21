import type { ExtractionResult, DocumentStatus } from '@smart-doc/shared';
import type { D1Database } from '@cloudflare/workers-types';

export async function persistenceHandler(
  documentId: string,
  result: ExtractionResult,
  db: D1Database,
): Promise<void> {
  const extractionId = crypto.randomUUID();

  const prev = await db.prepare(
    'SELECT id FROM extractions WHERE document_id = ?',
  ).bind(documentId).first<{ id: string }>();
  if (prev) {
    await db.prepare('DELETE FROM line_items WHERE extraction_id = ?').bind(prev.id).run();
    await db.prepare('DELETE FROM extractions WHERE id = ?').bind(prev.id).run();
  }

  await db.prepare(
    `INSERT INTO extractions (id, document_id, raw_ocr_text, structured_data, confidence_scores, provider, processing_time, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'completed', datetime('now'), datetime('now'))`,
  ).bind(
    extractionId,
    documentId,
    result.rawOcrText,
    JSON.stringify(result.structuredData),
    JSON.stringify(result.confidenceScores),
    result.provider,
    result.processingTime,
  ).run();

  for (const item of result.structuredData.lineItems) {
    await db.prepare(
      `INSERT INTO line_items (id, extraction_id, description, quantity, unit_price, total_price, tax_rate, tax_amount, confidence, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))`,
    ).bind(
      crypto.randomUUID(),
      extractionId,
      item.description,
      item.quantity,
      item.unitPrice,
      item.totalPrice,
      item.taxRate,
      item.taxAmount,
      result.confidenceScores.lineItems,
    ).run();
  }

  const finalStatus: DocumentStatus =
    result.confidenceScores.overall < 0.4 ? 'review_required' : 'completed';

  console.log('BEFORE_STATUS_COMPLETED', JSON.stringify({
    documentId,
    targetStatus: finalStatus,
    confidence: result.confidenceScores.overall,
  }));

  await db.prepare(
    `UPDATE documents SET status = ?, confidence = ?, updated_at = datetime('now') WHERE id = ?`,
  ).bind(finalStatus, result.confidenceScores.overall, documentId).run();

  console.log('AFTER_STATUS_COMPLETED', JSON.stringify({
    documentId,
    status: finalStatus,
    confidence: result.confidenceScores.overall,
  }));

  console.log(
    JSON.stringify({
      event: 'extraction_saved',
      documentId,
      extractionId,
      provider: result.provider,
      processingTime: result.processingTime,
    }),
  );
  console.log(
    JSON.stringify({
      event: 'status_updated',
      documentId,
      status: finalStatus,
      confidence: result.confidenceScores.overall,
    }),
  );
}

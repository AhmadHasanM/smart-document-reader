import { Hono } from 'hono';
import { z } from 'zod';
import { zValidator } from '@hono/zod-validator';
import { exportRequestSchema } from '@smart-doc/shared';
import { success, error } from '../utils/response';
import type { AppBindings } from '../types';

export const exportRouter = new Hono<AppBindings>();

function extractReceipts(row: Record<string, unknown>): Array<{ doc: Record<string, unknown>; receiptIndex: number }> {
  const data = parseJsonField(row.structuredData);
  const rawDocs = (Array.isArray(data?.documents) ? data!.documents : null) as Array<Record<string, unknown>> | null;
  if (rawDocs && rawDocs.length > 0) {
    return rawDocs.map((doc, i) => ({ doc, receiptIndex: i + 1 }));
  }
  return [{ doc: (data as Record<string, unknown>) || {}, receiptIndex: 1 }];
}

exportRouter.post('/', zValidator('json', exportRequestSchema), async (c) => {
  const { documentIds, format } = c.req.valid('json');

  const placeholders = documentIds.map(() => '?').join(',');
  const documents = await c.env.DB.prepare(
    `SELECT d.id, d.filename, d.document_type AS docType, d.confidence,
            e.structured_data AS structuredData, e.confidence_scores AS confidenceScores
     FROM documents d
     LEFT JOIN extractions e ON e.document_id = d.id
     WHERE d.id IN (${placeholders})
     ORDER BY d.created_at DESC`,
  ).bind(...documentIds).all();

  if (!documents.results.length) {
    return error('NOT_FOUND', 'No documents found', 404);
  }

  const rows = documents.results as Array<Record<string, unknown>>;
  const dateStr = new Date().toISOString().split('T')[0];

  if (format === 'csv') {
    const csv = generateCsv(rows);
    return new Response(csv, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv',
        'Content-Disposition': `attachment; filename="export-${dateStr}.csv"`,
      },
    });
  }

  const csv = generateCsv(rows);
  return new Response(csv, {
    status: 200,
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="export-${dateStr}.xlsx"`,
    },
  });
});

exportRouter.get('/json', async (c) => {
  const ids = c.req.query('ids');
  if (!ids) {
    return error('VALIDATION_ERROR', 'Query parameter "ids" is required (comma-separated UUIDs)', 400);
  }

  const documentIds = ids.split(',').map((s) => s.trim()).filter(Boolean);
  if (documentIds.length === 0 || documentIds.length > 100) {
    return error('VALIDATION_ERROR', 'Provide between 1 and 100 document IDs', 400);
  }

  const placeholders = documentIds.map(() => '?').join(',');
  const documents = await c.env.DB.prepare(
    `SELECT d.id, d.filename, d.document_type AS docType, d.confidence,
            e.structured_data AS structuredData, e.confidence_scores AS confidenceScores
     FROM documents d
     LEFT JOIN extractions e ON e.document_id = d.id
     WHERE d.id IN (${placeholders})
     ORDER BY d.created_at DESC`,
  ).bind(...documentIds).all();

  if (!documents.results.length) {
    return error('NOT_FOUND', 'No documents found', 404);
  }

  const result = (documents.results as Array<Record<string, unknown>>).flatMap((row) => {
    const data = parseJsonField(row.structuredData);
    const scores = parseJsonField(row.confidenceScores);
    const receipts = extractReceipts(row);
    return receipts.map(({ doc, receiptIndex }) => ({
      id: row.id,
      sourceFile: row.filename,
      receiptIndex,
      type: String(doc?.documentType ?? ''),
      vendorName: doc?.vendorName ?? null,
      invoiceDate: doc?.invoiceDate ?? null,
      customerName: doc?.customerName ?? null,
      invoiceNumber: doc?.invoiceNumber ?? null,
      currency: doc?.currency ?? null,
      subtotal: doc?.subtotal ?? null,
      taxTotal: doc?.taxTotal ?? null,
      total: doc?.total ?? null,
      paymentMethod: doc?.paymentMethod ?? null,
      lineItems: Array.isArray(doc?.lineItems) ? doc!.lineItems : [],
      confidence: scores?.overall ?? row.confidence,
    }));
  });

  return c.json({ success: true, data: result });
});

exportRouter.post('/preview', zValidator('json', z.object({
  documentIds: z.array(z.string().uuid()).min(1).max(100),
})), async (c) => {
  const { documentIds } = c.req.valid('json');
  const placeholders = documentIds.map(() => '?').join(',');
  const documents = await c.env.DB.prepare(
    `SELECT d.id, d.filename,
            e.structured_data AS structuredData
     FROM documents d
     LEFT JOIN extractions e ON e.document_id = d.id
     WHERE d.id IN (${placeholders})
     ORDER BY d.created_at DESC`,
  ).bind(...documentIds).all();

  const result = (documents.results as Array<Record<string, unknown>>).map((row) => {
    const data = parseJsonField(row.structuredData);
    const rawDocs = (Array.isArray(data?.documents) ? data!.documents : null) as Array<unknown> | null;
    return {
      id: row.id,
      filename: row.filename,
      receiptCount: rawDocs?.length || 1,
    };
  });

  return success(result);
});

function parseJsonField(value: unknown): Record<string, unknown> | null {
  if (!value) return null;
  if (typeof value === 'object') return value as Record<string, unknown>;
  try {
    return JSON.parse(value as string);
  } catch {
    return null;
  }
}

function escapeCsv(value: string): string {
  if (value.includes(',') || value.includes('"') || value.includes('\n')) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function generateCsv(rows: Array<Record<string, unknown>>): string {
  const headers = [
    'Source File', 'Receipt', 'Type', 'Vendor Name', 'Date', 'Customer',
    'Invoice Number', 'Currency',
    'Item Name', 'Qty', 'Price', 'Item Total',
    'Subtotal', 'Total', 'Payment Method',
  ];

  const csvRows: string[][] = [];

  for (const row of rows) {
    const sourceFile = String(row.filename ?? '');
    const receipts = extractReceipts(row);

    for (const { doc, receiptIndex } of receipts) {
      const lineItems = (Array.isArray(doc?.lineItems) ? doc.lineItems : []) as Array<Record<string, unknown>>;

      const val = (v: unknown): string => String(v ?? '');

      const docType = String(doc?.documentType ?? '');
      const type = docType || 'Receipt';

      const receiptCols = [
        sourceFile,
        String(receiptIndex),
        type,
        val(doc?.vendorName),
        val(doc?.invoiceDate),
        val(doc?.customerName),
        val(doc?.invoiceNumber),
        val(doc?.currency),
      ];

      if (lineItems.length === 0) {
        csvRows.push([...receiptCols, '', '', '', '', val(doc?.subtotal), val(doc?.total), val(doc?.paymentMethod)]);
        continue;
      }

      for (let i = 0; i < lineItems.length; i++) {
        const item = lineItems[i];
        const itemCols = [
          val(item.description),
          item.quantity != null ? String(item.quantity) : '',
          item.unitPrice != null ? Number(item.unitPrice).toFixed(2) : '',
          item.totalPrice != null ? Number(item.totalPrice).toFixed(2) : '',
        ];

        const financialCols = i === 0
          ? [val(doc?.subtotal), val(doc?.total), val(doc?.paymentMethod)]
          : ['', '', ''];

        csvRows.push([...receiptCols, ...itemCols, ...financialCols]);
      }
    }
  }

  return [
    headers.join(','),
    ...csvRows.map((r) => r.map((c) => escapeCsv(String(c ?? ''))).join(',')),
  ].join('\n');
}

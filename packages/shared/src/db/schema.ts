import { sqliteTable, text, integer, real } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';

export const documents = sqliteTable('documents', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull().default('anonymous'),
  filename: text('filename').notNull(),
  fileType: text('file_type').notNull(),
  fileSize: integer('file_size').notNull(),
  storageKey: text('storage_key').notNull(),
  documentType: text('document_type'),
  status: text('status').notNull().default('pending'),
  confidence: real('confidence'),
  confidenceLevel: text('confidence_level'),
  pageCount: integer('page_count'),
  errorMessage: text('error_message'),
  metadata: text('metadata').default('{}'),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  updatedAt: text('updated_at').notNull().default(sql`datetime('now')`),
});

export const extractions = sqliteTable('extractions', {
  id: text('id').primaryKey(),
  documentId: text('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  rawOcrText: text('raw_ocr_text'),
  structuredData: text('structured_data'),
  confidenceScores: text('confidence_scores'),
  provider: text('provider').notNull(),
  processingTime: integer('processing_time').notNull().default(0),
  status: text('status').notNull().default('pending'),
  errorMessage: text('error_message'),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
  updatedAt: text('updated_at').notNull().default(sql`datetime('now')`),
});

export const lineItems = sqliteTable('line_items', {
  id: text('id').primaryKey(),
  extractionId: text('extraction_id').notNull().references(() => extractions.id, { onDelete: 'cascade' }),
  description: text('description').notNull(),
  quantity: real('quantity'),
  unitPrice: real('unit_price'),
  totalPrice: real('total_price'),
  taxRate: real('tax_rate'),
  taxAmount: real('tax_amount'),
  confidence: real('confidence'),
  metadata: text('metadata').default('{}'),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
});

export const auditLogs = sqliteTable('audit_logs', {
  id: text('id').primaryKey(),
  documentId: text('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  action: text('action').notNull(),
  userId: text('user_id').notNull(),
  details: text('details').default('{}'),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
});

export const processingLogs = sqliteTable('processing_logs', {
  id: text('id').primaryKey(),
  documentId: text('document_id').notNull().references(() => documents.id, { onDelete: 'cascade' }),
  stage: text('stage').notNull(),
  status: text('status').notNull(),
  message: text('message'),
  duration: integer('duration'),
  metadata: text('metadata').default('{}'),
  createdAt: text('created_at').notNull().default(sql`datetime('now')`),
});

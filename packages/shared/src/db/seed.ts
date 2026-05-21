import { documents, extractions, lineItems, auditLogs, processingLogs } from './schema';
import type { DrizzleD1Database } from 'drizzle-orm/d1';

export async function seedDatabase(db: DrizzleD1Database) {
  const docId = crypto.randomUUID();
  const extractionId = crypto.randomUUID();

  const sampleDoc = {
    id: docId,
    userId: 'seed-user',
    filename: 'sample-invoice.pdf',
    fileType: 'application/pdf',
    fileSize: 245760,
    storageKey: `uploads/${docId}/sample-invoice.pdf`,
    documentType: 'invoice',
    status: 'completed',
    confidence: 0.94,
    confidenceLevel: 'high',
    pageCount: 1,
    errorMessage: null,
    metadata: JSON.stringify({ source: 'seed' }),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await db.insert(documents).values(sampleDoc).run();

  const sampleExtraction = {
    id: extractionId,
    documentId: docId,
    rawOcrText: `INVOICE\n\nAcme Corporation\n123 Business Ave, Suite 100\nNew York, NY 10001\nTax ID: 12-3456789\n\nInvoice #: INV-2024-001\nDate: 2024-03-15\nDue: 2024-04-15\n\nBill To:\nTechStart Inc\n456 Innovation Drive\nSan Francisco, CA 94105\n\nItems:\n1. Web Development Services - $5,000.00\n2. Cloud Infrastructure (Monthly) - $1,200.00\n3. Database Optimization - $800.00\n\nSubtotal: $7,000.00\nTax (8%): $560.00\nTotal: $7,560.00\n\nPayment Terms: Net 30`,
    structuredData: JSON.stringify({
      vendorName: 'Acme Corporation',
      vendorAddress: '123 Business Ave, Suite 100, New York, NY 10001',
      vendorTaxId: '12-3456789',
      customerName: 'TechStart Inc',
      customerAddress: '456 Innovation Drive, San Francisco, CA 94105',
      invoiceNumber: 'INV-2024-001',
      invoiceDate: '2024-03-15',
      dueDate: '2024-04-15',
      currency: 'USD',
      subtotal: 7000.00,
      taxTotal: 560.00,
      discountTotal: null,
      shippingTotal: null,
      total: 7560.00,
      lineItems: [
        { description: 'Web Development Services', quantity: 1, unitPrice: 5000.00, totalPrice: 5000.00, taxRate: null, taxAmount: null },
        { description: 'Cloud Infrastructure (Monthly)', quantity: 1, unitPrice: 1200.00, totalPrice: 1200.00, taxRate: null, taxAmount: null },
        { description: 'Database Optimization', quantity: 1, unitPrice: 800.00, totalPrice: 800.00, taxRate: null, taxAmount: null },
      ],
      notes: null,
      terms: 'Net 30',
    }),
    confidenceScores: JSON.stringify({
      overall: 0.94,
      textExtraction: 0.96,
      fieldExtraction: { vendorName: 0.95, vendorAddress: 0.90, vendorTaxId: 0.92, invoiceNumber: 0.98, invoiceDate: 0.97, dueDate: 0.95, currency: 1.0, subtotal: 0.94, taxTotal: 0.92, total: 0.96 },
      lineItems: 0.91,
      totals: 0.94,
    }),
    provider: 'gemini',
    processingTime: 3420,
    status: 'completed',
    errorMessage: null,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  await db.insert(extractions).values(sampleExtraction).run();

  const sampleLineItems = [
    { id: crypto.randomUUID(), extractionId, description: 'Web Development Services', quantity: 1, unitPrice: 5000.00, totalPrice: 5000.00, taxRate: null, taxAmount: null, confidence: 0.95, metadata: '{}', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), extractionId, description: 'Cloud Infrastructure (Monthly)', quantity: 1, unitPrice: 1200.00, totalPrice: 1200.00, taxRate: null, taxAmount: null, confidence: 0.93, metadata: '{}', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), extractionId, description: 'Database Optimization', quantity: 1, unitPrice: 800.00, totalPrice: 800.00, taxRate: null, taxAmount: null, confidence: 0.88, metadata: '{}', createdAt: new Date().toISOString() },
  ];

  for (const item of sampleLineItems) {
    await db.insert(lineItems).values(item).run();
  }

  const sampleAuditLog = {
    id: crypto.randomUUID(),
    documentId: docId,
    action: 'seed_created',
    userId: 'seed-user',
    details: JSON.stringify({ message: 'Sample data seeded for development' }),
    createdAt: new Date().toISOString(),
  };

  await db.insert(auditLogs).values(sampleAuditLog).run();

  const sampleProcessingLogs = [
    { id: crypto.randomUUID(), documentId: docId, stage: 'validation', status: 'completed', message: 'File validated successfully', duration: 120, metadata: '{}', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), documentId: docId, stage: 'preprocessing', status: 'completed', message: 'Image optimized for OCR', duration: 340, metadata: '{}', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), documentId: docId, stage: 'ocr', status: 'completed', message: 'OCR completed via Gemini', duration: 2100, metadata: '{}', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), documentId: docId, stage: 'extraction', status: 'completed', message: 'AI extraction completed', duration: 560, metadata: '{}', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), documentId: docId, stage: 'confidence_scoring', status: 'completed', message: 'Confidence score: 0.94', duration: 50, metadata: '{}', createdAt: new Date().toISOString() },
    { id: crypto.randomUUID(), documentId: docId, stage: 'persistence', status: 'completed', message: 'Data saved to database', duration: 250, metadata: '{}', createdAt: new Date().toISOString() },
  ];

  for (const log of sampleProcessingLogs) {
    await db.insert(processingLogs).values(log).run();
  }

  console.log('Database seeded successfully');
  console.log(`  Document: ${docId}`);
  console.log(`  Extraction: ${extractionId}`);
}

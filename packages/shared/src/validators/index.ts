import { z } from 'zod';

export const documentTypeSchema = z.enum(['receipt', 'invoice', 'financial']);

export const uploadRequestSchema = z.object({
  filename: z.string().min(1).max(255),
  fileType: z.string().min(1).max(50),
  fileSize: z.number().positive().max(52428800),
  documentType: documentTypeSchema.optional(),
});

export const reviewUpdateSchema = z.object({
  documentId: z.string().uuid(),
  structuredData: z.record(z.unknown()),
  notes: z.string().max(2000).optional(),
});

export const exportRequestSchema = z.object({
  documentIds: z.array(z.string().uuid()).min(1).max(100),
  format: z.enum(['csv', 'excel']),
});

export const paginationSchema = z.object({
  page: z.coerce.number().int().positive().default(1),
  limit: z.coerce.number().int().positive().max(100).default(20),
  status: z.string().optional(),
  documentType: documentTypeSchema.optional(),
  search: z.string().max(255).optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
});

export const lineItemSchema = z.object({
  description: z.string().max(500).default(''),
  quantity: z.number().nonnegative().nullable().optional(),
  unitPrice: z.number().nonnegative().nullable().optional(),
  totalPrice: z.number().nonnegative().nullable().optional(),
  taxRate: z.number().min(0).max(100).nullable().optional(),
  taxAmount: z.number().nonnegative().nullable().optional(),
});

export const extractionUpdateSchema = z.object({
  paymentMethod: z.string().max(50).nullable().optional(),
  documentType: z.string().max(20).nullable().optional(),
  vendorName: z.string().max(255).nullable().optional(),
  vendorAddress: z.string().max(500).nullable().optional(),
  vendorTaxId: z.string().max(50).nullable().optional(),
  customerName: z.string().max(255).nullable().optional(),
  customerAddress: z.string().max(500).nullable().optional(),
  invoiceNumber: z.string().max(100).nullable().optional(),
  invoiceDate: z.string().nullable().optional(),
  dueDate: z.string().nullable().optional(),
  currency: z.string().max(10).nullable().optional(),
  subtotal: z.number().nonnegative().nullable().optional(),
  taxTotal: z.number().nonnegative().nullable().optional(),
  discountTotal: z.number().nullable().optional(),
  shippingTotal: z.number().nonnegative().nullable().optional(),
  total: z.number().nonnegative().nullable().optional(),
  lineItems: z.array(lineItemSchema).optional(),
  notes: z.string().max(1000).nullable().optional(),
  terms: z.string().max(1000).nullable().optional(),
  documents: z.array(z.record(z.unknown())).optional(),
});

export type UploadRequest = z.infer<typeof uploadRequestSchema>;
export type ReviewUpdate = z.infer<typeof reviewUpdateSchema>;
export type ExportRequest = z.infer<typeof exportRequestSchema>;
export type PaginationParams = z.infer<typeof paginationSchema>;
export type ExtractionUpdate = z.infer<typeof extractionUpdateSchema>;

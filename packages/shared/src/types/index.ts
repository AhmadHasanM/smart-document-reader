export type DocumentStatus =
  | 'pending'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'review_required';

export type DocumentType = 'receipt' | 'invoice' | 'financial';

export type ConfidenceLevel = 'high' | 'medium' | 'low';

export type ExportFormat = 'csv' | 'excel';

export interface Document {
  id: string;
  userId: string;
  filename: string;
  fileType: string;
  fileSize: number;
  storageKey: string;
  documentType: DocumentType | null;
  status: DocumentStatus;
  confidence: number | null;
  confidenceLevel: ConfidenceLevel | null;
  pageCount: number | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface Extraction {
  id: string;
  documentId: string;
  rawOcrText: string | null;
  structuredData: Record<string, unknown> | null;
  confidenceScores: ConfidenceScores | null;
  provider: string;
  processingTime: number;
  status: string;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LineItem {
  id: string;
  extractionId: string;
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  totalPrice: number | null;
  taxRate: number | null;
  taxAmount: number | null;
  confidence: number | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface ConfidenceScores {
  overall: number;
  textExtraction: number;
  fieldExtraction: Record<string, number>;
  lineItems: number;
  totals: number;
}

export interface AuditLog {
  id: string;
  documentId: string;
  action: string;
  userId: string;
  details: Record<string, unknown>;
  createdAt: string;
}

export interface ProcessingLog {
  id: string;
  documentId: string;
  stage: string;
  status: string;
  message: string | null;
  duration: number | null;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface UploadResponse {
  documentId: string;
  uploadUrl: string;
  expiresAt: string;
}

export interface ProcessingStatusResponse {
  documentId: string;
  status: DocumentStatus;
  progress: number;
  confidence: number | null;
  errorMessage: string | null;
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}

export interface PaginatedResponse<T> extends ApiResponse<T[]> {
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
  };
}

export interface ExtractedField {
  name: string;
  value: unknown;
  confidence: number;
  source: string;
}

export interface DocumentExtraction {
  documentType: string | null;
  vendorName: string | null;
  vendorAddress: string | null;
  vendorTaxId: string | null;
  customerName: string | null;
  customerAddress: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  currency: string | null;
  subtotal: number | null;
  taxTotal: number | null;
  discountTotal: number | null;
  shippingTotal: number | null;
  total: number | null;
  paymentMethod: string | null;
  lineItems: Array<{
    description: string;
    quantity: number | null;
    unitPrice: number | null;
    totalPrice: number | null;
    taxRate: number | null;
    taxAmount: number | null;
  }>;
  notes: string | null;
  terms: string | null;
}

export interface StructuredInvoice extends DocumentExtraction {
  documents?: DocumentExtraction[];
  perDocumentConfidence?: ConfidenceScores[];
}

export interface QueueMessage {
  documentId: string;
  userId: string;
  storageKey: string;
  fileType: string;
  attempts: number;
  maxAttempts: number;
  createdAt: string;
}

export interface OcrResult {
  text: string;
  confidence: number;
  provider: string;
  processingTime: number;
  pages: Array<{
    pageNumber: number;
    text: string;
    confidence: number;
  }>;
  raw: unknown;
}

export interface ExtractionResult {
  rawOcrText: string;
  structuredData: StructuredInvoice;
  confidenceScores: ConfidenceScores;
  provider: string;
  processingTime: number;
}

export const DOCUMENT_STATUS = {
  PENDING: 'pending',
  PROCESSING: 'processing',
  COMPLETED: 'completed',
  FAILED: 'failed',
  REVIEW_REQUIRED: 'review_required',
} as const;

export const DOCUMENT_TYPES = ['receipt', 'invoice', 'financial'] as const;

export const PROCESSING_STAGES = [
  'upload',
  'validation',
  'preprocessing',
  'ocr',
  'extraction',
  'confidence_scoring',
  'persistence',
  'complete',
] as const;

export const CONFIDENCE_THRESHOLDS = {
  HIGH: 0.9,
  MEDIUM: 0.7,
  LOW: 0,
} as const;

export const EXPORT_FORMATS = ['csv', 'excel'] as const;

export const QUEUE_NAME = 'document-processing';

export const MAX_FILE_SIZE = 52428800;

export const ALLOWED_FILE_TYPES = [
  'image/jpeg',
  'image/png',
  'image/tiff',
  'image/webp',
  'application/pdf',
] as const;

export const OCR_PROVIDERS = ['gemini', 'tesseract'] as const;

export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;
export const MAX_RETRY_ATTEMPTS = 3;
export const REVIEW_CONFIDENCE_THRESHOLD = 0.4;

export const API_ERROR_CODES = {
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  NOT_FOUND: 'NOT_FOUND',
  UPLOAD_FAILED: 'UPLOAD_FAILED',
  PROCESSING_FAILED: 'PROCESSING_FAILED',
  EXPORT_FAILED: 'EXPORT_FAILED',
  QUEUE_ERROR: 'QUEUE_ERROR',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
  UNAUTHORIZED: 'UNAUTHORIZED',
} as const;

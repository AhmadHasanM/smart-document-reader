import type { D1Database, R2Bucket, Queue } from '@cloudflare/workers-types';
import type { QueueMessage } from '@smart-doc/shared';

export interface AppBindings {
  Bindings: {
    DB: D1Database;
    DOCUMENTS: R2Bucket;
    DOCUMENT_QUEUE: Queue<QueueMessage>;
    GEMINI_OCR_API_KEY: string;
    GEMINI_EXTRACTION_API_KEY: string;
    ENVIRONMENT: string;
    OCR_PROVIDER?: string;
  };
  Variables: {
    userId: string;
    requestId: string;
  };
}

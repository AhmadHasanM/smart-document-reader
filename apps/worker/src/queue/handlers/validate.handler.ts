import type { QueueMessage } from '@smart-doc/shared';
import type { AppBindings } from '../../types';

export interface ValidationResult {
  valid: boolean;
  documentId: string;
  storageKey: string;
  fileType: string;
  fileSize: number;
  error?: string;
}

const ALLOWED_TYPES = [
  'image/jpeg',
  'image/png',
  'image/tiff',
  'image/webp',
  'application/pdf',
];

const MAX_FILE_SIZE = 52428800;

export async function validateHandler(
  message: QueueMessage,
  env: AppBindings['Bindings'],
): Promise<ValidationResult> {
  const { documentId, storageKey, fileType } = message;

  if (!ALLOWED_TYPES.includes(fileType)) {
    throw new Error(`Unsupported file type: ${fileType}`);
  }

  const object = await env.DOCUMENTS.get(storageKey);

  if (!object) {
    throw new Error('File not found in storage');
  }

  if (object.size > MAX_FILE_SIZE) {
    throw new Error(`File size ${object.size} exceeds maximum ${MAX_FILE_SIZE}`);
  }

  console.log('Validate returning fileKey:', storageKey);

  return {
    valid: true,
    documentId,
    storageKey,
    fileType,
    fileSize: object.size,
  };
}

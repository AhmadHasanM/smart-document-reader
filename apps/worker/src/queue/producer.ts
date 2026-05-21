import type { QueueMessage } from '@smart-doc/shared';

export function createQueueMessage(
  documentId: string,
  userId: string,
  storageKey: string,
  fileType: string,
): QueueMessage {
  return {
    documentId,
    userId,
    storageKey,
    fileType,
    attempts: 0,
    maxAttempts: 3,
    createdAt: new Date().toISOString(),
  };
}

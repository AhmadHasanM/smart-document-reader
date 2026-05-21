import type { QueueMessage } from '@smart-doc/shared';
import type { AppBindings } from '../../types';

export async function failedHandler(
  message: QueueMessage,
  env: AppBindings['Bindings'],
  errorMessage: string,
): Promise<void> {
  const { documentId } = message;

  console.error(`[FailedHandler] Document ${documentId} failed after ${message.maxAttempts} attempts: ${errorMessage}`);

  await env.DB.prepare(
    `INSERT INTO audit_logs (id, document_id, action, user_id, details, created_at)
     VALUES (?, ?, 'processing_failed', ?, ?, datetime('now'))`,
  ).bind(
    crypto.randomUUID(),
    documentId,
    message.userId,
    JSON.stringify({
      error: errorMessage,
      attempts: message.attempts,
      maxAttempts: message.maxAttempts,
    }),
  ).run();
}

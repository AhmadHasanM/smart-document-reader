import type { MessageBatch } from '@cloudflare/workers-types';
import type { QueueMessage } from '@smart-doc/shared';
import { processDocument } from './pipeline';
import { failedHandler } from './handlers/failed.handler';
import type { AppBindings } from '../types';

export async function queueConsumer(
  batch: MessageBatch<QueueMessage>,
  env: AppBindings['Bindings'],
): Promise<void> {
  for (const message of batch.messages) {
    const { documentId } = message.body;

    try {
      await processDocument(message.body, env);
      message.ack();
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Unknown error';

      const updatedAttempts = message.body.attempts + 1;
      if (updatedAttempts >= message.body.maxAttempts) {
        await failedHandler(message.body, env, errorMessage);
        await env.DB.prepare(
          `UPDATE documents SET status = 'failed', error_message = ?, updated_at = datetime('now') WHERE id = ?`,
        ).bind(errorMessage, documentId).run();
        message.ack();
      } else {
        message.retry({ delaySeconds: 10 });
      }
    }
  }
}

import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { logger } from 'hono/logger';
import { errorHandler } from './middleware/error-handler';
import { healthRouter } from './routes/health.route';
import { uploadRouter } from './routes/upload.route';
import { documentRouter } from './routes/document.route';
import { reviewRouter } from './routes/review.route';
import { exportRouter } from './routes/export.route';
import { queueConsumer } from './queue/consumer';
import type { AppBindings } from './types';

const app = new Hono<AppBindings>();

app.use('*', logger());
app.use('*', cors({ origin: '*', allowMethods: ['GET', 'POST', 'PUT', 'DELETE'] }));
app.onError(errorHandler);

app.get('/', (c) => {
  return c.json({
    success: true,
    data: {
      status: 'ok',
      service: 'smart-document-reader',
      timestamp: new Date().toISOString(),
    },
  });
});

app.route('/health', healthRouter);
app.route('/upload', uploadRouter);
app.route('/documents', documentRouter);
app.route('/review', reviewRouter);
app.route('/export', exportRouter);

app.notFound((c) => {
  return c.json(
    { success: false, error: { code: 'NOT_FOUND', message: 'Route not found' } },
    404,
  );
});

export default { fetch: app.fetch, queue: queueConsumer };

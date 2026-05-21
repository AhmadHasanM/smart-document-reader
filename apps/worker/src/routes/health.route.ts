import { Hono } from 'hono';
import { success } from '../utils/response';
import { ensureTables } from '../db/init';
import type { AppBindings } from '../types';

export const healthRouter = new Hono<AppBindings>();

healthRouter.get('/', (c) => {
  return success({
    status: 'ok',
    timestamp: new Date().toISOString(),
    environment: c.env.ENVIRONMENT || 'development',
  });
});

healthRouter.get('/db', async (c) => {
  try {
    await ensureTables(c.env.DB);
    const result = await c.env.DB.prepare('SELECT 1 as healthy').first();
    return success({ database: result ? 'connected' : 'error' });
  } catch (err) {
    return success({ database: 'disconnected' }, 503);
  }
});

import type { IncomingMessage, ServerResponse } from 'http';
import app from './app';
import { ensureDbInitialized, initDb, pool } from './config/db';
import { env } from './config/env';

async function main(): Promise<void> {
  await initDb();

  const server = app.listen(env.PORT, () => {
    console.log(`EventHive API listening on port ${env.PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`${signal} received, shutting down`);
    server.close(() => {
      pool.end().finally(() => process.exit(0));
    });
  };
  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

if (!process.env.VERCEL) {
  main().catch((err) => {
    console.error('Failed to start server', err);
    process.exit(1);
  });
}

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  await ensureDbInitialized();
  app(req as Parameters<typeof app>[0], res as Parameters<typeof app>[1]);
}

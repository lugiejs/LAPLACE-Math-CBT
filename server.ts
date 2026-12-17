import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'node:path';
import { createApiApp } from './server/app.ts';
import { getDirectSupabaseContext } from './server/data-store.ts';

const PORT = 3000;

async function startServer() {
  const app = createApiApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    const ctx = getDirectSupabaseContext();
    console.log(
      `MadrasahCBT server listening on http://0.0.0.0:${PORT} [DB mode: ${ctx.active ? 'supabase-direct' : 'sqlite-fallback'}]`
    );
  });
}

startServer();

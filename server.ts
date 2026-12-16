import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import apiRoutes from './server/apiRoutes.ts';
import aiRoutes from './server/aiRoutes.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));

  // Mount seller-isolated API & AI routes
  app.use('/api/ai', aiRoutes);
  app.use('/api', apiRoutes);

  // Return JSON 404 for unknown /api routes instead of falling through to SPA HTML
  app.use('/api', (_req, res) => {
    res.status(404).json({ code: 'NOT_FOUND', error: 'API route not found.' });
  });

  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const localDist = path.resolve(__dirname, 'dist');
    const cwdDist = path.resolve(process.cwd(), 'dist');
    const distDir = fs.existsSync(path.join(localDist, 'index.html')) ? localDist : cwdDist;
    const indexHtmlPath = path.join(distDir, 'index.html');

    if (!fs.existsSync(indexHtmlPath)) {
      console.warn(
        `Warning: Production build not found at ${indexHtmlPath}. Run "npm run build" before starting in production mode.`
      );
    }

    app.use(express.static(distDir, { index: false }));
    app.get('*', (_req, res) => {
      if (!fs.existsSync(indexHtmlPath)) {
        res.status(503).send('Application build is unavailable. Please run npm run build.');
        return;
      }
      res.sendFile(indexHtmlPath);
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Nirnaya server listening on http://0.0.0.0:${port} (${isProd ? 'production' : 'development'})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

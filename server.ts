import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { ensureSeeded } from './src/server/seed.ts';
import { authRouter } from './src/server/routes/auth.ts';
import { companyRouter } from './src/server/routes/company.ts';
import { vendorRouter } from './src/server/routes/vendor.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = process.env['NGINX_PORT']
    ? Number(process.env['DEFAULT_APP_PORT'] || 3000)
    : Number(process.env['PORT'] || process.env['DEFAULT_APP_PORT'] || 3000);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'VendorPulse' });
  });

  // Lazily seed demo records on first API interaction (no eager startup DB probe)
  app.use('/api', async (_req, _res, next) => {
    try {
      await ensureSeeded();
      next();
    } catch (error) {
      console.error('Database initialization error:', error);
      next(error);
    }
  });

  app.use('/api/auth', authRouter);
  app.use('/api/company', companyRouter);
  app.use('/api/vendor', vendorRouter);

  // Public contact form endpoint on landing page
  app.post('/api/contact', (req, res) => {
    const { name, email, organization, message } = req.body ?? {};
    if (!name || !email || !message) {
      res.status(400).json({ error: 'Name, email, and message are required.' });
      return;
    }
    res.status(201).json({
      received: true,
      message: `Thank you, ${String(name).trim()}. Our enterprise onboarding team will respond to ${String(email).trim()} within 1 business day.`,
    });
  });

  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VendorPulse server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server error:', err);
  process.exit(1);
});

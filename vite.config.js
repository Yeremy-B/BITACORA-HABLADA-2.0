import { defineConfig } from 'vite';
import { processNoteWithAI } from './server/aiService.js';
import { validateAIRequest } from './server/validate.js';

export default defineConfig({
  base: './',
  server: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true,
    hmr: process.env.DISABLE_HMR !== 'true'
  },
  preview: {
    host: '0.0.0.0',
    port: 3000,
    allowedHosts: true
  },
  plugins: [
    {
      name: 'ai-api-middleware',
      configureServer(server) {
        server.middlewares.use('/api/ai', async (req, res, next) => {
          if (req.method !== 'POST') return next();
          let body = '';
          req.on('data', chunk => { body += chunk; });
          req.on('end', async () => {
            try {
              let data = {};
              try {
                data = JSON.parse(body || '{}');
              } catch {
                res.statusCode = 400;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: 'Cuerpo JSON inválido.' }));
                return;
              }

              const validation = validateAIRequest(data);
              if (!validation.valid) {
                res.statusCode = validation.status;
                res.setHeader('Content-Type', 'application/json');
                res.end(JSON.stringify({ error: validation.error }));
                return;
              }

              const result = await processNoteWithAI(validation.action, validation.text, {
                targetLang: validation.targetLang
              });
              res.statusCode = 200;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify(result));
            } catch (err) {
              console.error('[Vite AI Middleware Error]:', err);
              res.statusCode = 500;
              res.setHeader('Content-Type', 'application/json');
              res.end(JSON.stringify({ error: 'No se pudo procesar la solicitud con IA.' }));
            }
          });
        });
      }
    }
  ],
  build: {
    outDir: 'dist',
    assetsDir: 'assets'
  }
});

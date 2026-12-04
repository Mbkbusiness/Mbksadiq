import express from 'express';
import http from 'http';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '4mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', app: 'MBKSADIQ BUSINESS PRO', backend: 'supabase' });
  });

  // Exposes only public client-side Supabase configuration (URL + Anon/Publishable Key).
  // Never exposes service_role or private server secrets.
  app.get('/api/config', (_req, res) => {
    const supabaseUrl =
      process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL || '';
    const supabaseAnonKey =
      process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY || '';
    res.json({
      supabaseUrl: supabaseUrl.trim(),
      supabaseAnonKey: supabaseAnonKey.trim(),
    });
  });

  // Server-side grounded AI Business Assistant using @google/genai (gemini-4-hydrogen)
  app.post('/api/ai/assistant', async (req, res) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        return res.status(503).json({
          error:
            'GEMINI_API_KEY is not configured in server Secrets. Check Settings -> Secrets.',
        });
      }

      const { question, language, context } = req.body as {
        question?: string;
        language?: 'ha' | 'en' | 'ar';
        context?: Record<string, unknown>;
      };

      if (!question || typeof question !== 'string' || !question.trim()) {
        return res.status(400).json({ error: 'Question is required.' });
      }

      const langLabel =
        language === 'ar'
          ? 'Arabic (العربية)'
          : language === 'en'
          ? 'English'
          : 'Hausa';

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `DATABASE SNAPSHOT (JSON):\n${JSON.stringify(context ?? {})}\n\nUSER QUESTION:\n${question.trim()}`,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
          systemInstruction: `You are the financial and operations analyst for MBKSADIQ BUSINESS PRO.
STRICT RULES:
1. Answer ONLY using facts and numbers present in the provided DATABASE SNAPSHOT JSON.
2. NEVER invent, estimate, or fabricate numbers, invoices, products, accounts, or balances not in the snapshot. If a requested figure is missing or zero in the snapshot, state that exact fact clearly.
3. Format Nigerian Naira currency values cleanly with ₦ and two decimal places when citing money.
4. Reply strictly in ${langLabel} with clear, concise business language (no code blocks or markdown noise).`,
        },
      });

      return res.json({
        answer: response.text || 'No response generated.',
      });
    } catch (err: any) {
      const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
      return res.status(status).json({
        error: err?.message || 'AI Assistant request failed.',
      });
    }
  });

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const isHmrDisabled = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        port: PORT,
        hmr: isHmrDisabled ? false : { server: httpServer },
        ws: isHmrDisabled ? false : undefined,
      },
      appType: 'spa',
      plugins: isHmrDisabled
        ? [
            {
              name: 'disable-hmr-client-ws',
              enforce: 'post',
              transform(code, id) {
                if (id.includes('vite/dist/client/client.mjs')) {
                  return code.replace(
                    /let wsTransport = createWebSocketModuleRunnerTransport\(\{[\s\S]*?\}\);\s*return \{[\s\S]*?wsTransport\.send\(data\);\s*\}\s*\};/,
                    'return { async connect() {}, async disconnect() {}, send() {} };'
                  );
                }
              },
            },
          ]
        : [],
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(__dirname, 'dist', 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`MBKSADIQ BUSINESS PRO server listening on http://localhost:${PORT}`);
  });
}

startServer();

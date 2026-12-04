import type { IncomingMessage, ServerResponse } from 'http';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

type RequestWithBody = IncomingMessage & { body?: unknown };

async function readJsonBody(req: RequestWithBody): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object') {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string' && req.body.trim()) {
    return JSON.parse(req.body) as Record<string, unknown>;
  }
  const chunks: Buffer[] = [];
  for await (const chunk of req) {
    chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
}

function sendJson(res: ServerResponse, status: number, payload: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(payload));
}

export default async function handler(req: RequestWithBody, res: ServerResponse) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Method not allowed' });
  }

  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return sendJson(res, 503, {
        error:
          'GEMINI_API_KEY is not configured in server Secrets. Check Settings -> Secrets.',
      });
    }

    const body = await readJsonBody(req);
    const { question, language, context } = body as {
      question?: string;
      language?: 'ha' | 'en' | 'ar';
      context?: Record<string, unknown>;
    };

    if (!question || typeof question !== 'string' || !question.trim()) {
      return sendJson(res, 400, { error: 'Question is required.' });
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

    return sendJson(res, 200, {
      answer: response.text || 'No response generated.',
    });
  } catch (err: any) {
    const status = err?.status && Number.isInteger(err.status) ? err.status : 500;
    return sendJson(res, status, {
      error: err?.message || 'AI Assistant request failed.',
    });
  }
}

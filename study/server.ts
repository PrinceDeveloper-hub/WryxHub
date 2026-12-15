import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface TutorMessageInput {
  role: 'user' | 'assistant';
  content: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok' });
  });

  // AI Tutor Multi-turn Chat Endpoint (Streaming SSE or JSON)
  app.post('/api/tutor/chat', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { messages, mode, attachedDocName, attachedDocContent, topic } = req.body as {
      messages?: TutorMessageInput[];
      mode?: 'concept' | 'exam' | 'solver';
      attachedDocName?: string;
      attachedDocContent?: string;
      topic?: string;
    };

    if (!messages || !Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Messages array is required.' });
      return;
    }

    const modeInstructions: Record<string, string> = {
      concept:
        'Mode: Concept Breakdown. Focus on clear intuition, real-world analogies, key formulas, and concise step-by-step explanations.',
      exam:
        'Mode: Exam Preparation. Highlight common exam traps, high-yield formulas, concise definitions, and test understanding with quick check questions.',
      solver:
        'Mode: Step-by-Step Solver. Break every problem into numbered logical steps: Given, Formula, Substitution, and Final Answer with units.',
    };

    const systemInstruction = [
      'You are Wryx AI Tutor inside WryxHub Study Zone, helping Elena Vance master university STEM and programming topics (Physics Electromagnetism, Calculus II, Data Structures, Organic Chemistry).',
      modeInstructions[mode || 'concept'] || modeInstructions.concept,
      topic ? `Current study topic context: ${topic}.` : '',
      attachedDocName
        ? `The student has attached study material named "${attachedDocName}". Reference it naturally when relevant.${attachedDocContent ? `\n\nAttached Material Excerpt:\n${attachedDocContent.slice(0, 6000)}` : ''}`
        : '',
      'Keep responses clear, structured, encouraging, and concise. Use plain Unicode math symbols (like ε, Φ_B, ∫, Σ, →) and clean inline code blocks for formulas so they render cleanly.',
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const contents = messages.map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache');
      res.setHeader('Connection', 'keep-alive');

      const stream = await ai.models.generateContentStream({
        model: 'gemini-4-hydrogen',
        contents,
        config: {
          systemInstruction,
        },
      });

      for await (const chunk of stream) {
        const text = chunk.text;
        if (text) {
          res.write(`data: ${JSON.stringify({ text })}\n\n`);
        }
      }

      res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      res.end();
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI Tutor response.';
      if (!res.headersSent) {
        res.status(500).json({ error: message });
      } else {
        res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
        res.end();
      }
    }
  });

  // Dynamic AI Quiz Generation Endpoint
  app.post('/api/quiz/generate', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { subject, difficulty, count } = req.body as {
      subject?: string;
      difficulty?: string;
      count?: number;
    };

    const safeCount = Math.min(Math.max(Number(count) || 5, 3), 15);
    const safeSubject = subject || 'Physics — Electromagnetism';
    const safeDifficulty = difficulty || 'Adaptive';

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate ${safeCount} high-quality multiple-choice quiz questions for "${safeSubject}" at "${safeDifficulty}" difficulty. Each question must have exactly 4 distinct options, a valid correctIndex (0-3), a helpful subtopic label (2-3 words), a concise AI hint, and a clear 1-2 sentence explanation.`,
        config: {
          systemInstruction:
            'You are an expert university STEM & CS assessment author. Produce mathematically accurate, unambiguous multiple-choice questions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                subtopic: { type: Type.STRING, description: 'Short subtopic name (e.g. Magnetic Flux, Faraday Law, Lenz Law).' },
                question: { type: Type.STRING, description: 'The question prompt.' },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Exactly 4 answer choices.',
                },
                correctIndex: { type: Type.INTEGER, description: 'Zero-based index (0 to 3) of the correct option.' },
                hint: { type: Type.STRING, description: 'A concise hint without revealing the final answer.' },
                explanation: { type: Type.STRING, description: 'Brief explanation of why the correct option is right.' },
              },
              required: ['subtopic', 'question', 'options', 'correctIndex', 'hint', 'explanation'],
            },
          },
        },
      });

      const raw = (response.text ?? '[]').trim();
      const parsed = JSON.parse(raw);
      res.json({ questions: parsed });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate quiz questions.';
      res.status(500).json({ error: message });
    }
  });

  // Personalized Learning Analytics Insight Endpoint
  app.post('/api/analytics/insight', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured. Please add GEMINI_API_KEY in Settings > Secrets.',
      });
      return;
    }

    const { subjectMastery, overallAccuracy, totalQuizzes, weakTopics } = req.body as {
      subjectMastery?: Array<{ subject: string; score: number }>;
      overallAccuracy?: number;
      totalQuizzes?: number;
      weakTopics?: string[];
    };

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Student Elena Vance stats: Overall Accuracy ${overallAccuracy ?? 88}% across ${totalQuizzes ?? 18} quizzes. Subject scores: ${JSON.stringify(subjectMastery ?? [])}. Weak topics: ${(weakTopics ?? ['Lenz Law', 'Eddy Currents']).join(', ')}. Write a concise 2-sentence actionable study recommendation tailored to these numbers.`,
        config: {
          systemInstruction:
            'You are WryxHub Study Zone Analytics Advisor. Be concrete, encouraging, and concise (max 45 words).',
        },
      });

      res.json({ insight: response.text?.trim() || '' });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to generate learning insight.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`WryxHub Study Zone running on http://0.0.0.0:${PORT}`);
  });
}

startServer();

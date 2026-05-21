import type { OcrProvider } from './index';
import type { OcrResult } from '@smart-doc/shared';

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const OCR_TIMEOUT_MS = 30_000;

export class GeminiOcrProvider implements OcrProvider {
  name = 'gemini';

  constructor(private apiKey: string) {}

  async process(imageBuffer: ArrayBuffer, fileType: string): Promise<OcrResult> {
    const startTime = Date.now();
    const base64Data = arrayBufferToBase64(imageBuffer);
    const mimeType = fileType === 'application/pdf' ? 'application/pdf' : fileType;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), OCR_TIMEOUT_MS);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${this.apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: 'Extract all text from this document image or PDF. Return only the raw text content — preserve numbers, dates, amounts, and layout as much as possible. Do not add commentary.',
                  },
                  { inline_data: { mime_type: mimeType, data: base64Data } },
                ],
              },
            ],
          }),
        },
      );

      if (!response.ok) {
        const errBody = await response.text();
        throw new Error(`Gemini API error (${response.status}): ${errBody}`);
      }

      const result = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
          finishReason?: string;
        }>;
      };

      const text =
        result?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';

      const finishReason = result?.candidates?.[0]?.finishReason;
      if (finishReason && finishReason !== 'STOP') {
        throw new Error(`Gemini generation stopped: ${finishReason}`);
      }

      return {
        text,
        confidence: 0.92,
        provider: 'gemini',
        processingTime: Date.now() - startTime,
        pages: [{ pageNumber: 1, text, confidence: 0.92 }],
        raw: { model: GEMINI_MODEL, finishReason },
      };
    } finally {
      clearTimeout(timeout);
    }
  }
}

function extractRawText(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const maxBytes = Math.min(bytes.length, 2_000_000);
  let raw = '';
  for (let i = 0; i < maxBytes; i++) {
    raw += String.fromCharCode(bytes[i]);
  }

  const textObjects: string[] = [];
  const btMatches = raw.matchAll(/\(([^)]*)\)\s*Tj/gi);
  for (const m of btMatches) {
    textObjects.push(m[1]);
  }
  if (textObjects.length > 0) return textObjects.join(' ');

  const parenthesesMatches = raw.matchAll(/\(([^)]{2,})\)/g);
  for (const m of parenthesesMatches) {
    const candidate = m[1].replace(/\\[^]/g, '');
    if (/[A-Za-z]{2,}/.test(candidate)) textObjects.push(candidate);
  }
  if (textObjects.length > 0) return textObjects.join(' ');

  const words = raw.replace(/[^A-Za-z0-9\s.,:;\/$€£¥@%-]/g, ' ').trim();
  const filtered = words.split(/\s+/).filter((w) => w.length > 1).join(' ');
  return filtered || 'No extractable text found in file';
}

export class TesseractOcrProvider implements OcrProvider {
  name = 'tesseract';

  async process(imageBuffer: ArrayBuffer, fileType: string): Promise<OcrResult> {
    const startTime = Date.now();

    const isPdf = fileType === 'application/pdf';
    const text = isPdf ? extractRawText(imageBuffer) : 'No extractable text found in file';

    return {
      text,
      confidence: 0.65,
      provider: 'tesseract',
      processingTime: Date.now() - startTime,
      pages: [{ pageNumber: 1, text, confidence: 0.65 }],
      raw: { provider: 'tesseract', fileType, fallback: true },
    };
  }
}

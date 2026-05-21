import type { OcrResult, ExtractionResult } from '@smart-doc/shared';
import { ExtractionService } from '@smart-doc/ai';
import type { AppBindings } from '../../types';

const EXTRACTION_TIMEOUT_MS = 25_000;

export async function extractionHandler(
  ocrResult: OcrResult,
  env: AppBindings['Bindings'],
): Promise<ExtractionResult> {
  const service = new ExtractionService({
    geminiApiKey: env.GEMINI_EXTRACTION_API_KEY || undefined,
  });

  console.log('START_EXTRACTION', JSON.stringify({
    textLength: ocrResult.text.length,
    ocrProvider: ocrResult.provider,
    geminiConfigured: !!env.GEMINI_EXTRACTION_API_KEY,
  }));

  const extractionPromise = service.extract(ocrResult);

  const timeoutPromise = new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error('EXTRACTION_TIMEOUT')), EXTRACTION_TIMEOUT_MS);
  });

  const result = await Promise.race([extractionPromise, timeoutPromise]);

  console.log('EXTRACTION_COMPLETE', JSON.stringify({
    provider: result.provider,
    processingTime: result.processingTime,
    confidence: result.confidenceScores.overall,
  }));

  return result;
}

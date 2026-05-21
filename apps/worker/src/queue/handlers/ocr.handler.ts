import type { PreprocessResult } from './preprocess.handler';
import type { AppBindings } from '../../types';
import type { OcrResult } from '@smart-doc/shared';
import {
  OcrService,
  GeminiOcrProvider,
  TesseractOcrProvider,
} from '@smart-doc/ai';
import type { OcrProvider } from '@smart-doc/ai';

export async function ocrHandler(
  preprocessed: PreprocessResult,
  env: AppBindings['Bindings'],
): Promise<OcrResult> {
  const { processedKey, fileType } = preprocessed;
  const startTime = Date.now();

  const mode = (env.OCR_PROVIDER || 'auto').toLowerCase();
  console.log(`OCR_PROVIDER: ${env.OCR_PROVIDER || 'auto'}`);
  console.log({ event: 'ocr_provider_init', provider: 'gemini', apiKeyConfigured: !!env.GEMINI_OCR_API_KEY });

  const providers: OcrProvider[] = [];
  const fallbackOrder: string[] = [];

  if (mode === 'auto' || mode === 'gemini') {
    if (env.GEMINI_OCR_API_KEY) {
      providers.push(new GeminiOcrProvider(env.GEMINI_OCR_API_KEY));
      fallbackOrder.push('gemini');
      console.log('Attempting Gemini OCR...');
    } else if (mode === 'gemini') {
      throw new Error('GEMINI_OCR_API_KEY not configured but OCR_PROVIDER=gemini');
    } else {
      console.log('Gemini not configured, will use Tesseract');
    }
  }

  if (mode === 'auto' || mode === 'tesseract') {
    providers.push(new TesseractOcrProvider());
    fallbackOrder.push('tesseract');
    if (mode === 'tesseract') {
      console.log('Using OCR provider: tesseract');
    }
  }

  if (providers.length === 0) {
    throw new Error('No OCR providers available');
  }

  const ocrService = new OcrService({ providers, fallbackOrder });

  console.log('Getting file from R2:', processedKey);
  const object = await env.DOCUMENTS.get(processedKey);

  if (!object) {
    throw new Error('Processed file not found for OCR');
  }

  const imageBuffer = await object.arrayBuffer();

  let result: OcrResult;
  try {
    const primaryProvider = fallbackOrder[0];
    console.log(`Attempting ${primaryProvider} OCR...`);
    result = await ocrService.processWithProvider(primaryProvider, imageBuffer, fileType);
    console.log(`${primaryProvider} OCR success`);
  } catch (err) {
    const primary = fallbackOrder[0];
    const errorMessage = err instanceof Error ? err.message : String(err);
    console.error(`${primary} OCR failed:`, errorMessage);

    if (fallbackOrder.length > 1) {
      const fallback = fallbackOrder[1];
      console.log(`Falling back to ${fallback} OCR...`);
      result = await ocrService.processWithProvider(fallback, imageBuffer, fileType);
      console.log(`${fallback} OCR success`);
    } else {
      throw err;
    }
  }

  console.log('OCR result provider:', result.provider, 'confidence:', result.confidence, 'text length:', result.text.length);

  return {
    ...result,
    processingTime: Date.now() - startTime,
  };
}

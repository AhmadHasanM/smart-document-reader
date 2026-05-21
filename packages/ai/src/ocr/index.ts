import type { OcrResult } from '@smart-doc/shared';

export interface OcrProvider {
  name: string;
  process(imageBuffer: ArrayBuffer, fileType: string): Promise<OcrResult>;
}

export interface OcrServiceConfig {
  providers: OcrProvider[];
  fallbackOrder: string[];
}

export { GeminiOcrProvider, TesseractOcrProvider } from './providers';

export class OcrService {
  private providers: Map<string, OcrProvider>;
  private fallbackOrder: string[];

  constructor(config: OcrServiceConfig) {
    this.providers = new Map(config.providers.map((p) => [p.name, p]));
    this.fallbackOrder = config.fallbackOrder;
  }

  async processWithProvider(
    providerName: string,
    imageBuffer: ArrayBuffer,
    fileType: string,
  ): Promise<OcrResult> {
    const provider = this.providers.get(providerName);
    if (!provider) {
      throw new Error(`OCR provider "${providerName}" not found`);
    }
    return provider.process(imageBuffer, fileType);
  }

  async processWithFallback(
    imageBuffer: ArrayBuffer,
    fileType: string,
  ): Promise<OcrResult> {
    const errors: Array<{ provider: string; error: string }> = [];

    for (const name of this.fallbackOrder) {
      try {
        return await this.processWithProvider(name, imageBuffer, fileType);
      } catch (err) {
        errors.push({
          provider: name,
          error: err instanceof Error ? err.message : 'Unknown error',
        });
      }
    }

    throw new Error(
      `All OCR providers failed: ${errors.map((e) => `${e.provider}: ${e.error}`).join(', ')}`,
    );
  }

  registerProvider(provider: OcrProvider): void {
    this.providers.set(provider.name, provider);
  }
}

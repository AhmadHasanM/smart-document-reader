import type { ConfidenceScores, ExtractionResult, StructuredInvoice } from '@smart-doc/shared';
import { CONFIDENCE_THRESHOLDS } from '@smart-doc/shared';

export interface ConfidenceScoringConfig {
  weights: {
    textExtraction: number;
    fieldExtraction: number;
    lineItems: number;
    totals: number;
  };
  consistencyBonus: number;
  penaltyForMissingFields: number;
}

const DEFAULT_CONFIG: ConfidenceScoringConfig = {
  weights: {
    textExtraction: 0.2,
    fieldExtraction: 0.35,
    lineItems: 0.25,
    totals: 0.2,
  },
  consistencyBonus: 0.05,
  penaltyForMissingFields: 0.1,
};

export class ConfidenceScoringService {
  private config: ConfidenceScoringConfig;

  constructor(config: Partial<ConfidenceScoringConfig> = {}) {
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  score(extraction: ExtractionResult): ExtractionResult {
    const { structuredData, confidenceScores } = extraction;

    const fieldScores = this.scoreFields(structuredData);
    const lineItemScore = this.scoreLineItems(structuredData);
    const totalsScore = this.scoreTotals(structuredData);

    const overall = this.calculateWeightedScore(
      confidenceScores.textExtraction,
      fieldScores,
      lineItemScore,
      totalsScore,
    );

    const adjustedScores: ConfidenceScores = {
      overall: Math.round(overall * 100) / 100,
      textExtraction: confidenceScores.textExtraction,
      fieldExtraction: fieldScores,
      lineItems: lineItemScore,
      totals: totalsScore,
    };

    return {
      ...extraction,
      confidenceScores: adjustedScores,
    };
  }

  private scoreFields(data: StructuredInvoice): Record<string, number> {
    const scores: Record<string, number> = {};

    const criticalFields: Array<keyof StructuredInvoice> = [
      'vendorName', 'invoiceNumber', 'invoiceDate', 'total',
    ];
    const importantFields: Array<keyof StructuredInvoice> = [
      'vendorAddress', 'vendorTaxId', 'dueDate', 'currency', 'subtotal',
    ];

    for (const field of criticalFields) {
      scores[field] = data[field] !== null ? 0.95 : 0;
    }

    for (const field of importantFields) {
      scores[field] = data[field] !== null ? 0.85 : 0;
    }

    scores.lineItemsCount = data.lineItems.length > 0 ? 0.9 : 0;

    return scores;
  }

  private scoreLineItems(data: StructuredInvoice): number {
    const items = data.lineItems;
    if (items.length === 0) return 0;

    const itemsWithPrices = items.filter((i) => i.totalPrice !== null).length;
    const itemsWithDescriptions = items.filter((i) => i.description.length > 0).length;

    const priceRatio = itemsWithPrices / items.length;
    const descriptionRatio = itemsWithDescriptions / items.length;

    const qualityScore = priceRatio * 0.6 + descriptionRatio * 0.4;

    const count = items.length;
    let countBonus = 0;
    if (count >= 15) countBonus = 0.12;
    else if (count >= 10) countBonus = 0.10;
    else if (count >= 6) countBonus = 0.08;
    else if (count >= 3) countBonus = 0.05;
    else if (count >= 1) countBonus = 0.02;

    let score = qualityScore * 0.85 + countBonus;

    if (items.length > 1) {
      score += this.config.consistencyBonus;
    }

    return Math.min(score, 1);
  }

  private scoreTotals(data: StructuredInvoice): number {
    const { subtotal, taxTotal, total } = data;
    if (total === null) return 0;

    let score = 0.9;

    if (subtotal === null) score -= this.config.penaltyForMissingFields / 2;
    if (taxTotal === null) score -= this.config.penaltyForMissingFields / 4;

    return Math.max(score, 0);
  }

  private calculateWeightedScore(
    textScore: number,
    fieldScores: Record<string, number>,
    lineItemScore: number,
    totalsScore: number,
  ): number {
    const avgFields = Object.values(fieldScores).reduce((a, b) => a + b, 0) / Object.values(fieldScores).length || 0;

    return (
      textScore * this.config.weights.textExtraction +
      avgFields * this.config.weights.fieldExtraction +
      lineItemScore * this.config.weights.lineItems +
      totalsScore * this.config.weights.totals
    );
  }

  getConfidenceLevel(confidence: number): 'high' | 'medium' | 'low' {
    if (confidence >= CONFIDENCE_THRESHOLDS.HIGH) return 'high';
    if (confidence >= CONFIDENCE_THRESHOLDS.MEDIUM) return 'medium';
    return 'low';
  }

  needsReview(confidence: number): boolean {
    return confidence < CONFIDENCE_THRESHOLDS.MEDIUM;
  }
}

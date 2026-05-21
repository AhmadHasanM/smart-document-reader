import { CONFIDENCE_THRESHOLDS } from '@smart-doc/shared';
import type { ExtractionResult, ConfidenceScores } from '@smart-doc/shared';
import type { AppBindings } from '../../types';

const INVOICE_ONLY_FIELDS = new Set(['dueDate', 'shippingTotal', 'terms']);
const RECEIPT_OPTIONAL_FIELDS = new Set(['customerName', 'customerAddress', 'vendorTaxId', 'dueDate', 'shippingTotal']);
const RECEIPT_FINANCIAL_FIELDS = new Set(['subtotal', 'taxTotal']);

export async function confidenceHandler(
  extraction: ExtractionResult,
  _env: AppBindings['Bindings'],
): Promise<ExtractionResult> {
  const scores = extraction.confidenceScores;
  const data = extraction.structuredData as unknown as Record<string, unknown>;
  const docType = String(data.documentType || '').toLowerCase();
  const isReceipt = docType === 'receipt' || docType === 'payment';

  const adjustedScores: ConfidenceScores = {
    overall: calculateOverallConfidence(scores, data, isReceipt),
    textExtraction: scores.textExtraction,
    fieldExtraction: scores.fieldExtraction,
    lineItems: calculateLineItemConfidence(scores, data),
    totals: calculateTotalsConfidence(scores, data, isReceipt),
  };

  return {
    ...extraction,
    confidenceScores: adjustedScores,
  };
}

function calculateOverallConfidence(
  scores: ConfidenceScores,
  data: Record<string, unknown>,
  isReceipt: boolean,
): number {
  const weights = {
    textExtraction: 0.2,
    fieldExtraction: 0.35,
    lineItems: 0.25,
    totals: 0.2,
  };

  const weighted =
    scores.textExtraction * weights.textExtraction +
    averageFieldConfidence(scores.fieldExtraction, isReceipt) * weights.fieldExtraction +
    scores.lineItems * weights.lineItems +
    scores.totals * weights.totals;

  return Math.round(weighted * 100) / 100;
}

function averageFieldConfidence(fields: Record<string, number>, isReceipt: boolean): number {
  const values = Object.values(fields);
  if (values.length === 0) return 0;

  if (isReceipt) {
    const filtered = fields;
    const relevantValues = Object.entries(filtered)
      .filter(([key]) => !RECEIPT_OPTIONAL_FIELDS.has(key) || filtered[key] > 0)
      .map(([, v]) => v);
    if (relevantValues.length === 0) return 0.5;
    return relevantValues.reduce((a, b) => a + b, 0) / relevantValues.length;
  }

  return values.reduce((a, b) => a + b, 0) / values.length;
}

function calculateLineItemConfidence(
  scores: ConfidenceScores,
  data: Record<string, unknown>,
): number {
  const lineItems = data.lineItems as Array<Record<string, unknown>> | undefined;
  if (!lineItems || lineItems.length === 0) {
    const total = data.total as number | null;
    if (total !== null) return 0.4;
    return 0;
  }

  const itemsWithPrices = lineItems.filter((i) => i.totalPrice != null).length;
  const itemsWithDesc = lineItems.filter((i) => String(i.description || '').length > 0).length;
  const priceRatio = itemsWithPrices / lineItems.length;
  const descRatio = itemsWithDesc / lineItems.length;

  let score = (priceRatio * 0.6 + descRatio * 0.4) * 0.85;
  const consistencyBonus = Math.min(lineItems.length * 0.02, 0.1);
  score = Math.min(score + consistencyBonus, 1);

  return Math.max(score, scores.lineItems);
}

function calculateTotalsConfidence(
  scores: ConfidenceScores,
  data: Record<string, unknown>,
  isReceipt: boolean,
): number {
  const total = data.total as number | null;
  const subtotal = data.subtotal as number | null;
  const taxTotal = data.taxTotal as number | null;

  if (total === null) return 0;

  let score = Math.max(scores.totals, 0.7);

  if (isReceipt) {
    if (subtotal === null) score -= 0.03;
    if (taxTotal === null) score -= 0.02;
  } else {
    if (subtotal === null) score -= 0.05;
    if (taxTotal === null) score -= 0.03;
  }

  return Math.max(score, 0.3);
}

export function determineConfidenceLevel(confidence: number): 'high' | 'medium' | 'low' {
  if (confidence >= CONFIDENCE_THRESHOLDS.HIGH) return 'high';
  if (confidence >= CONFIDENCE_THRESHOLDS.MEDIUM) return 'medium';
  return 'low';
}

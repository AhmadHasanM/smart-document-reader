import type { OcrResult, ExtractionResult, StructuredInvoice } from '@smart-doc/shared';

export interface ExtractionConfig {
  geminiApiKey?: string;
}

const GEMINI_MODEL = 'gemini-2.5-flash';
const EXTRACTION_TIMEOUT_MS = 45_000;

const SYSTEM_PROMPT = `Extract structured JSON from OCR receipt/invoice text.

RETURN ONLY JSON — no markdown, no comments, no explanation.
Missing fields → null. Remove currency symbols. Numeric values only.
Confidence 0-1.

CRITICAL: The "documents" array must contain ONE OBJECT PER RECEIPT. If the OCR text contains 2 receipts, documents array must have 2 items. If 3 receipts, 3 items. Each item has the same structure as the root object but contains only the data from that specific receipt. Do NOT merge all receipts into one documents entry.

Root object fields: vendorName, invoiceNumber, invoiceDate, total, subtotal, tax, paymentMethod, currency, lineItems[{description, quantity, unitPrice, totalPrice}].

documents: [
  { "vendorName": "...", "invoiceNumber": "...", "invoiceDate": "...", "total": ..., "subtotal": ..., "tax": ..., "paymentMethod": "...", "currency": "...", "lineItems": [{ "description": "...", "quantity": ..., "unitPrice": ..., "totalPrice": ... }] },
  { "vendorName": "...", "invoiceNumber": "...", "invoiceDate": "...", "total": ..., "subtotal": ..., "tax": ..., "paymentMethod": "...", "currency": "...", "lineItems": [{ "description": "...", "quantity": ..., "unitPrice": ..., "totalPrice": ... }] }
]

The root-level fields should reflect the FIRST/SINGLE receipt. The documents array holds ALL receipts.

Extract ALL items exhaustively from ALL pages and ALL receipts.
Indonesian: handle "Rp" → number, "Qty"/"Jml" → quantity, "Nama Barang" → name.
Skip repeated subtotals/totals, barcodes, promo text, membership IDs.
Default missing qty to 1.

OCR TEXT:
`;

export class ExtractionService {
  private config: ExtractionConfig;

  constructor(config: ExtractionConfig = {}) {
    this.config = config;
    console.log({
      event: 'gemini_extraction_model',
      model: GEMINI_MODEL,
      apiKeyConfigured: !!this.config.geminiApiKey,
    });
  }

  async extract(ocrResult: OcrResult): Promise<ExtractionResult> {
    const startTime = Date.now();

    let structuredData: StructuredInvoice;
    let provider: string;

    if (this.config.geminiApiKey) {
      const result = await this.callGeminiExtraction(ocrResult.text);
      if (result) {
        structuredData = result;
        provider = 'gemini';
      } else {
        console.warn({ event: 'gemini_extraction_fallback', fallback: 'regex' });
        structuredData = this.extractRegex(ocrResult.text);
        provider = 'regex-fallback';
      }
    } else {
      structuredData = this.extractRegex(ocrResult.text);
      provider = 'regex-fallback';
    }

    const docs = structuredData.documents || [structuredData];
    const perDocConfidence = docs.map((doc) => {
      const itemCount = doc.lineItems.length;

      let lineItemScore = 0;
      if (itemCount > 0) {
        lineItemScore = Math.min(0.5 + itemCount * 0.04, 0.95);
      }

      const hasVendor = doc.vendorName !== null ? 1 : 0;
      const hasTotal = doc.total !== null ? 1 : 0;
      const completenessBonus = (hasVendor + hasTotal) * 0.05;

      const rawOverall = (
        ocrResult.confidence * 0.2 +
        lineItemScore * 0.4 +
        (doc.total !== null ? 0.9 : 0) * 0.25 +
        completenessBonus
      );

      return {
        overall: Math.min(rawOverall, 0.98),
        textExtraction: ocrResult.confidence,
        fieldExtraction: this.calculateFieldConfidence(doc as unknown as Record<string, unknown>),
        lineItems: lineItemScore,
        totals: doc.total !== null ? 0.9 : 0,
        completenessBonus,
      };
    });

    const confidenceScores = {
      overall: Math.max(
        Math.min(...perDocConfidence.map((c) => c.overall)),
        0.3,
      ),
      textExtraction: ocrResult.confidence,
      fieldExtraction: perDocConfidence.length > 0
        ? perDocConfidence[0].fieldExtraction
        : this.calculateFieldConfidence(structuredData as unknown as Record<string, unknown>),
      lineItems: Math.max(Math.min(...perDocConfidence.map((c) => c.lineItems)), 0),
      totals: Math.max(Math.min(...perDocConfidence.map((c) => c.totals)), 0),
    };

    return {
      rawOcrText: ocrResult.text,
      structuredData: {
        ...structuredData,
        perDocumentConfidence: perDocConfidence,
      },
      confidenceScores,
      provider,
      processingTime: Date.now() - startTime,
    };
  }

  private async callGeminiExtraction(ocrText: string): Promise<StructuredInvoice | null> {
    const apiKey = this.config.geminiApiKey;
    if (!apiKey) return null;

    if (ocrText.length > 8000) {
      console.warn({ event: 'gemini_extraction_truncated', originalLength: ocrText.length });
      ocrText = ocrText.slice(0, 8000) + '\n\n... [truncated for length]';
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), EXTRACTION_TIMEOUT_MS);

    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${apiKey}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  {
                    text: `${SYSTEM_PROMPT}\n\n${ocrText}`,
                  },
                ],
              },
            ],
          }),
        },
      );

      clearTimeout(timeout);

      if (response.status === 429 || response.status === 503) {
        console.warn({
          event: 'gemini_extraction_quota',
          status: response.status,
        });
        return null;
      }

      if (!response.ok) {
        const errBody = await response.text();
        const isQuota = errBody.includes('RESOURCE_EXHAUSTED') || errBody.includes('RATE_LIMIT');
        if (isQuota) {
          console.warn({ event: 'gemini_extraction_quota', status: response.status });
          return null;
        }
        console.warn({ event: 'gemini_extraction_failed', status: response.status, reason: errBody.slice(0, 200) });
        return null;
      }

      const result = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
          finishReason?: string;
        }>;
      };

      const finishReason = result?.candidates?.[0]?.finishReason;
      if (finishReason && finishReason !== 'STOP') {
        console.warn({ event: 'gemini_extraction_failed', reason: `finish_reason: ${finishReason}` });
        return null;
      }

      const text =
        result?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('\n') || '';

      if (!text) {
        console.warn({ event: 'gemini_extraction_failed', reason: 'empty_response' });
        return null;
      }

      const parsed = this.parseJsonResponse(text);
      if (parsed) {
        console.log({ event: 'gemini_extraction_success', confidence: parsed.raw.confidence ?? 0.8 });
        return parsed.structured;
      }

      console.warn({ event: 'gemini_extraction_failed', reason: 'parse_failed' });
      return null;
    } catch (err) {
      clearTimeout(timeout);
      if (err instanceof DOMException && err.name === 'AbortError') {
        console.warn({ event: 'gemini_extraction_failed', reason: 'timeout' });
        return null;
      }
      console.warn({
        event: 'gemini_extraction_failed',
        reason: err instanceof Error ? err.message.slice(0, 200) : String(err),
      });
      return null;
    }
  }

  private parseJsonResponse(content: string): { structured: StructuredInvoice; raw: Record<string, unknown> } | null {
    try {
      const cleaned = content
        .replace(/```json\s*/gi, '')
        .replace(/```\s*$/g, '')
        .replace(/```/g, '')
        .trim();

      const start = cleaned.indexOf('{');
      const end = cleaned.lastIndexOf('}');
      if (start === -1 || end === -1) return null;

      const json = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;

      const rawDocs = json.documents;
      const docs = Array.isArray(rawDocs) && rawDocs.length > 0
        ? rawDocs.map((d: Record<string, unknown>) => this.parseSingleDocument(d))
        : null;

      if (docs && docs.length > 0) {
        return {
          structured: {
            ...docs[0],
            documents: docs,
          },
          raw: json,
        };
      }

      const single = this.parseSingleDocument(json);
      return {
        structured: {
          ...single,
          documents: [single],
        },
        raw: json,
      };
    } catch {
      return null;
    }
  }

  private parseSingleDocument(json: Record<string, unknown>): StructuredInvoice {
    return {
      documentType: this.asString(json.documentType) || this.detectDocType(json),
      vendorName: this.asString(json.vendorName) || this.asString(json.merchant),
      vendorAddress: this.asString(json.vendorAddress),
      vendorTaxId: this.asString(json.vendorTaxId),
      customerName: this.asString(json.customerName),
      customerAddress: this.asString(json.customerAddress),
      invoiceNumber: this.asString(json.invoiceNumber) || this.asString(json.invoice_number),
      invoiceDate: this.asString(json.invoiceDate) || this.asString(json.date),
      dueDate: this.asString(json.dueDate),
      currency: this.asString(json.currency),
      subtotal: this.asNumber(json.subtotal),
      taxTotal: this.asNumber(json.taxTotal) ?? this.asNumber(json.tax),
      discountTotal: this.asNumber(json.discountTotal),
      shippingTotal: this.asNumber(json.shippingTotal),
      total: this.asNumber(json.total),
      paymentMethod: this.asString(json.paymentMethod) || this.asString(json.payment_method),
      lineItems: this.parseLineItems(json.lineItems || json.items),
      notes: this.asString(json.notes),
      terms: this.asString(json.terms),
    };
  }

  private detectDocType(json: Record<string, unknown>): string | null {
    const t = String((json as Record<string, unknown>).merchant || '').toLowerCase();
    if (/(?:restaurant|cafe|coffee|bar|hotel|bistro)/.test(t)) return 'receipt';
    if (/(?:store|market|mart|shop|minimarket|supermarket|grocery)/.test(t)) return 'receipt';
    const inv = String(json.invoice_number || json.invoiceNumber || '').toLowerCase();
    if (/^#?\d/.test(inv) && inv.length > 3) return 'invoice';
    return null;
  }

  private parseLineItems(
    items: unknown,
  ): StructuredInvoice['lineItems'] {
    if (!Array.isArray(items)) return [];
    return items.map((item: Record<string, unknown>) => ({
      description: this.asString(item.description) || this.asString(item.name) || '',
      quantity: this.asNumber(item.quantity) ?? this.asNumber(item.qty),
      unitPrice: this.asNumber(item.unitPrice) ?? this.asNumber(item.price),
      totalPrice: this.asNumber(item.totalPrice) ?? this.asNumber(item.total),
      taxRate: this.asNumber(item.taxRate),
      taxAmount: this.asNumber(item.taxAmount),
    }));
  }

  private asString(val: unknown): string | null {
    if (val === null || val === undefined) return null;
    const s = String(val).trim();
    return s || null;
  }

  private asNumber(val: unknown): number | null {
    if (val === null || val === undefined) return null;
    const n = Number(val);
    return Number.isFinite(n) ? n : null;
  }

  private extractRegex(ocrText: string): StructuredInvoice {
    const lines = ocrText.split('\n').filter((l) => l.trim());

    const total = this.extractNumber(lines, [
      'Total:', 'Total Due:', 'Amount Due:', 'Grand Total:',
      'TOTAL', 'AMOUNT DUE', 'AMOUNT:', 'BALANCE DUE',
      'TOTAL:', 'TOTAL DUE:', 'TOTAL RM', 'TOTAL MYR',
    ]);

    const doc: StructuredInvoice = {
      documentType: this.detectDocumentType(lines),
      vendorName: this.extractField(lines, [
        'Vendor:', 'Vendor ', 'Store:', 'Store ', 'From:',
        'MERCHANT', 'MERCHANT:', 'RESTAURANT', 'CAFE',
        'Thank you for choosing', 'Welcome to',
      ]),
      vendorAddress: this.extractField(lines, ['Address:', 'Street', 'No.', 'Lot']),
      vendorTaxId: this.extractField(lines, ['Tax ID:', 'Tax ID ', 'GST:', 'ABN:', 'VAT:', 'VAT #:', 'SSM:', 'ROC:']),
      customerName: this.extractField(lines, ['Customer:', 'Customer ', 'Customer Name:', 'Name:', 'Cust:']),
      customerAddress: this.extractField(lines, ['Customer Address:', 'Ship To:', 'Bill To:', 'Delivery:']),
      invoiceNumber: this.extractField(lines, [
        'Invoice #:', 'Invoice No:', 'Receipt #:', 'Receipt No:',
        'Order #:', 'Order No:', 'Transaction #:', 'Ticket #:',
        'Bill No:', 'Bill #:', 'Ref No:', 'Receipt No',
        'ORDER #', 'ORDER NO', 'TICKET #',
      ]),
      invoiceDate: this.extractField(lines, [
        'Date:', 'Invoice Date:', 'Receipt Date:', 'Transaction Date:',
        'Date', 'DATE:',
      ]),
      dueDate: this.extractField(lines, ['Due:', 'Due Date:', 'Payment Due:', 'Due:']),
      currency: this.extractField(lines, ['Currency:', 'Currency:']) || null,
      subtotal: this.extractNumber(lines, ['Subtotal:', 'Sub Total:', 'Sub-total:', 'SUBTOTAL:', 'SUBTOTAL']),
      taxTotal: this.extractNumber(lines, ['Tax:', 'Tax Total:', 'GST:', 'Sales Tax:', 'VAT:', 'TAX:', 'HST:', 'SST:', 'SERVICE TAX:']),
      discountTotal: this.extractNumber(lines, ['Discount:', 'Discount Total:', 'SAVINGS:', 'DISCOUNT:', 'SAVE:', 'DISCOUNT']),
      shippingTotal: this.extractNumber(lines, ['Shipping:', 'Shipping Total:', 'Handling:', 'DELIVERY:', 'Delivery Fee:', 'SERVICE CHARGE:']),
      total,
      paymentMethod: this.extractField(lines, [
        'Payment:', 'Payment Method:', 'Paid with:', 'Card:', 'CARD:',
        'VISA', 'MASTERCARD', 'AMEX', 'CASH', 'DEBIT',
        'PAYMENT METHOD', 'TENDER', 'TENDERED',
      ]),
      lineItems: this.extractLineItems(lines),
      notes: this.extractField(lines, ['Notes:', 'Note:', 'REMARKS:', 'Message:'])
        || this.extractField(lines, ['THANK YOU', 'THANKS', 'HAVE A GREAT DAY', 'COME AGAIN', 'SEE YOU AGAIN']),
      terms: this.extractField(lines, ['Terms:', 'Payment Terms:', 'TERMS:']),
    };

    return { ...doc, documents: [doc] };
  }

  private detectDocumentType(lines: string[]): string | null {
    const text = lines.join(' ').toUpperCase();
    if (/INVOICE\b|TAX INVOICE\b/i.test(text) && !/RECEIPT/i.test(text)) return 'invoice';
    if (/RECEIPT|RECIBO|TILL|SALE/i.test(text)) return 'receipt';
    if (/BILL|STATEMENT/i.test(text)) return 'bill';
    if (/CASHIER|KASIR|NOTE|NOTA/i.test(text)) return 'receipt';
    if (/PAYMENT|PAID/i.test(text) && /THANK/i.test(text)) return 'receipt';
    if (/RESTAURANT|CAFE|COFFEE|BAR|DINNER|LUNCH|BREAKFAST|EATERY|BISTRO/i.test(text)) return 'receipt';
    if (/STORE|MARKET|SUPERMARKET|GROCERY|MINIMARKET|MART|SHOP/i.test(text)) return 'receipt';
    if (/PARKING|TICKET|TOLL/i.test(text)) return 'payment';
    return null;
  }

  private extractField(lines: string[], prefixes: string[]): string | null {
    for (const line of lines) {
      for (const prefix of prefixes) {
        const idx = line.indexOf(prefix);
        if (idx !== -1) {
          const value = line.slice(idx + prefix.length).trim();
          if (value) return value;
        }
      }
    }
    return null;
  }

  private extractNumber(lines: string[], prefixes: string[]): number | null {
    const field = this.extractField(lines, prefixes);
    if (!field) return null;
    const cleaned = field.replace(/[$€£¥,\s]/g, '');
    const num = parseFloat(cleaned);
    return isNaN(num) ? null : num;
  }

  private extractLineItems(
    lines: string[],
  ): StructuredInvoice['lineItems'] {
    const items: StructuredInvoice['lineItems'] = [];
    let inItems = false;

    for (const line of lines) {
      if (/items?:|line items?:|products?:|services?:|description|QTY|Qty|Quantity/i.test(line)) {
        inItems = true;
        continue;
      }
      if (inItems && /subtotal:|total:|tax:|notes:|terms:|SUBTOTAL|TOTAL|TAX|CASH|CHANGE|VISA|MASTERCARD/i.test(line)) break;
      if (inItems && line.trim()) {
        const priceMatch = line.match(/[$€£¥]?\s*(\d+[.,]\d{2})\s*$/);
        if (priceMatch) {
          items.push({
            description: line.replace(priceMatch[0], '').trim(),
            quantity: null,
            unitPrice: null,
            totalPrice: parseFloat(priceMatch[1].replace(',', '')),
            taxRate: null,
            taxAmount: null,
          });
        }
      }
    }

    if (items.length === 0) {
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed || /subtotal|total|tax|date|INVOICE|RECEIPT|STORE|MERCHANT|ADDRESS|PHONE|CASH|CHANGE|VISA/i.test(trimmed)) continue;
        const priceMatch = trimmed.match(/[$€£¥]?\s*(\d+[.,]\d{2})\s*$/);
        if (priceMatch && trimmed.length > 6) {
          items.push({
            description: trimmed.replace(priceMatch[0], '').trim(),
            quantity: null,
            unitPrice: null,
            totalPrice: parseFloat(priceMatch[1].replace(',', '')),
            taxRate: null,
            taxAmount: null,
          });
        }
      }
    }

    return items;
  }

  private calculateFieldConfidence(data: Record<string, unknown>): Record<string, number> {
    const skipFields = new Set(['documentType', 'paymentMethod', 'notes', 'terms']);
    const fields: Record<string, number> = {};

    const docType = String(data.documentType || '').toLowerCase();

    const invoiceOnlyFields = new Set(['dueDate', 'shippingTotal', 'terms']);
    const receiptOptionalFields = new Set(['customerName', 'customerAddress', 'vendorTaxId', 'dueDate', 'shippingTotal']);

    for (const [key, value] of Object.entries(data)) {
      if (skipFields.has(key)) continue;
      if (key === 'lineItems') {
        if (Array.isArray(value)) {
          value.forEach((item: Record<string, unknown>, i: number) => {
            const prefix = `lineItems.${i}.`;
            fields[`${prefix}description`] = item.description ? 0.85 : 0.3;
            fields[`${prefix}quantity`] = item.quantity != null ? 0.9 : 0.4;
            fields[`${prefix}unitPrice`] = item.unitPrice != null ? 0.9 : 0.4;
            fields[`${prefix}totalPrice`] = item.totalPrice != null ? 0.9 : 0.4;
          });
        }
        continue;
      }

      if (docType === 'receipt' && receiptOptionalFields.has(key)) {
        fields[key] = value !== null && value !== '' ? 0.75 : 0.5;
        continue;
      }

      if (docType !== 'invoice' && invoiceOnlyFields.has(key)) {
        fields[key] = value !== null && value !== '' ? 0.75 : 0.5;
        continue;
      }

      fields[key] = value !== null && value !== '' ? 0.85 : 0;
    }
    return fields;
  }
}

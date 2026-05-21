'use client';

import { useState, useCallback, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import { Skeleton } from '@/components/ui/skeleton';
import { ConfidenceBadge } from '@/components/shared/confidence-badge';
import { cn, confidenceToLevel, formatFileSize, formatDate } from '@/lib/utils';
import type { Extraction, Document } from '@smart-doc/shared';
import {
  FileText, Building2, Hash, Receipt, AlertTriangle, CheckCircle,
  Edit3, Save, X, Plus, Trash2, ChevronDown, ChevronUp, ImageIcon,
  FileIcon, Calendar, CreditCard, DollarSign, User, MapPin, BadgePercent,
  FileSpreadsheet,
} from 'lucide-react';

interface LineItem {
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  totalPrice: number | null;
  taxRate: number | null;
  taxAmount: number | null;
}

interface FormState {
  documentType: string | null;
  vendorName: string | null;
  vendorAddress: string | null;
  vendorTaxId: string | null;
  customerName: string | null;
  customerAddress: string | null;
  invoiceNumber: string | null;
  invoiceDate: string | null;
  dueDate: string | null;
  currency: string | null;
  paymentMethod: string | null;
  subtotal: number | null;
  taxTotal: number | null;
  discountTotal: number | null;
  shippingTotal: number | null;
  total: number | null;
  notes: string | null;
  lineItems: LineItem[];
}

interface ReviewEditorProps {
  document: Document | undefined;
  extraction: Extraction | null | undefined;
  isLoading: boolean;
  onSave: (data: Record<string, unknown>) => Promise<void>;
  readOnly?: boolean;
}

function displayCurrency(value: unknown, currency: string | null): string {
  const num = Number(value);
  if (!Number.isFinite(num)) return '-';
  const raw = currency?.toUpperCase();
  const safeCurrency = raw && /^[A-Z]{3}$/.test(raw) ? raw : 'USD';
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: safeCurrency,
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(num);
  } catch (error) {
    console.error('DISPLAY_CURRENCY_ERROR', error);
    return '-';
  }
}

function extractFormState(extraction: Extraction | null | undefined): FormState {
  const data = (extraction?.structuredData || {}) as Record<string, unknown>;
  return extractFormStateFromDoc(data);
}

function extractFormStateFromDoc(doc: Record<string, unknown>): FormState {
  const items = Array.isArray(doc.lineItems) ? doc.lineItems as Record<string, unknown>[] : [];
  return {
    documentType: (doc.documentType as string) ?? null,
    vendorName: (doc.vendorName as string) ?? null,
    vendorAddress: (doc.vendorAddress as string) ?? null,
    vendorTaxId: (doc.vendorTaxId as string) ?? null,
    customerName: (doc.customerName as string) ?? null,
    customerAddress: (doc.customerAddress as string) ?? null,
    invoiceNumber: (doc.invoiceNumber as string) ?? null,
    invoiceDate: (doc.invoiceDate as string) ?? null,
    dueDate: (doc.dueDate as string) ?? null,
    currency: (doc.currency as string) ?? null,
    paymentMethod: (doc.paymentMethod as string) ?? null,
    subtotal: (doc.subtotal as number) ?? null,
    taxTotal: (doc.taxTotal as number) ?? null,
    discountTotal: (doc.discountTotal as number) ?? null,
    shippingTotal: (doc.shippingTotal as number) ?? null,
    total: (doc.total as number) ?? null,
    notes: (doc.notes as string) ?? null,
    lineItems: items.map((i) => ({
      description: String(i.description || ''),
      quantity: (i.quantity as number) ?? null,
      unitPrice: (i.unitPrice as number) ?? null,
      totalPrice: (i.totalPrice as number) ?? null,
      taxRate: (i.taxRate as number) ?? null,
      taxAmount: (i.taxAmount as number) ?? null,
    })),
  };
}

function formStateToDoc(form: FormState): Record<string, unknown> {
  return {
    documentType: form.documentType,
    vendorName: form.vendorName,
    vendorAddress: form.vendorAddress,
    vendorTaxId: form.vendorTaxId,
    customerName: form.customerName,
    customerAddress: form.customerAddress,
    invoiceNumber: form.invoiceNumber,
    invoiceDate: form.invoiceDate,
    dueDate: form.dueDate,
    currency: form.currency,
    paymentMethod: form.paymentMethod,
    subtotal: form.subtotal,
    taxTotal: form.taxTotal,
    discountTotal: form.discountTotal,
    shippingTotal: form.shippingTotal,
    total: form.total,
    notes: form.notes,
    lineItems: form.lineItems.map((i) => ({
      description: i.description,
      quantity: i.quantity,
      unitPrice: i.unitPrice,
      totalPrice: i.totalPrice,
      taxRate: i.taxRate,
      taxAmount: i.taxAmount,
    })),
  };
}

function FieldRow({
  label, value, confidence, editable, onChange, type,
}: {
  label: string;
  value: string;
  confidence?: number;
  editable?: boolean;
  onChange?: (val: string) => void;
  type?: string;
}) {
  const level = confidence ? confidenceToLevel(confidence) : undefined;
  const isLow = level === 'low';
  const isMissing = !value || value === '-' || value === '';

  if (editable) {
    return (
      <div className="flex items-center justify-between rounded-lg px-3 py-1.5 text-sm gap-2">
        <span className="text-muted-foreground text-xs shrink-0 w-24">{label}</span>
        <Input
          type={type || 'text'}
          value={value}
          onChange={(e) => onChange?.(e.target.value)}
          className={cn('h-8 text-sm flex-1', isLow && 'border-red-300 focus-visible:ring-red-400')}
        />
        {confidence !== undefined && <FieldConfidenceBadge confidence={confidence} />}
      </div>
    );
  }

  return (
    <div className={cn(
      'flex items-center justify-between rounded-lg px-3 py-2 text-sm gap-2',
      isLow && 'bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800',
      !isLow && 'hover:bg-muted/50',
    )}>
      <span className="text-muted-foreground shrink-0">{label}</span>
      <div className="flex items-center gap-2 min-w-0">
        {isMissing ? (
          <span className="text-xs italic text-muted-foreground/50">not extracted</span>
        ) : (
          <span className={cn('font-medium text-right truncate', isLow && 'text-red-600 dark:text-red-400')}>
            {value}
          </span>
        )}
        {confidence !== undefined && <FieldConfidenceBadge confidence={confidence} />}
        {isLow && !confidence && <AlertTriangle className="h-3.5 w-3.5 text-red-500 shrink-0" />}
      </div>
    </div>
  );
}

function NumberFieldRow({
  label, value, confidence, editable, onChange, currency,
}: {
  label: string;
  value: number | null;
  confidence?: number;
  editable?: boolean;
  onChange?: (val: number | null) => void;
  currency?: string | null;
}) {
  const level = confidence ? confidenceToLevel(confidence) : undefined;
  const isLow = level === 'low';
  const isMissing = value === null || value === undefined;

  if (editable) {
    return (
      <div className="flex items-center justify-between rounded-lg px-3 py-1.5 text-sm gap-2">
        <span className="text-muted-foreground text-xs shrink-0 w-24">{label}</span>
        <Input
          type="number"
          step="0.01"
          value={value ?? ''}
          onChange={(e) => {
            const v = e.target.value;
            onChange?.(v === '' ? null : parseFloat(v));
          }}
          className={cn('h-8 text-sm flex-1', isLow && 'border-red-300 focus-visible:ring-red-400')}
        />
        {confidence !== undefined && <FieldConfidenceBadge confidence={confidence} />}
      </div>
    );
  }

  return (
    <div className={cn(
      'flex items-center justify-between rounded-lg px-3 py-2 text-sm gap-2',
      isLow && 'bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-800',
      !isLow && 'hover:bg-muted/50',
      label === 'Total' && 'font-bold',
    )}>
      <span className={label === 'Total' ? 'font-semibold shrink-0' : 'shrink-0'}>{label}</span>
      <div className="flex items-center gap-2">
        {isMissing ? (
          <span className="text-xs italic text-muted-foreground/50">not extracted</span>
        ) : (
          <span className={cn('text-right', isLow && 'text-red-600 dark:text-red-400')}>
            {displayCurrency(value, currency ?? null)}
          </span>
        )}
        {confidence !== undefined && <FieldConfidenceBadge confidence={confidence} />}
        {isLow && !confidence && <AlertTriangle className="h-3.5 w-3.5 text-red-500 shrink-0" />}
      </div>
    </div>
  );
}

function FieldConfidenceBadge({ confidence }: { confidence: number }) {
  const level = confidenceToLevel(confidence);
  const colors = {
    high: 'text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/50',
    medium: 'text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/50',
    low: 'text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-950/50',
  };
  return (
    <span className={cn('text-[10px] font-medium px-1.5 py-0.5 rounded shrink-0', colors[level])}>
      {(confidence * 100).toFixed(0)}%
    </span>
  );
}

function getFieldConfidence(
  scores: Record<string, number> | undefined,
  field: string,
  value: unknown,
): number | undefined {
  if (scores?.[field] !== undefined) return scores[field];
  if (value !== null && value !== undefined && value !== '') return 0.7;
  return undefined;
}

function SectionHeader({
  icon: Icon, title, count,
}: {
  icon: React.ElementType; title: string; count?: number;
}) {
  return (
    <div className="mb-2 flex items-center gap-1.5 text-xs font-medium text-muted-foreground uppercase tracking-wider">
      <Icon className="h-3 w-3" />
      {title}{count !== undefined ? ` (${count})` : ''}
    </div>
  );
}

function ConfidenceBar({ label, value }: { label: string; value: number }) {
  const level = confidenceToLevel(value);
  const barColor = {
    high: 'bg-emerald-500',
    medium: 'bg-amber-500',
    low: 'bg-red-500',
  };
  const textColor = {
    high: 'text-emerald-600 dark:text-emerald-400',
    medium: 'text-amber-600 dark:text-amber-400',
    low: 'text-red-600 dark:text-red-400',
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground">{label}</span>
        <span className={cn('font-medium', textColor[level])}>
          {(value * 100).toFixed(0)}%
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div
          className={cn('h-full rounded-full transition-all duration-500', barColor[level])}
          style={{ width: `${value * 100}%` }}
        />
      </div>
    </div>
  );
}

function buildAllForms(
  extraction: Extraction | null | undefined,
  rawDocs: Record<string, unknown>[] | null,
): FormState[] {
  if (rawDocs) {
    return rawDocs.map((d) => extractFormStateFromDoc(d));
  }
  return [extractFormState(extraction)];
}

export function ReviewEditor({ document: doc, extraction, isLoading, onSave, readOnly: forceReadOnly }: ReviewEditorProps) {
  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [showOcr, setShowOcr] = useState(false);
  const [selectedDocIndex, setSelectedDocIndex] = useState(0);

  const data = (extraction?.structuredData || {}) as Record<string, unknown>;
  const rawDocs = Array.isArray(data.documents) && data.documents.length > 1
    ? (data.documents as Record<string, unknown>[])
    : null;
  const isMultiDoc = !!rawDocs;

  const [forms, setForms] = useState<FormState[]>(() => buildAllForms(extraction, rawDocs));

  useEffect(() => {
    setForms(buildAllForms(extraction, rawDocs));
    setSelectedDocIndex(0);
  }, [extraction, rawDocs]);

  const form = forms[selectedDocIndex] || forms[0] || extractFormState(extraction);
  const perDocConfidence = data.perDocumentConfidence as Array<{
    overall: number; textExtraction: number; fieldExtraction: Record<string, number>; lineItems: number; totals: number;
  }> | undefined;
  const fieldConfidence = isMultiDoc
    ? (perDocConfidence?.[selectedDocIndex]?.fieldExtraction || {})
    : (extraction?.confidenceScores?.fieldExtraction || {});
  const confidence = extraction?.confidenceScores;
  const ocrText = extraction?.rawOcrText;
  const currency = form.currency || 'USD';
  const docType = form.documentType;
  const pageCount = doc?.pageCount;

  const updateField = useCallback((field: keyof FormState, val: string | number | null) => {
    setForms((prev) => {
      const next = [...prev];
      next[selectedDocIndex] = { ...next[selectedDocIndex], [field]: val };
      return next;
    });
  }, [selectedDocIndex]);

  const updateLineItem = useCallback((index: number, field: keyof LineItem, val: string | number | null) => {
    setForms((prev) => {
      const next = [...prev];
      const items = [...next[selectedDocIndex].lineItems];
      items[index] = { ...items[index], [field]: val };
      next[selectedDocIndex] = { ...next[selectedDocIndex], lineItems: items };
      return next;
    });
  }, [selectedDocIndex]);

  const addLineItem = useCallback(() => {
    setForms((prev) => {
      const next = [...prev];
      next[selectedDocIndex] = {
        ...next[selectedDocIndex],
        lineItems: [...next[selectedDocIndex].lineItems, { description: '', quantity: null, unitPrice: null, totalPrice: null, taxRate: null, taxAmount: null }],
      };
      return next;
    });
  }, [selectedDocIndex]);

  const removeLineItem = useCallback((index: number) => {
    setForms((prev) => {
      const next = [...prev];
      next[selectedDocIndex] = {
        ...next[selectedDocIndex],
        lineItems: next[selectedDocIndex].lineItems.filter((_, i) => i !== index),
      };
      return next;
    });
  }, [selectedDocIndex]);

  const handleSave = useCallback(async () => {
    setSaving(true);
    setSaved(false);
    try {
      const allDocs = forms.map((f) => formStateToDoc(f));
      const payload: Record<string, unknown> = {
        ...allDocs[0],
        ...(allDocs.length > 1 ? { documents: allDocs } : {}),
      };
      await onSave(payload as unknown as Record<string, unknown>);
      setSaved(true);
      setEditing(false);
      setTimeout(() => setSaved(false), 3000);
    } finally {
      setSaving(false);
    }
  }, [forms, onSave]);

  const handleCancel = useCallback(() => {
    setForms(buildAllForms(extraction, rawDocs));
    setEditing(false);
  }, [extraction, rawDocs]);

  const handleEdit = useCallback(() => {
    setForms(buildAllForms(extraction, rawDocs));
    setEditing(true);
  }, [extraction, rawDocs]);

  const readOnly = forceReadOnly || false;
  const isEditable = editing && !readOnly;

  if (isLoading) {
    return (
      <div className="grid gap-6 lg:grid-cols-2">
        <Card><CardHeader><Skeleton className="h-5 w-32" /></CardHeader><CardContent className="space-y-3">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20 w-full" />)}</CardContent></Card>
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}><CardHeader><Skeleton className="h-5 w-40" /></CardHeader><CardContent className="space-y-2">{Array.from({ length: 3 }).map((_, j) => <Skeleton key={j} className="h-5 w-full" />)}</CardContent></Card>
          ))}
        </div>
      </div>
    );
  }

  if (!extraction?.structuredData) {
    return (
      <Card>
        <CardContent>
          <div className="flex flex-col items-center py-16 text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted">
              <FileText className="h-7 w-7 text-muted-foreground/50" />
            </div>
            <p className="text-sm font-medium">No extraction data</p>
            <p className="text-xs text-muted-foreground mt-1">Data will appear once processing completes</p>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
      <div className="space-y-4">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <FileIcon className="h-4 w-4 text-primary" />
              Document
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-center rounded-lg border-2 border-dashed border-muted-foreground/20 bg-muted/30 p-8">
              <div className="text-center">
                {doc?.fileType?.startsWith('image/') ? (
                  <ImageIcon className="h-10 w-10 mx-auto text-muted-foreground/40" />
                ) : (
                  <FileSpreadsheet className="h-10 w-10 mx-auto text-muted-foreground/40" />
                )}
                <p className="text-xs text-muted-foreground mt-2 font-medium">{doc?.filename || 'Unknown'}</p>
              </div>
            </div>
            <div className="space-y-1.5 text-xs text-muted-foreground">
              {doc?.fileType && (
                <div className="flex justify-between"><span>Type</span><span className="font-medium">{doc.fileType.split('/').pop()?.toUpperCase() || doc.fileType}</span></div>
              )}
              {doc?.fileSize != null && (
                <div className="flex justify-between"><span>Size</span><span className="font-medium">{formatFileSize(doc.fileSize)}</span></div>
              )}
              {pageCount != null && (
                <div className="flex justify-between"><span>Pages</span><span className="font-medium">{pageCount}</span></div>
              )}
              {doc?.createdAt && (
                <div className="flex justify-between"><span>Uploaded</span><span className="font-medium">{formatDate(doc.createdAt)}</span></div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="space-y-4 min-w-0">
        {confidence && confidence.overall < 0.7 && !isEditable && (
          <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            <AlertTriangle className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-medium">Review recommended</p>
              <p className="text-xs opacity-80">Low confidence extraction — highlighted fields may need correction</p>
            </div>
          </div>
        )}

        {isEditable && (
          <div className="flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
            <Edit3 className="h-5 w-5 shrink-0" />
            <div>
              <p className="font-medium">Editing mode</p>
              <p className="text-xs opacity-80">Fields are now editable. Save to persist corrections.</p>
            </div>
          </div>
        )}

        {isMultiDoc && (
          <div className="flex gap-1 overflow-x-auto pb-px">
            {rawDocs!.map((_, i) => {
              const isSelected = i === selectedDocIndex;
              return (
                <button
                  key={i}
                  type="button"
                  onClick={() => setSelectedDocIndex(i)}
                  className={cn(
                    'flex items-center gap-1.5 shrink-0 rounded-t-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                    isSelected
                      ? 'border border-b-0 border-border bg-card text-foreground'
                      : 'border border-transparent text-muted-foreground hover:text-foreground hover:bg-muted/50',
                  )}
                >
                  <span>{`Receipt ${i + 1}`}</span>
                  {perDocConfidence?.[i] && (
                    <span className={cn(
                      'text-[10px]',
                      perDocConfidence[i].overall >= 0.9 ? 'text-emerald-500' : perDocConfidence[i].overall >= 0.7 ? 'text-amber-500' : 'text-red-500',
                    )}>
                      {(perDocConfidence[i].overall * 100).toFixed(0)}%
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div className="flex items-center gap-2">
              <Receipt className="h-5 w-5 text-primary" />
              <CardTitle className="text-base">Extracted Data</CardTitle>
              {isMultiDoc && (
                <span className="rounded-md border bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                  Receipt {selectedDocIndex + 1} / {forms.length}
                </span>
              )}
              {docType && (
                <span className="rounded-md border bg-muted px-2 py-0.5 text-[10px] font-medium uppercase tracking-wider text-muted-foreground">
                  {docType}
                </span>
              )}
            </div>
            {confidence && <ConfidenceBadge confidence={confidence.overall} size="md" />}
          </CardHeader>
          <CardContent className="space-y-3">
            <div>
              <SectionHeader icon={Building2} title="Vendor" />
              <div className="space-y-1">
                {isEditable ? (
                  <>
                    <div className="flex items-center gap-2 px-3 py-1.5">
                      <span className="text-xs text-muted-foreground w-20">Name</span>
                      <Input value={form.vendorName ?? ''} onChange={(e) => updateField('vendorName', e.target.value || null)} className="h-8 text-sm flex-1" />
                      {fieldConfidence.vendorName !== undefined && <FieldConfidenceBadge confidence={fieldConfidence.vendorName} />}
                    </div>
                    <div className="flex items-center gap-2 px-3 py-1.5">
                      <span className="text-xs text-muted-foreground w-20">Address</span>
                      <Input value={form.vendorAddress ?? ''} onChange={(e) => updateField('vendorAddress', e.target.value || null)} className="h-8 text-sm flex-1" />
                    </div>
                    <div className="flex items-center gap-2 px-3 py-1.5">
                      <span className="text-xs text-muted-foreground w-20">Tax ID</span>
                      <Input value={form.vendorTaxId ?? ''} onChange={(e) => updateField('vendorTaxId', e.target.value || null)} className="h-8 text-sm flex-1" />
                    </div>
                  </>
                ) : (
                  <>
                    <FieldRow label="Name" value={String(form.vendorName || '-')} confidence={fieldConfidence.vendorName} />
                    <FieldRow label="Address" value={String(form.vendorAddress || '-')} confidence={getFieldConfidence(fieldConfidence, 'vendorAddress', form.vendorAddress)} />
                    {form.vendorTaxId && <FieldRow label="Tax ID" value={form.vendorTaxId} confidence={fieldConfidence.vendorTaxId} />}
                  </>
                )}
              </div>
            </div>

            <Separator />

            <div>
              <SectionHeader icon={Hash} title="Transaction" />
              <div className="space-y-1">
                <FieldRow
                  label={docType === 'receipt' ? 'Receipt #' : 'Invoice #'}
                  value={String(form.invoiceNumber || '-')}
                  confidence={fieldConfidence.invoiceNumber}
                  editable={isEditable}
                  onChange={(v) => updateField('invoiceNumber', v || null)}
                />
                <FieldRow
                  label="Date"
                  value={form.invoiceDate || '-'}
                  confidence={fieldConfidence.invoiceDate}
                  editable={isEditable}
                  onChange={(v) => updateField('invoiceDate', v || null)}
                  type="date"
                />
                {form.dueDate && (
                  <FieldRow
                    label="Due Date"
                    value={form.dueDate || '-'}
                    confidence={fieldConfidence.dueDate}
                    editable={isEditable}
                    onChange={(v) => updateField('dueDate', v || null)}
                    type="date"
                  />
                )}
                <FieldRow
                  label="Currency"
                  value={form.currency || '-'}
                  confidence={fieldConfidence.currency}
                  editable={isEditable}
                  onChange={(v) => updateField('currency', v || null)}
                />
                <FieldRow
                  label="Payment"
                  value={form.paymentMethod || '-'}
                  confidence={getFieldConfidence(fieldConfidence, 'paymentMethod', form.paymentMethod)}
                  editable={isEditable}
                  onChange={(v) => updateField('paymentMethod', v || null)}
                />
              </div>
            </div>

            {form.customerName && (
              <>
                <Separator />
                <div>
                  <SectionHeader icon={User} title="Customer" />
                  <FieldRow label="Name" value={String(form.customerName || '-')} confidence={getFieldConfidence(fieldConfidence, 'customerName', form.customerName)} />
                  {form.customerAddress && <FieldRow label="Address" value={form.customerAddress} confidence={getFieldConfidence(fieldConfidence, 'customerAddress', form.customerAddress)} />}
                </div>
              </>
            )}

            <Separator />

            <div>
              <SectionHeader icon={Receipt} title="Line Items" count={form.lineItems.length} />
              {form.lineItems.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-3">No line items extracted</p>
              ) : !isEditable ? (
                <div className="space-y-1">
                  {form.lineItems.map((item, i) => {
                    const descConf = getFieldConfidence(fieldConfidence, `lineItems.${i}.description`, item.description);
                    const qtyConf = getFieldConfidence(fieldConfidence, `lineItems.${i}.quantity`, item.quantity);
                    const priceConf = getFieldConfidence(fieldConfidence, `lineItems.${i}.unitPrice`, item.unitPrice);
                    const totalConf = getFieldConfidence(fieldConfidence, `lineItems.${i}.totalPrice`, item.totalPrice);
                    return (
                      <div key={i} className="flex items-center justify-between rounded-lg bg-muted/50 px-3 py-2 text-sm gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="font-medium truncate">{item.description || '-'}</span>
                            {descConf !== undefined && <FieldConfidenceBadge confidence={descConf} />}
                          </div>
                          {(item.quantity != null || item.unitPrice != null) && (
                            <p className="text-xs text-muted-foreground flex items-center gap-1.5 mt-0.5">
                              {item.quantity != null && <><span>Qty: {item.quantity}</span>{qtyConf !== undefined && <FieldConfidenceBadge confidence={qtyConf} />}</>}
                              {item.unitPrice != null && <><span>{item.quantity != null ? '×' : ''}{displayCurrency(item.unitPrice, currency)}</span>{priceConf !== undefined && <FieldConfidenceBadge confidence={priceConf} />}</>}
                            </p>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-medium">{item.totalPrice != null ? displayCurrency(item.totalPrice, currency) : '-'}</span>
                          {totalConf !== undefined && <FieldConfidenceBadge confidence={totalConf} />}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  {form.lineItems.map((item, i) => {
                    const descConf = getFieldConfidence(fieldConfidence, `lineItems.${i}.description`, item.description);
                    const qtyConf = getFieldConfidence(fieldConfidence, `lineItems.${i}.quantity`, item.quantity);
                    const priceConf = getFieldConfidence(fieldConfidence, `lineItems.${i}.unitPrice`, item.unitPrice);
                    const totalConf = getFieldConfidence(fieldConfidence, `lineItems.${i}.totalPrice`, item.totalPrice);
                    return (
                      <div key={i} className="rounded-lg border bg-card p-2.5">
                        <div className="grid grid-cols-12 gap-1.5 items-end">
                          <div className="col-span-4">
                            <label className="text-[10px] font-medium text-muted-foreground">Item</label>
                            <div className="flex items-center gap-1">
                              <Input value={item.description} onChange={(e) => updateLineItem(i, 'description', e.target.value)} placeholder="Name" className="h-8 text-xs flex-1" />
                              {descConf !== undefined && <FieldConfidenceBadge confidence={descConf} />}
                            </div>
                          </div>
                          <div className="col-span-2">
                            <label className="text-[10px] font-medium text-muted-foreground">Qty</label>
                            <div className="flex items-center gap-1">
                              <Input type="number" step="1" value={item.quantity ?? ''} onChange={(e) => updateLineItem(i, 'quantity', e.target.value ? parseFloat(e.target.value) : null)} placeholder="0" className="h-8 text-xs flex-1" />
                              {qtyConf !== undefined && <FieldConfidenceBadge confidence={qtyConf} />}
                            </div>
                          </div>
                          <div className="col-span-2">
                            <label className="text-[10px] font-medium text-muted-foreground">Price</label>
                            <div className="flex items-center gap-1">
                              <Input type="number" step="0.01" value={item.unitPrice ?? ''} onChange={(e) => updateLineItem(i, 'unitPrice', e.target.value ? parseFloat(e.target.value) : null)} placeholder="0" className="h-8 text-xs flex-1" />
                              {priceConf !== undefined && <FieldConfidenceBadge confidence={priceConf} />}
                            </div>
                          </div>
                          <div className="col-span-2">
                            <label className="text-[10px] font-medium text-muted-foreground">Total</label>
                            <div className="flex items-center gap-1">
                              <Input type="number" step="0.01" value={item.totalPrice ?? ''} onChange={(e) => updateLineItem(i, 'totalPrice', e.target.value ? parseFloat(e.target.value) : null)} placeholder="0" className="h-8 text-xs flex-1" />
                              {totalConf !== undefined && <FieldConfidenceBadge confidence={totalConf} />}
                            </div>
                          </div>
                          <div className="col-span-2 flex items-end justify-end">
                            <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={() => removeLineItem(i)}>
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                  <Button type="button" variant="outline" size="sm" onClick={addLineItem} className="w-full gap-1 text-xs">
                    <Plus className="h-3 w-3" /> Add Item
                  </Button>
                </div>
              )}
            </div>

            <Separator />

            <div>
              <SectionHeader icon={DollarSign} title="Financial Summary" />
              <div className="space-y-1">
                <NumberFieldRow label="Subtotal" value={form.subtotal} confidence={fieldConfidence.subtotal} editable={isEditable} onChange={(v) => updateField('subtotal', v)} currency={currency} />
                <NumberFieldRow label="Tax" value={form.taxTotal} confidence={fieldConfidence.taxTotal} editable={isEditable} onChange={(v) => updateField('taxTotal', v)} currency={currency} />
                {form.discountTotal != null && (
                  <NumberFieldRow label="Discount" value={form.discountTotal} confidence={fieldConfidence.discountTotal} editable={isEditable} onChange={(v) => updateField('discountTotal', v)} currency={currency} />
                )}
                <div className={cn(
                  'flex items-center justify-between rounded-lg px-3 py-2.5 text-sm font-bold gap-2',
                  form.total != null ? 'bg-primary/5' : 'bg-muted/30',
                )}>
                  <span>Total</span>
                  <div className="flex items-center gap-2">
                    {isEditable ? (
                      <Input
                        type="number" step="0.01"
                        value={form.total ?? ''}
                        onChange={(e) => updateField('total', e.target.value ? parseFloat(e.target.value) : null)}
                        className="h-8 w-32 text-sm font-bold text-right"
                      />
                    ) : (
                      <span>{form.total != null ? displayCurrency(form.total, currency) : '-'}</span>
                    )}
                    {(() => {
                      const conf = getFieldConfidence(fieldConfidence, 'total', form.total);
                      return conf !== undefined ? <FieldConfidenceBadge confidence={conf} /> : null;
                    })()}
                  </div>
                </div>
              </div>
            </div>

            {form.notes && (
              <>
                <Separator />
                <div>
                  <SectionHeader icon={FileText} title="Notes" />
                  {isEditable ? (
                    <Input value={form.notes ?? ''} onChange={(e) => updateField('notes', e.target.value || null)} className="h-8 text-sm" />
                  ) : (
                    <p className="text-sm px-3">{form.notes}</p>
                  )}
                </div>
              </>
            )}
          </CardContent>
        </Card>

        {ocrText && (
          <Card>
            <CardHeader className="pb-3">
              <button type="button" onClick={() => setShowOcr(!showOcr)} className="flex items-center justify-between w-full text-left">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  <CardTitle className="text-sm">Raw OCR Text</CardTitle>
                </div>
                {showOcr ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
              </button>
            </CardHeader>
            {showOcr && (
              <CardContent>
                <pre className="max-h-40 overflow-y-auto rounded-lg bg-muted p-3 text-xs leading-relaxed whitespace-pre-wrap font-mono text-muted-foreground">
                  {ocrText}
                </pre>
              </CardContent>
            )}
          </Card>
        )}

        {confidence && (
          <Card>
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <CheckCircle className="h-4 w-4 text-primary" />
                <CardTitle className="text-sm">Confidence Breakdown</CardTitle>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              <ConfidenceBar label="Overall" value={confidence.overall} />
              <ConfidenceBar label="Text Extraction" value={confidence.textExtraction} />
              <ConfidenceBar label="Line Items" value={confidence.lineItems} />
              <ConfidenceBar label="Totals" value={confidence.totals} />
              {isMultiDoc && perDocConfidence && (
                <div className="pt-2 border-t mt-2 space-y-2">
                  <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-wider">Per Document</p>
                  {perDocConfidence.map((docConf, i) => {
                    return (
                    <div key={i} className={cn(
                      'rounded-lg p-2 space-y-1',
                      i === selectedDocIndex ? 'bg-primary/5' : 'bg-muted/30',
                    )}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium">{forms[i]?.vendorName || `Receipt ${i + 1}`}</span>
                        <span className={cn(
                          'text-[10px] font-medium',
                          docConf.overall >= 0.9 ? 'text-emerald-500' : docConf.overall >= 0.7 ? 'text-amber-500' : 'text-red-500',
                        )}>
                          {(docConf.overall * 100).toFixed(0)}%
                        </span>
                      </div>
                      <ConfidenceBar label="Items" value={docConf.lineItems} />
                      <ConfidenceBar label="Totals" value={docConf.totals} />
                    </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {!readOnly && (
          <div className={cn(
            'sticky bottom-0 bg-background py-3 border-t -mx-4 lg:-mx-6 px-4 lg:px-6',
            'flex items-center justify-between',
          )}>
            <div>
              {saved && (
                <span className="inline-flex items-center gap-1.5 text-sm text-emerald-600 dark:text-emerald-400">
                  <CheckCircle className="h-4 w-4" /> Changes saved
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {isEditable ? (
                <>
                  <Button variant="outline" size="sm" onClick={handleCancel} className="gap-1.5">
                    <X className="h-3.5 w-3.5" /> Cancel
                  </Button>
                  <Button size="sm" onClick={handleSave} disabled={saving} className="gap-1.5">
                    <Save className="h-3.5 w-3.5" />
                    {saving ? 'Saving...' : 'Save Changes'}
                  </Button>
                </>
              ) : (
                <Button size="sm" onClick={handleEdit} className="gap-1.5">
                  <Edit3 className="h-3.5 w-3.5" /> Edit
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

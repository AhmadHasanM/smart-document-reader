'use client';

import { useState, useEffect, useMemo, useCallback } from 'react';
import { useDocuments } from '@/hooks/use-documents';
import { DocumentTable } from '@/components/documents/document-table';
import { ErrorState } from '@/components/shared/error-state';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDocumentStore } from '@/stores/document-store';
import { useToast } from '@/hooks/use-toast';
import { api } from '@/lib/api';
import { Download, FileSpreadsheet, FileText, DownloadCloud, Calendar, Filter } from 'lucide-react';
import { cn } from '@/lib/utils';

const datePresets = [
  { label: 'All Time', value: '' },
  { label: 'Today', value: 'today' },
  { label: 'Last 7 Days', value: '7d' },
  { label: 'Last 30 Days', value: '30d' },
] as const;

const statusFilters = [
  { label: 'All', value: '' },
  { label: 'Completed', value: 'completed' },
  { label: 'Review Required', value: 'review_required' },
  { label: 'Failed', value: 'failed' },
] as const;

function todayString(): string {
  return new Date().toISOString().split('T')[0];
}

function daysAgoString(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('T')[0];
}

export default function ExportPage() {
  const [isExporting, setIsExporting] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<'csv' | 'excel' | null>(null);
  const [receiptCounts, setReceiptCounts] = useState<Record<string, number>>({});
  const [datePreset, setDatePreset] = useState('');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [minConfidence, setMinConfidence] = useState('');

  const startDate = customStart || (datePreset === 'today' ? todayString() : datePreset === '7d' ? daysAgoString(6) : datePreset === '30d' ? daysAgoString(29) : undefined);
  const endDate = customEnd || (datePreset === 'today' ? todayString() : datePreset ? todayString() : undefined);

  const { data, isLoading, error, refetch } = useDocuments({
    limit: 100,
    status: statusFilter || undefined,
    startDate,
    endDate,
  });
  const { selectedIds, toggleSelection, selectAll, clearSelection } = useDocumentStore();
  const { toast } = useToast();

  const documents = (data?.data || []).filter((d) => {
    if (!minConfidence) return true;
    return (d.confidence ?? 0) >= parseFloat(minConfidence);
  });

  useEffect(() => {
    if (selectedIds.size === 0) {
      setReceiptCounts({});
      return;
    }
    let cancelled = false;
    api.export_.preview(Array.from(selectedIds)).then((result) => {
      if (!cancelled) {
        const counts: Record<string, number> = {};
        for (const r of result) counts[r.id] = r.receiptCount;
        setReceiptCounts(counts);
      }
    }).catch(() => {});
    return () => { cancelled = true; };
  }, [selectedIds]);

  const totalReceipts = useMemo(() => {
    let count = 0;
    for (const id of selectedIds) count += receiptCounts[id] || 1;
    return count;
  }, [selectedIds, receiptCounts]);

  const handleExport = async () => {
    if (!selectedFormat || selectedIds.size === 0) return;
    setIsExporting(true);
    try {
      await api.export_.download({
        documentIds: Array.from(selectedIds),
        format: selectedFormat,
      });
      toast({
        title: 'Export complete',
        description: `${selectedIds.size} document(s) exported as ${selectedFormat.toUpperCase()}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to export documents. Please try again.';
      toast({
        title: 'Export failed',
        description: message,
        variant: 'destructive',
      });
    } finally {
      setIsExporting(false);
    }
  };

  const handleSelectAll = () => {
    selectAll(documents.map((d) => d.id));
  };

  if (error) {
    return (
      <div className="p-4 lg:p-6">
        <ErrorState
          message="Failed to load documents for export."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Export Data</h2>
        <p className="text-sm text-muted-foreground">
          Export your document data as CSV or Excel
        </p>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm flex items-center gap-2">
            <Filter className="h-4 w-4 text-muted-foreground" />
            Filters
          </CardTitle>
          <div className="flex flex-wrap items-center gap-3 pt-1">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
              {datePresets.map((p) => (
                <button
                  key={p.value}
                  onClick={() => setDatePreset(p.value)}
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    datePreset === p.value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {p.label}
                </button>
              ))}
              <Input
                type="date"
                value={customStart}
                onChange={(e) => { setCustomStart(e.target.value); setDatePreset('custom'); }}
                className="h-7 w-32 text-xs"
                placeholder="Start"
              />
              <span className="text-xs text-muted-foreground">–</span>
              <Input
                type="date"
                value={customEnd}
                onChange={(e) => { setCustomEnd(e.target.value); setDatePreset('custom'); }}
                className="h-7 w-32 text-xs"
                placeholder="End"
              />
            </div>
            <div className="h-4 w-px bg-border" />
            <div className="flex items-center gap-1.5">
              {statusFilters.map((f) => (
                <button
                  key={f.value}
                  onClick={() => setStatusFilter(f.value)}
                  className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === f.value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
            <div className="h-4 w-px bg-border" />
            <div className="flex items-center gap-1.5">
              <span className="text-xs text-muted-foreground">Min conf:</span>
              <select
                value={minConfidence}
                onChange={(e) => setMinConfidence(e.target.value)}
                className="h-7 rounded-md border border-input bg-background px-2 text-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Any</option>
                <option value="0.3">30%</option>
                <option value="0.5">50%</option>
                <option value="0.7">70%</option>
                <option value="0.9">90%</option>
              </select>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Select Documents to Export</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <DocumentTable
                documents={documents}
                onSelect={(doc) => toggleSelection(doc.id)}
                isLoading={isLoading}
                selectedIds={selectedIds}
                onSelectAll={handleSelectAll}
                onClearSelection={clearSelection}
              />
            </CardContent>
          </Card>

          {documents.length > 0 && (
            <div className="flex items-center justify-between rounded-xl border bg-card px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10">
                    <DownloadCloud className="h-4 w-4 text-primary" />
                  </div>
                  <div>
                    <p className="text-sm font-medium">
                      {selectedIds.size} PDF{selectedIds.size !== 1 ? 's' : ''} selected
                      {totalReceipts > 0 && (
                        <span className="text-muted-foreground font-normal">
                          {' '}· {totalReceipts} receipt{totalReceipts !== 1 ? 's' : ''} detected
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {selectedIds.size === 0
                        ? 'Click on documents above to select them'
                        : 'Click to modify selection'}
                    </p>
                  </div>
                </div>
              {selectedIds.size > 0 && (
                <div className="flex gap-2">
                  {selectedIds.size < documents.length && (
                    <Button variant="ghost" size="sm" onClick={handleSelectAll}>
                      Select all {documents.length}
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" onClick={clearSelection}>
                    Clear selection
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Export Format</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <button
                onClick={() => setSelectedFormat('csv')}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-all',
                  selectedFormat === 'csv'
                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                    : 'hover:border-muted-foreground/30 hover:bg-muted/30',
                )}
              >
                <div className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-lg',
                  selectedFormat === 'csv' ? 'bg-primary/10' : 'bg-muted',
                )}>
                  <FileText className={cn(
                    'h-5 w-5',
                    selectedFormat === 'csv' ? 'text-primary' : 'text-muted-foreground',
                  )} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">CSV</p>
                  <p className="text-xs text-muted-foreground">Comma-separated values</p>
                </div>
                {selectedFormat === 'csv' && (
                  <div className="h-2 w-2 rounded-full bg-primary" />
                )}
              </button>

              <button
                onClick={() => setSelectedFormat('excel')}
                className={cn(
                  'flex w-full items-center gap-3 rounded-xl border p-4 text-left transition-all',
                  selectedFormat === 'excel'
                    ? 'border-emerald-500 bg-emerald-50/50 dark:bg-emerald-950/20 ring-1 ring-emerald-500'
                    : 'hover:border-muted-foreground/30 hover:bg-muted/30',
                )}
              >
                <div className={cn(
                  'flex h-10 w-10 items-center justify-center rounded-lg',
                  selectedFormat === 'excel' ? 'bg-emerald-100 dark:bg-emerald-900/50' : 'bg-muted',
                )}>
                  <FileSpreadsheet className={cn(
                    'h-5 w-5',
                    selectedFormat === 'excel' ? 'text-emerald-600' : 'text-muted-foreground',
                  )} />
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium">Excel</p>
                  <p className="text-xs text-muted-foreground">.xlsx format</p>
                </div>
                {selectedFormat === 'excel' && (
                  <div className="h-2 w-2 rounded-full bg-emerald-500" />
                )}
              </button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Summary</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">PDFs</span>
                <span className="font-medium">{selectedIds.size}</span>
              </div>
              {totalReceipts > 0 && (
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">Receipts</span>
                  <span className="font-medium">{totalReceipts}</span>
                </div>
              )}
              <div className="flex items-center justify-between text-sm">
                <span className="text-muted-foreground">Format</span>
                <span className="font-medium">{selectedFormat ? selectedFormat.toUpperCase() : '-'}</span>
              </div>
              <SeparatorLine />
              <Button
                className="w-full gap-2"
                disabled={selectedIds.size === 0 || !selectedFormat || isExporting}
                onClick={handleExport}
              >
                {isExporting ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
                    Exporting...
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" />
                    Export {selectedIds.size > 0 ? `${selectedIds.size} PDF${selectedIds.size !== 1 ? 's' : ''}` : ''}
                  </>
                )}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function SeparatorLine() {
  return <div className="h-px bg-border" />;
}

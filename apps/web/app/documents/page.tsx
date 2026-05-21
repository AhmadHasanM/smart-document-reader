'use client';

import { useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { useDocuments, useDeleteDocument } from '@/hooks/use-documents';
import { DocumentTable } from '@/components/documents/document-table';
import { ErrorState } from '@/components/shared/error-state';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Search, RefreshCw, Upload, Calendar } from 'lucide-react';
import Link from 'next/link';

const statusFilters = [
  { label: 'All', value: '' },
  { label: 'Completed', value: 'completed' },
  { label: 'Processing', value: 'processing' },
  { label: 'Review Required', value: 'review_required' },
  { label: 'Failed', value: 'failed' },
] as const;

const datePresets = [
  { label: 'All Time', value: '' },
  { label: 'Today', value: 'today' },
  { label: 'Last 7 Days', value: '7d' },
  { label: 'Last 30 Days', value: '30d' },
  { label: 'Custom', value: 'custom' },
] as const;

function todayString(): string {
  return new Date().toISOString().split('T')[0];
}

function daysAgoString(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().split('T')[0];
}

export default function DocumentsPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [datePreset, setDatePreset] = useState('');
  const [customStart, setCustomStart] = useState('');
  const [customEnd, setCustomEnd] = useState('');

  const resolveDates = useCallback((): { startDate?: string; endDate?: string } => {
    if (datePreset === 'today') {
      const t = todayString();
      return { startDate: t, endDate: t };
    }
    if (datePreset === '7d') {
      return { startDate: daysAgoString(6), endDate: todayString() };
    }
    if (datePreset === '30d') {
      return { startDate: daysAgoString(29), endDate: todayString() };
    }
    if (datePreset === 'custom') {
      return {
        ...(customStart ? { startDate: customStart } : {}),
        ...(customEnd ? { endDate: customEnd } : {}),
      };
    }
    return {};
  }, [datePreset, customStart, customEnd]);

  const { startDate, endDate } = resolveDates();

  const { data, isLoading, error, refetch } = useDocuments({
    page,
    limit: 20,
    search,
    status: statusFilter || undefined,
    startDate,
    endDate,
  });
  const deleteMutation = useDeleteDocument();

  const documents = data?.data || [];
  const pagination = data?.pagination;

  const handleDelete = async (id: string) => {
    if (confirm('Are you sure you want to delete this document?')) {
      deleteMutation.mutate(id);
    }
  };

  const handleDatePreset = (value: string) => {
    setDatePreset(value);
    setPage(1);
  };

  if (error) {
    return (
      <div className="p-4 lg:p-6">
        <ErrorState
          message="Failed to load documents. Please try again."
          onRetry={() => refetch()}
        />
      </div>
    );
  }

  return (
    <div className="p-4 lg:p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Documents</h2>
          <p className="text-sm text-muted-foreground">View and manage your uploaded documents</p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="icon" onClick={() => refetch()}>
            <RefreshCw className="h-4 w-4" />
          </Button>
          <Button asChild className="gap-2">
            <Link href="/upload">
              <Upload className="h-4 w-4" />
              Upload
            </Link>
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative flex-1 max-w-sm">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search documents..."
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                className="pl-9 h-9"
              />
            </div>
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {statusFilters.map((f) => (
                <button
                  key={f.value}
                  onClick={() => {
                    setStatusFilter(f.value);
                    setPage(1);
                  }}
                  className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    statusFilter === f.value
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-3">
            <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
            {datePresets.map((p) => (
              <button
                key={p.value}
                onClick={() => handleDatePreset(p.value)}
                className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  datePreset === p.value
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-muted-foreground hover:bg-accent'
                }`}
              >
                {p.label}
              </button>
            ))}
            {datePreset === 'custom' && (
              <div className="flex items-center gap-2 ml-1">
                <Input
                  type="date"
                  value={customStart}
                  onChange={(e) => { setCustomStart(e.target.value); setPage(1); }}
                  className="h-7 w-36 text-xs"
                  placeholder="Start"
                />
                <span className="text-xs text-muted-foreground">–</span>
                <Input
                  type="date"
                  value={customEnd}
                  onChange={(e) => { setCustomEnd(e.target.value); setPage(1); }}
                  className="h-7 w-36 text-xs"
                  placeholder="End"
                />
              </div>
            )}
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <DocumentTable
            documents={documents}
            onSelect={(doc) => router.push(`/review?documentId=${doc.id}`)}
            onDelete={handleDelete}
            isLoading={isLoading}
          />

          {pagination && pagination.totalPages > 1 && (
            <div className="flex items-center justify-between border-t px-6 py-3">
              <p className="text-sm text-muted-foreground">
                Page {pagination.page} of {pagination.totalPages}
                <span className="ml-1">({pagination.total} documents)</span>
              </p>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= pagination.totalPages}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

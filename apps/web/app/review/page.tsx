'use client';

import { Suspense, useEffect } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useDocument, useDeleteDocument } from '@/hooks/use-documents';
import { useExtraction, useUpdateExtraction } from '@/hooks/use-extraction';
import { useProcessingStatus } from '@/hooks/use-processing-status';
import { ReviewEditor } from '@/components/review/review-editor';
import { StatusBadge } from '@/components/shared/status-badge';
import { ErrorState } from '@/components/shared/error-state';
import { LoadingState } from '@/components/shared/loading-state';
import { Button } from '@/components/ui/button';
import { ConfidenceBadge } from '@/components/shared/confidence-badge';
import { ArrowLeft, Trash2, RefreshCw, ExternalLink } from 'lucide-react';
import Link from 'next/link';

function ReviewContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const queryClient = useQueryClient();
  const documentId = searchParams.get('documentId');

  const { data: document, isLoading: docLoading, error: docError } = useDocument(documentId);
  const { data: status } = useProcessingStatus(documentId);
  const liveStatus = status?.status || document?.status || 'pending';
  const isProcessing = liveStatus === 'processing' || liveStatus === 'pending';
  const { data: extraction, isLoading: extLoading } = useExtraction(documentId, liveStatus);
  const updateMutation = useUpdateExtraction();
  const deleteMutation = useDeleteDocument();

  useEffect(() => {
    if (!documentId) return;
    if (liveStatus === 'completed' || liveStatus === 'review_required' || liveStatus === 'failed') {
      queryClient.invalidateQueries({ queryKey: ['document', documentId] });
      queryClient.invalidateQueries({ queryKey: ['extraction', documentId] });
    }
  }, [documentId, liveStatus, queryClient]);

  if (!documentId) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-muted">
          <ExternalLink className="h-8 w-8 text-muted-foreground/50" />
        </div>
        <p className="text-lg font-semibold">No document selected</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Select a document from the documents page to review
        </p>
        <Button asChild className="mt-6">
          <Link href="/documents">Go to Documents</Link>
        </Button>
      </div>
    );
  }

  if (docError) {
    return (
      <div className="p-4 lg:p-6">
        <ErrorState
          message="Failed to load document. It may have been deleted."
          onRetry={() => router.push('/documents')}
        />
      </div>
    );
  }

  if (docLoading) {
    return <LoadingState title="Loading document..." />;
  }

  const confidence = extraction?.confidenceScores;

  const handleSave = async (data: Record<string, unknown>) => {
    if (!documentId) return;
    await updateMutation.mutateAsync({ documentId, data });
  };

  const handleDelete = async () => {
    if (confirm('Delete this document permanently?')) {
      await deleteMutation.mutateAsync(documentId);
      router.push('/documents');
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b bg-background px-4 lg:px-6 py-3 shrink-0">
        <div className="flex items-center gap-3 min-w-0">
          <Button variant="ghost" size="icon" onClick={() => router.push('/documents')} className="h-8 w-8 shrink-0">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-base font-semibold truncate">{document?.filename}</h2>
              <StatusBadge status={liveStatus as any} />
            </div>
            <p className="text-xs text-muted-foreground">
              Review and edit extracted data before finalizing
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {confidence && (
            <div className="hidden sm:flex items-center gap-2 mr-2">
              <span className="text-xs text-muted-foreground">Overall confidence:</span>
              <ConfidenceBadge confidence={confidence.overall} />
            </div>
          )}
          <Button variant="destructive" size="sm" onClick={handleDelete} className="gap-2">
            <Trash2 className="h-3.5 w-3.5" />
            Delete
          </Button>
        </div>
      </div>

      {isProcessing && (
        <div className="mx-4 lg:mx-6 mt-4 flex items-center gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800 dark:border-blue-800 dark:bg-blue-950 dark:text-blue-200">
          <RefreshCw className="h-4 w-4 animate-spin" />
          <div>
            <p className="font-medium">Processing in progress</p>
            <p className="text-xs opacity-80">Extraction data will appear once complete</p>
          </div>
        </div>
      )}

      <div className="flex-1 overflow-y-auto p-4 lg:p-6">
        <ReviewEditor
          document={document}
          extraction={extraction}
          isLoading={extLoading}
          onSave={handleSave}
          readOnly={isProcessing}
        />
      </div>
    </div>
  );
}

export default function ReviewPage() {
  return (
    <Suspense fallback={<LoadingState title="Loading review..." />}>
      <ReviewContent />
    </Suspense>
  );
}

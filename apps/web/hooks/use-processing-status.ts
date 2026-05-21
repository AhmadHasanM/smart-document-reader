'use client';

import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { ProcessingStatusResponse } from '@smart-doc/shared';

const POLL_INTERVALS = {
  PROCESSING: 2000,
  DEFAULT: 30000,
} as const;

export function useProcessingStatus(documentId: string | null) {
  return useQuery<ProcessingStatusResponse>({
    queryKey: ['processing-status', documentId],
    queryFn: () => api.documents.processingStatus(documentId!),
    enabled: !!documentId,
    refetchInterval: (query) => {
      const data = query.state.data;
      if (!data) return POLL_INTERVALS.DEFAULT;
      if (data.status === 'processing' || data.status === 'pending') {
        return POLL_INTERVALS.PROCESSING;
      }
      return false;
    },
    refetchIntervalInBackground: true,
  });
}

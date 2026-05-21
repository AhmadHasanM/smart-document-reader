'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Extraction } from '@smart-doc/shared';

export function useExtraction(documentId: string | null, processingStatus?: string | null) {
  return useQuery<Extraction | null>({
    queryKey: ['extraction', documentId],
    queryFn: async () => {
      try {
        return await api.extraction.get(documentId!);
      } catch (error: unknown) {
        const err = error as { status?: number };
        if (err?.status === 404) return null;
        throw error;
      }
    },
    enabled: !!documentId,
    refetchInterval: (query) => {
      if (query.state.data) return false;
      if (processingStatus === 'failed') return false;
      return 2000;
    },
    retry: 3,
    retryDelay: 2000,
  });
}

export function useUpdateExtraction() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      documentId,
      data,
    }: {
      documentId: string;
      data: Record<string, unknown>;
    }) => api.extraction.update(documentId, data),
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['extraction', variables.documentId],
      });
      queryClient.invalidateQueries({ queryKey: ['document', variables.documentId] });
    },
  });
}

'use client';

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import type { Document, PaginatedResponse } from '@smart-doc/shared';

export function useDocuments(params?: {
  page?: number;
  limit?: number;
  status?: string;
  search?: string;
  startDate?: string;
  endDate?: string;
}) {
  return useQuery<PaginatedResponse<Document>>({
    queryKey: ['documents', params],
    queryFn: () => api.documents.list(params),
  });
}

export function useDocument(id: string | null) {
  return useQuery<Document>({
    queryKey: ['document', id],
    queryFn: () => api.documents.get(id!),
    enabled: !!id,
  });
}

export function useDeleteDocument() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => api.documents.delete(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
  });
}

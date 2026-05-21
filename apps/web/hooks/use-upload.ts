'use client';

import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { useDocumentStore } from '@/stores/document-store';

export function useUpload() {
  const [progress, setProgress] = useState<number>(0);
  const queryClient = useQueryClient();
  const addToUploadQueue = useDocumentStore((s) => s.addToUploadQueue);
  const removeFromUploadQueue = useDocumentStore((s) => s.removeFromUploadQueue);

  const mutation = useMutation({
    mutationFn: async (file: File) => {
      addToUploadQueue(file.name);
      setProgress(0);
      const result = await api.upload.uploadFile(file);
      setProgress(100);
      return result;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
    },
    onSettled: (_data, _error, file) => {
      removeFromUploadQueue(file.name);
      setProgress(0);
    },
  });

  return {
    upload: mutation.mutateAsync,
    isUploading: mutation.isPending,
    progress,
    error: mutation.error,
  };
}

import { create } from 'zustand';
import type { Document } from '@smart-doc/shared';

interface DocumentState {
  selectedDocument: Document | null;
  selectedIds: Set<string>;
  uploadProgress: number | null;
  uploadQueue: string[];

  setSelectedDocument: (document: Document | null) => void;
  toggleSelection: (id: string) => void;
  selectAll: (ids: string[]) => void;
  clearSelection: () => void;
  setUploadProgress: (progress: number | null) => void;
  addToUploadQueue: (id: string) => void;
  removeFromUploadQueue: (id: string) => void;
}

export const useDocumentStore = create<DocumentState>((set) => ({
  selectedDocument: null,
  selectedIds: new Set(),
  uploadProgress: null,
  uploadQueue: [],

  setSelectedDocument: (document) => set({ selectedDocument: document }),

  toggleSelection: (id) =>
    set((state) => {
      const next = new Set(state.selectedIds);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return { selectedIds: next };
    }),

  selectAll: (ids: string[]) => set({ selectedIds: new Set(ids) }),

  clearSelection: () => set({ selectedIds: new Set() }),

  setUploadProgress: (progress) => set({ uploadProgress: progress }),

  addToUploadQueue: (id) =>
    set((state) => ({
      uploadQueue: [...state.uploadQueue, id],
    })),

  removeFromUploadQueue: (id) =>
    set((state) => ({
      uploadQueue: state.uploadQueue.filter((qid) => qid !== id),
    })),
}));

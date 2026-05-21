import type {
  ApiResponse,
  PaginatedResponse,
  Document,
  ProcessingStatusResponse,
  Extraction,
  ExportRequest,
  UploadResponse,
} from '@smart-doc/shared';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8787';

class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

async function request<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const url = `${API_URL}${endpoint}`;
  const response = await fetch(url, {
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
    ...options,
  });

  const json: ApiResponse<T> = await response.json();

  if (!response.ok || !json.success) {
    throw new ApiError(
      response.status,
      json.error?.code || 'UNKNOWN',
      json.error?.message || 'An unexpected error occurred',
      json.error?.details,
    );
  }

  return json.data as T;
}

async function requestFull<T>(endpoint: string, options?: RequestInit): Promise<ApiResponse<T>> {
  const url = `${API_URL}${endpoint}`;
  const response = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...options?.headers },
    ...options,
  });
  const json: ApiResponse<T> = await response.json();
  if (!response.ok || !json.success) {
    throw new ApiError(
      response.status,
      json.error?.code || 'UNKNOWN',
      json.error?.message || 'An unexpected error occurred',
      json.error?.details,
    );
  }
  return json;
}

export const api = {
  documents: {
    async list(params?: {
      page?: number;
      limit?: number;
      status?: string;
      search?: string;
      startDate?: string;
      endDate?: string;
    }): Promise<PaginatedResponse<Document>> {
      const searchParams = new URLSearchParams();
      if (params?.page) searchParams.set('page', String(params.page));
      if (params?.limit) searchParams.set('limit', String(params.limit));
      if (params?.status) searchParams.set('status', params.status);
      if (params?.search) searchParams.set('search', params.search);
      if (params?.startDate) searchParams.set('startDate', params.startDate);
      if (params?.endDate) searchParams.set('endDate', params.endDate);
      const qs = searchParams.toString();
      return requestFull<Document[]>(`/documents${qs ? `?${qs}` : ''}`) as Promise<PaginatedResponse<Document>>;
    },

    get(id: string): Promise<Document> {
      return request(`/documents/${id}`);
    },

    delete(id: string): Promise<void> {
      return request(`/documents/${id}`, { method: 'DELETE' });
    },

    processingStatus(id: string): Promise<ProcessingStatusResponse> {
      return request(`/documents/${id}/status`);
    },
  },

  upload: {
    getUrl(filename: string, fileType: string, fileSize: number): Promise<UploadResponse> {
      return request('/upload/request', {
        method: 'POST',
        body: JSON.stringify({ filename, fileType, fileSize }),
      });
    },

    async uploadFile(file: File): Promise<{ id: string }> {
      const { documentId, uploadUrl } = await this.getUrl(
        file.name,
        file.type,
        file.size,
      );

      if (uploadUrl.includes('/upload/') && uploadUrl.endsWith('/file')) {
        await fetch(uploadUrl, {
          method: 'PUT',
          body: file,
        });
      } else {
        await fetch(uploadUrl, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': file.type },
        });
      }

      // Fire-and-forget processing; use the documentId from getUrl since
      // POST /process returns { queued, documentId }, not a Document.
      await request(`/documents/${documentId}/process`, {
        method: 'POST',
      });

      return { id: documentId };
    },
  },

  extraction: {
    get(documentId: string): Promise<Extraction> {
      return request(`/documents/${documentId}/extraction`);
    },

    update(documentId: string, data: Record<string, unknown>): Promise<Extraction> {
      return request(`/review/${documentId}`, {
        method: 'PUT',
        body: JSON.stringify(data),
      });
    },
  },

  export_: {
    async preview(documentIds: string[]): Promise<Array<{ id: string; filename: string; receiptCount: number }>> {
      return request('/export/preview', {
        method: 'POST',
        body: JSON.stringify({ documentIds }),
      });
    },

    async download(req: ExportRequest): Promise<void> {
      const url = `${API_URL}/export`;
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      });

      if (!response.ok) {
        let code = 'EXPORT_FAILED';
        let message = 'Export failed';
        try {
          const json = await response.json();
          code = json?.error?.code || code;
          message = json?.error?.message || message;
        } catch {}
        throw new ApiError(response.status, code, message);
      }

      const blob = await response.blob();
      const disposition = response.headers.get('Content-Disposition') || '';
      const match = disposition.match(/filename="?(.+?)"?$/);
      const dateStr = new Date().toISOString().split('T')[0];
      const ext = req.format === 'csv' ? 'csv' : 'xlsx';
      const filename = match?.[1] || `export-${dateStr}.${ext}`;

      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = objectUrl;
      anchor.download = filename;
      document.body.appendChild(anchor);
      anchor.click();
      document.body.removeChild(anchor);
      URL.revokeObjectURL(objectUrl);
    },
  },
};

'use client';

import { useCallback } from 'react';
import { useDropzone } from 'react-dropzone';
import { cn } from '@/lib/utils';
import { Upload, File, X, AlertCircle } from 'lucide-react';

interface UploadDropzoneProps {
  onUpload: (file: File) => Promise<void>;
  isUploading: boolean;
  progress: number;
  acceptedFileTypes?: string[];
  maxSize?: number;
}

export function UploadDropzone({
  onUpload,
  isUploading,
  progress,
  acceptedFileTypes = ['image/jpeg', 'image/png', 'image/tiff', 'image/webp', 'application/pdf'],
  maxSize = 52428800,
}: UploadDropzoneProps) {
  const onDrop = useCallback(
    async (acceptedFiles: File[]) => {
      if (acceptedFiles.length > 0) {
        await onUpload(acceptedFiles[0]);
      }
    },
    [onUpload],
  );

  const { getRootProps, getInputProps, isDragActive, isDragReject, acceptedFiles, fileRejections } =
    useDropzone({
      onDrop,
      accept: acceptedFileTypes.reduce(
        (acc, type) => ({ ...acc, [type]: [] }),
        {} as Record<string, string[]>,
      ),
      maxSize,
      maxFiles: 1,
      disabled: isUploading,
    });

  const file = acceptedFiles[0];

  return (
    <div className="space-y-4">
      <div
        {...getRootProps()}
        className={cn(
          'relative flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-12 transition-all',
          isDragActive && !isDragReject && 'border-primary bg-primary/5 scale-[1.01]',
          isDragReject && 'border-destructive bg-destructive/5',
          isUploading && 'pointer-events-none opacity-50',
          !isDragActive && 'border-muted-foreground/20 hover:border-muted-foreground/40 hover:bg-muted/30',
        )}
      >
        <input {...getInputProps()} />
        <div className="flex flex-col items-center gap-3 text-center">
          <div className="rounded-2xl bg-primary/10 p-4">
            <Upload className="h-8 w-8 text-primary" />
          </div>
          {isDragActive ? (
            <p className="text-lg font-semibold">Drop your file here</p>
          ) : (
            <>
              <div>
                <p className="text-lg font-semibold">Drag & drop your document here</p>
                <p className="mt-1 text-sm text-muted-foreground">
                  or click to browse files
                </p>
              </div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1 text-xs text-muted-foreground">
                <AlertCircle className="h-3 w-3" />
                JPEG, PNG, TIFF, WebP, PDF &mdash; Max 50MB
              </span>
            </>
          )}
        </div>
      </div>

      {fileRejections.length > 0 && (
        <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-950 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {fileRejections[0].errors[0]?.message || 'File type or size not supported'}
        </div>
      )}

      {file && !isUploading && (
        <div className="flex items-center gap-3 rounded-xl border bg-card p-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10">
            <File className="h-5 w-5 text-primary" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="truncate text-sm font-medium">{file.name}</p>
            <p className="text-xs text-muted-foreground">
              {(file.size / 1024 / 1024).toFixed(2)} MB
            </p>
          </div>
          <button
            onClick={() => { /* clear logic handled by dropzone */ }}
            className="flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted transition-colors"
          >
            <X className="h-4 w-4 text-muted-foreground" />
          </button>
        </div>
      )}

      {isUploading && (
        <div className="space-y-2 rounded-xl border bg-card p-4">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-2">
              <div className="h-2 w-2 rounded-full bg-primary animate-pulse" />
              <span className="font-medium">Uploading...</span>
            </div>
            <span className="font-medium text-muted-foreground">{progress}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-500 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="text-xs text-muted-foreground">
            Please wait while your file is being uploaded
          </p>
        </div>
      )}
    </div>
  );
}

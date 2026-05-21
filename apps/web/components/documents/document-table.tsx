'use client';

import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { StatusBadge } from '@/components/shared/status-badge';
import { ConfidenceBadge } from '@/components/shared/confidence-badge';
import { Button } from '@/components/ui/button';
import { formatDate, formatFileSize } from '@/lib/utils';
import { Trash2, ExternalLink, FileText, FileImage, File, Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Document } from '@smart-doc/shared';

interface DocumentTableProps {
  documents: Document[];
  onSelect?: (document: Document) => void;
  onDelete?: (id: string) => void;
  isLoading?: boolean;
  selectedIds?: Set<string>;
  onSelectAll?: () => void;
  onClearSelection?: () => void;
}

function getFileIcon(fileType: string | null | undefined) {
  if (!fileType) return File;
  if (fileType.includes('pdf')) return FileText;
  if (fileType.includes('image') || fileType.includes('tiff') || fileType.includes('webp')) return FileImage;
  return File;
}

export function DocumentTable({
  documents,
  onSelect,
  onDelete,
  isLoading,
  selectedIds,
  onSelectAll,
  onClearSelection,
}: DocumentTableProps) {
  const isSelectMode = !!selectedIds;
  const allSelected = isSelectMode && documents.length > 0 && documents.every((d) => selectedIds!.has(d.id));
  const someSelected = isSelectMode && documents.some((d) => selectedIds!.has(d.id));

  if (isLoading) {
    return (
      <div className="space-y-1 p-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="h-12 animate-pulse rounded-lg bg-muted/50" />
        ))}
      </div>
    );
  }

  if (documents.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center">
        <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted">
          <FileText className="h-6 w-6 text-muted-foreground/50" />
        </div>
        <p className="text-base font-medium">No documents found</p>
        <p className="mt-1 text-sm text-muted-foreground">
          Try adjusting your search or upload a new document
        </p>
      </div>
    );
  }

  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {isSelectMode && (
            <TableHead className="w-10 pl-4">
              <button
                onClick={() => {
                  if (allSelected) {
                    onClearSelection?.();
                  } else {
                    onSelectAll?.();
                  }
                }}
                className="flex h-5 w-5 items-center justify-center rounded border border-muted-foreground/30 transition-colors hover:border-muted-foreground/50"
              >
                {allSelected && <Check className="h-3.5 w-3.5 text-primary" />}
                {!allSelected && someSelected && (
                  <div className="h-2 w-2 rounded-sm bg-muted-foreground/50" />
                )}
              </button>
            </TableHead>
          )}
          <TableHead className={cn(!isSelectMode && 'pl-6')}>Name</TableHead>
          <TableHead>Type</TableHead>
          <TableHead>Size</TableHead>
          <TableHead>Status</TableHead>
          <TableHead>Confidence</TableHead>
          <TableHead>Uploaded</TableHead>
          {onDelete && <TableHead className="w-20 pr-6 text-right">Actions</TableHead>}
        </TableRow>
      </TableHeader>
      <TableBody>
        {documents.map((doc) => {
          const FileIcon = getFileIcon(doc.fileType);
          const isSelected = selectedIds?.has(doc.id);

          return (
            <TableRow
              key={doc.id}
              className={cn(
                'group cursor-pointer transition-all duration-200',
                isSelected
                  ? 'bg-primary/10 hover:bg-primary/15'
                  : 'hover:bg-muted/50',
                isSelected && 'border-l-2 border-l-primary/40',
              )}
              onClick={() => onSelect?.(doc)}
            >
              {isSelectMode && (
                <TableCell className="w-10 pl-4">
                  <div
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded border transition-all duration-200',
                      isSelected
                        ? 'border-primary bg-primary text-primary-foreground'
                        : 'border-muted-foreground/30 group-hover:border-muted-foreground/50',
                    )}
                  >
                    {isSelected && <Check className="h-3.5 w-3.5 animate-in zoom-in-50 duration-200" />}
                  </div>
                </TableCell>
              )}
              <TableCell className={cn(!isSelectMode && 'pl-6')}>
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                    <FileIcon className="h-4 w-4 text-muted-foreground" />
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium max-w-[200px] lg:max-w-[300px]">
                      {doc.filename}
                    </p>
                    {doc.documentType && (
                      <p className="text-[11px] text-muted-foreground capitalize">{doc.documentType}</p>
                    )}
                  </div>
                </div>
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {doc.fileType?.split('/').pop()?.toUpperCase() || '-'}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {formatFileSize(doc.fileSize)}
              </TableCell>
              <TableCell>
                <StatusBadge status={doc.status} />
              </TableCell>
              <TableCell>
                <ConfidenceBadge confidence={doc.confidence} />
              </TableCell>
              <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                {formatDate(doc.createdAt)}
              </TableCell>
              {onDelete && (
                <TableCell className="pr-6 text-right">
                  <div className="flex items-center justify-end gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelect?.(doc);
                      }}
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-muted-foreground hover:text-destructive"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDelete(doc.id);
                      }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
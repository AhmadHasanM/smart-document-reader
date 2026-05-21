'use client';

import { useState } from 'react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Download, FileSpreadsheet, FileText, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ExportDialogProps {
  selectedCount: number;
  onExport: (format: 'csv' | 'excel') => Promise<void>;
  isExporting: boolean;
}

export function ExportDialog({ selectedCount, onExport, isExporting }: ExportDialogProps) {
  const [open, setOpen] = useState(false);
  const [selectedFormat, setSelectedFormat] = useState<'csv' | 'excel' | null>(null);

  const handleExport = async (format: 'csv' | 'excel') => {
    await onExport(format);
    setOpen(false);
    setSelectedFormat(null);
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={selectedCount === 0} className="gap-2">
          <Download className="h-4 w-4" />
          Export ({selectedCount})
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Export Documents</DialogTitle>
          <DialogDescription>
            Choose a format to export {selectedCount} document{selectedCount !== 1 ? 's' : ''}.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-2 gap-4 py-4">
          <button
            onClick={() => handleExport('csv')}
            disabled={isExporting}
            className={cn(
              'flex flex-col items-center gap-3 rounded-xl border p-6 transition-all',
              'hover:border-primary/50 hover:bg-accent',
              'disabled:opacity-50 disabled:cursor-not-allowed',
            )}
          >
            <FileText className="h-8 w-8 text-primary" />
            <div className="text-center">
              <p className="font-medium">CSV</p>
              <p className="text-xs text-muted-foreground">Comma-separated values</p>
            </div>
          </button>
          <button
            onClick={() => handleExport('excel')}
            disabled={isExporting}
            className={cn(
              'flex flex-col items-center gap-3 rounded-xl border p-6 transition-all',
              'hover:border-emerald-500/50 hover:bg-accent',
              'disabled:opacity-50 disabled:cursor-not-allowed',
            )}
          >
            <FileSpreadsheet className="h-8 w-8 text-emerald-500" />
            <div className="text-center">
              <p className="font-medium">Excel</p>
              <p className="text-xs text-muted-foreground">.xlsx format</p>
            </div>
          </button>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

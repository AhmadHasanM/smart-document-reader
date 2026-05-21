'use client';

import { useRouter } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { UploadDropzone } from '@/components/upload/upload-dropzone';
import { useUpload } from '@/hooks/use-upload';
import { useToast } from '@/hooks/use-toast';
import { Upload, FileText, Scan, Brain, Download } from 'lucide-react';

export default function UploadPage() {
  const router = useRouter();
  const { upload, isUploading, progress } = useUpload();
  const { toast } = useToast();

  const handleUpload = async (file: File) => {
    try {
      const result = await upload(file);
      toast({
        title: 'Upload successful',
        description: `${file.name} has been uploaded and is being processed.`,
      });
      router.push(`/review?documentId=${result.id}`);
    } catch (error) {
      toast({
        title: 'Upload failed',
        description: error instanceof Error ? error.message : 'Failed to upload file',
        variant: 'destructive',
      });
    }
  };

  const steps = [
    {
      icon: Upload,
      title: 'Upload',
      description: 'Upload your document in PDF or image format',
    },
    {
      icon: Scan,
      title: 'OCR Processing',
      description: 'AI extracts text from your document',
    },
    {
      icon: Brain,
      title: 'AI Structuring',
      description: 'Intelligent field extraction with confidence scoring',
    },
    {
      icon: Download,
      title: 'Export',
      description: 'Export structured data as CSV or Excel',
    },
  ];

  return (
    <div className="p-4 lg:p-6 space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Upload Document</h2>
        <p className="text-sm text-muted-foreground">
          Upload receipts, invoices, or financial documents for AI-powered extraction
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Choose a file</CardTitle>
              <CardDescription>
                Supported formats: JPEG, PNG, TIFF, WebP, PDF (max 50MB)
              </CardDescription>
            </CardHeader>
            <CardContent>
              <UploadDropzone
                onUpload={handleUpload}
                isUploading={isUploading}
                progress={progress}
              />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>How it works</CardTitle>
            </CardHeader>
            <CardContent className="space-y-0">
              {steps.map((step, i) => {
                const Icon = step.icon;
                return (
                  <div key={step.title} className="flex gap-3 pb-4 last:pb-0">
                    <div className="relative flex flex-col items-center">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      {i < steps.length - 1 && (
                        <div className="mt-1 h-full w-px bg-border" />
                      )}
                    </div>
                    <div className="pb-2">
                      <p className="text-sm font-medium">{step.title}</p>
                      <p className="text-xs text-muted-foreground">{step.description}</p>
                    </div>
                  </div>
                );
              })}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Supported files</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2">
              <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span>PDF Documents</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span>JPEG / PNG Images</span>
              </div>
              <div className="flex items-center gap-2 rounded-lg bg-muted/50 px-3 py-2 text-sm">
                <FileText className="h-4 w-4 text-muted-foreground" />
                <span>TIFF / WebP</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

'use client';

import { useDocuments } from '@/hooks/use-documents';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/shared/status-badge';
import { ConfidenceBadge } from '@/components/shared/confidence-badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import {
  FileText,
  AlertTriangle,
  CheckCircle,
  Clock,
  ArrowRight,
  Upload,
  FileSearch,
} from 'lucide-react';

export default function DashboardPage() {
  const { data, isLoading } = useDocuments({ limit: 5 });

  const documents = data?.data || [];

  const stats = [
    {
      label: 'Total Documents',
      value: documents.length,
      icon: FileText,
      color: 'text-blue-500',
      bg: 'bg-blue-50 dark:bg-blue-950/50',
      iconBg: 'bg-blue-100 dark:bg-blue-900',
    },
    {
      label: 'Completed',
      value: documents.filter((d) => d.status === 'completed').length,
      icon: CheckCircle,
      color: 'text-emerald-500',
      bg: 'bg-emerald-50 dark:bg-emerald-950/50',
      iconBg: 'bg-emerald-100 dark:bg-emerald-900',
    },
    {
      label: 'Processing',
      value: documents.filter((d) => d.status === 'pending' || d.status === 'processing').length,
      icon: Clock,
      color: 'text-amber-500',
      bg: 'bg-amber-50 dark:bg-amber-950/50',
      iconBg: 'bg-amber-100 dark:bg-amber-900',
    },
    {
      label: 'Needs Review',
      value: documents.filter((d) => d.status === 'review_required').length,
      icon: AlertTriangle,
      color: 'text-red-500',
      bg: 'bg-red-50 dark:bg-red-950/50',
      iconBg: 'bg-red-100 dark:bg-red-900',
    },
  ];

  return (
    <div className="p-4 lg:p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Dashboard</h2>
          <p className="text-sm text-muted-foreground">Overview of your document processing</p>
        </div>
        <Button asChild className="gap-2">
          <Link href="/upload">
            <Upload className="h-4 w-4" />
            Upload Document
          </Link>
        </Button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => {
          const Icon = stat.icon;
          return (
            <Card key={stat.label} className="stat-card-gradient">
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {stat.label}
                </CardTitle>
                <div className={`rounded-xl p-2 ${stat.iconBg}`}>
                  <Icon className={`h-4 w-4 ${stat.color}`} />
                </div>
              </CardHeader>
              <CardContent>
                {isLoading ? (
                  <Skeleton className="h-8 w-16" />
                ) : (
                  <p className="text-2xl font-bold">{stat.value}</p>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Recent Documents</CardTitle>
            <p className="text-sm text-muted-foreground mt-0.5">Your most recently uploaded documents</p>
          </div>
          <Button variant="outline" size="sm" asChild className="gap-2">
            <Link href="/documents">
              View All
              <ArrowRight className="h-3 w-3" />
            </Link>
          </Button>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-lg" />
              ))}
            </div>
          ) : documents.length === 0 ? (
            <div className="flex flex-col items-center py-12 text-center">
              <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-muted">
                <FileSearch className="h-6 w-6 text-muted-foreground/50" />
              </div>
              <p className="text-base font-medium">No documents yet</p>
              <p className="mt-1 text-sm text-muted-foreground">
                Upload your first document to get started with AI-powered extraction
              </p>
              <Button asChild className="mt-4 gap-2">
                <Link href="/upload">
                  <Upload className="h-4 w-4" />
                  Upload Document
                </Link>
              </Button>
            </div>
          ) : (
            <div className="divide-y rounded-lg border">
              {documents.map((doc) => (
                <Link
                  key={doc.id}
                  href={`/review?documentId=${doc.id}`}
                  className="flex items-center justify-between px-4 py-3 transition-colors hover:bg-muted/50"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium">{doc.filename}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(doc.createdAt).toLocaleDateString('en-US', {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ConfidenceBadge confidence={doc.confidence} />
                    <StatusBadge status={doc.status} />
                  </div>
                </Link>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

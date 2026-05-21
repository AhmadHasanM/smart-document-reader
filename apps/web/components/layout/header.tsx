'use client';

import { usePathname } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { useUiStore } from '@/stores/ui-store';
import { Bell, Settings, PanelLeftOpen, PanelLeftClose, FileSearch } from 'lucide-react';

const pageTitles: Record<string, string> = {
  '/dashboard': 'Dashboard',
  '/upload': 'Upload Document',
  '/documents': 'Documents',
  '/review': 'Review Extraction',
  '/export': 'Export Data',
};

const pageDescriptions: Record<string, string> = {
  '/dashboard': 'Overview of your document processing',
  '/upload': 'Upload receipts, invoices, or financial documents for AI extraction',
  '/documents': 'View and manage your uploaded documents',
  '/review': 'Review and edit extracted data before finalizing',
  '/export': 'Export your document data as CSV or Excel',
};

export function Header() {
  const pathname = usePathname();
  const { sidebarOpen, toggleSidebar } = useUiStore();

  const basePath = '/' + (pathname.split('/')[1] || 'dashboard');
  const title = pageTitles[basePath] || 'Smart Document Reader';
  const description = pageDescriptions[basePath] || '';

  const isReviewPage = pathname.startsWith('/review');

  return (
    <header className="flex h-14 items-center justify-between border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 px-4 lg:px-6 shrink-0">
      <div className="flex items-center gap-3">
        <Button
          variant="ghost"
          size="icon"
          onClick={toggleSidebar}
          className="hidden md:inline-flex h-8 w-8"
        >
          {sidebarOpen ? (
            <PanelLeftClose className="h-4 w-4" />
          ) : (
            <PanelLeftOpen className="h-4 w-4" />
          )}
        </Button>
        <div className="flex items-center gap-2 md:hidden">
          <div className="flex h-7 w-7 items-center justify-center rounded-md bg-primary">
            <FileSearch className="h-3.5 w-3.5 text-primary-foreground" />
          </div>
          <span className="text-sm font-semibold">DocReader</span>
        </div>
        <div className="hidden sm:block">
          <h1 className="text-base font-semibold">{title}</h1>
          {description && (
            <p className="text-xs text-muted-foreground">{description}</p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1">
        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
          <Bell className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground">
          <Settings className="h-4 w-4" />
        </Button>
      </div>
    </header>
  );
}

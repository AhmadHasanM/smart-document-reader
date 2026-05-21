'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Separator } from '@/components/ui/separator';
import { useUiStore } from '@/stores/ui-store';
import {
  LayoutDashboard,
  Upload,
  FileText,
  FileCheck,
  Download,
  ChevronLeft,
  FileSearch,
  X,
  ChevronDown,
} from 'lucide-react';
import { useState } from 'react';

const navGroups = [
  {
    label: 'Main',
    items: [
      { href: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
      { href: '/upload', label: 'Upload', icon: Upload },
    ],
  },
  {
    label: 'Documents',
    items: [
      { href: '/documents', label: 'All Documents', icon: FileText },
      { href: '/review', label: 'Review', icon: FileCheck },
    ],
  },
  {
    label: 'Export',
    items: [
      { href: '/export', label: 'Export Data', icon: Download },
    ],
  },
];

export function Sidebar() {
  const pathname = usePathname();
  const { sidebarOpen, toggleSidebar } = useUiStore();

  const isActive = (href: string) => {
    if (href === '/dashboard') return pathname === href;
    return pathname.startsWith(href);
  };

  const handleNavClick = () => {
    if (window.innerWidth < 768) {
      toggleSidebar();
    }
  };

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 md:hidden"
          onClick={toggleSidebar}
        />
      )}
      <aside
        className={cn(
          'flex flex-col border-r bg-sidebar text-sidebar-foreground transition-all duration-300 z-40',
          sidebarOpen
            ? 'w-64 fixed inset-y-0 left-0 md:relative md:inset-auto'
            : 'w-0 md:w-16 overflow-hidden md:overflow-visible',
        )}
      >
        <div className="flex h-14 items-center justify-between px-4 shrink-0">
          {sidebarOpen && (
            <Link href="/dashboard" className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
                <FileSearch className="h-4 w-4 text-primary-foreground" />
              </div>
              <span className="font-semibold tracking-tight">DocReader</span>
            </Link>
          )}
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleSidebar}
            className={cn(
              'text-sidebar-foreground/60 hover:text-sidebar-foreground',
              !sidebarOpen && 'mx-auto',
            )}
          >
            {sidebarOpen ? (
              <X className="h-4 w-4 md:hidden" />
            ) : null}
            <ChevronLeft
              className={cn(
                'h-4 w-4 transition-transform hidden md:block',
                !sidebarOpen && 'rotate-180',
              )}
            />
          </Button>
        </div>
        <Separator className="bg-sidebar-border" />
        <nav className="flex-1 space-y-4 overflow-y-auto p-3">
          {navGroups.map((group) => (
            <div key={group.label}>
              {sidebarOpen && (
                <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
                  {group.label}
                </p>
              )}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={handleNavClick}
                      className={cn(
                        'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-all',
                        active
                          ? 'bg-sidebar-accent text-sidebar-foreground shadow-sm'
                          : 'text-sidebar-foreground/60 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground',
                        !sidebarOpen && 'justify-center px-2',
                      )}
                    >
                      <Icon className={cn('h-4 w-4 shrink-0', active && 'text-primary')} />
                      {sidebarOpen && <span>{item.label}</span>}
                      {active && sidebarOpen && (
                        <div className="ml-auto h-1.5 w-1.5 rounded-full bg-primary" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
        <Separator className="bg-sidebar-border" />
        <div className={cn('shrink-0', sidebarOpen ? 'p-4' : 'p-2')}>
          {sidebarOpen ? (
            <div className="rounded-lg bg-sidebar-accent/50 p-3">
              <p className="text-[11px] font-medium text-sidebar-foreground/60">
                Smart Document Reader
              </p>
              <p className="text-[10px] text-sidebar-foreground/40">v0.1.0</p>
            </div>
          ) : null}
        </div>
      </aside>
    </>
  );
}

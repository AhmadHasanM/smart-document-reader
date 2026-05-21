import { cn } from '@/lib/utils';
import type { DocumentStatus } from '@smart-doc/shared';
import { Clock, CheckCircle, AlertTriangle, XCircle, Loader2 } from 'lucide-react';

const statusConfig: Record<
  DocumentStatus,
  { label: string; color: string; bg: string; dot: string; icon?: typeof Clock }
> = {
  pending: {
    label: 'Pending',
    color: 'text-gray-700 dark:text-gray-300',
    bg: 'bg-gray-100 dark:bg-gray-800',
    dot: 'bg-gray-400',
    icon: Clock,
  },
  processing: {
    label: 'Processing',
    color: 'text-blue-700 dark:text-blue-300',
    bg: 'bg-blue-100 dark:bg-blue-900/50',
    dot: 'bg-blue-500',
    icon: Loader2,
  },
  completed: {
    label: 'Completed',
    color: 'text-emerald-700 dark:text-emerald-300',
    bg: 'bg-emerald-100 dark:bg-emerald-900/50',
    dot: 'bg-emerald-500',
    icon: CheckCircle,
  },
  failed: {
    label: 'Failed',
    color: 'text-red-700 dark:text-red-300',
    bg: 'bg-red-100 dark:bg-red-900/50',
    dot: 'bg-red-500',
    icon: XCircle,
  },
  review_required: {
    label: 'Review Required',
    color: 'text-amber-700 dark:text-amber-300',
    bg: 'bg-amber-100 dark:bg-amber-900/50',
    dot: 'bg-amber-500',
    icon: AlertTriangle,
  },
};

interface StatusBadgeProps {
  status: DocumentStatus;
  size?: 'sm' | 'md';
}

export function StatusBadge({ status, size = 'sm' }: StatusBadgeProps) {
  const config = statusConfig[status] || statusConfig.pending;
  const Icon = config.icon;

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium',
        config.bg,
        config.color,
        size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs',
      )}
    >
      {Icon && (
        <Icon
          className={cn(
            'h-3 w-3',
            status === 'processing' && 'animate-spin',
          )}
        />
      )}
      {config.label}
    </span>
  );
}

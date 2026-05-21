import { confidenceToLevel } from '@/lib/utils';
import { cn } from '@/lib/utils';
import { CheckCircle, AlertTriangle, AlertCircle } from 'lucide-react';

interface ConfidenceBadgeProps {
  confidence: number | null;
  showValue?: boolean;
  size?: 'sm' | 'md';
}

const config = {
  high: {
    color: 'text-emerald-700 dark:text-emerald-300',
    bg: 'bg-emerald-100 dark:bg-emerald-900/50',
    dot: 'bg-emerald-500',
    icon: CheckCircle,
    label: 'High',
  },
  medium: {
    color: 'text-amber-700 dark:text-amber-300',
    bg: 'bg-amber-100 dark:bg-amber-900/50',
    dot: 'bg-amber-500',
    icon: AlertTriangle,
    label: 'Medium',
  },
  low: {
    color: 'text-red-700 dark:text-red-300',
    bg: 'bg-red-100 dark:bg-red-900/50',
    dot: 'bg-red-500',
    icon: AlertCircle,
    label: 'Low',
  },
};

export function ConfidenceBadge({ confidence, showValue = true, size = 'sm' }: ConfidenceBadgeProps) {
  const level = confidenceToLevel(confidence);
  const c = config[level];

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full font-medium',
        c.bg,
        c.color,
        size === 'sm' ? 'px-2.5 py-0.5 text-[11px]' : 'px-3 py-1 text-xs',
      )}
    >
      {c.icon && <c.icon className="h-3 w-3" />}
      {showValue && confidence !== null
        ? `${(confidence * 100).toFixed(0)}%`
        : c.label}
    </span>
  );
}

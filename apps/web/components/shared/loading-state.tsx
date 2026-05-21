import { Skeleton } from '@/components/ui/skeleton';

interface LoadingStateProps {
  title?: string;
  description?: string;
}

export function LoadingState({ title, description }: LoadingStateProps) {
  return (
    <div className="p-4 lg:p-6 space-y-6">
      {(title || description) && (
        <div>
          {title && <Skeleton className="h-7 w-48" />}
          {description && <Skeleton className="mt-2 h-4 w-72" />}
        </div>
      )}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-xl" />
    </div>
  );
}

'use client';

import { ErrorState } from '@/components/shared/error-state';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex h-screen items-center justify-center p-4">
      <ErrorState
        title="Application Error"
        message={error.message || 'An unexpected error occurred'}
        onRetry={reset}
      />
    </div>
  );
}

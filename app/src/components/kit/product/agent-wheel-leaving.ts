'use client';

import { useEffect, useState } from 'react';

/** The last value, for a moment after it changed: the time for what it drew to leave. */
export function useLeaving<T>(value: T, ms: number): T | undefined {
  const [last, setLast] = useState(value);
  const [left, setLeft] = useState<{ value: T } | null>(null);
  if (last !== value) {
    setLast(value);
    setLeft(ms > 0 ? { value: last } : null);
  }
  useEffect(() => {
    if (!left) return;
    const timer = setTimeout(() => setLeft(null), ms);
    return () => clearTimeout(timer);
  }, [left, ms]);
  return left?.value;
}

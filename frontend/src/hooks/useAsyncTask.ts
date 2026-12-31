import { useState, useCallback, useRef } from 'react';

export interface AsyncState<T> {
  data: T | null;
  error: Error | null;
  isLoading: boolean;
  isSuccess: boolean;
  isError: boolean;
}

export interface AsyncTaskOptions<T> {
  onSuccess?: (data: T) => void;
  onError?: (error: Error) => void;
  onSettled?: () => void;
  immediate?: boolean;
}

export function useAsyncTask<T, TArgs extends unknown[] = []>(
  task: (...args: TArgs) => Promise<T>,
  options: AsyncTaskOptions<T> = {}
) {
  const [state, setState] = useState<AsyncState<T>>({
    data: null,
    error: null,
    isLoading: false,
    isSuccess: false,
    isError: false,
  });

  const abortControllerRef = useRef<AbortController | null>(null);

  const execute = useCallback(
    async (...args: TArgs) => {
      abortControllerRef.current?.abort();
      abortControllerRef.current = new AbortController();

      setState({ data: null, error: null, isLoading: true, isSuccess: false, isError: false });

      try {
        const data = await task(...args);
        setState({ data, error: null, isLoading: false, isSuccess: true, isError: false });
        options.onSuccess?.(data);
        return data;
      } catch (error) {
        if (error instanceof Error && error.name === 'AbortError') return;
        const err = error instanceof Error ? error : new Error(String(error));
        setState({ data: null, error: err, isLoading: false, isSuccess: false, isError: true });
        options.onError?.(err);
        throw err;
      } finally {
        options.onSettled?.();
      }
    },
    [task, options]
  );

  const cancel = useCallback(() => {
    abortControllerRef.current?.abort();
    setState((prev) => ({ ...prev, isLoading: false }));
  }, []);

  const reset = useCallback(() => {
    setState({ data: null, error: null, isLoading: false, isSuccess: false, isError: false });
  }, []);

  return { ...state, execute, cancel, reset };
}
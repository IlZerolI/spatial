import { useRef, useState, useCallback, useEffect } from 'react';
import type { WorkerMessage, WorkerResponse } from '@workers/types';

export function useWorker<TInput, TOutput>(
  workerUrl: string | URL,
  options?: { onMessage?: (data: TOutput) => void; onError?: (error: Error) => void }
) {
  const workerRef = useRef<Worker | null>(null);
  const [isReady, setIsReady] = useState(false);
  const [error, setError] = useState<Error | null>(null);
  const pendingRef = useRef<Map<string, (value: TOutput) => void>>(new Map());

  useEffect(() => {
    const worker = new Worker(workerUrl, { type: 'module' });
    workerRef.current = worker;

    worker.onmessage = (event: MessageEvent<WorkerResponse<TOutput>>) => {
      const { id, payload, error: workerError } = event.data;
      const resolver = pendingRef.current.get(id);
      if (resolver) {
        if (workerError) {
          resolver(Promise.reject(new Error(workerError)));
        } else {
          resolver(payload);
        }
        pendingRef.current.delete(id);
      }
      if (!workerError) options?.onMessage?.(payload);
    };

    worker.onerror = (err) => {
      setError(err);
      options?.onError?.(err);
    };

    worker.postMessage({ type: 'INIT', payload: null, id: 'init' });
    worker.onmessage = (e) => {
      if (e.data.type === 'READY') setIsReady(true);
    };

    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, [workerUrl]);

  const postMessage = useCallback(
    (type: string, payload: TInput): Promise<TOutput> => {
      return new Promise((resolve, reject) => {
        if (!workerRef.current || !isReady) {
          reject(new Error('Worker not ready'));
          return;
        }
        const id = crypto.randomUUID();
        pendingRef.current.set(id, resolve);
        workerRef.current.postMessage({ type, payload, id } as WorkerMessage<TInput>);
        setTimeout(() => {
          if (pendingRef.current.has(id)) {
            pendingRef.current.delete(id);
            reject(new Error('Worker timeout'));
          }
        }, 30000);
      });
    },
    [isReady]
  );

  const terminate = useCallback(() => {
    workerRef.current?.terminate();
    workerRef.current = null;
    setIsReady(false);
  }, []);

  return { postMessage, terminate, isReady, error };
}

export function createWorkerScript<TInput, TOutput>(
  handler: (input: TInput) => Promise<TOutput> | TOutput
): string {
  return `
    self.onmessage = async (event) => {
      const { type, payload, id } = event.data;
      try {
        const result = await (${handler.toString()})(payload);
        self.postMessage({ type, payload: result, id });
      } catch (error) {
        self.postMessage({ type, payload: null, id, error: error.message });
      }
    };
    self.postMessage({ type: 'READY' });
  `;
}
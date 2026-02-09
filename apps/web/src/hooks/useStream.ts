import { useState, useCallback, useRef } from 'react';

interface StreamEvent {
  type: 'token' | 'citation' | 'done' | 'error' | 'status';
  value?: string;
  message?: string;
  messageId?: string;
}

export function useStream() {
  const [streaming, setStreaming] = useState(false);
  const [content, setContent] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [messageId, setMessageId] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  const startStream = useCallback((runId: string) => {
    setStreaming(true);
    setContent('');
    setError(null);
    setMessageId(null);

    const controller = new AbortController();
    abortRef.current = controller;

    const eventSource = new EventSource(`/api/stream/${runId}`);

    eventSource.onmessage = (event) => {
      try {
        const data: StreamEvent = JSON.parse(event.data);

        switch (data.type) {
          case 'token':
            setContent(prev => prev + (data.value || ''));
            break;
          case 'citation':
            break;
          case 'done':
            setStreaming(false);
            setMessageId(data.messageId || null);
            eventSource.close();
            break;
          case 'error':
            setStreaming(false);
            setError(data.message || 'Unknown error');
            eventSource.close();
            break;
        }
      } catch {}
    };

    eventSource.onerror = () => {
      setStreaming(false);
      eventSource.close();
    };

    return () => {
      eventSource.close();
    };
  }, []);

  const reset = useCallback(() => {
    setStreaming(false);
    setContent('');
    setError(null);
    setMessageId(null);
  }, []);

  return { streaming, content, error, messageId, startStream, reset };
}

import { useState, useEffect, useRef } from 'react';
import { trpc } from '../../lib/trpc';
import { useUIStore } from '../../stores/uiStore';
import { useStream } from '../../hooks/useStream';
import { ASSISTANT_MODE_LABELS } from '@papereater/shared';
import { ConceptBuilder } from './ConceptBuilder';

interface Props {
  projectId: string;
  paperId: string;
  paper: any;
}

export function AssistantPanel({ projectId, paperId, paper }: Props) {
  const { assistantMode, setAssistantMode } = useUIStore();
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<Array<{ role: string; content: string; id?: string }>>([]);
  const { streaming, content: streamContent, messageId, startStream, reset } = useStream();
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const utils = trpc.useUtils();

  const startSession = trpc.assistant.startSession.useMutation();
  const sendMessage = trpc.assistant.sendMessage.useMutation();
  const saveToNotes = trpc.notes.createFromAssistant.useMutation();

  // Start session when mode changes
  useEffect(() => {
    setSessionId(null);
    setMessages([]);
    reset();
  }, [assistantMode, paperId]);

  // Scroll to bottom on new messages
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamContent]);

  // When stream completes, add message
  useEffect(() => {
    if (!streaming && streamContent && messageId) {
      setMessages(prev => [...prev, { role: 'assistant', content: streamContent, id: messageId }]);
      reset();
    }
  }, [streaming, streamContent, messageId]);

  const ensureSession = async (): Promise<string> => {
    if (sessionId) return sessionId;
    const session = await startSession.mutateAsync({
      projectId,
      paperId,
      mode: assistantMode as any,
    });
    setSessionId(session.id);
    return session.id;
  };

  const handleSend = async () => {
    if (!input.trim() || streaming) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);

    try {
      const sid = await ensureSession();
      const result = await sendMessage.mutateAsync({
        sessionId: sid,
        content: userMessage,
      });
      startStream(result.runId);
    } catch (err) {
      setMessages(prev => [...prev, { role: 'assistant', content: 'Error: Failed to send message' }]);
    }
  };

  const handleSaveToNotes = async (msgId: string) => {
    try {
      await saveToNotes.mutateAsync({
        projectId,
        paperId,
        messageId: msgId,
        title: `${ASSISTANT_MODE_LABELS[assistantMode]} note`,
      });
      utils.notes.list.invalidate();
    } catch (err) {
      console.error('Save to notes failed:', err);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  if (assistantMode === 'CONCEPT_BUILDER') {
    return <ConceptBuilder projectId={projectId} paperId={paperId} paper={paper} />;
  }

  return (
    <div className="flex flex-col h-full">
      {/* Mode selector */}
      <div className="p-3 border-b border-gray-100">
        <select
          value={assistantMode}
          onChange={e => setAssistantMode(e.target.value)}
          className="w-full border border-gray-300 rounded-md px-3 py-1.5 text-sm"
        >
          {Object.entries(ASSISTANT_MODE_LABELS).map(([key, label]) => (
            <option key={key} value={key}>{label}</option>
          ))}
        </select>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {messages.length === 0 && !streaming && (
          <div className="text-center text-gray-400 text-sm py-8">
            <p>Mode: {ASSISTANT_MODE_LABELS[assistantMode]}</p>
            <p className="mt-1">Ask a question about this paper or type a prompt.</p>
            {assistantMode === 'HIGH_LEVEL' && (
              <button
                onClick={() => {
                  setInput('Generate a high-level summary of this paper');
                  setTimeout(handleSend, 100);
                }}
                className="mt-3 text-primary-600 hover:underline text-xs"
              >
                Quick: Generate summary
              </button>
            )}
          </div>
        )}

        {messages.map((msg, i) => (
          <div key={i} className={`${msg.role === 'user' ? 'text-right' : ''}`}>
            <div className={`inline-block max-w-[90%] p-3 rounded-lg text-sm ${
              msg.role === 'user'
                ? 'bg-primary-100 text-primary-900'
                : 'bg-gray-100 text-gray-800'
            }`}>
              <div className="prose text-sm whitespace-pre-wrap">{msg.content}</div>
              {msg.role === 'assistant' && msg.id && (
                <button
                  onClick={() => handleSaveToNotes(msg.id!)}
                  className="text-xs text-primary-600 hover:underline mt-2 block"
                >
                  Save to notes
                </button>
              )}
            </div>
          </div>
        ))}

        {streaming && (
          <div className="bg-gray-100 rounded-lg p-3 text-sm">
            <div className="prose text-sm whitespace-pre-wrap">{streamContent}</div>
            <span className="inline-block w-2 h-4 bg-primary-500 animate-pulse ml-1" />
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input */}
      <div className="p-3 border-t border-gray-200">
        <div className="flex gap-2">
          <textarea
            value={input}
            onChange={e => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask about this paper..."
            className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm resize-none"
            rows={2}
            disabled={streaming}
          />
          <button
            onClick={handleSend}
            disabled={!input.trim() || streaming}
            className="bg-primary-600 text-white px-4 rounded-md hover:bg-primary-700 disabled:opacity-50 text-sm"
          >
            Send
          </button>
        </div>
      </div>
    </div>
  );
}

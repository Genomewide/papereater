import { useState } from 'react';
import { trpc } from '../../lib/trpc';
import { NoteEditor } from './NoteEditor';

interface Props {
  projectId: string;
  paperId?: string;
}

export function NotesPanel({ projectId, paperId }: Props) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const { data: notes, refetch } = trpc.notes.list.useQuery({ projectId, paperId });
  const createNote = trpc.notes.create.useMutation({ onSuccess: () => { refetch(); setShowCreate(false); } });
  const deleteNote = trpc.notes.delete.useMutation({ onSuccess: () => refetch() });

  const handleCreate = () => {
    createNote.mutate({
      projectId,
      paperId,
      title: 'New Note',
      content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: '' }] }] },
    });
  };

  return (
    <div className="p-3 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="font-semibold text-sm">Notes</h3>
        <button
          onClick={handleCreate}
          className="text-xs bg-primary-600 text-white px-3 py-1 rounded hover:bg-primary-700"
        >
          New Note
        </button>
      </div>

      {notes?.map(note => (
        <div key={note.id} className="bg-white border border-gray-200 rounded-lg p-3">
          {editingId === note.id ? (
            <NoteEditor
              noteId={note.id}
              initialTitle={note.title || ''}
              initialContent={note.content}
              onClose={() => { setEditingId(null); refetch(); }}
            />
          ) : (
            <>
              <div className="flex items-center justify-between mb-1">
                <h4 className="font-medium text-sm">{note.title || 'Untitled'}</h4>
                <div className="flex gap-2">
                  <button
                    onClick={() => setEditingId(note.id)}
                    className="text-xs text-primary-600 hover:underline"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => deleteNote.mutate({ id: note.id })}
                    className="text-xs text-red-500 hover:underline"
                  >
                    Delete
                  </button>
                </div>
              </div>
              <div className="text-xs text-gray-600 whitespace-pre-wrap">
                {extractTextFromContent(note.content)}
              </div>
              {note.sources && note.sources.length > 0 && (
                <div className="mt-2 flex gap-1 flex-wrap">
                  {note.sources.map((src: any) => (
                    <span key={src.id} className="text-[10px] bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded">
                      {src.sourceType}
                    </span>
                  ))}
                </div>
              )}
              {note.paper && (
                <p className="text-[10px] text-gray-400 mt-1">Paper: {note.paper.title}</p>
              )}
            </>
          )}
        </div>
      ))}

      {(!notes || notes.length === 0) && (
        <p className="text-gray-400 text-sm text-center py-4">No notes yet. Create one or save from the assistant.</p>
      )}
    </div>
  );
}

function extractTextFromContent(content: any): string {
  if (typeof content === 'string') return content;
  if (!content) return '';

  const extract = (node: any): string => {
    if (node.text) return node.text;
    if (node.content) return node.content.map(extract).join('');
    return '';
  };

  if (content.content) {
    return content.content.map(extract).join('\n').substring(0, 300);
  }

  return JSON.stringify(content).substring(0, 200);
}

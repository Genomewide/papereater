import { useState } from 'react';
import { useEditor, EditorContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Placeholder from '@tiptap/extension-placeholder';
import { trpc } from '../../lib/trpc';

interface Props {
  noteId: string;
  initialTitle: string;
  initialContent: any;
  onClose: () => void;
}

export function NoteEditor({ noteId, initialTitle, initialContent, onClose }: Props) {
  const [title, setTitle] = useState(initialTitle);
  const updateNote = trpc.notes.update.useMutation({ onSuccess: onClose });

  const editor = useEditor({
    extensions: [
      StarterKit,
      Placeholder.configure({ placeholder: 'Write your note...' }),
    ],
    content: initialContent,
  });

  const handleSave = () => {
    const content = editor?.getJSON() || {};
    updateNote.mutate({ id: noteId, title, content });
  };

  return (
    <div className="space-y-2">
      <input
        value={title}
        onChange={e => setTitle(e.target.value)}
        className="w-full border border-gray-300 rounded px-2 py-1 text-sm font-medium"
        placeholder="Note title"
      />
      <div className="border border-gray-300 rounded min-h-[100px]">
        <EditorContent editor={editor} />
      </div>
      <div className="flex gap-2 justify-end">
        <button
          onClick={onClose}
          className="text-xs text-gray-500 px-3 py-1"
        >
          Cancel
        </button>
        <button
          onClick={handleSave}
          disabled={updateNote.isLoading}
          className="text-xs bg-primary-600 text-white px-3 py-1 rounded hover:bg-primary-700"
        >
          Save
        </button>
      </div>
    </div>
  );
}

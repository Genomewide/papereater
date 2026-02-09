import { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { trpc } from '../lib/trpc';
import { useStream } from '../hooks/useStream';

interface ReportSection {
  heading: string;
  prompt: string;
}

export function ReportBuilderPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [title, setTitle] = useState('Research Report');
  const [sections, setSections] = useState<ReportSection[]>([
    { heading: 'Background', prompt: 'Summarize the background and motivation for this research' },
    { heading: 'Key Findings', prompt: 'List and explain the main findings with evidence' },
    { heading: 'Methodology', prompt: 'Describe the methods used and their appropriateness' },
    { heading: 'Implications', prompt: 'Discuss the implications and potential applications' },
  ]);
  const [generatedContent, setGeneratedContent] = useState<string | null>(null);
  const { streaming, content: streamContent, startStream, reset } = useStream();

  const generateDraft = trpc.reports.generateDraft.useMutation();
  const { data: drafts, refetch: refetchDrafts } = trpc.reports.listDrafts.useQuery(
    { projectId: projectId! },
    { enabled: !!projectId }
  );

  useEffect(() => {
    if (!streaming && streamContent) {
      setGeneratedContent(streamContent);
    }
  }, [streaming, streamContent]);

  const addSection = () => {
    setSections([...sections, { heading: '', prompt: '' }]);
  };

  const removeSection = (index: number) => {
    setSections(sections.filter((_, i) => i !== index));
  };

  const updateSection = (index: number, field: keyof ReportSection, value: string) => {
    const updated = [...sections];
    updated[index] = { ...updated[index], [field]: value };
    setSections(updated);
  };

  const handleGenerate = async () => {
    if (!projectId) return;
    reset();
    setGeneratedContent(null);

    try {
      const result = await generateDraft.mutateAsync({
        projectId,
        title,
        sections: sections.filter(s => s.heading && s.prompt),
      });
      startStream(result.runId);
      refetchDrafts();
    } catch (err) {
      console.error('Report generation failed:', err);
    }
  };

  return (
    <div className="max-w-5xl mx-auto p-6">
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
        <Link to="/" className="hover:text-primary-600">Projects</Link>
        <span>/</span>
        <Link to={`/projects/${projectId}`} className="hover:text-primary-600">Project</Link>
        <span>/</span>
        <span className="text-gray-800">Reports</span>
      </div>

      <h1 className="text-2xl font-bold mb-6">Report Builder</h1>

      <div className="grid grid-cols-2 gap-6">
        {/* Template editor */}
        <div>
          <div className="bg-white rounded-lg shadow p-4">
            <h2 className="font-semibold mb-3">Report Template</h2>

            <div className="mb-4">
              <label className="block text-sm text-gray-600 mb-1">Report Title</label>
              <input
                value={title}
                onChange={e => setTitle(e.target.value)}
                className="w-full border border-gray-300 rounded-md px-3 py-2 text-sm"
              />
            </div>

            <div className="space-y-3">
              {sections.map((section, i) => (
                <div key={i} className="border border-gray-200 rounded p-3">
                  <div className="flex items-center justify-between mb-2">
                    <span className="text-xs text-gray-500">Section {i + 1}</span>
                    <button
                      onClick={() => removeSection(i)}
                      className="text-xs text-red-500 hover:underline"
                    >
                      Remove
                    </button>
                  </div>
                  <input
                    value={section.heading}
                    onChange={e => updateSection(i, 'heading', e.target.value)}
                    placeholder="Section heading"
                    className="w-full border border-gray-300 rounded px-2 py-1 text-sm mb-2"
                  />
                  <textarea
                    value={section.prompt}
                    onChange={e => updateSection(i, 'prompt', e.target.value)}
                    placeholder="Generation guidance (what should this section cover?)"
                    className="w-full border border-gray-300 rounded px-2 py-1 text-sm"
                    rows={2}
                  />
                </div>
              ))}
            </div>

            <div className="flex gap-2 mt-3">
              <button
                onClick={addSection}
                className="text-sm text-primary-600 hover:underline"
              >
                + Add section
              </button>
            </div>

            <button
              onClick={handleGenerate}
              disabled={streaming || sections.length === 0}
              className="w-full mt-4 bg-primary-600 text-white py-2 rounded-md hover:bg-primary-700 disabled:opacity-50 text-sm"
            >
              {streaming ? 'Generating...' : 'Generate Report Draft'}
            </button>
          </div>

          {/* Previous drafts */}
          {drafts && drafts.length > 0 && (
            <div className="mt-4">
              <h3 className="font-semibold text-sm mb-2">Previous Drafts</h3>
              <div className="space-y-2">
                {drafts.map(draft => (
                  <button
                    key={draft.id}
                    onClick={() => setGeneratedContent(draft.content)}
                    className="block w-full text-left bg-white rounded shadow p-3 hover:shadow-md text-sm"
                  >
                    <p className="font-medium">{draft.title}</p>
                    <p className="text-xs text-gray-400">v{draft.version} - {new Date(draft.updatedAt).toLocaleDateString()}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Generated output */}
        <div className="bg-white rounded-lg shadow p-4">
          <h2 className="font-semibold mb-3">Generated Draft</h2>
          {streaming ? (
            <div className="prose text-sm whitespace-pre-wrap">
              {streamContent}
              <span className="inline-block w-2 h-4 bg-primary-500 animate-pulse ml-1" />
            </div>
          ) : generatedContent ? (
            <div className="prose text-sm whitespace-pre-wrap">{generatedContent}</div>
          ) : (
            <p className="text-gray-400 text-sm text-center py-8">
              Configure your template and generate a draft.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { trpc } from '../lib/trpc';
import { useUIStore } from '../stores/uiStore';
import { PAPER_STATUS_LABELS, ASSISTANT_MODE_LABELS } from '@papereater/shared';
import { AssistantPanel } from '../components/assistant/AssistantPanel';
import { NotesPanel } from '../components/notes/NotesPanel';
import { SectionsView } from '../components/papers/SectionsView';
import { FiguresView } from '../components/papers/FiguresView';
import { SupplementalsView } from '../components/papers/SupplementalsView';

type CenterTab = 'sections' | 'figures' | 'supplementals';

export function PaperPage() {
  const { projectId, paperId } = useParams<{ projectId: string; paperId: string }>();
  const { rightPanel, setRightPanel } = useUIStore();
  const [centerTab, setCenterTab] = useState<CenterTab>('sections');

  const { data: paper, refetch } = trpc.papers.get.useQuery(
    { id: paperId! },
    { enabled: !!paperId, refetchInterval: (data) => data?.status === 'READY' || data?.status === 'ERROR' ? false : 3000 }
  );

  if (!paper) return <div className="p-6">Loading paper...</div>;

  return (
    <div className="flex h-[calc(100vh-57px)]">
      {/* Left sidebar - Paper info */}
      <div className="w-64 border-r border-gray-200 bg-white overflow-y-auto flex-shrink-0">
        <div className="p-4">
          <Link
            to={`/projects/${projectId}`}
            className="text-sm text-primary-600 hover:underline"
          >
            Back to project
          </Link>

          <h2 className="font-semibold mt-3 text-sm leading-tight">{paper.title || 'Untitled'}</h2>

          <div className="mt-2">
            <span className={`text-xs px-2 py-1 rounded-full inline-block ${
              paper.status === 'READY' ? 'bg-green-100 text-green-700' :
              paper.status === 'ERROR' ? 'bg-red-100 text-red-700' :
              'bg-yellow-100 text-yellow-700'
            }`}>
              {PAPER_STATUS_LABELS[paper.status] || paper.status}
            </span>
          </div>

          {paper.errorMsg && (
            <p className="text-xs text-red-600 mt-2">{paper.errorMsg}</p>
          )}

          {/* Section outline */}
          <div className="mt-4">
            <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Sections</h3>
            <div className="space-y-1">
              {paper.sections.map(section => (
                <button
                  key={section.id}
                  onClick={() => {
                    setCenterTab('sections');
                    document.getElementById(`section-${section.id}`)?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="block w-full text-left text-xs text-gray-600 hover:text-primary-600 py-1 truncate"
                >
                  {section.heading || section.sectionType}
                </button>
              ))}
            </div>
          </div>

          {/* Figure list */}
          {paper.figures.length > 0 && (
            <div className="mt-4">
              <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Figures</h3>
              <div className="space-y-1">
                {paper.figures.map(fig => (
                  <button
                    key={fig.id}
                    onClick={() => setCenterTab('figures')}
                    className="block w-full text-left text-xs text-gray-600 hover:text-primary-600 py-1 truncate"
                  >
                    {fig.figureLabel}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Entities */}
          {paper.entities.length > 0 && (
            <div className="mt-4">
              <h3 className="text-xs font-semibold text-gray-500 uppercase mb-2">Entities</h3>
              <div className="flex flex-wrap gap-1">
                {paper.entities.slice(0, 15).map(ent => (
                  <span
                    key={ent.id}
                    className="text-xs bg-blue-50 text-blue-700 px-2 py-0.5 rounded"
                  >
                    {ent.canonicalName}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center - Reading view */}
      <div className="flex-1 overflow-y-auto bg-gray-50">
        <div className="border-b border-gray-200 bg-white">
          <div className="flex gap-4 px-4">
            <button
              onClick={() => setCenterTab('sections')}
              className={`py-3 text-sm border-b-2 ${centerTab === 'sections' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
            >
              Sections ({paper.sections.length})
            </button>
            <button
              onClick={() => setCenterTab('figures')}
              className={`py-3 text-sm border-b-2 ${centerTab === 'figures' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
            >
              Figures ({paper.figures.length})
            </button>
            <button
              onClick={() => setCenterTab('supplementals')}
              className={`py-3 text-sm border-b-2 ${centerTab === 'supplementals' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
            >
              Supplementals
            </button>
          </div>
        </div>

        <div className="p-4 max-w-3xl mx-auto">
          {centerTab === 'sections' && <SectionsView sections={paper.sections} />}
          {centerTab === 'figures' && <FiguresView paperId={paper.id} figures={paper.figures} />}
          {centerTab === 'supplementals' && <SupplementalsView paperId={paper.id} projectId={projectId!} />}
        </div>
      </div>

      {/* Right - Assistant / Notes */}
      <div className="w-96 border-l border-gray-200 bg-white flex flex-col flex-shrink-0">
        <div className="border-b border-gray-200">
          <div className="flex">
            <button
              onClick={() => setRightPanel('assistant')}
              className={`flex-1 py-3 text-sm text-center border-b-2 ${rightPanel === 'assistant' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
            >
              Assistant
            </button>
            <button
              onClick={() => setRightPanel('notes')}
              className={`flex-1 py-3 text-sm text-center border-b-2 ${rightPanel === 'notes' ? 'border-primary-600 text-primary-600' : 'border-transparent text-gray-500'}`}
            >
              Notes
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {rightPanel === 'assistant' && (
            <AssistantPanel projectId={projectId!} paperId={paperId!} paper={paper} />
          )}
          {rightPanel === 'notes' && (
            <NotesPanel projectId={projectId!} paperId={paperId!} />
          )}
        </div>
      </div>
    </div>
  );
}

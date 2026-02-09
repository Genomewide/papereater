import { useState, useEffect, useRef } from 'react';
import { trpc } from '../../lib/trpc';
import { useStream } from '../../hooks/useStream';

interface Props {
  projectId: string;
  paperId: string;
  paper: any;
}

interface StoryNode {
  id: string;
  type: string;
  label: string;
  conceptCardArtifactId?: string;
}

interface StoryEdge {
  a: string;
  b: string;
  relationType: string;
  relationshipArtifactId?: string;
}

export function ConceptBuilder({ projectId, paperId, paper }: Props) {
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [entityName, setEntityName] = useState('');
  const [entityType, setEntityType] = useState('GENE');
  const [nodes, setNodes] = useState<StoryNode[]>([]);
  const [edges, setEdges] = useState<StoryEdge[]>([]);
  const [cards, setCards] = useState<Array<{ label: string; content: string; id?: string }>>([]);
  const { streaming, content: streamContent, messageId, startStream, reset } = useStream();
  const cardsEndRef = useRef<HTMLDivElement>(null);

  const startSession = trpc.assistant.startSession.useMutation();
  const selectConcept = trpc.assistant.selectConcept.useMutation();
  const saveToNotes = trpc.notes.createFromAssistant.useMutation();
  const utils = trpc.useUtils();

  useEffect(() => {
    cardsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [cards, streamContent]);

  useEffect(() => {
    if (!streaming && streamContent && messageId) {
      const label = nodes.length > 0 ? nodes[nodes.length - 1]?.label || 'Concept' : entityName;
      setCards(prev => [...prev, { label, content: streamContent, id: messageId }]);
      reset();
    }
  }, [streaming, streamContent, messageId]);

  const ensureSession = async (): Promise<string> => {
    if (sessionId) return sessionId;
    const session = await startSession.mutateAsync({
      projectId,
      paperId,
      mode: 'CONCEPT_BUILDER',
    });
    setSessionId(session.id);
    return session.id;
  };

  const handleAddConcept = async () => {
    if (!entityName.trim() || streaming) return;

    try {
      const sid = await ensureSession();
      const result = await selectConcept.mutateAsync({
        sessionId: sid,
        entityName: entityName.trim(),
        entityType: entityType as any,
      });

      if (result.storyState) {
        setNodes(result.storyState.nodes || []);
        setEdges(result.storyState.edges || []);
      }

      startStream(result.runId);
      setEntityName('');
    } catch (err) {
      console.error('Concept selection failed:', err);
    }
  };

  const handleSaveToNotes = async (msgId: string) => {
    try {
      await saveToNotes.mutateAsync({
        projectId,
        paperId,
        messageId: msgId,
        title: `Concept Card`,
      });
      utils.notes.list.invalidate();
    } catch {}
  };

  // Available entities from the paper
  const paperEntities = paper?.entities || [];

  return (
    <div className="flex flex-col h-full">
      {/* Story state breadcrumbs */}
      {nodes.length > 0 && (
        <div className="p-3 border-b border-gray-100 bg-blue-50">
          <p className="text-xs text-gray-500 mb-1">Story so far:</p>
          <div className="flex flex-wrap gap-1 items-center">
            {nodes.map((node, i) => (
              <span key={node.id}>
                <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded">
                  {node.label}
                </span>
                {i < nodes.length - 1 && edges[i] && (
                  <span className="text-xs text-gray-400 mx-1">
                    --{edges[i].relationType}--
                  </span>
                )}
              </span>
            ))}
          </div>
        </div>
      )}

      {/* Cards area */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {cards.length === 0 && !streaming && (
          <div className="text-center text-gray-400 text-sm py-8">
            <p className="font-medium">Concept Builder</p>
            <p className="mt-1">Select an entity to build a concept card grounded in the paper.</p>
            <p className="mt-1 text-xs">Then add more entities to explore relationships.</p>
          </div>
        )}

        {cards.map((card, i) => (
          <div key={i} className="bg-white border border-gray-200 rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
              <h4 className="font-semibold text-sm text-primary-700">{card.label}</h4>
              {card.id && (
                <button
                  onClick={() => handleSaveToNotes(card.id!)}
                  className="text-xs text-primary-600 hover:underline"
                >
                  Save to notes
                </button>
              )}
            </div>
            <div className="prose text-sm whitespace-pre-wrap">{card.content}</div>
          </div>
        ))}

        {streaming && (
          <div className="bg-white border border-gray-200 rounded-lg p-3">
            <div className="prose text-sm whitespace-pre-wrap">{streamContent}</div>
            <span className="inline-block w-2 h-4 bg-primary-500 animate-pulse ml-1" />
          </div>
        )}

        <div ref={cardsEndRef} />
      </div>

      {/* Entity selector */}
      <div className="p-3 border-t border-gray-200">
        {/* Quick entity suggestions from paper */}
        {paperEntities.length > 0 && (
          <div className="mb-2">
            <p className="text-xs text-gray-500 mb-1">From this paper:</p>
            <div className="flex flex-wrap gap-1">
              {paperEntities.slice(0, 10).map((ent: any) => (
                <button
                  key={ent.id}
                  onClick={() => {
                    setEntityName(ent.canonicalName);
                    setEntityType(ent.entityType);
                  }}
                  className="text-xs bg-gray-100 text-gray-700 px-2 py-0.5 rounded hover:bg-gray-200"
                >
                  {ent.canonicalName}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="flex gap-2">
          <select
            value={entityType}
            onChange={e => setEntityType(e.target.value)}
            className="border border-gray-300 rounded-md px-2 py-1.5 text-xs"
          >
            <option value="GENE">Gene</option>
            <option value="PROTEIN">Protein</option>
            <option value="METHOD">Method</option>
            <option value="DISEASE">Disease</option>
            <option value="COMPOUND">Compound</option>
            <option value="OTHER">Other</option>
          </select>
          <input
            value={entityName}
            onChange={e => setEntityName(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && handleAddConcept()}
            placeholder="Entity name (e.g., BRCA1)"
            className="flex-1 border border-gray-300 rounded-md px-3 py-1.5 text-sm"
            disabled={streaming}
          />
          <button
            onClick={handleAddConcept}
            disabled={!entityName.trim() || streaming}
            className="bg-primary-600 text-white px-3 rounded-md hover:bg-primary-700 disabled:opacity-50 text-sm whitespace-nowrap"
          >
            {nodes.length === 0 ? 'Add' : 'Relate'}
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState, useRef } from 'react';
import { Link, useParams } from 'react-router-dom';
import { trpc } from '../lib/trpc';
import { PAPER_STATUS_LABELS } from '@papereater/shared';

export function ProjectPage() {
  const { projectId } = useParams<{ projectId: string }>();
  const [showUpload, setShowUpload] = useState(false);
  const [showPMC, setShowPMC] = useState(false);
  const [pmcid, setPmcid] = useState('');
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const { data: project, refetch } = trpc.projects.get.useQuery(
    { id: projectId! },
    { enabled: !!projectId, refetchInterval: 5000 }
  );

  const createUploadUrl = trpc.papers.createUploadUrl.useMutation();
  const confirmUpload = trpc.papers.confirmUpload.useMutation();
  const createFromPMC = trpc.papers.createFromPMC.useMutation();

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !projectId) return;

    setUploading(true);
    try {
      const result = await createUploadUrl.mutateAsync({
        projectId,
        filename: file.name,
        mimeType: file.type || 'application/pdf',
        size: file.size,
      });

      await fetch(result.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type || 'application/pdf' },
      });

      await confirmUpload.mutateAsync({ paperId: result.paperId });
      refetch();
      setShowUpload(false);
    } catch (err) {
      console.error('Upload failed:', err);
    } finally {
      setUploading(false);
    }
  };

  const handlePMCAdd = async () => {
    if (!projectId || !pmcid) return;
    try {
      await createFromPMC.mutateAsync({ projectId, pmcid });
      refetch();
      setShowPMC(false);
      setPmcid('');
    } catch (err) {
      console.error('PMC fetch failed:', err);
    }
  };

  if (!project) return <div className="p-6">Loading...</div>;

  return (
    <div className="max-w-5xl mx-auto p-6">
      <div className="flex items-center gap-2 text-sm text-gray-500 mb-4">
        <Link to="/" className="hover:text-primary-600">Projects</Link>
        <span>/</span>
        <span className="text-gray-800">{project.name}</span>
      </div>

      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold">{project.name}</h1>
          {project.description && <p className="text-gray-500 mt-1">{project.description}</p>}
        </div>
        <div className="flex gap-2">
          <button
            onClick={() => setShowUpload(!showUpload)}
            className="bg-primary-600 text-white px-4 py-2 rounded-md hover:bg-primary-700 text-sm"
          >
            Upload PDF
          </button>
          <button
            onClick={() => setShowPMC(!showPMC)}
            className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-md hover:bg-gray-50 text-sm"
          >
            Add from PMC
          </button>
          <Link
            to={`/projects/${projectId}/reports`}
            className="bg-white border border-gray-300 text-gray-700 px-4 py-2 rounded-md hover:bg-gray-50 text-sm"
          >
            Reports
          </Link>
        </div>
      </div>

      {showUpload && (
        <div className="bg-white rounded-lg shadow p-4 mb-4">
          <p className="text-sm mb-2">Select a PDF to upload:</p>
          <input
            ref={fileRef}
            type="file"
            accept=".pdf"
            onChange={handleFileUpload}
            className="text-sm"
          />
          {uploading && <p className="text-sm text-primary-600 mt-2">Uploading and processing...</p>}
        </div>
      )}

      {showPMC && (
        <div className="bg-white rounded-lg shadow p-4 mb-4">
          <div className="flex gap-2">
            <input
              placeholder="PMC ID (e.g., PMC1234567)"
              value={pmcid}
              onChange={e => setPmcid(e.target.value)}
              className="flex-1 border border-gray-300 rounded-md px-3 py-2 text-sm"
            />
            <button
              onClick={handlePMCAdd}
              disabled={!pmcid || createFromPMC.isLoading}
              className="bg-primary-600 text-white px-4 py-2 rounded-md hover:bg-primary-700 text-sm disabled:opacity-50"
            >
              {createFromPMC.isLoading ? 'Fetching...' : 'Add'}
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        <h2 className="text-lg font-semibold mb-3">Papers ({project.papers.length})</h2>
        {project.papers.map(paper => (
          <Link
            key={paper.id}
            to={`/projects/${projectId}/papers/${paper.id}`}
            className="block bg-white rounded-lg shadow p-4 hover:shadow-md transition-shadow"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-medium">{paper.title || 'Untitled'}</h3>
                <div className="flex gap-3 mt-1 text-xs text-gray-400">
                  {paper.doi && <span>DOI: {paper.doi}</span>}
                  {paper.pmcid && <span>{paper.pmcid}</span>}
                  <span>{paper.sourceType}</span>
                </div>
              </div>
              <span className={`text-xs px-2 py-1 rounded-full ${
                paper.status === 'READY' ? 'bg-green-100 text-green-700' :
                paper.status === 'ERROR' ? 'bg-red-100 text-red-700' :
                'bg-yellow-100 text-yellow-700'
              }`}>
                {PAPER_STATUS_LABELS[paper.status] || paper.status}
              </span>
            </div>
          </Link>
        ))}

        {project.papers.length === 0 && (
          <p className="text-gray-500 text-center py-8">
            No papers yet. Upload a PDF or add from PMC.
          </p>
        )}
      </div>
    </div>
  );
}

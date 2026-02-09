import { useRef, useState } from 'react';
import { trpc } from '../../lib/trpc';

export function SupplementalsView({ paperId, projectId }: { paperId: string; projectId: string }) {
  const { data: files, refetch } = trpc.papers.getSupplementals.useQuery({ paperId });
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const uploadSupplemental = trpc.papers.uploadSupplemental.useMutation();

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    try {
      const result = await uploadSupplemental.mutateAsync({
        paperId,
        filename: file.name,
        mimeType: file.type,
        size: file.size,
      });

      await fetch(result.uploadUrl, {
        method: 'PUT',
        body: file,
        headers: { 'Content-Type': file.type },
      });

      refetch();
    } catch (err) {
      console.error('Supplemental upload failed:', err);
    } finally {
      setUploading(false);
    }
  };

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-semibold">Supplemental Files</h3>
        <label className="bg-white border border-gray-300 text-gray-700 px-3 py-1.5 rounded-md text-sm cursor-pointer hover:bg-gray-50">
          Upload
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.csv,.xlsx,.xls,.zip"
            onChange={handleUpload}
            className="hidden"
          />
        </label>
      </div>

      {uploading && <p className="text-sm text-primary-600 mb-2">Uploading...</p>}

      {files && files.length > 0 ? (
        <div className="space-y-2">
          {files.map((file: any) => (
            <div key={file.id} className="bg-white rounded-lg shadow p-3 flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">{file.filename}</p>
                <p className="text-xs text-gray-400">
                  {file.mimeType} - {(file.size / 1024).toFixed(1)} KB
                </p>
              </div>
              <a
                href={file.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-sm text-primary-600 hover:underline"
              >
                Download
              </a>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-gray-500 py-8 text-center text-sm">
          No supplemental files. Upload CSV, XLSX, PDF, or ZIP files.
        </p>
      )}
    </div>
  );
}

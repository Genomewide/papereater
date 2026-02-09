import { useState } from 'react';
import { Link } from 'react-router-dom';
import { trpc } from '../lib/trpc';

export function ProjectsPage() {
  const [showCreate, setShowCreate] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');

  const { data: projects, refetch } = trpc.projects.list.useQuery();

  const createProject = trpc.projects.create.useMutation({
    onSuccess: () => {
      refetch();
      setShowCreate(false);
      setName('');
      setDescription('');
    },
  });

  return (
    <div className="max-w-4xl mx-auto p-6">
      <div className="flex items-center justify-between mb-6">
        <h1 className="text-2xl font-bold">Projects</h1>
        <button
          onClick={() => setShowCreate(!showCreate)}
          className="bg-primary-600 text-white px-4 py-2 rounded-md hover:bg-primary-700"
        >
          New Project
        </button>
      </div>

      {showCreate && (
        <div className="bg-white rounded-lg shadow p-4 mb-6">
          <div className="space-y-3">
            <input
              placeholder="Project name"
              value={name}
              onChange={e => setName(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2"
            />
            <textarea
              placeholder="Description (optional)"
              value={description}
              onChange={e => setDescription(e.target.value)}
              className="w-full border border-gray-300 rounded-md px-3 py-2"
              rows={2}
            />
            <div className="flex gap-2">
              <button
                onClick={() => createProject.mutate({ name, description: description || undefined })}
                disabled={!name || createProject.isLoading}
                className="bg-primary-600 text-white px-4 py-2 rounded-md hover:bg-primary-700 disabled:opacity-50"
              >
                Create
              </button>
              <button
                onClick={() => setShowCreate(false)}
                className="text-gray-500 px-4 py-2"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-3">
        {projects?.map(project => (
          <Link
            key={project.id}
            to={`/projects/${project.id}`}
            className="block bg-white rounded-lg shadow p-4 hover:shadow-md transition-shadow"
          >
            <h3 className="font-semibold text-lg">{project.name}</h3>
            {project.description && (
              <p className="text-sm text-gray-500 mt-1">{project.description}</p>
            )}
            <div className="flex gap-4 mt-2 text-xs text-gray-400">
              <span>{project._count.papers} papers</span>
              <span>{project._count.notes} notes</span>
              <span>{project._count.artifacts} artifacts</span>
            </div>
          </Link>
        ))}

        {projects?.length === 0 && (
          <p className="text-gray-500 text-center py-8">
            No projects yet. Create one to get started.
          </p>
        )}
      </div>
    </div>
  );
}

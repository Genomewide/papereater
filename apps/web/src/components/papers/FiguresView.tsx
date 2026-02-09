import { trpc } from '../../lib/trpc';

interface Figure {
  id: string;
  figureLabel: string;
  captionText: string | null;
  imageKey: string | null;
  pageNumber: number | null;
}

export function FiguresView({ paperId, figures }: { paperId: string; figures: Figure[] }) {
  const { data: figuresWithUrls } = trpc.papers.getFigures.useQuery({ paperId });

  const displayFigures = figuresWithUrls || figures;

  if (displayFigures.length === 0) {
    return (
      <p className="text-gray-500 py-8 text-center">
        No figures extracted. Figures are detected from captions in the text.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      {displayFigures.map((fig: any) => (
        <div key={fig.id} className="bg-white rounded-lg shadow p-4">
          <h3 className="font-semibold text-primary-700 mb-2">{fig.figureLabel}</h3>
          {fig.imageUrl && (
            <div className="mb-3">
              <img
                src={fig.imageUrl}
                alt={fig.figureLabel}
                className="max-w-full rounded border border-gray-200"
              />
            </div>
          )}
          {fig.captionText && (
            <p className="text-sm text-gray-600 italic">{fig.captionText}</p>
          )}
          {fig.pageNumber && (
            <span className="text-xs text-gray-400 mt-1 block">Page {fig.pageNumber}</span>
          )}
        </div>
      ))}
    </div>
  );
}

interface Section {
  id: string;
  sectionType: string;
  heading: string | null;
  text: string;
  orderIndex: number;
}

export function SectionsView({ sections }: { sections: Section[] }) {
  if (sections.length === 0) {
    return <p className="text-gray-500 py-8 text-center">No sections extracted yet. Paper may still be processing.</p>;
  }

  return (
    <div className="space-y-6">
      {sections.map(section => (
        <div key={section.id} id={`section-${section.id}`} className="bg-white rounded-lg shadow p-4">
          <div className="flex items-center gap-2 mb-2">
            <span className="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded">
              {section.sectionType}
            </span>
            {section.heading && (
              <h3 className="font-semibold text-gray-800">{section.heading}</h3>
            )}
          </div>
          <div className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
            {section.text}
          </div>
        </div>
      ))}
    </div>
  );
}

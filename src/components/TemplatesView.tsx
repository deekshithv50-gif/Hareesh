import { ArrowRight } from 'lucide-react';
import { PROJECT_TEMPLATES, type ProjectTemplate } from '../lib/templates';
import { PROJECT_CATEGORIES } from '../lib/validation';

interface TemplatesViewProps {
  onSelectTemplate: (template: ProjectTemplate) => void;
  onStartBlank: () => void;
}

export function TemplatesView({ onSelectTemplate, onStartBlank }: TemplatesViewProps) {
  const getCategoryLabel = (category: string) =>
    PROJECT_CATEGORIES.find((c) => c.value === category)?.label || category;

  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-8 py-10 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-slate-200">
        <div className="space-y-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            Project Blueprints
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl">
            Start from a pre-structured specification with realistic objectives, capabilities, and phased milestones, then customize every field.
          </p>
        </div>
        <button
          type="button"
          onClick={onStartBlank}
          className="px-4 py-2 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          Start Blank Project
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {PROJECT_TEMPLATES.map((template) => {
          const previewDraft = template.createDraft();
          return (
            <article
              key={template.id}
              className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-6"
            >
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{getCategoryLabel(template.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{template.estimatedDuration}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{previewDraft.milestones.length} milestones</span>
                  </div>
                  <h2 className="text-lg font-semibold text-slate-900">{template.name}</h2>
                  <p className="text-sm text-slate-600 leading-relaxed">{template.subtitle}</p>
                </div>

                <div className="pt-4 border-t border-slate-100 space-y-2.5">
                  <p className="text-xs font-medium text-slate-500">Included Milestones</p>
                  <ol className="space-y-1.5">
                    {previewDraft.milestones.map((m, index) => (
                      <li
                        key={m.id}
                        className="flex items-baseline justify-between gap-4 text-sm text-slate-700"
                      >
                        <span className="truncate">
                          <span className="font-mono text-xs text-slate-400 mr-2 tabular-nums">
                            0{index + 1}.
                          </span>
                          {m.title}
                        </span>
                        <span className="font-mono text-xs text-slate-400 shrink-0 tabular-nums">
                          {m.dueDate}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>

                <div className="pt-3 border-t border-slate-100 text-xs text-slate-500">
                  <span className="font-medium text-slate-700">Stack: </span>
                  {previewDraft.stack.join(' · ')}
                </div>
              </div>

              <div className="pt-2 flex items-center justify-between">
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  Est. budget ${previewDraft.budget.toLocaleString()}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectTemplate(template)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
                >
                  Use Blueprint
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}

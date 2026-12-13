import { useState, type FormEvent, type KeyboardEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Download,
  Loader2,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { buildCharterMarkdown, downloadTextFile } from '../lib/exportCharter';
import { EMPTY_PROJECT_DRAFT, PROJECT_TEMPLATES } from '../lib/templates';
import {
  BLUEPRINT_LIMITS,
  PROJECT_CATEGORIES,
  PROJECT_CURRENCIES,
  PROJECT_PRIORITIES,
  PROJECT_STATUSES,
  PROJECT_VISIBILITIES,
  createClientId,
  formatCurrency,
  toSlug,
  validateProjectDraft,
} from '../lib/validation';
import type {
  MilestoneDraft,
  MilestoneStatus,
  ProjectCurrency,
  ProjectDraft,
  ProjectStatus,
} from '../types/project';

interface ProjectCreatorProps {
  draft: ProjectDraft;
  onChangeDraft: (next: ProjectDraft) => void;
  editingProjectId: string | null;
  editingProjectOriginalStatus: ProjectStatus | null;
  isSaving: boolean;
  saveError: string | null;
  isSignedIn: boolean;
  onSubmit: () => Promise<void>;
  onReset: () => void;
  onCancelEdit: () => void;
}

export function ProjectCreator({
  draft,
  onChangeDraft,
  editingProjectId,
  editingProjectOriginalStatus,
  isSaving,
  saveError,
  isSignedIn,
  onSubmit,
  onReset,
  onCancelEdit,
}: ProjectCreatorProps) {
  const [slugTouched, setSlugTouched] = useState<boolean>(Boolean(editingProjectId));
  const [stackInput, setStackInput] = useState('');
  const [tagInput, setTagInput] = useState('');
  const [validationErrors, setValidationErrors] = useState<Record<string, string>>({});
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const isArchivedLocked = editingProjectOriginalStatus === 'archived';

  const updateField = <K extends keyof ProjectDraft>(key: K, value: ProjectDraft[K]) => {
    const next = { ...draft, [key]: value };
    if (key === 'title' && !slugTouched && typeof value === 'string') {
      next.slug = toSlug(value);
    }
    onChangeDraft(next);
    if (validationErrors[key as string]) {
      const updatedErrors = { ...validationErrors };
      delete updatedErrors[key as string];
      setValidationErrors(updatedErrors);
    }
  };

  const applyTemplate = (templateId: string) => {
    if (templateId === 'blank') {
      setSlugTouched(false);
      onChangeDraft(EMPTY_PROJECT_DRAFT());
      setValidationErrors({});
      return;
    }
    const found = PROJECT_TEMPLATES.find((t) => t.id === templateId);
    if (found) {
      setSlugTouched(true);
      onChangeDraft(found.createDraft());
      setValidationErrors({});
    }
  };

  const handleAddStack = () => {
    const trimmed = stackInput.trim().slice(0, BLUEPRINT_LIMITS.STACK_ITEM_MAX);
    if (!trimmed) return;
    if (draft.stack.length >= BLUEPRINT_LIMITS.STACK_MAX_COUNT) return;
    if (draft.stack.some((s) => s.toLowerCase() === trimmed.toLowerCase())) {
      setStackInput('');
      return;
    }
    updateField('stack', [...draft.stack, trimmed]);
    setStackInput('');
  };

  const handleStackKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddStack();
    }
  };

  const handleAddTag = () => {
    const trimmed = tagInput
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9-_]/g, '-')
      .replace(/-+/g, '-')
      .slice(0, BLUEPRINT_LIMITS.TAG_ITEM_MAX);
    if (!trimmed) return;
    if (draft.tags.length >= BLUEPRINT_LIMITS.TAGS_MAX_COUNT) return;
    if (draft.tags.includes(trimmed)) {
      setTagInput('');
      return;
    }
    updateField('tags', [...draft.tags, trimmed]);
    setTagInput('');
  };

  const handleTagKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      handleAddTag();
    }
  };

  const addMilestone = () => {
    const nextDate = draft.targetDate || new Date().toISOString().slice(0, 10);
    const nextMilestone: MilestoneDraft = {
      id: createClientId('ms'),
      title: '',
      deliverable: '',
      dueDate: nextDate,
      status: 'planned',
      orderIndex: draft.milestones.length,
    };
    updateField('milestones', [...draft.milestones, nextMilestone]);
  };

  const updateMilestone = (id: string, patch: Partial<MilestoneDraft>) => {
    updateField(
      'milestones',
      draft.milestones.map((m) => (m.id === id ? { ...m, ...patch } : m))
    );
  };

  const removeMilestone = (id: string) => {
    updateField(
      'milestones',
      draft.milestones
        .filter((m) => m.id !== id)
        .map((m, idx) => ({ ...m, orderIndex: idx }))
    );
  };

  const moveMilestone = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.milestones.length) return;
    const copy = [...draft.milestones];
    const [item] = copy.splice(index, 1);
    copy.splice(target, 0, item);
    updateField(
      'milestones',
      copy.map((m, idx) => ({ ...m, orderIndex: idx }))
    );
  };

  const handleFormSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isArchivedLocked) return;
    const errs = validateProjectDraft(draft);
    if (Object.keys(errs).length > 0) {
      setValidationErrors(errs);
      return;
    }
    setValidationErrors({});
    await onSubmit();
  };

  const handleCopyMarkdown = async () => {
    const md = buildCharterMarkdown(draft, draft.milestones);
    try {
      await navigator.clipboard.writeText(md);
      setCopiedMarkdown(true);
      setTimeout(() => setCopiedMarkdown(false), 2000);
    } catch {
      downloadTextFile(`${draft.slug || 'project-charter'}.md`, md, 'text/markdown');
    }
  };

  const handleDownloadJson = () => {
    const payload = JSON.stringify(draft, null, 2);
    downloadTextFile(`${draft.slug || 'project-spec'}.json`, payload, 'application/json');
  };

  const categoryLabel =
    PROJECT_CATEGORIES.find((c) => c.value === draft.category)?.label || draft.category;
  const visibilityLabel =
    PROJECT_VISIBILITIES.find((v) => v.value === draft.visibility)?.label || draft.visibility;

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 space-y-8">
      {/* Studio Heading & Starter Blueprints */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-6 border-b border-slate-200">
        <div className="space-y-1.5 max-w-2xl">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            {editingProjectId ? 'Edit Project Specification' : 'Create a New Project'}
          </h1>
          <p className="text-sm sm:text-base text-slate-600">
            Define scope, budget, capabilities, and delivery milestones in one structured charter, then save to your workspace or export.
          </p>
        </div>

        {!editingProjectId && (
          <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start lg:self-auto">
            <button
              type="button"
              onClick={() => applyTemplate('blank')}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-white rounded-md transition-colors whitespace-nowrap shrink-0"
            >
              Blank
            </button>
            {PROJECT_TEMPLATES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => applyTemplate(t.id)}
                className="px-3 py-1.5 text-xs font-medium text-slate-700 hover:text-slate-900 hover:bg-white rounded-md transition-colors whitespace-nowrap shrink-0"
              >
                {t.name}
              </button>
            ))}
          </div>
        )}
      </div>

      {isArchivedLocked && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-200 text-amber-900 rounded-xl px-4 py-3 text-sm"
        >
          This project is archived and locked against edits. Duplicate it from My Projects to start a new editable copy.
        </div>
      )}

      <form onSubmit={handleFormSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left 7 Columns: Structured Specification Form */}
        <div className="lg:col-span-7 space-y-6">
          {/* 01. Project Identity */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="pb-3 border-b border-slate-100 flex items-baseline justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">01. Project Identity</h2>
              <span className="text-xs text-slate-500">Required core fields</span>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="project-title" className="text-sm font-medium text-slate-800">
                    Project Title
                  </label>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {draft.title.length}/{BLUEPRINT_LIMITS.TITLE_MAX}
                  </span>
                </div>
                <input
                  id="project-title"
                  type="text"
                  required
                  disabled={isArchivedLocked}
                  maxLength={BLUEPRINT_LIMITS.TITLE_MAX}
                  value={draft.title}
                  onChange={(e) => updateField('title', e.target.value)}
                  placeholder="e.g., Customer Onboarding Portal"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50"
                />
                {validationErrors.title && (
                  <p className="mt-1.5 text-xs text-red-600">{validationErrors.title}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="project-slug" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Identifier Slug
                  </label>
                  <div className="flex items-center border border-slate-300 rounded-lg overflow-hidden focus-within:ring-2 focus-within:ring-blue-600 focus-within:border-blue-600 bg-white">
                    <span className="px-3 py-2.5 text-xs font-mono text-slate-500 bg-slate-50 border-r border-slate-200 select-none">
                      /projects/
                    </span>
                    <input
                      id="project-slug"
                      type="text"
                      required
                      disabled={isArchivedLocked}
                      maxLength={BLUEPRINT_LIMITS.SLUG_MAX}
                      value={draft.slug}
                      onChange={(e) => {
                        setSlugTouched(true);
                        updateField('slug', e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, ''));
                      }}
                      placeholder="customer-portal"
                      className="w-full px-3 py-2.5 text-sm font-mono text-slate-900 bg-white focus:outline-none disabled:bg-slate-50"
                    />
                  </div>
                  {validationErrors.slug && (
                    <p className="mt-1.5 text-xs text-red-600">{validationErrors.slug}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="project-category" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Domain Category
                  </label>
                  <select
                    id="project-category"
                    disabled={isArchivedLocked}
                    value={draft.category}
                    onChange={(e) => updateField('category', e.target.value as ProjectDraft['category'])}
                    className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50"
                  >
                    {PROJECT_CATEGORIES.map((c) => (
                      <option key={c.value} value={c.value}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <span className="block text-sm font-medium text-slate-800 mb-1.5">Priority</span>
                  <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                    {PROJECT_PRIORITIES.map((p) => {
                      const active = draft.priority === p.value;
                      return (
                        <button
                          key={p.value}
                          type="button"
                          disabled={isArchivedLocked}
                          onClick={() => updateField('priority', p.value)}
                          className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                            active
                              ? 'bg-white text-slate-900 shadow-sm'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {p.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="block text-sm font-medium text-slate-800 mb-1.5">
                    {editingProjectId ? 'Project Status' : 'Initial Status'}
                  </span>
                  {editingProjectId ? (
                    <select
                      disabled={isArchivedLocked}
                      value={draft.status}
                      onChange={(e) => updateField('status', e.target.value as ProjectStatus)}
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                    >
                      {PROJECT_STATUSES.map((s) => (
                        <option key={s.value} value={s.value}>
                          {s.label}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                      {(['draft', 'active'] as const).map((statusVal) => {
                        const active = draft.status === statusVal;
                        return (
                          <button
                            key={statusVal}
                            type="button"
                            onClick={() => updateField('status', statusVal)}
                            className={`py-1.5 px-3 text-xs font-medium rounded-md transition-colors capitalize ${
                              active
                                ? 'bg-white text-slate-900 shadow-sm'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            {statusVal}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              <div>
                <span className="block text-sm font-medium text-slate-800 mb-1.5">Visibility</span>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {PROJECT_VISIBILITIES.map((v) => {
                    const active = draft.visibility === v.value;
                    return (
                      <button
                        key={v.value}
                        type="button"
                        disabled={isArchivedLocked}
                        onClick={() => updateField('visibility', v.value)}
                        className={`text-left px-3.5 py-2.5 rounded-lg border transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-50/50 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <div className="text-xs font-semibold">{v.label}</div>
                        <div className="text-xs text-slate-500 mt-0.5">{v.hint}</div>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 02. Executive Brief & Budget */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="pb-3 border-b border-slate-100 flex items-baseline justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">02. Executive Brief & Budget</h2>
              <span className="text-xs text-slate-500">Scope and timeline</span>
            </div>

            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="project-summary" className="text-sm font-medium text-slate-800">
                    Executive Summary
                  </label>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {draft.summary.length}/{BLUEPRINT_LIMITS.SUMMARY_MAX}
                  </span>
                </div>
                <textarea
                  id="project-summary"
                  rows={3}
                  disabled={isArchivedLocked}
                  maxLength={BLUEPRINT_LIMITS.SUMMARY_MAX}
                  value={draft.summary}
                  onChange={(e) => updateField('summary', e.target.value)}
                  placeholder="Describe the problem being solved, target users, and intended outcome..."
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50"
                />
                {validationErrors.summary && (
                  <p className="mt-1.5 text-xs text-red-600">{validationErrors.summary}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="project-objectives" className="text-sm font-medium text-slate-800">
                    Objectives & Success Criteria
                  </label>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {draft.objectives.length}/{BLUEPRINT_LIMITS.OBJECTIVES_MAX}
                  </span>
                </div>
                <textarea
                  id="project-objectives"
                  rows={4}
                  disabled={isArchivedLocked}
                  maxLength={BLUEPRINT_LIMITS.OBJECTIVES_MAX}
                  value={draft.objectives}
                  onChange={(e) => updateField('objectives', e.target.value)}
                  placeholder="- Key deliverable or measurable metric&#10;- Operational or quality benchmark"
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50"
                />
                {validationErrors.objectives && (
                  <p className="mt-1.5 text-xs text-red-600">{validationErrors.objectives}</p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="project-target-date" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Target Launch Date
                  </label>
                  <input
                    id="project-target-date"
                    type="date"
                    disabled={isArchivedLocked}
                    value={draft.targetDate}
                    onChange={(e) => updateField('targetDate', e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50"
                  />
                </div>

                <div>
                  <label htmlFor="project-budget" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Planned Budget
                  </label>
                  <input
                    id="project-budget"
                    type="number"
                    min={0}
                    max={BLUEPRINT_LIMITS.BUDGET_MAX}
                    step={500}
                    disabled={isArchivedLocked}
                    value={draft.budget}
                    onChange={(e) => updateField('budget', Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50"
                  />
                  {validationErrors.budget && (
                    <p className="mt-1.5 text-xs text-red-600">{validationErrors.budget}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="project-currency" className="block text-sm font-medium text-slate-800 mb-1.5">
                    Currency
                  </label>
                  <select
                    id="project-currency"
                    disabled={isArchivedLocked}
                    value={draft.currency}
                    onChange={(e) => updateField('currency', e.target.value as ProjectCurrency)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600 focus:border-blue-600 disabled:bg-slate-50"
                  >
                    {PROJECT_CURRENCIES.map((cur) => (
                      <option key={cur} value={cur}>
                        {cur}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* 03. Capabilities & Tags */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="pb-3 border-b border-slate-100 flex items-baseline justify-between gap-4">
              <h2 className="text-base font-semibold text-slate-900">03. Capabilities & Tags</h2>
              <span className="text-xs text-slate-500">Tools, platforms, and keywords</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="stack-input" className="text-sm font-medium text-slate-800">
                    Stack & Tools
                  </label>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {draft.stack.length}/{BLUEPRINT_LIMITS.STACK_MAX_COUNT}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    id="stack-input"
                    type="text"
                    disabled={isArchivedLocked || draft.stack.length >= BLUEPRINT_LIMITS.STACK_MAX_COUNT}
                    value={stackInput}
                    onChange={(e) => setStackInput(e.target.value)}
                    onKeyDown={handleStackKeyDown}
                    placeholder="Add tool (e.g., React)"
                    className="flex-1 min-w-0 px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    disabled={isArchivedLocked || !stackInput.trim() || draft.stack.length >= BLUEPRINT_LIMITS.STACK_MAX_COUNT}
                    onClick={handleAddStack}
                    className="px-3.5 py-2 text-xs font-medium text-slate-900 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </div>
                {draft.stack.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {draft.stack.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-50 border border-slate-200 rounded-md"
                      >
                        <span>{item}</span>
                        {!isArchivedLocked && (
                          <button
                            type="button"
                            aria-label={`Remove ${item}`}
                            onClick={() =>
                              updateField(
                                'stack',
                                draft.stack.filter((s) => s !== item)
                              )
                            }
                            className="text-slate-400 hover:text-slate-700"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="tag-input" className="text-sm font-medium text-slate-800">
                    Topic Tags
                  </label>
                  <span className="font-mono text-xs text-slate-400 tabular-nums">
                    {draft.tags.length}/{BLUEPRINT_LIMITS.TAGS_MAX_COUNT}
                  </span>
                </div>
                <div className="flex gap-2">
                  <input
                    id="tag-input"
                    type="text"
                    disabled={isArchivedLocked || draft.tags.length >= BLUEPRINT_LIMITS.TAGS_MAX_COUNT}
                    value={tagInput}
                    onChange={(e) => setTagInput(e.target.value)}
                    onKeyDown={handleTagKeyDown}
                    placeholder="Add tag (e.g., q2-launch)"
                    className="flex-1 min-w-0 px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />
                  <button
                    type="button"
                    disabled={isArchivedLocked || !tagInput.trim() || draft.tags.length >= BLUEPRINT_LIMITS.TAGS_MAX_COUNT}
                    onClick={handleAddTag}
                    className="px-3.5 py-2 text-xs font-medium text-slate-900 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
                  >
                    Add
                  </button>
                </div>
                {draft.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {draft.tags.map((item) => (
                      <span
                        key={item}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-mono text-slate-700 bg-slate-50 border border-slate-200 rounded-md"
                      >
                        <span>#{item}</span>
                        {!isArchivedLocked && (
                          <button
                            type="button"
                            aria-label={`Remove tag ${item}`}
                            onClick={() =>
                              updateField(
                                'tags',
                                draft.tags.filter((t) => t !== item)
                              )
                            }
                            className="text-slate-400 hover:text-slate-700"
                          >
                            <X className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </span>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* 04. Milestones & Deliverables */}
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="pb-3 border-b border-slate-100 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  04. Milestones & Deliverables
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Break execution into scheduled checkpoints.
                </p>
              </div>
              {!isArchivedLocked && (
                <button
                  type="button"
                  onClick={addMilestone}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-900 bg-slate-100 border border-slate-200 rounded-lg hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  Add Milestone
                </button>
              )}
            </div>

            {validationErrors.milestones && (
              <p className="text-xs text-red-600">{validationErrors.milestones}</p>
            )}

            {draft.milestones.length === 0 ? (
              <div className="py-8 text-center border border-dashed border-slate-200 rounded-lg space-y-2">
                <p className="text-sm text-slate-600">No milestones added yet.</p>
                {!isArchivedLocked && (
                  <button
                    type="button"
                    onClick={addMilestone}
                    className="text-xs font-medium text-blue-600 hover:text-blue-700"
                  >
                    + Add your first milestone
                  </button>
                )}
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {draft.milestones.map((ms, idx) => (
                  <div key={ms.id} className="p-4 space-y-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-mono text-xs font-semibold text-slate-400 tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <input
                        type="text"
                        disabled={isArchivedLocked}
                        maxLength={BLUEPRINT_LIMITS.MILESTONE_TITLE_MAX}
                        value={ms.title}
                        onChange={(e) => updateMilestone(ms.id, { title: e.target.value })}
                        placeholder="Milestone title"
                        className="flex-1 min-w-0 px-3 py-1.5 text-sm font-medium text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      {!isArchivedLocked && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label="Move milestone up"
                            disabled={idx === 0}
                            onClick={() => moveMilestone(idx, -1)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 rounded"
                          >
                            <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label="Move milestone down"
                            disabled={idx === draft.milestones.length - 1}
                            onClick={() => moveMilestone(idx, 1)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 disabled:opacity-30 rounded"
                          >
                            <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            aria-label="Remove milestone"
                            onClick={() => removeMilestone(ms.id)}
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 pl-6">
                      <input
                        type="text"
                        disabled={isArchivedLocked}
                        maxLength={BLUEPRINT_LIMITS.MILESTONE_DELIVERABLE_MAX}
                        value={ms.deliverable}
                        onChange={(e) => updateMilestone(ms.id, { deliverable: e.target.value })}
                        placeholder="Expected deliverable or sign-off artifact"
                        className="sm:col-span-6 px-3 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <input
                        type="date"
                        disabled={isArchivedLocked}
                        value={ms.dueDate}
                        onChange={(e) => updateMilestone(ms.id, { dueDate: e.target.value })}
                        className="sm:col-span-3 px-2.5 py-1.5 text-xs font-mono text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <select
                        disabled={isArchivedLocked}
                        value={ms.status}
                        onChange={(e) =>
                          updateMilestone(ms.id, { status: e.target.value as MilestoneStatus })
                        }
                        className="sm:col-span-3 px-2.5 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                      >
                        <option value="planned">Planned</option>
                        <option value="in_progress">In Progress</option>
                        <option value="completed">Completed</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right 5 Columns: Live Project Charter Preview & Submit */}
        <aside className="lg:col-span-5 lg:sticky lg:top-6">
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-4">
              <span className="text-xs font-semibold text-slate-700">Live Project Charter</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleCopyMarkdown}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedMarkdown ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-600" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      Copy Markdown
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  JSON
                </button>
              </div>
            </div>

            <div className="p-6 space-y-6">
              {/* Header & Unboxed Metadata */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span>{categoryLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span>{visibilityLabel}</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize">{draft.priority} priority</span>
                  <span aria-hidden="true">·</span>
                  <span className="capitalize text-slate-900 font-medium">{draft.status}</span>
                </div>

                <h3 className="text-xl font-semibold text-slate-900 leading-snug">
                  {draft.title.trim() || 'Untitled Project'}
                </h3>

                <p className="font-mono text-xs text-slate-500">
                  /projects/{draft.slug.trim() || 'project-slug'}
                </p>
              </div>

              {/* 3-Column Hairline Metrics Strip */}
              <div className="grid grid-cols-3 border-y border-slate-200 divide-x divide-slate-200 py-3">
                <div className="pr-3">
                  <div className="text-xs text-slate-500">Budget</div>
                  <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                    {formatCurrency(draft.budget || 0, draft.currency)}
                  </div>
                </div>
                <div className="px-3">
                  <div className="text-xs text-slate-500">Target Date</div>
                  <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                    {draft.targetDate || 'TBD'}
                  </div>
                </div>
                <div className="pl-3">
                  <div className="text-xs text-slate-500">Milestones</div>
                  <div className="font-mono text-sm font-semibold text-slate-900 tabular-nums mt-0.5">
                    {draft.milestones.length}
                  </div>
                </div>
              </div>

              {/* Summary */}
              <div className="space-y-1.5">
                <h4 className="text-xs font-semibold text-slate-500">Executive Summary</h4>
                <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                  {draft.summary.trim() || 'Your project overview will appear here as you write.'}
                </p>
              </div>

              {/* Objectives */}
              {draft.objectives.trim() && (
                <div className="space-y-1.5 pt-4 border-t border-slate-100">
                  <h4 className="text-xs font-semibold text-slate-500">
                    Objectives & Success Criteria
                  </h4>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {draft.objectives}
                  </p>
                </div>
              )}

              {/* Capabilities & Tags as unboxed text */}
              {(draft.stack.length > 0 || draft.tags.length > 0) && (
                <div className="space-y-2 pt-4 border-t border-slate-100 text-xs text-slate-600">
                  {draft.stack.length > 0 && (
                    <div>
                      <span className="font-semibold text-slate-800">Stack: </span>
                      <span>{draft.stack.join(' · ')}</span>
                    </div>
                  )}
                  {draft.tags.length > 0 && (
                    <div className="font-mono text-slate-500">
                      {draft.tags.map((t) => `#${t}`).join('  ')}
                    </div>
                  )}
                </div>
              )}

              {/* Milestone Timeline */}
              <div className="space-y-2.5 pt-4 border-t border-slate-100">
                <h4 className="text-xs font-semibold text-slate-500">Delivery Schedule</h4>
                {draft.milestones.length === 0 ? (
                  <p className="text-xs text-slate-400">No milestones scheduled.</p>
                ) : (
                  <ol className="space-y-2">
                    {draft.milestones.map((m, idx) => (
                      <li
                        key={m.id}
                        className="flex items-start justify-between gap-3 text-xs leading-relaxed"
                      >
                        <div className="min-w-0">
                          <span className="font-mono text-slate-400 mr-2 tabular-nums">
                            {String(idx + 1).padStart(2, '0')}.
                          </span>
                          <span className="font-medium text-slate-800">
                            {m.title.trim() || 'Untitled milestone'}
                          </span>
                          {m.deliverable.trim() && (
                            <p className="text-slate-500 pl-6 truncate">{m.deliverable}</p>
                          )}
                        </div>
                        <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                          {m.dueDate || '—'}
                        </span>
                      </li>
                    ))}
                  </ol>
                )}
              </div>

              {saveError && (
                <div
                  role="alert"
                  className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700"
                >
                  {saveError}
                </div>
              )}
            </div>

            {/* Action Footer */}
            <div className="px-6 py-4 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3">
              {editingProjectId ? (
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="px-3.5 py-2 text-sm font-medium text-slate-700 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
                >
                  Cancel Edit
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setSlugTouched(false);
                    setValidationErrors({});
                    onReset();
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                  Reset
                </button>
              )}

              <button
                type="submit"
                disabled={isSaving || isArchivedLocked}
                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Saving...
                  </>
                ) : editingProjectId ? (
                  'Save Changes'
                ) : isSignedIn ? (
                  'Create Project'
                ) : (
                  'Sign in & Create Project'
                )}
              </button>
            </div>
          </div>
        </aside>
      </form>
    </section>
  );
}

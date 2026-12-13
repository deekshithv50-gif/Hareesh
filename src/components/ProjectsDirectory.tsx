import { useEffect, useMemo, useState } from 'react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  Archive,
  CheckCircle2,
  Circle,
  Clock,
  Copy,
  Download,
  Edit3,
  FolderPlus,
  PauseCircle,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { buildCharterMarkdown, downloadTextFile } from '../lib/exportCharter';
import {
  BLUEPRINT_LIMITS,
  PROJECT_CATEGORIES,
  PROJECT_STATUSES,
  formatCurrency,
  sanitizeMilestonePayload,
} from '../lib/validation';
import type {
  MilestoneRecord,
  MilestoneStatus,
  ProjectCategory,
  ProjectRecord,
  ProjectStatus,
} from '../types/project';

interface ProjectsDirectoryProps {
  projects: ProjectRecord[];
  loading: boolean;
  isSignedIn: boolean;
  uid: string | null;
  selectedProjectId: string | null;
  onSelectProject: (id: string | null) => void;
  onCreateNew: () => void;
  onEditProject: (project: ProjectRecord, milestones: MilestoneRecord[]) => void;
  onDuplicateProject: (project: ProjectRecord, milestones: MilestoneRecord[]) => void;
  onSignIn: () => void;
}

function StatusLabel({ status }: { status: ProjectStatus }) {
  switch (status) {
    case 'active':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Active
        </span>
      );
    case 'draft':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
          <Circle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Draft
        </span>
      );
    case 'paused':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-700">
          <PauseCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Paused
        </span>
      );
    case 'archived':
      return (
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500">
          <Archive className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          Archived
        </span>
      );
  }
}

export function ProjectsDirectory({
  projects,
  loading,
  isSignedIn,
  uid,
  selectedProjectId,
  onSelectProject,
  onCreateNew,
  onEditProject,
  onDuplicateProject,
  onSignIn,
}: ProjectsDirectoryProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ProjectStatus | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<ProjectCategory | 'all'>('all');

  const [milestones, setMilestones] = useState<MilestoneRecord[]>([]);
  const [milestonesLoading, setMilestonesLoading] = useState(false);

  const [newMilestoneTitle, setNewMilestoneTitle] = useState('');
  const [newMilestoneDeliverable, setNewMilestoneDeliverable] = useState('');
  const [newMilestoneDueDate, setNewMilestoneDueDate] = useState('');
  const [addingMilestone, setAddingMilestone] = useState(false);

  const [confirmArchive, setConfirmArchive] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [actionBusy, setActionBusy] = useState(false);

  const selectedProject = useMemo(
    () => projects.find((p) => p.id === selectedProjectId) || null,
    [projects, selectedProjectId]
  );

  useEffect(() => {
    setConfirmArchive(false);
    setConfirmDelete(false);
  }, [selectedProjectId]);

  useEffect(() => {
    if (!isSignedIn || !uid || !selectedProjectId) {
      setMilestones([]);
      return;
    }

    setMilestonesLoading(true);
    const path = `projects/${selectedProjectId}/milestones`;
    const q = query(
      collection(db, 'projects', selectedProjectId, 'milestones'),
      where('ownerId', '==', uid),
      limit(50)
    );

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded: MilestoneRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            projectId: String(data.projectId || selectedProjectId),
            ownerId: String(data.ownerId || uid),
            title: String(data.title || ''),
            deliverable: String(data.deliverable || ''),
            dueDate: String(data.dueDate || ''),
            status: (data.status as MilestoneStatus) || 'planned',
            orderIndex: typeof data.orderIndex === 'number' ? data.orderIndex : 0,
            createdAtMs: data.createdAt?.toMillis?.() || 0,
            updatedAtMs: data.updatedAt?.toMillis?.() || 0,
          };
        });
        loaded.sort((a, b) => a.orderIndex - b.orderIndex);
        setMilestones(loaded);
        setMilestonesLoading(false);
      },
      (error) => {
        setMilestonesLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [isSignedIn, uid, selectedProjectId]);

  const filteredProjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return projects.filter((p) => {
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;
      if (categoryFilter !== 'all' && p.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.slug.toLowerCase().includes(q) ||
        p.summary.toLowerCase().includes(q) ||
        p.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [projects, searchQuery, statusFilter, categoryFilter]);

  const metrics = useMemo(() => {
    const activeCount = projects.filter((p) => p.status === 'active').length;
    const draftCount = projects.filter((p) => p.status === 'draft').length;
    const usdBudget = projects
      .filter((p) => p.currency === 'USD' && p.status !== 'archived')
      .reduce((acc, p) => acc + (p.budget || 0), 0);
    return {
      total: projects.length,
      activeCount,
      draftCount,
      usdBudget,
    };
  }, [projects]);

  const getCategoryLabel = (category: string) =>
    PROJECT_CATEGORIES.find((c) => c.value === category)?.label || category;

  const handleStatusChange = async (project: ProjectRecord, nextStatus: ProjectStatus) => {
    if (project.status === 'archived') return;
    if (nextStatus === 'archived' && !confirmArchive) {
      setConfirmArchive(true);
      return;
    }
    setActionBusy(true);
    const path = `projects/${project.id}`;
    try {
      await updateDoc(doc(db, 'projects', project.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
      setConfirmArchive(false);
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteProject = async (project: ProjectRecord) => {
    setActionBusy(true);
    const path = `projects/${project.id}`;
    try {
      const batch = writeBatch(db);
      if (project.status !== 'archived') {
        milestones.forEach((ms) => {
          batch.delete(doc(db, 'projects', project.id, 'milestones', ms.id));
        });
      }
      batch.delete(doc(db, 'projects', project.id));
      await batch.commit();
      setConfirmDelete(false);
      onSelectProject(null);
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleMilestone = async (ms: MilestoneRecord) => {
    if (!selectedProject || selectedProject.status === 'archived') return;
    const order: MilestoneStatus[] = ['planned', 'in_progress', 'completed'];
    const nextStatus = order[(order.indexOf(ms.status) + 1) % order.length];
    const path = `projects/${selectedProject.id}/milestones/${ms.id}`;
    try {
      await updateDoc(doc(db, 'projects', selectedProject.id, 'milestones', ms.id), {
        status: nextStatus,
        updatedAt: serverTimestamp(),
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, path);
    }
  };

  const handleAddMilestone = async () => {
    if (!selectedProject || !uid || selectedProject.status === 'archived') return;
    const trimmed = newMilestoneTitle.trim();
    if (!trimmed) return;
    setAddingMilestone(true);
    const path = `projects/${selectedProject.id}/milestones`;
    try {
      const payload = sanitizeMilestonePayload(
        {
          id: 'new',
          title: trimmed,
          deliverable: newMilestoneDeliverable,
          dueDate: newMilestoneDueDate || selectedProject.targetDate || '',
          status: 'planned',
          orderIndex: milestones.length,
        },
        selectedProject.id,
        uid,
        milestones.length
      );
      await addDoc(collection(db, 'projects', selectedProject.id, 'milestones'), {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setNewMilestoneTitle('');
      setNewMilestoneDeliverable('');
      setNewMilestoneDueDate('');
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, path);
    } finally {
      setAddingMilestone(false);
    }
  };

  const handleDeleteMilestone = async (msId: string) => {
    if (!selectedProject || selectedProject.status === 'archived') return;
    const path = `projects/${selectedProject.id}/milestones/${msId}`;
    try {
      await deleteDoc(doc(db, 'projects', selectedProject.id, 'milestones', msId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, path);
    }
  };

  if (!isSignedIn) {
    return (
      <section className="max-w-[1000px] mx-auto px-4 sm:px-8 py-16">
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-5">
          <div className="mx-auto w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center text-slate-700">
            <FolderPlus className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-2 max-w-md mx-auto">
            <h1 className="text-xl font-semibold text-slate-900">
              Sign in to view your saved projects
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Your created project specifications, budgets, and delivery milestones are stored securely in your private workspace.
            </p>
          </div>
          <div className="flex items-center justify-center gap-3 pt-2">
            <button
              type="button"
              onClick={onSignIn}
              className="px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
            >
              Sign in with Google
            </button>
            <button
              type="button"
              onClick={onCreateNew}
              className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 transition-colors"
            >
              Draft a Project
            </button>
          </div>
        </div>
      </section>
    );
  }

  const completedMilestonesCount = milestones.filter((m) => m.status === 'completed').length;

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-8 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-slate-900">
            My Projects
          </h1>
          <p className="text-sm text-slate-600">
            Manage active initiatives, track milestone progress, and export charters.
          </p>
        </div>
        <button
          type="button"
          onClick={onCreateNew}
          className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden="true" />
          New Project
        </button>
      </div>

      {/* Real Workspace Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">Total Projects</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {metrics.total}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">Active</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {metrics.activeCount}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">In Draft</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            {metrics.draftCount}
          </div>
        </div>
        <div className="p-4 sm:p-5">
          <div className="text-xs text-slate-500">Active USD Budget</div>
          <div className="font-mono text-2xl font-semibold text-slate-900 tabular-nums mt-1">
            ${metrics.usdBudget.toLocaleString()}
          </div>
        </div>
      </div>

      {/* Filter Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 rounded-lg self-start">
          {(['all', 'active', 'draft', 'paused', 'archived'] as const).map((statusVal) => {
            const active = statusFilter === statusVal;
            return (
              <button
                key={statusVal}
                type="button"
                onClick={() => setStatusFilter(statusVal)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors capitalize whitespace-nowrap ${
                  active
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {statusVal === 'all' ? 'All Projects' : statusVal}
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search projects..."
              className="w-full sm:w-64 pl-9 pr-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <select
            aria-label="Filter by category"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as ProjectCategory | 'all')}
            className="px-3 py-2 text-sm text-slate-800 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            <option value="all">All Categories</option>
            {PROJECT_CATEGORIES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Content: Table + Optional Inspector */}
      {loading ? (
        <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-200">
          {[1, 2, 3].map((row) => (
            <div key={row} className="px-6 py-4 flex items-center justify-between gap-4 animate-pulse">
              <div className="space-y-2">
                <div className="h-4 w-48 bg-slate-200 rounded" />
                <div className="h-3 w-32 bg-slate-100 rounded" />
              </div>
              <div className="h-4 w-24 bg-slate-100 rounded" />
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-12 text-center space-y-4">
          <h2 className="text-lg font-semibold text-slate-900">No projects created yet</h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Create your first project specification to organize milestones, deliverables, and exportable charters.
          </p>
          <button
            type="button"
            onClick={onCreateNew}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-blue-600 rounded-lg hover:bg-blue-700 transition-colors"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            Create First Project
          </button>
        </div>
      ) : filteredProjects.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-3">
          <p className="text-sm font-medium text-slate-900">No projects match your filters</p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setStatusFilter('all');
              setCategoryFilter('all');
            }}
            className="px-4 py-2 text-xs font-medium text-slate-700 bg-slate-100 rounded-lg hover:bg-slate-200 transition-colors"
          >
            Clear Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Project Directory Table */}
          <div
            className={`${
              selectedProject ? 'lg:col-span-7' : 'lg:col-span-12'
            } bg-white border border-slate-200 rounded-xl overflow-hidden`}
          >
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                    <th className="py-3 px-4">Project</th>
                    <th className="py-3 px-4">Category</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4 text-right">Target Date</th>
                    <th className="py-3 px-4 text-right">Budget</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 text-sm">
                  {filteredProjects.map((project) => {
                    const isSelected = project.id === selectedProjectId;
                    return (
                      <tr
                        key={project.id}
                        onClick={() => onSelectProject(project.id)}
                        className={`cursor-pointer transition-colors ${
                          isSelected ? 'bg-blue-50/60' : 'hover:bg-slate-50'
                        }`}
                      >
                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-900">{project.title}</div>
                          <div className="font-mono text-xs text-slate-400">/{project.slug}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                          {getCategoryLabel(project.category)}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <StatusLabel status={project.status} />
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                          {project.targetDate || '—'}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono text-xs font-medium text-slate-900 tabular-nums whitespace-nowrap">
                          {formatCurrency(project.budget, project.currency)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Selected Project Inspector */}
          {selectedProject && (
            <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 text-xs text-slate-500">
                    <span>{getCategoryLabel(selectedProject.category)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{selectedProject.priority} priority</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{selectedProject.visibility}</span>
                  </div>
                  <h2 className="text-xl font-semibold text-slate-900 truncate">
                    {selectedProject.title}
                  </h2>
                  <p className="font-mono text-xs text-slate-500">/projects/{selectedProject.slug}</p>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  {selectedProject.status !== 'archived' && (
                    <button
                      type="button"
                      title="Edit specification"
                      onClick={() => onEditProject(selectedProject, milestones)}
                      className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                    >
                      <Edit3 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  )}
                  <button
                    type="button"
                    title="Duplicate as new project"
                    onClick={() => onDuplicateProject(selectedProject, milestones)}
                    className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <Copy className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    title="Download Markdown charter"
                    onClick={() =>
                      downloadTextFile(
                        `${selectedProject.slug}.md`,
                        buildCharterMarkdown(selectedProject, milestones),
                        'text/markdown'
                      )
                    }
                    className="p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <Download className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    title="Delete project"
                    onClick={() => setConfirmDelete((prev) => !prev)}
                    className="p-2 text-slate-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {confirmDelete && (
                <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-red-900">
                    Delete this project permanently?
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleDeleteProject(selectedProject)}
                      className="px-3 py-1 text-xs font-medium text-white bg-red-600 rounded-md hover:bg-red-700"
                    >
                      Delete
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(false)}
                      className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {/* Status Controls */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">Lifecycle Status</span>
                  {selectedProject.status === 'archived' && (
                    <span className="text-slate-500">Locked (Archived)</span>
                  )}
                </div>
                <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                  {PROJECT_STATUSES.map((s) => {
                    const active = selectedProject.status === s.value;
                    return (
                      <button
                        key={s.value}
                        type="button"
                        disabled={actionBusy || selectedProject.status === 'archived'}
                        onClick={() => handleStatusChange(selectedProject, s.value)}
                        className={`py-1.5 px-2 text-xs font-medium rounded-md transition-colors ${
                          active
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900 disabled:opacity-50'
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
                {confirmArchive && (
                  <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
                    <span className="text-xs text-amber-900">
                      Archiving locks this project from further edits.
                    </span>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleStatusChange(selectedProject, 'archived')}
                        className="px-2.5 py-1 text-xs font-medium text-white bg-amber-700 rounded-md"
                      >
                        Archive
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmArchive(false)}
                        className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Brief */}
              {selectedProject.summary && (
                <div className="space-y-1 pt-4 border-t border-slate-100">
                  <h3 className="text-xs font-semibold text-slate-500">Summary</h3>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {selectedProject.summary}
                  </p>
                </div>
              )}

              {selectedProject.objectives && (
                <div className="space-y-1 pt-4 border-t border-slate-100">
                  <h3 className="text-xs font-semibold text-slate-500">Objectives</h3>
                  <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
                    {selectedProject.objectives}
                  </p>
                </div>
              )}

              {/* Milestones Checklist */}
              <div className="space-y-3 pt-4 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold text-slate-500">Milestones</h3>
                  <span className="font-mono text-xs text-slate-600 tabular-nums">
                    {completedMilestonesCount}/{milestones.length} completed
                  </span>
                </div>

                {milestones.length > 0 && (
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-blue-600 transition-all"
                      style={{
                        width: `${Math.round((completedMilestonesCount / milestones.length) * 100)}%`,
                      }}
                    />
                  </div>
                )}

                {milestonesLoading ? (
                  <div className="py-4 text-xs text-slate-400">Loading milestones...</div>
                ) : milestones.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2">No milestones recorded.</p>
                ) : (
                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-lg">
                    {milestones.map((ms) => (
                      <div key={ms.id} className="p-3 flex items-start justify-between gap-3">
                        <button
                          type="button"
                          disabled={selectedProject.status === 'archived'}
                          onClick={() => handleToggleMilestone(ms)}
                          className="flex items-start gap-2.5 text-left min-w-0 flex-1 group"
                        >
                          <span className="mt-0.5 shrink-0">
                            {ms.status === 'completed' ? (
                              <CheckCircle2 className="w-4 h-4 text-emerald-600" aria-hidden="true" />
                            ) : ms.status === 'in_progress' ? (
                              <Clock className="w-4 h-4 text-amber-600" aria-hidden="true" />
                            ) : (
                              <Circle className="w-4 h-4 text-slate-300 group-hover:text-slate-500" aria-hidden="true" />
                            )}
                          </span>
                          <div className="min-w-0">
                            <div
                              className={`text-sm font-medium ${
                                ms.status === 'completed'
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-900'
                              }`}
                            >
                              {ms.title}
                            </div>
                            {ms.deliverable && (
                              <div className="text-xs text-slate-500 mt-0.5">{ms.deliverable}</div>
                            )}
                            <div className="font-mono text-xs text-slate-400 mt-1 tabular-nums">
                              {ms.status.replace('_', ' ')} {ms.dueDate ? `· Due ${ms.dueDate}` : ''}
                            </div>
                          </div>
                        </button>
                        {selectedProject.status !== 'archived' && (
                          <button
                            type="button"
                            aria-label={`Delete milestone ${ms.title}`}
                            onClick={() => handleDeleteMilestone(ms.id)}
                            className="p-1 text-slate-300 hover:text-red-600 shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}

                {selectedProject.status !== 'archived' && (
                  <div className="pt-2 space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        maxLength={BLUEPRINT_LIMITS.MILESTONE_TITLE_MAX}
                        value={newMilestoneTitle}
                        onChange={(e) => setNewMilestoneTitle(e.target.value)}
                        placeholder="Add milestone title..."
                        className="flex-1 min-w-0 px-3 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                      />
                      <button
                        type="button"
                        disabled={addingMilestone || !newMilestoneTitle.trim()}
                        onClick={handleAddMilestone}
                        className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-40 whitespace-nowrap shrink-0"
                      >
                        Add
                      </button>
                    </div>
                    {newMilestoneTitle.trim().length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="text"
                          maxLength={BLUEPRINT_LIMITS.MILESTONE_DELIVERABLE_MAX}
                          value={newMilestoneDeliverable}
                          onChange={(e) => setNewMilestoneDeliverable(e.target.value)}
                          placeholder="Deliverable (optional)"
                          className="px-3 py-1.5 text-xs text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                        <input
                          type="date"
                          value={newMilestoneDueDate}
                          onChange={(e) => setNewMilestoneDueDate(e.target.value)}
                          className="px-3 py-1.5 text-xs font-mono text-slate-700 bg-white border border-slate-200 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-600"
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

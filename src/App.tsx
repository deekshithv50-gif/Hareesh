import { useEffect, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  where,
  writeBatch,
} from 'firebase/firestore';
import { CheckCircle2, X } from 'lucide-react';
import { ProjectCreator } from './components/ProjectCreator';
import { ProjectsDirectory } from './components/ProjectsDirectory';
import { TemplatesView } from './components/TemplatesView';
import { TopBar } from './components/TopBar';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './firebase';
import { EMPTY_PROJECT_DRAFT, type ProjectTemplate } from './lib/templates';
import {
  createClientId,
  sanitizeMilestonePayload,
  sanitizeProjectPayload,
} from './lib/validation';
import type {
  MilestoneRecord,
  ProjectCategory,
  ProjectCurrency,
  ProjectDraft,
  ProjectPriority,
  ProjectRecord,
  ProjectStatus,
  ProjectVisibility,
  WorkspaceTab,
} from './types/project';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [activeTab, setActiveTab] = useState<WorkspaceTab>('create');
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [projectsLoading, setProjectsLoading] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);

  const [draft, setDraft] = useState<ProjectDraft>(() => EMPTY_PROJECT_DRAFT());
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editingOriginalStatus, setEditingOriginalStatus] = useState<ProjectStatus | null>(null);
  const [editingOriginalMilestoneIds, setEditingOriginalMilestoneIds] = useState<string[]>([]);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
    });
    return unsubscribe;
  }, []);

  const uid = user?.uid || null;

  useEffect(() => {
    if (!authReady || !uid) {
      setProjects([]);
      setProjectsLoading(false);
      return;
    }

    setProjectsLoading(true);
    const path = 'projects';
    const q = query(collection(db, path), where('ownerId', '==', uid), limit(50));

    const unsubscribe = onSnapshot(
      q,
      (snapshot) => {
        const loaded: ProjectRecord[] = snapshot.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            ownerId: String(data.ownerId || uid),
            ownerName: String(data.ownerName || ''),
            title: String(data.title || 'Untitled'),
            slug: String(data.slug || d.id),
            category: (data.category as ProjectCategory) || 'software',
            visibility: (data.visibility as ProjectVisibility) || 'private',
            status: (data.status as ProjectStatus) || 'draft',
            priority: (data.priority as ProjectPriority) || 'medium',
            summary: String(data.summary || ''),
            objectives: String(data.objectives || ''),
            targetDate: String(data.targetDate || ''),
            budget: typeof data.budget === 'number' ? data.budget : 0,
            currency: (data.currency as ProjectCurrency) || 'USD',
            tags: Array.isArray(data.tags) ? data.tags.map(String) : [],
            stack: Array.isArray(data.stack) ? data.stack.map(String) : [],
            createdAtMs: data.createdAt?.toMillis?.() || 0,
            updatedAtMs: data.updatedAt?.toMillis?.() || 0,
          };
        });
        loaded.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        setProjects(loaded);
        setProjectsLoading(false);
      },
      (error) => {
        setProjectsLoading(false);
        handleFirestoreError(error, OperationType.LIST, path);
      }
    );

    return unsubscribe;
  }, [authReady, uid]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((current) => (current === msg ? null : current));
    }, 4000);
  };

  const handleSignIn = async (): Promise<User | null> => {
    setSaveError(null);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      return cred.user;
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Sign-in could not be completed.';
      if (!msg.includes('popup-closed-by-user')) {
        setSaveError(msg);
      }
      return null;
    }
  };

  const handleSignOut = async () => {
    await signOut(auth);
    setSelectedProjectId(null);
    setEditingProjectId(null);
    setEditingOriginalStatus(null);
  };

  const handleSaveProject = async () => {
    setSaveError(null);
    let activeUser = user;
    if (!activeUser) {
      activeUser = await handleSignIn();
      if (!activeUser) return;
    }

    setIsSaving(true);
    const ownerId = activeUser.uid;
    const ownerName = activeUser.displayName || activeUser.email?.split('@')[0] || 'Workspace User';

    try {
      if (editingProjectId) {
        const projectRef = doc(db, 'projects', editingProjectId);
        const sanitized = sanitizeProjectPayload(draft, ownerId, ownerName);
        const { ownerId: _ignoredOwner, ...updatableFields } = sanitized;

        const batch = writeBatch(db);
        batch.update(projectRef, {
          ...updatableFields,
          updatedAt: serverTimestamp(),
        });

        const keptIds = new Set<string>();
        draft.milestones.forEach((ms, index) => {
          const validId = ms.id && /^[a-zA-Z0-9_-]+$/.test(ms.id) ? ms.id : createClientId('ms');
          const msRef = doc(db, 'projects', editingProjectId, 'milestones', validId);
          const msPayload = sanitizeMilestonePayload(ms, editingProjectId, ownerId, index);

          if (editingOriginalMilestoneIds.includes(validId)) {
            keptIds.add(validId);
            const { projectId: _p, ownerId: _o, ...msUpdatable } = msPayload;
            batch.update(msRef, {
              ...msUpdatable,
              updatedAt: serverTimestamp(),
            });
          } else {
            batch.set(msRef, {
              ...msPayload,
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          }
        });

        editingOriginalMilestoneIds.forEach((origId) => {
          if (!keptIds.has(origId)) {
            batch.delete(doc(db, 'projects', editingProjectId, 'milestones', origId));
          }
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.UPDATE, `projects/${editingProjectId}`);
        }

        const savedId = editingProjectId;
        setEditingProjectId(null);
        setEditingOriginalStatus(null);
        setEditingOriginalMilestoneIds([]);
        setDraft(EMPTY_PROJECT_DRAFT());
        setSelectedProjectId(savedId);
        setActiveTab('projects');
        showToast(`Updated "${sanitized.title}"`);
      } else {
        const projectId = createClientId('prj');
        const projectRef = doc(db, 'projects', projectId);
        const sanitized = sanitizeProjectPayload(draft, ownerId, ownerName);

        const batch = writeBatch(db);
        batch.set(projectRef, {
          ...sanitized,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });

        draft.milestones.forEach((ms, index) => {
          const msId = createClientId('ms');
          const msRef = doc(db, 'projects', projectId, 'milestones', msId);
          const msPayload = sanitizeMilestonePayload(ms, projectId, ownerId, index);
          batch.set(msRef, {
            ...msPayload,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        });

        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `projects/${projectId}`);
        }

        setDraft(EMPTY_PROJECT_DRAFT());
        setSelectedProjectId(projectId);
        setActiveTab('projects');
        showToast(`Created "${sanitized.title}"`);
      }
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Could not save project.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditProject = (project: ProjectRecord, milestones: MilestoneRecord[]) => {
    setSaveError(null);
    setEditingProjectId(project.id);
    setEditingOriginalStatus(project.status);
    setEditingOriginalMilestoneIds(milestones.map((m) => m.id));
    setDraft({
      title: project.title,
      slug: project.slug,
      category: project.category,
      visibility: project.visibility,
      status: project.status,
      priority: project.priority,
      summary: project.summary,
      objectives: project.objectives,
      targetDate: project.targetDate,
      budget: project.budget,
      currency: project.currency,
      tags: project.tags,
      stack: project.stack,
      milestones: milestones.map((m, idx) => ({
        id: m.id,
        title: m.title,
        deliverable: m.deliverable,
        dueDate: m.dueDate,
        status: m.status,
        orderIndex: idx,
      })),
    });
    setActiveTab('create');
  };

  const handleDuplicateProject = (project: ProjectRecord, milestones: MilestoneRecord[]) => {
    setSaveError(null);
    setEditingProjectId(null);
    setEditingOriginalStatus(null);
    setEditingOriginalMilestoneIds([]);
    setDraft({
      title: `${project.title} (Copy)`.slice(0, 120),
      slug: `${project.slug}-copy`.slice(0, 80),
      category: project.category,
      visibility: project.visibility,
      status: 'draft',
      priority: project.priority,
      summary: project.summary,
      objectives: project.objectives,
      targetDate: project.targetDate,
      budget: project.budget,
      currency: project.currency,
      tags: [...project.tags],
      stack: [...project.stack],
      milestones: milestones.map((m, idx) => ({
        id: createClientId('ms'),
        title: m.title,
        deliverable: m.deliverable,
        dueDate: m.dueDate,
        status: 'planned',
        orderIndex: idx,
      })),
    });
    setActiveTab('create');
  };

  const handleUseTemplate = (template: ProjectTemplate) => {
    setSaveError(null);
    setEditingProjectId(null);
    setEditingOriginalStatus(null);
    setEditingOriginalMilestoneIds([]);
    setDraft(template.createDraft());
    setActiveTab('create');
  };

  const handleStartBlank = () => {
    setSaveError(null);
    setEditingProjectId(null);
    setEditingOriginalStatus(null);
    setEditingOriginalMilestoneIds([]);
    setDraft(EMPTY_PROJECT_DRAFT());
    setActiveTab('create');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#fafafa] text-slate-900">
      <TopBar
        activeTab={activeTab}
        onSelectTab={setActiveTab}
        projectCount={projects.length}
        user={user}
        authReady={authReady}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
      />

      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-40 flex items-center gap-2.5 px-4 py-3 bg-slate-900 text-white text-sm font-medium rounded-xl shadow-lg"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" aria-hidden="true" />
          <span>{toastMessage}</span>
          <button
            type="button"
            aria-label="Dismiss notification"
            onClick={() => setToastMessage(null)}
            className="ml-1 text-slate-400 hover:text-white"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      <main className="flex-1">
        {activeTab === 'create' && (
          <ProjectCreator
            draft={draft}
            onChangeDraft={setDraft}
            editingProjectId={editingProjectId}
            editingProjectOriginalStatus={editingOriginalStatus}
            isSaving={isSaving}
            saveError={saveError}
            isSignedIn={Boolean(user)}
            onSubmit={handleSaveProject}
            onReset={handleStartBlank}
            onCancelEdit={() => {
              setEditingProjectId(null);
              setEditingOriginalStatus(null);
              setEditingOriginalMilestoneIds([]);
              setDraft(EMPTY_PROJECT_DRAFT());
              setActiveTab('projects');
            }}
          />
        )}

        {activeTab === 'projects' && (
          <ProjectsDirectory
            projects={projects}
            loading={projectsLoading}
            isSignedIn={Boolean(user)}
            uid={uid}
            selectedProjectId={selectedProjectId}
            onSelectProject={setSelectedProjectId}
            onCreateNew={handleStartBlank}
            onEditProject={handleEditProject}
            onDuplicateProject={handleDuplicateProject}
            onSignIn={handleSignIn}
          />
        )}

        {activeTab === 'templates' && (
          <TemplatesView
            onSelectTemplate={handleUseTemplate}
            onStartBlank={handleStartBlank}
          />
        )}
      </main>

      <footer className="border-t border-slate-200 bg-white mt-12">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-8 py-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <span>Forma · Project Specification & Kickoff Workspace</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className="hover:text-slate-900 transition-colors"
            >
              Create Project
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('projects')}
              className="hover:text-slate-900 transition-colors"
            >
              My Projects
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('templates')}
              className="hover:text-slate-900 transition-colors"
            >
              Blueprints
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

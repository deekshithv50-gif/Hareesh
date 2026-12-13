export type ProjectCategory =
  | 'software'
  | 'product'
  | 'research'
  | 'marketing'
  | 'operations'
  | 'design';

export type ProjectVisibility = 'private' | 'team' | 'public';

export type ProjectStatus = 'draft' | 'active' | 'paused' | 'archived';

export type ProjectPriority = 'low' | 'medium' | 'high' | 'critical';

export type ProjectCurrency = 'USD' | 'EUR' | 'GBP' | 'JPY' | 'INR';

export type MilestoneStatus = 'planned' | 'in_progress' | 'completed';

export interface MilestoneDraft {
  id: string;
  title: string;
  deliverable: string;
  dueDate: string;
  status: MilestoneStatus;
  orderIndex: number;
}

export interface ProjectDraft {
  title: string;
  slug: string;
  category: ProjectCategory;
  visibility: ProjectVisibility;
  status: ProjectStatus;
  priority: ProjectPriority;
  summary: string;
  objectives: string;
  targetDate: string;
  budget: number;
  currency: ProjectCurrency;
  tags: string[];
  stack: string[];
  milestones: MilestoneDraft[];
}

export interface ProjectRecord {
  id: string;
  ownerId: string;
  ownerName: string;
  title: string;
  slug: string;
  category: ProjectCategory;
  visibility: ProjectVisibility;
  status: ProjectStatus;
  priority: ProjectPriority;
  summary: string;
  objectives: string;
  targetDate: string;
  budget: number;
  currency: ProjectCurrency;
  tags: string[];
  stack: string[];
  createdAtMs: number;
  updatedAtMs: number;
}

export interface MilestoneRecord {
  id: string;
  projectId: string;
  ownerId: string;
  title: string;
  deliverable: string;
  dueDate: string;
  status: MilestoneStatus;
  orderIndex: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export type WorkspaceTab = 'create' | 'projects' | 'templates';

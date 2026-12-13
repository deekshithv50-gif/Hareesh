import type {
  MilestoneDraft,
  ProjectCategory,
  ProjectCurrency,
  ProjectDraft,
  ProjectPriority,
  ProjectStatus,
  ProjectVisibility,
} from '../types/project';

// Synchronized verbatim with firebase-blueprint.json & firestore.rules
export const BLUEPRINT_LIMITS = {
  ID_MAX: 128,
  ID_PATTERN: /^[a-zA-Z0-9_-]+$/,
  OWNER_NAME_MIN: 1,
  OWNER_NAME_MAX: 120,
  TITLE_MIN: 2,
  TITLE_MAX: 120,
  SLUG_MIN: 2,
  SLUG_MAX: 80,
  SLUG_PATTERN: /^[a-z0-9-]+$/,
  SUMMARY_MAX: 1000,
  OBJECTIVES_MAX: 2000,
  DATE_MAX: 20,
  BUDGET_MIN: 0,
  BUDGET_MAX: 100000000,
  TAGS_MAX_COUNT: 8,
  TAG_ITEM_MAX: 32,
  STACK_MAX_COUNT: 10,
  STACK_ITEM_MAX: 40,
  MILESTONE_TITLE_MIN: 1,
  MILESTONE_TITLE_MAX: 140,
  MILESTONE_DELIVERABLE_MAX: 300,
  MILESTONE_ORDER_MAX: 100,
} as const;

export const PROJECT_CATEGORIES: { value: ProjectCategory; label: string }[] = [
  { value: 'software', label: 'Software Engineering' },
  { value: 'product', label: 'Product Launch' },
  { value: 'design', label: 'Design & Brand' },
  { value: 'research', label: 'Research & R&D' },
  { value: 'marketing', label: 'Growth & Campaign' },
  { value: 'operations', label: 'Operations & Process' },
];

export const PROJECT_VISIBILITIES: { value: ProjectVisibility; label: string; hint: string }[] = [
  { value: 'private', label: 'Private', hint: 'Only visible in your workspace' },
  { value: 'team', label: 'Team', hint: 'Prepared for internal team sharing' },
  { value: 'public', label: 'Public Charter', hint: 'Formatted for external stakeholders' },
];

export const PROJECT_PRIORITIES: { value: ProjectPriority; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'medium', label: 'Medium' },
  { value: 'high', label: 'High' },
  { value: 'critical', label: 'Critical' },
];

export const PROJECT_STATUSES: { value: ProjectStatus; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'active', label: 'Active' },
  { value: 'paused', label: 'Paused' },
  { value: 'archived', label: 'Archived' },
];

export const PROJECT_CURRENCIES: ProjectCurrency[] = ['USD', 'EUR', 'GBP', 'JPY', 'INR'];

export function toSlug(input: string): string {
  const cleaned = input
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, BLUEPRINT_LIMITS.SLUG_MAX);
  return cleaned;
}

export function createClientId(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const time = Date.now().toString(36);
  return `${prefix}_${time}_${rand}`.replace(/[^a-zA-Z0-9_-]/g, '');
}

export function validateProjectDraft(draft: ProjectDraft): Record<string, string> {
  const errors: Record<string, string> = {};
  const title = draft.title.trim();
  const slug = draft.slug.trim();

  if (title.length < BLUEPRINT_LIMITS.TITLE_MIN || title.length > BLUEPRINT_LIMITS.TITLE_MAX) {
    errors.title = `Project title must be between ${BLUEPRINT_LIMITS.TITLE_MIN} and ${BLUEPRINT_LIMITS.TITLE_MAX} characters.`;
  }

  if (
    slug.length < BLUEPRINT_LIMITS.SLUG_MIN ||
    slug.length > BLUEPRINT_LIMITS.SLUG_MAX ||
    !BLUEPRINT_LIMITS.SLUG_PATTERN.test(slug)
  ) {
    errors.slug = 'Slug must use 2–80 lowercase letters, numbers, or hyphens.';
  }

  if (draft.summary.length > BLUEPRINT_LIMITS.SUMMARY_MAX) {
    errors.summary = `Summary cannot exceed ${BLUEPRINT_LIMITS.SUMMARY_MAX} characters.`;
  }

  if (draft.objectives.length > BLUEPRINT_LIMITS.OBJECTIVES_MAX) {
    errors.objectives = `Objectives cannot exceed ${BLUEPRINT_LIMITS.OBJECTIVES_MAX} characters.`;
  }

  if (
    Number.isNaN(draft.budget) ||
    draft.budget < BLUEPRINT_LIMITS.BUDGET_MIN ||
    draft.budget > BLUEPRINT_LIMITS.BUDGET_MAX
  ) {
    errors.budget = `Budget must be between 0 and ${BLUEPRINT_LIMITS.BUDGET_MAX.toLocaleString()}.`;
  }

  if (draft.tags.length > BLUEPRINT_LIMITS.TAGS_MAX_COUNT) {
    errors.tags = `Maximum ${BLUEPRINT_LIMITS.TAGS_MAX_COUNT} tags allowed.`;
  }

  if (draft.stack.length > BLUEPRINT_LIMITS.STACK_MAX_COUNT) {
    errors.stack = `Maximum ${BLUEPRINT_LIMITS.STACK_MAX_COUNT} stack items allowed.`;
  }

  const invalidMilestone = draft.milestones.find(
    (m) =>
      m.title.trim().length < BLUEPRINT_LIMITS.MILESTONE_TITLE_MIN ||
      m.title.trim().length > BLUEPRINT_LIMITS.MILESTONE_TITLE_MAX ||
      m.deliverable.length > BLUEPRINT_LIMITS.MILESTONE_DELIVERABLE_MAX
  );

  if (invalidMilestone) {
    errors.milestones = 'Each milestone needs a title (1–140 chars) and deliverable under 300 chars.';
  }

  return errors;
}

export function sanitizeProjectPayload(draft: ProjectDraft, ownerId: string, ownerName: string) {
  const cleanTitle = draft.title.trim().slice(0, BLUEPRINT_LIMITS.TITLE_MAX);
  const rawSlug = toSlug(draft.slug || cleanTitle);
  const cleanSlug =
    rawSlug.length >= BLUEPRINT_LIMITS.SLUG_MIN ? rawSlug : `project-${Date.now().toString(36)}`;

  const cleanTags = draft.tags
    .map((t) => t.trim().slice(0, BLUEPRINT_LIMITS.TAG_ITEM_MAX))
    .filter((t) => t.length > 0)
    .slice(0, BLUEPRINT_LIMITS.TAGS_MAX_COUNT);

  const cleanStack = draft.stack
    .map((s) => s.trim().slice(0, BLUEPRINT_LIMITS.STACK_ITEM_MAX))
    .filter((s) => s.length > 0)
    .slice(0, BLUEPRINT_LIMITS.STACK_MAX_COUNT);

  const safeBudget = Math.min(
    BLUEPRINT_LIMITS.BUDGET_MAX,
    Math.max(BLUEPRINT_LIMITS.BUDGET_MIN, Number.isFinite(draft.budget) ? draft.budget : 0)
  );

  return {
    ownerId,
    ownerName: (ownerName.trim() || 'Workspace Owner').slice(0, BLUEPRINT_LIMITS.OWNER_NAME_MAX),
    title: cleanTitle,
    slug: cleanSlug,
    category: draft.category,
    visibility: draft.visibility,
    status: draft.status,
    priority: draft.priority,
    summary: draft.summary.trim().slice(0, BLUEPRINT_LIMITS.SUMMARY_MAX),
    objectives: draft.objectives.trim().slice(0, BLUEPRINT_LIMITS.OBJECTIVES_MAX),
    targetDate: draft.targetDate.trim().slice(0, BLUEPRINT_LIMITS.DATE_MAX),
    budget: safeBudget,
    currency: draft.currency,
    tags: cleanTags,
    stack: cleanStack,
  };
}

export function sanitizeMilestonePayload(
  milestone: MilestoneDraft,
  projectId: string,
  ownerId: string,
  index: number
) {
  return {
    projectId,
    ownerId,
    title: milestone.title.trim().slice(0, BLUEPRINT_LIMITS.MILESTONE_TITLE_MAX),
    deliverable: milestone.deliverable.trim().slice(0, BLUEPRINT_LIMITS.MILESTONE_DELIVERABLE_MAX),
    dueDate: milestone.dueDate.trim().slice(0, BLUEPRINT_LIMITS.DATE_MAX),
    status: milestone.status,
    orderIndex: Math.min(BLUEPRINT_LIMITS.MILESTONE_ORDER_MAX, Math.max(0, index)),
  };
}

export function formatCurrency(amount: number, currency: ProjectCurrency): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency,
      maximumFractionDigits: 0,
    }).format(amount);
  } catch {
    return `${currency} ${amount.toLocaleString()}`;
  }
}

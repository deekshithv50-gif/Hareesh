import type { ProjectDraft } from '../types/project';
import { createClientId } from './validation';

export interface ProjectTemplate {
  id: string;
  name: string;
  subtitle: string;
  category: ProjectDraft['category'];
  estimatedDuration: string;
  createDraft: () => ProjectDraft;
}

function futureDate(daysAhead: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysAhead);
  return date.toISOString().slice(0, 10);
}

export const EMPTY_PROJECT_DRAFT = (): ProjectDraft => ({
  title: '',
  slug: '',
  category: 'software',
  visibility: 'private',
  status: 'active',
  priority: 'medium',
  summary: '',
  objectives: '',
  targetDate: futureDate(45),
  budget: 15000,
  currency: 'USD',
  tags: [],
  stack: [],
  milestones: [
    {
      id: createClientId('ms'),
      title: 'Scope & Architecture Sign-Off',
      deliverable: 'Approved technical specification and delivery timeline',
      dueDate: futureDate(10),
      status: 'planned',
      orderIndex: 0,
    },
    {
      id: createClientId('ms'),
      title: 'Core Build & Internal Review',
      deliverable: 'Working prototype deployed to staging environment',
      dueDate: futureDate(28),
      status: 'planned',
      orderIndex: 1,
    },
  ],
});

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    id: 'saas-mvp',
    name: 'SaaS Product Release',
    subtitle: 'Full-stack web application from architecture spec to production launch.',
    category: 'software',
    estimatedDuration: '6 weeks',
    createDraft: () => ({
      title: 'Customer Portal v1',
      slug: 'customer-portal-v1',
      category: 'software',
      visibility: 'team',
      status: 'active',
      priority: 'high',
      summary:
        'Build a self-serve customer workspace enabling account onboarding, billing visibility, and usage reporting without support intervention.',
      objectives:
        '- Reduce manual onboarding tickets by 60% within 30 days of release\n- Achieve sub-200ms p95 API latency on core dashboard queries\n- Ship role-based access controls and audit logging before general availability',
      targetDate: futureDate(42),
      budget: 28000,
      currency: 'USD',
      tags: ['saas', 'customer-portal', 'q2-launch'],
      stack: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Tailwind CSS'],
      milestones: [
        {
          id: createClientId('ms'),
          title: 'Data Model & Auth Spec',
          deliverable: 'Signed-off ERD, permission matrix, and API contract',
          dueDate: futureDate(7),
          status: 'in_progress',
          orderIndex: 0,
        },
        {
          id: createClientId('ms'),
          title: 'Core Workspace & Billing Views',
          deliverable: 'Interactive account portal connected to staging APIs',
          dueDate: futureDate(24),
          status: 'planned',
          orderIndex: 1,
        },
        {
          id: createClientId('ms'),
          title: 'Security Audit & GA Rollout',
          deliverable: 'Load test report, runbook, and 100% production cutover',
          dueDate: futureDate(42),
          status: 'planned',
          orderIndex: 2,
        },
      ],
    }),
  },
  {
    id: 'design-system',
    name: 'Design System Foundation',
    subtitle: 'Unified token architecture, accessible UI primitives, and Figma parity.',
    category: 'design',
    estimatedDuration: '4 weeks',
    createDraft: () => ({
      title: 'Horizon Design Tokens & UI Kit',
      slug: 'horizon-design-system',
      category: 'design',
      visibility: 'team',
      status: 'active',
      priority: 'medium',
      summary:
        'Standardize typography, spacing scales, surface contrast, and interactive form components across all web properties.',
      objectives:
        '- Eliminate duplicated button/input styles across 4 product repositories\n- Enforce WCAG AA contrast ratios across light and dark themes\n- Publish versioned component documentation with live usage guidelines',
      targetDate: futureDate(30),
      budget: 14000,
      currency: 'USD',
      tags: ['design-system', 'accessibility', 'ui-kit'],
      stack: ['Figma', 'React', 'Tailwind CSS', 'Storybook', 'Playwright'],
      milestones: [
        {
          id: createClientId('ms'),
          title: 'Token Audit & Color Matrix',
          deliverable: 'Semantic color, radius, and typographic scale spec',
          dueDate: futureDate(8),
          status: 'planned',
          orderIndex: 0,
        },
        {
          id: createClientId('ms'),
          title: 'Accessible Primitive Library',
          deliverable: '18 keyboard-navigable form and overlay components',
          dueDate: futureDate(21),
          status: 'planned',
          orderIndex: 1,
        },
        {
          id: createClientId('ms'),
          title: 'Team Adoption & Migration Guide',
          deliverable: 'Package release and codebase migration checklist',
          dueDate: futureDate(30),
          status: 'planned',
          orderIndex: 2,
        },
      ],
    }),
  },
  {
    id: 'research-study',
    name: 'Applied R&D Evaluation',
    subtitle: 'Structured hypothesis validation, benchmark harness, and decision memo.',
    category: 'research',
    estimatedDuration: '3 weeks',
    createDraft: () => ({
      title: 'Latency & Retrieval Benchmark Study',
      slug: 'retrieval-benchmark-study',
      category: 'research',
      visibility: 'private',
      status: 'draft',
      priority: 'high',
      summary:
        'Evaluate hybrid lexical-vector indexing strategies on domain documents to establish accuracy and cost baselines before production investment.',
      objectives:
        '- Assemble a 250-query golden evaluation set reviewed by domain leads\n- Measure precision@5, median query latency, and monthly storage cost\n- Deliver a clear go/no-go architecture recommendation',
      targetDate: futureDate(21),
      budget: 6500,
      currency: 'USD',
      tags: ['benchmark', 'r-and-d', 'evaluation'],
      stack: ['Python', 'DuckDB', 'OpenTelemetry', 'Markdown'],
      milestones: [
        {
          id: createClientId('ms'),
          title: 'Golden Dataset Curation',
          deliverable: '250 annotated test queries and ground-truth pairs',
          dueDate: futureDate(7),
          status: 'planned',
          orderIndex: 0,
        },
        {
          id: createClientId('ms'),
          title: 'Automated Harness & Runs',
          deliverable: 'Reproducible benchmark scripts and CSV telemetry',
          dueDate: futureDate(15),
          status: 'planned',
          orderIndex: 1,
        },
        {
          id: createClientId('ms'),
          title: 'Executive Decision Brief',
          deliverable: 'Comparative cost/latency report and recommendation',
          dueDate: futureDate(21),
          status: 'planned',
          orderIndex: 2,
        },
      ],
    }),
  },
  {
    id: 'product-launch',
    name: 'Go-To-Market Launch',
    subtitle: 'Cross-functional campaign, customer enablement, and launch readiness.',
    category: 'marketing',
    estimatedDuration: '5 weeks',
    createDraft: () => ({
      title: 'Autumn Platform Launch Campaign',
      slug: 'autumn-platform-launch',
      category: 'marketing',
      visibility: 'team',
      status: 'active',
      priority: 'critical',
      summary:
        'Coordinate product messaging, launch landing pages, customer case studies, and sales enablement ahead of the Q4 release window.',
      objectives:
        '- Generate 1,200 qualified demo requests in the first 14 days\n- Publish 3 attributable customer outcome case studies\n- Equip solutions engineering with live sandbox scripts',
      targetDate: futureDate(35),
      budget: 32000,
      currency: 'USD',
      tags: ['gtm', 'launch', 'enablement'],
      stack: ['Webflow', 'HubSpot', 'Loom', 'Notion', 'GA4'],
      milestones: [
        {
          id: createClientId('ms'),
          title: 'Messaging & Positioning Lock',
          deliverable: 'Approved narrative deck and launch FAQ',
          dueDate: futureDate(10),
          status: 'planned',
          orderIndex: 0,
        },
        {
          id: createClientId('ms'),
          title: 'Web Assets & Case Studies',
          deliverable: 'Staged release page and 3 reviewed customer stories',
          dueDate: futureDate(24),
          status: 'planned',
          orderIndex: 1,
        },
        {
          id: createClientId('ms'),
          title: 'Launch Day Coordination',
          deliverable: 'Press distribution, changelog post, and live funnel tracking',
          dueDate: futureDate(35),
          status: 'planned',
          orderIndex: 2,
        },
      ],
    }),
  },
];

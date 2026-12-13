import type { MilestoneDraft, MilestoneRecord, ProjectDraft, ProjectRecord } from '../types/project';
import { formatCurrency } from './validation';

export function buildCharterMarkdown(
  project: ProjectDraft | ProjectRecord,
  milestones: (MilestoneDraft | MilestoneRecord)[]
): string {
  const sorted = [...milestones].sort((a, b) => a.orderIndex - b.orderIndex);
  const lines: string[] = [
    `# ${project.title || 'Untitled Project'}`,
    '',
    `- **Slug:** \`${project.slug || 'draft-project'}\``,
    `- **Category:** ${project.category}`,
    `- **Status:** ${project.status}`,
    `- **Priority:** ${project.priority}`,
    `- **Visibility:** ${project.visibility}`,
    `- **Target Date:** ${project.targetDate || 'TBD'}`,
    `- **Planned Budget:** ${formatCurrency(project.budget || 0, project.currency)}`,
    '',
    '## Executive Summary',
    project.summary.trim() || '_No summary provided yet._',
    '',
    '## Objectives & Success Criteria',
    project.objectives.trim() || '_No objectives defined yet._',
    '',
  ];

  if (project.stack.length > 0) {
    lines.push('## Stack & Capabilities', project.stack.map((s) => `- ${s}`).join('\n'), '');
  }

  if (project.tags.length > 0) {
    lines.push('## Tags', project.tags.join(', '), '');
  }

  lines.push('## Milestones & Deliverables');
  if (sorted.length === 0) {
    lines.push('_No milestones scheduled._');
  } else {
    sorted.forEach((m, idx) => {
      const check = m.status === 'completed' ? 'x' : ' ';
      const due = m.dueDate ? ` (Due: ${m.dueDate})` : '';
      lines.push(`- [${check}] **${idx + 1}. ${m.title}**${due}`);
      if (m.deliverable.trim()) {
        lines.push(`  - Deliverable: ${m.deliverable.trim()}`);
      }
    });
  }

  return lines.join('\n');
}

export function downloadTextFile(filename: string, content: string, mimeType: string) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

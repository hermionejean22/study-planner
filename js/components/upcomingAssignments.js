// components/upcomingAssignments.js — aggregated assignments across all active
// subjects, for the dashboard. Shares the store with the subject-page list, so
// status/grade edits here sync everywhere.
import {
  getUpcomingAssignments,
  getSubject,
  updateAssignment,
  removeAssignment,
} from '../store.js';
import { el, formatDate, dueHint, daysUntil, contrastText } from '../utils.js';
import { navigate } from '../router.js';

const STATUSES = [
  { value: 'incomplete', label: 'Incomplete' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'graded', label: 'Graded' },
];

export function UpcomingAssignments() {
  const assignments = getUpcomingAssignments().slice().sort((a, b) => {
    const da = a.dueDate || '9999-12-31';
    const db = b.dueDate || '9999-12-31';
    return da < db ? -1 : da > db ? 1 : 0;
  });

  const list = el('div', { class: 'asg-list' });

  if (assignments.length === 0) {
    list.appendChild(
      el(
        'div',
        { class: 'asg-empty' },
        'Nothing upcoming. Add assignments from a subject page.'
      )
    );
    return el('div', { class: 'asg' }, [list]);
  }

  for (const a of assignments) {
    const subject = getSubject(a.subjectId);
    const overdue = a.status !== 'graded' && (daysUntil(a.dueDate) ?? 1) < 0;

    // Subject tag (click to open the subject page).
    const tag = subject
      ? el(
          'button',
          {
            class: 'asg-card__subject',
            style: {
              background: subject.color,
              color: contrastText(subject.color),
            },
            title: `Open ${subject.name}`,
            onClick: () => navigate(`#/subject/${subject.id}`),
          },
          subject.name
        )
      : null;

    const statusSelect = el(
      'select',
      { class: 'asg-card__status', 'aria-label': 'Status' },
      STATUSES.map((s) => el('option', { value: s.value }, s.label))
    );
    statusSelect.value = a.status;
    statusSelect.addEventListener('change', () => {
      const patch = { status: statusSelect.value };
      if (statusSelect.value !== 'graded') patch.grade = null;
      updateAssignment(a.id, patch);
    });

    // Grade entry appears when graded (the dashboard shows graded items only
    // briefly, before the next render drops them — but entry still works).
    let gradeField = null;
    if (a.status === 'graded') {
      const gradeInput = el('input', {
        type: 'number',
        class: 'asg-card__grade',
        min: '0',
        max: '100',
        step: '0.1',
        placeholder: 'Grade %',
        'aria-label': 'Grade received percent',
      });
      if (a.grade != null) gradeInput.value = a.grade;
      gradeInput.addEventListener('change', () => {
        const v = gradeInput.value === '' ? null : Number(gradeInput.value);
        updateAssignment(a.id, { grade: v });
      });
      gradeField = el('label', { class: 'asg-card__gradewrap' }, [
        el('span', {}, 'Grade'),
        gradeInput,
        el('span', {}, '%'),
      ]);
    }

    const metaBits = [
      tag,
      el(
        'span',
        { class: 'asg-card__due' + (overdue ? ' is-overdue' : '') },
        a.dueDate
          ? `Due ${formatDate(a.dueDate)} · ${dueHint(a.dueDate)}`
          : 'No due date'
      ),
      el('span', { class: 'asg-card__weight' }, `Weight ${a.weight}%`),
    ];

    const card = el('div', { class: `asg-card is-${a.status}` }, [
      el('div', { class: 'asg-card__main' }, [
        el('div', { class: 'asg-card__title' }, a.title),
        el('div', { class: 'asg-card__meta' }, metaBits),
      ]),
      el('div', { class: 'asg-card__controls' }, [
        statusSelect,
        gradeField,
        el(
          'button',
          {
            class: 'asg-card__remove',
            title: 'Remove assignment',
            'aria-label': 'Remove assignment',
            onClick: () => removeAssignment(a.id),
          },
          '✕'
        ),
      ]),
    ]);
    list.appendChild(card);
  }

  return el('div', { class: 'asg' }, [list]);
}

// pages/dashboard.js — subject tiles + a tabbed panel (to-dos / upcoming
// assignments) + an archived-subjects section.
import {
  getActiveSubjects,
  getArchivedSubjects,
  addSubject,
  removeSubject,
  setSubjectArchived,
  computeOverallGrade,
  getAssignments,
} from '../store.js';
import { el, contrastText, PALETTE } from '../utils.js';
import { TodoList } from '../components/todoList.js';
import { UpcomingAssignments } from '../components/upcomingAssignments.js';
import { navigate } from '../router.js';

// Which panel tab is showing. Module-level so it survives re-renders.
let activePanelTab = 'todos'; // 'todos' | 'assignments'
// Whether the archived section is expanded.
let archivedOpen = false;

function SubjectTile(subject) {
  const { overall, hasGrades } = computeOverallGrade(subject.id);
  const openCount = getAssignments(subject.id).filter(
    (a) => a.status !== 'graded'
  ).length;
  const fg = contrastText(subject.color);

  const archiveBtn = el(
    'button',
    {
      class: 'tile__action',
      title: 'Archive subject',
      'aria-label': `Archive ${subject.name}`,
      style: { color: fg },
      onClick: (e) => {
        e.stopPropagation();
        setSubjectArchived(subject.id, true);
      },
    },
    '🗄'
  );

  const remove = el(
    'button',
    {
      class: 'tile__action tile__action--remove',
      title: 'Remove subject',
      'aria-label': `Remove ${subject.name}`,
      style: { color: fg },
      onClick: (e) => {
        e.stopPropagation();
        if (
          confirm(
            `Remove "${subject.name}"? This also deletes its tasks and assignments.`
          )
        ) {
          removeSubject(subject.id);
        }
      },
    },
    '✕'
  );

  const footerBits = [
    el(
      'span',
      { class: 'tile__stat' },
      hasGrades ? `${overall.toFixed(1)}%` : '—'
    ),
    el('span', { class: 'tile__stat tile__stat--muted' }, `${openCount} open`),
  ];

  return el(
    'button',
    {
      class: 'tile',
      style: { background: subject.color, color: fg },
      onClick: () => navigate(`#/subject/${subject.id}`),
    },
    [
      el('div', { class: 'tile__actions' }, [archiveBtn, remove]),
      el('div', { class: 'tile__name' }, subject.name),
      el('div', { class: 'tile__footer' }, [
        el('span', { class: 'tile__footer-label' }, 'Grade'),
        el('div', { class: 'tile__stats' }, footerBits),
      ]),
    ]
  );
}

function ArchivedTile(subject) {
  const { overall, hasGrades } = computeOverallGrade(subject.id);
  const fg = contrastText(subject.color);

  const unarchive = el(
    'button',
    {
      class: 'btn btn--small',
      onClick: (e) => {
        e.stopPropagation();
        setSubjectArchived(subject.id, false);
      },
    },
    'Unarchive'
  );

  const remove = el(
    'button',
    {
      class: 'btn btn--small btn--danger',
      onClick: (e) => {
        e.stopPropagation();
        if (
          confirm(
            `Remove "${subject.name}"? This also deletes its tasks and assignments.`
          )
        ) {
          removeSubject(subject.id);
        }
      },
    },
    'Remove'
  );

  return el('div', { class: 'archived-tile' }, [
    el(
      'button',
      {
        class: 'archived-tile__face',
        style: { background: subject.color, color: fg },
        onClick: () => navigate(`#/subject/${subject.id}`),
      },
      [
        el('span', { class: 'archived-tile__name' }, subject.name),
        el(
          'span',
          { class: 'archived-tile__grade' },
          hasGrades ? `${overall.toFixed(1)}%` : '—'
        ),
      ]
    ),
    el('div', { class: 'archived-tile__actions' }, [unarchive, remove]),
  ]);
}

function AddSubjectForm() {
  let selectedColor = PALETTE[0];

  const nameInput = el('input', {
    type: 'text',
    class: 'add-subject__name',
    placeholder: 'New subject name…',
    'aria-label': 'Subject name',
  });

  const swatches = el(
    'div',
    { class: 'add-subject__swatches' },
    PALETTE.map((color) => {
      const sw = el('button', {
        class: 'swatch' + (color === selectedColor ? ' is-selected' : ''),
        style: { background: color },
        title: color,
        'aria-label': `Choose colour ${color}`,
        type: 'button',
      });
      sw.addEventListener('click', () => {
        selectedColor = color;
        for (const node of swatches.children)
          node.classList.remove('is-selected');
        sw.classList.add('is-selected');
      });
      return sw;
    })
  );

  function submit() {
    const name = nameInput.value.trim();
    if (!name) {
      nameInput.focus();
      return;
    }
    addSubject(name, selectedColor);
  }
  nameInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });

  return el('div', { class: 'add-subject card' }, [
    el('h3', { class: 'card__title' }, 'Add a subject'),
    el('div', { class: 'add-subject__row' }, [
      nameInput,
      el(
        'button',
        { class: 'btn btn--primary', onClick: submit },
        'Add subject'
      ),
    ]),
    el('div', { class: 'add-subject__colorlabel' }, 'Tile colour'),
    swatches,
  ]);
}

function Panel() {
  const tab = (name, label) =>
    el(
      'button',
      {
        class: 'panel-tab' + (activePanelTab === name ? ' is-active' : ''),
        onClick: () => {
          activePanelTab = name;
          renderPanelBody();
        },
      },
      label
    );

  const tabs = el('div', { class: 'panel-tabs' }, [
    tab('todos', 'To-do list'),
    tab('assignments', 'Upcoming assignments'),
  ]);

  const body = el('div', { class: 'card' });

  function renderPanelBody() {
    // Update active tab styling.
    for (const t of tabs.children) t.classList.remove('is-active');
    const idx = activePanelTab === 'todos' ? 0 : 1;
    tabs.children[idx].classList.add('is-active');

    body.replaceChildren(
      activePanelTab === 'todos'
        ? TodoList({
            subjectId: null,
            showSubjectTag: true,
            allowSubjectPick: true,
            activeOnly: true,
          })
        : UpcomingAssignments()
    );
  }

  renderPanelBody();

  return el('aside', { class: 'dashboard__panel' }, [
    el('div', { class: 'section-head' }, [el('h2', {}, 'Planner')]),
    tabs,
    body,
  ]);
}

function ArchivedSection() {
  const archived = getArchivedSubjects();
  if (archived.length === 0) return null;

  const caret = el(
    'span',
    { class: 'archived-head__caret' },
    archivedOpen ? '▾' : '▸'
  );

  const body = el(
    'div',
    { class: 'archived-grid' },
    archived.map((s) => ArchivedTile(s))
  );
  body.hidden = !archivedOpen;

  const toggle = el(
    'button',
    {
      class: 'archived-head',
      onClick: () => {
        archivedOpen = !archivedOpen;
        body.hidden = !archivedOpen;
        caret.textContent = archivedOpen ? '▾' : '▸';
      },
    },
    [caret, el('span', {}, `Archived subjects (${archived.length})`)]
  );

  return el('section', { class: 'archived' }, [toggle, body]);
}

export function Dashboard() {
  const active = getActiveSubjects();

  const tiles = active.length
    ? el('div', { class: 'tiles' }, active.map((s) => SubjectTile(s)))
    : el(
        'div',
        { class: 'empty-state' },
        'No subjects yet — add your first one below.'
      );

  const archivedSection = ArchivedSection();

  return el('div', { class: 'dashboard' }, [
    el('section', { class: 'dashboard__subjects' }, [
      el('div', { class: 'section-head' }, [el('h2', {}, 'Your subjects')]),
      tiles,
      AddSubjectForm(),
      archivedSection,
    ]),
    Panel(),
  ]);
}

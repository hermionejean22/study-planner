// pages/subject.js — a single subject: overall grade, assignments, to-do list.
import {
  getSubject,
  computeOverallGrade,
  computeNeeded,
  getSubjectTarget,
  setSubjectTarget,
  updateSubject,
} from '../store.js';
import { el, contrastText, PALETTE } from '../utils.js';
import { TodoList } from '../components/todoList.js';
import { Assignments } from '../components/assignments.js';
import { navigate } from '../router.js';

function GradeBanner(subjectId) {
  const { hasGrades, overall, gradedWeight } = computeOverallGrade(subjectId);

  const value = hasGrades ? `${overall.toFixed(1)}%` : '—';
  const note = hasGrades
    ? `Based on ${gradedWeight}% of the course weighting graded so far`
    : 'No graded assignments yet';

  return el('div', { class: 'grade-banner card' }, [
    el('div', { class: 'grade-banner__label' }, 'Overall grade'),
    el('div', { class: 'grade-banner__value' }, value),
    el('div', { class: 'grade-banner__note' }, note),
  ]);
}

// Build the human-readable message for the "needed to reach target" result.
function neededMessage(r) {
  const t = `${r.target}%`;
  switch (r.state) {
    case 'no-weights':
      return {
        headline: '—',
        detail: 'Add assignments with weightings to see what you need.',
        tone: 'muted',
      };
    case 'none-remaining': {
      const got = r.currentIfZero.toFixed(1);
      const met = r.currentIfZero >= r.target;
      return {
        headline: met ? `Target met` : `Target missed`,
        detail: met
          ? `All assignments graded — you finished on ${got}% (target ${t}).`
          : `All assignments graded — you finished on ${got}%, below the ${t} target.`,
        tone: met ? 'good' : 'bad',
      };
    }
    case 'secured':
      return {
        headline: `0%`,
        detail: `You've already secured ${t}. Even 0% on everything remaining keeps you at or above target.`,
        tone: 'good',
      };
    case 'impossible':
      return {
        headline: 'Not reachable',
        detail: `Even 100% on everything remaining tops out at ${r.maxPossible.toFixed(
          1
        )}% — short of the ${t} target.`,
        tone: 'bad',
      };
    case 'ok':
    default:
      return {
        headline: `${r.needed.toFixed(1)}%`,
        detail: `Average needed on your remaining (not-yet-graded) assignments to reach ${t} overall.`,
        tone: 'ok',
      };
  }
}

function TargetPanel(subject) {
  const target = getSubjectTarget(subject.id);

  const headline = el('div', { class: 'target__value' });
  const detail = el('div', { class: 'target__detail' });
  const weightsNote = el('div', { class: 'target__weightsnote' });

  function paint(usingTarget) {
    const r = computeNeeded(subject.id, usingTarget);
    const msg = neededMessage(r);
    headline.textContent = msg.headline;
    headline.className = `target__value target__value--${msg.tone}`;
    detail.textContent = msg.detail;
    if (r.totalWeight > 0 && !r.weightsComplete) {
      weightsNote.textContent = `Note: assignment weights total ${r.totalWeight}% (not 100%).`;
      weightsNote.hidden = false;
    } else {
      weightsNote.hidden = true;
    }
  }

  const input = el('input', {
    type: 'number',
    class: 'target__input',
    min: '0',
    max: '100',
    step: '1',
    value: String(target),
    'aria-label': 'Target overall grade percent',
  });
  // Live-update the message as you type, without re-rendering (keeps focus).
  input.addEventListener('input', () => {
    const v = input.value === '' ? 0 : Number(input.value);
    paint(Number.isFinite(v) ? v : 0);
  });
  // Persist on commit.
  input.addEventListener('change', () => {
    setSubjectTarget(subject.id, input.value === '' ? 50 : input.value);
  });

  paint(target);

  return el('div', { class: 'target card' }, [
    el('div', { class: 'target__head' }, [
      el('span', { class: 'grade-banner__label' }, 'To reach target'),
      el('label', { class: 'target__targetwrap' }, [
        el('span', {}, 'Target'),
        input,
        el('span', {}, '%'),
      ]),
    ]),
    headline,
    detail,
    weightsNote,
  ]);
}

function ColourEditor(subject) {
  const swatches = el(
    'div',
    { class: 'colour-editor__swatches' },
    PALETTE.map((color) =>
      el('button', {
        class: 'swatch' + (color === subject.color ? ' is-selected' : ''),
        style: { background: color },
        title: color,
        type: 'button',
        'aria-label': `Set colour ${color}`,
        onClick: () => updateSubject(subject.id, { color }),
      })
    )
  );
  return el('div', { class: 'colour-editor' }, [
    el('span', { class: 'colour-editor__label' }, 'Tile colour'),
    swatches,
  ]);
}

export function SubjectPage(subjectId) {
  const subject = getSubject(subjectId);

  if (!subject) {
    return el('div', { class: 'card' }, [
      el('p', {}, 'That subject no longer exists.'),
      el(
        'button',
        { class: 'btn', onClick: () => navigate('#/') },
        'Back to dashboard'
      ),
    ]);
  }

  const fg = contrastText(subject.color);

  const header = el(
    'div',
    {
      class: 'subject-header',
      style: { background: subject.color, color: fg },
    },
    [
      el(
        'button',
        {
          class: 'subject-header__back',
          style: { color: fg, borderColor: fg },
          onClick: () => navigate('#/'),
        },
        '← Dashboard'
      ),
      el('h1', { class: 'subject-header__title' }, subject.name),
    ]
  );

  return el('div', { class: 'subject-page' }, [
    header,
    el('div', { class: 'subject-page__top' }, [
      GradeBanner(subject.id),
      TargetPanel(subject),
      el('div', { class: 'card' }, [ColourEditor(subject)]),
    ]),
    el('div', { class: 'subject-page__cols' }, [
      el('section', {}, [
        el('div', { class: 'section-head' }, [
          el('h2', {}, 'Upcoming assignments'),
        ]),
        el('div', { class: 'card' }, [Assignments({ subjectId: subject.id })]),
      ]),
      el('section', {}, [
        el('div', { class: 'section-head' }, [
          el('h2', {}, 'To-do list'),
          el('span', { class: 'section-head__hint' }, subject.name),
        ]),
        el('div', { class: 'card' }, [
          TodoList({ subjectId: subject.id, showSubjectTag: false }),
        ]),
      ]),
    ]),
  ]);
}

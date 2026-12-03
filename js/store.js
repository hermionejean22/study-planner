// store.js
// Central application state, persisted to localStorage.
// Data model:
//   subjects: [{ id, name, color, archived }]
//   todos:    [{ id, subjectId, text, done, dueDate, importanceId, createdAt }]
//   assignments: [{ id, subjectId, title, dueDate, weight, status, grade }]
//   importanceCategories: [{ id, name, color }]
//
// status is one of: 'incomplete' | 'submitted' | 'graded'
// grade is a number 0-100 (only meaningful when status === 'graded')

const STORAGE_KEY = 'study-planner:v1';

/** Generate a reasonably unique id. */
export function uid() {
  return (
    Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
  );
}

const DEFAULT_STATE = {
  subjects: [],
  todos: [],
  assignments: [],
  importanceCategories: [
    { id: 'imp-high', name: 'High', color: '#e53935' },
    { id: 'imp-medium', name: 'Medium', color: '#fb8c00' },
    { id: 'imp-low', name: 'Low', color: '#43a047' },
  ],
};

function load() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(DEFAULT_STATE);
    const parsed = JSON.parse(raw);
    // Merge so new default fields appear for existing users.
    return {
      ...structuredClone(DEFAULT_STATE),
      ...parsed,
    };
  } catch (err) {
    console.warn('Failed to load state, starting fresh.', err);
    return structuredClone(DEFAULT_STATE);
  }
}

let state = load();
const listeners = new Set();

function persist() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.error('Failed to persist state.', err);
  }
}

function emit() {
  persist();
  for (const fn of listeners) fn(state);
}

/** Subscribe to state changes. Returns an unsubscribe function. */
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Read-only snapshot of the current state. */
export function getState() {
  return state;
}

// ---- Subjects ------------------------------------------------------------

export function getSubject(id) {
  return state.subjects.find((s) => s.id === id);
}

export function addSubject(name, color) {
  state.subjects.push({ id: uid(), name: name.trim(), color, archived: false });
  emit();
}

/** Active (non-archived) subjects. */
export function getActiveSubjects() {
  return state.subjects.filter((s) => !s.archived);
}

/** Archived subjects. */
export function getArchivedSubjects() {
  return state.subjects.filter((s) => s.archived);
}

export function setSubjectArchived(id, archived) {
  const s = getSubject(id);
  if (!s) return;
  s.archived = archived;
  emit();
}

/** The target overall grade for a subject (defaults to 50 if unset). */
export function getSubjectTarget(id) {
  const s = getSubject(id);
  const t = s && s.targetGrade;
  return t == null ? 50 : t;
}

export function setSubjectTarget(id, target) {
  const s = getSubject(id);
  if (!s) return;
  const n = Number(target);
  s.targetGrade = Number.isFinite(n) ? n : 50;
  emit();
}

export function updateSubject(id, patch) {
  const s = getSubject(id);
  if (!s) return;
  Object.assign(s, patch);
  emit();
}

export function removeSubject(id) {
  state.subjects = state.subjects.filter((s) => s.id !== id);
  // Cascade: drop related todos & assignments.
  state.todos = state.todos.filter((t) => t.subjectId !== id);
  state.assignments = state.assignments.filter((a) => a.subjectId !== id);
  emit();
}

// ---- Todos ---------------------------------------------------------------

export function getTodos(subjectId) {
  const list = subjectId
    ? state.todos.filter((t) => t.subjectId === subjectId)
    : state.todos.slice();
  return list;
}

export function addTodo({ subjectId, text, dueDate = '', importanceId = '' }) {
  state.todos.push({
    id: uid(),
    subjectId,
    text: text.trim(),
    done: false,
    dueDate,
    importanceId,
    createdAt: Date.now(),
  });
  emit();
}

export function updateTodo(id, patch) {
  const t = state.todos.find((x) => x.id === id);
  if (!t) return;
  Object.assign(t, patch);
  emit();
}

export function removeTodo(id) {
  state.todos = state.todos.filter((t) => t.id !== id);
  emit();
}

// ---- Assignments ---------------------------------------------------------

export function getAssignments(subjectId) {
  return state.assignments.filter((a) => a.subjectId === subjectId);
}

/**
 * Assignments across all ACTIVE (non-archived) subjects, for the dashboard.
 * By default excludes graded ones (they're no longer "upcoming").
 */
export function getUpcomingAssignments({ includeGraded = false } = {}) {
  const activeIds = new Set(getActiveSubjects().map((s) => s.id));
  return state.assignments.filter(
    (a) =>
      activeIds.has(a.subjectId) &&
      (includeGraded || a.status !== 'graded')
  );
}

export function addAssignment({ subjectId, title, dueDate = '', weight = 0 }) {
  state.assignments.push({
    id: uid(),
    subjectId,
    title: title.trim(),
    dueDate,
    weight: Number(weight) || 0,
    status: 'incomplete',
    grade: null,
  });
  emit();
}

export function updateAssignment(id, patch) {
  const a = state.assignments.find((x) => x.id === id);
  if (!a) return;
  Object.assign(a, patch);
  emit();
}

export function removeAssignment(id) {
  state.assignments = state.assignments.filter((a) => a.id !== id);
  emit();
}

// ---- Importance categories ----------------------------------------------

export function getImportanceCategories() {
  return state.importanceCategories;
}

export function getImportance(id) {
  return state.importanceCategories.find((c) => c.id === id);
}

export function addImportanceCategory(name, color) {
  state.importanceCategories.push({ id: uid(), name: name.trim(), color });
  emit();
}

export function updateImportanceCategory(id, patch) {
  const c = getImportance(id);
  if (!c) return;
  Object.assign(c, patch);
  emit();
}

export function removeImportanceCategory(id) {
  state.importanceCategories = state.importanceCategories.filter(
    (c) => c.id !== id
  );
  // Clear the flag from any todo that referenced it.
  for (const t of state.todos) {
    if (t.importanceId === id) t.importanceId = '';
  }
  emit();
}

// ---- Derived: overall grade ---------------------------------------------

/**
 * Compute the subject's overall grade from GRADED assignments only,
 * weighted by their percentage weighting.
 *
 * Returns:
 *   { hasGrades, overall, gradedWeight }
 *   - hasGrades:    whether any graded assignments exist
 *   - overall:      weighted average across graded assignments (0-100), or null
 *   - gradedWeight: sum of the weights that have been graded (how much of
 *                   the total course weighting is finalised)
 */
export function computeOverallGrade(subjectId) {
  const graded = state.assignments.filter(
    (a) => a.subjectId === subjectId && a.status === 'graded' && a.grade != null
  );
  if (graded.length === 0) {
    return { hasGrades: false, overall: null, gradedWeight: 0 };
  }
  const totalWeight = graded.reduce((sum, a) => sum + (a.weight || 0), 0);
  let overall;
  if (totalWeight > 0) {
    const weighted = graded.reduce(
      (sum, a) => sum + a.grade * (a.weight || 0),
      0
    );
    overall = weighted / totalWeight;
  } else {
    // Fall back to a plain average if no weights were entered.
    overall = graded.reduce((sum, a) => sum + a.grade, 0) / graded.length;
  }
  return { hasGrades: true, overall, gradedWeight: totalWeight };
}

/**
 * Work out the average mark needed on all NOT-YET-GRADED assignments
 * (submitted + incomplete) to finish the subject at `target` overall.
 *
 * Weighted model: each assignment's weight is its share of the final grade.
 *   neededAvg = (target × totalWeight − gradedPoints) / remainingWeight
 * where gradedPoints = Σ(grade × weight) over graded assignments.
 *
 * Returns an object describing the situation:
 *   {
 *     state: 'no-weights' | 'none-remaining' | 'secured' | 'impossible' | 'ok',
 *     needed,          // required average on remaining (0-100), when state==='ok'
 *     target,          // the target used
 *     totalWeight,     // sum of ALL assignment weights
 *     remainingWeight, // sum of weights of not-graded assignments
 *     maxPossible,     // best achievable overall if you scored 100 on everything remaining
 *     currentIfZero,   // overall if you scored 0 on everything remaining
 *     weightsComplete, // whether totalWeight is ~100
 *   }
 */
export function computeNeeded(subjectId, target) {
  const all = state.assignments.filter((a) => a.subjectId === subjectId);
  const totalWeight = all.reduce((s, a) => s + (a.weight || 0), 0);

  const graded = all.filter((a) => a.status === 'graded' && a.grade != null);
  const remaining = all.filter((a) => !(a.status === 'graded' && a.grade != null));
  const remainingWeight = remaining.reduce((s, a) => s + (a.weight || 0), 0);
  const gradedPoints = graded.reduce((s, a) => s + a.grade * (a.weight || 0), 0);

  const weightsComplete = Math.abs(totalWeight - 100) < 0.01;

  if (totalWeight <= 0) {
    return { state: 'no-weights', target, totalWeight, remainingWeight, weightsComplete };
  }

  // Overall if you score 0 vs 100 on everything remaining.
  const currentIfZero = gradedPoints / totalWeight;
  const maxPossible = (gradedPoints + remainingWeight * 100) / totalWeight;

  if (remainingWeight <= 0) {
    // Nothing left to grade — the outcome is already fixed.
    return {
      state: 'none-remaining',
      target,
      totalWeight,
      remainingWeight,
      currentIfZero,
      maxPossible,
      weightsComplete,
    };
  }

  // Average needed on remaining weighted work to reach target overall.
  const needed = (target * totalWeight - gradedPoints) / remainingWeight;

  if (needed <= 0) {
    return {
      state: 'secured',
      needed: 0,
      target,
      totalWeight,
      remainingWeight,
      currentIfZero,
      maxPossible,
      weightsComplete,
    };
  }
  if (needed > 100) {
    return {
      state: 'impossible',
      needed,
      target,
      totalWeight,
      remainingWeight,
      currentIfZero,
      maxPossible,
      weightsComplete,
    };
  }
  return {
    state: 'ok',
    needed,
    target,
    totalWeight,
    remainingWeight,
    currentIfZero,
    maxPossible,
    weightsComplete,
  };
}

// Tasks for the table page: in-memory data, search and validation.

const seed = () => [
  { id: '1', title: 'Write the release notes', owner: 'ada@example.com', due: '2026-03-02', status: 'Doing' },
  { id: '2', title: 'Fix the login redirect', owner: 'grace@example.com', due: '2026-03-04', status: 'To do' },
  { id: '3', title: 'Review the pricing page', owner: 'linus@example.com', due: '2026-03-06', status: 'To do' },
  { id: '4', title: 'Renew the certificates', owner: 'ada@example.com', due: '2026-03-09', status: 'Done' },
  { id: '5', title: 'Update the onboarding email', owner: 'margaret@example.com', due: '2026-03-11', status: 'Doing' },
  { id: '6', title: 'Plan the team offsite', owner: 'grace@example.com', due: '2026-03-16', status: 'To do' },
];

export const statuses = ['To do', 'Doing', 'Done'];

let tasks = seed();
let nextId = 7;

export const findTask = (id) => tasks.find((task) => task.id === id);

export function searchTasks(query = '') {
  const text = query.trim().toLowerCase();
  return tasks.filter((task) =>
    [task.title, task.owner, task.status].some((value) => value.toLowerCase().includes(text)),
  );
}

export function addTask(values) {
  const task = { id: String(nextId), ...values };
  nextId += 1;
  tasks.unshift(task);
  return task;
}

export const updateTask = (id, values) => Object.assign(findTask(id), values);

export function resetTasks() {
  tasks = seed();
  nextId = 7;
}

const isDate = (value) => {
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
};

// Returns the cleaned values and one message per invalid field.
export function validateTask(body = {}, id) {
  const text = (name) => String(body[name] ?? '').trim();
  const values = { title: text('title'), owner: text('owner'), due: text('due'), status: text('status') };
  const errors = {};

  if (!values.title) {
    errors.title = 'Write a title.';
  } else if (tasks.some((task) => task.id !== id && task.title.toLowerCase() === values.title.toLowerCase())) {
    errors.title = 'Another task already has this title.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(values.owner)) errors.owner = 'Write a valid email.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.due) || !isDate(values.due)) errors.due = 'Choose a date.';
  if (!statuses.includes(values.status)) errors.status = 'Choose a status.';

  return { values, errors };
}

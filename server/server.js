import express from 'express';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { getTodos, addTodo, removeTodo, reset } from './data.js';
import { escapeHtml } from './html.js';
import { addTask, findTask, resetTasks, searchTasks, updateTask, validateTask } from './tasks.js';
import { taskCount, taskFormRow, taskRow, taskRows, tasksView } from './taskViews.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const publicDir = join(__dirname, '..', 'public');
const app = express();

app.use(express.urlencoded({ extended: true }));

// A single todo, as an HTML fragment. htmx swaps HTML, not JSON.
const todoItem = (todo) => `
  <li id="todo-${escapeHtml(todo.id)}">
    <h3>${escapeHtml(todo.title)}</h3>
    <p>${escapeHtml(todo.description)}</p>
    <span>Date: ${escapeHtml(todo.date)}</span>
    <button
      class="btn danger"
      aria-label="Delete ${escapeHtml(todo.title)}"
      hx-delete="/api/todos/${escapeHtml(todo.id)}"
      hx-target="#todo-${escapeHtml(todo.id)}"
      hx-swap="outerHTML"
    >Delete</button>
  </li>`;

// The full list content, swapped into #todo-list (innerHTML).
const todoListHtml = () => {
  const todos = getTodos();
  if (!todos.length) {
    return '<li>No todos yet. Create one above!</li>';
  }
  return todos.map(todoItem).join('');
};

app.get('/api/todos', (_req, res) => {
  res.type('html').send(todoListHtml());
});

app.post('/api/todos', (req, res) => {
  const { title, description, date } = req.body;
  addTodo({ title, description, date });
  res.type('html').send(todoListHtml());
});

app.delete('/api/todos/:id', (req, res) => {
  if (!removeTodo(req.params.id)) {
    res.status(404).type('text').send('This todo no longer exists.');
    return;
  }
  // Empty body + outerHTML swap on the row removes it from the DOM.
  res.type('html').send('');
});

// The table page: index.html with another <main>, so there is one <head> to keep.
app.get('/table', (_req, res) => {
  const html = readFileSync(join(publicDir, 'index.html'), 'utf8')
    .replace(' aria-current="page"', '')
    .replace('href="/table"', 'href="/table" aria-current="page"')
    .replace(/<main>[\s\S]*<\/main>/, () => `<main>${tasksView(searchTasks())}</main>`);
  res.type('html').send(html);
});

app.get('/tasks', (req, res) => {
  const query = String(req.query.q ?? '');
  const tasks = searchTasks(query);
  res.type('html').send(taskRows(tasks, query) + taskCount(tasks.length));
});

// The form comes with the whole list, because adding a task clears the search.
app.get('/tasks/new', (_req, res) => {
  const tasks = searchTasks();
  res.type('html').send(taskFormRow({}) + taskRows(tasks) + taskCount(tasks.length));
});

// 422 sends the form back with the messages. The htmx-config in index.html
// allows htmx to swap that status.
app.post('/tasks', (req, res) => {
  const { values, errors } = validateTask(req.body);
  if (Object.keys(errors).length) {
    res.status(422).type('html').send(taskFormRow({ values, errors }));
    return;
  }
  const task = addTask(values);
  res.type('html').send(taskRow(task, { focus: true, saved: true }) + taskCount(searchTasks().length));
});

app.param('taskId', (req, res, next, id) => {
  req.task = findTask(id);
  if (req.task) next();
  else res.status(404).type('text').send('This task no longer exists.');
});

app.get('/tasks/:taskId', (req, res) => {
  res.type('html').send(taskRow(req.task, { focus: true }));
});

app.get('/tasks/:taskId/edit', (req, res) => {
  res.type('html').send(taskFormRow({ id: req.task.id, values: req.task }));
});

app.put('/tasks/:taskId', (req, res) => {
  const { id } = req.task;
  const { values, errors } = validateTask(req.body, id);
  if (Object.keys(errors).length) {
    res.status(422).type('html').send(taskFormRow({ id, values, errors }));
    return;
  }
  res.type('html').send(taskRow(updateTask(id, values), { focus: true, saved: true }));
});

// Dev-only reset so tests get a deterministic starting point.
app.post('/api/reset', (_req, res) => {
  reset();
  resetTasks();
  res.type('html').send('ok');
});

app.use(express.static(publicDir));

const port = process.env.PORT || 3000;
const server = app.listen(port, () => {
  console.log(`twd-htmx server running at http://localhost:${port}`);
});

// Exit normally when twd-cli stops the server: Node only writes the coverage
// data (NODE_V8_COVERAGE) on a normal exit.
process.on('SIGTERM', () => {
  server.close();
  process.exit(0);
});

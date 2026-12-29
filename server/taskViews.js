import { escapeHtml } from './html.js';
import { statuses } from './tasks.js';

const badge = (status) =>
  `<span class="badge ${status.toLowerCase().replace(' ', '-')}">${escapeHtml(status)}</span>`;

// `focus` returns the keyboard focus to the row after its form closes, and
// `saved` highlights it for a moment.
export const taskRow = (task, { focus = false, saved = false } = {}) => `
  <tr ${saved ? 'class="saved"' : ''}>
    <td data-label="Task">${escapeHtml(task.title)}</td>
    <td data-label="Owner">${escapeHtml(task.owner)}</td>
    <td data-label="Due">${escapeHtml(task.due)}</td>
    <td data-label="Status">${badge(task.status)}</td>
    <td class="actions">
      <button
        class="btn small"
        aria-label="Edit ${escapeHtml(task.title)}"
        hx-get="/tasks/${escapeHtml(task.id)}/edit"
        hx-target="closest tr"
        hx-swap="outerHTML"
        ${focus ? 'autofocus' : ''}
      >Edit</button>
    </td>
  </tr>`;

export const taskRows = (tasks, query = '') =>
  tasks.length
    ? tasks.map((task) => taskRow(task)).join('')
    : `<tr><td colspan="5" class="empty">No tasks match "${escapeHtml(query.trim())}".</td></tr>`;

const count = (total, attributes = '') =>
  `<p id="task-count" role="status" ${attributes}>${total} ${total === 1 ? 'task' : 'tasks'}</p>`;

// Sent next to the rows. hx-swap-oob puts it in its own place on the page. The
// first page must not have that attribute: htmx would take the element out of it.
export const taskCount = (total) => count(total, 'hx-swap-oob="true"');

// The same row is used to create (no id) and to edit. A <form> cannot wrap table
// cells, so it lives in the last one and the fields point to it with `form`.
export function taskFormRow({ id, values = {}, errors = {} }) {
  const formId = id ? `task-form-${escapeHtml(id)}` : 'task-form-new';
  const names = ['title', 'owner', 'due', 'status'];
  const focused = names.find((name) => errors[name]) ?? 'title';

  const attributes = (name, label) => `
    name="${name}" form="${formId}" aria-label="${label}"
    ${errors[name] ? `aria-invalid="true" aria-describedby="${formId}-${name}"` : ''}
    ${name === focused ? 'autofocus' : ''}`;
  const error = (name) =>
    errors[name] ? `<p class="field-error" id="${formId}-${name}">${escapeHtml(errors[name])}</p>` : '';
  const input = (name, label, type) => `
    <td data-label="${label}">
      <input type="${type}" value="${escapeHtml(values[name])}" ${attributes(name, label)} />
      ${error(name)}
    </td>`;

  return `
  <tr class="editing">
    ${input('title', 'Task', 'text')}
    ${input('owner', 'Owner', 'email')}
    ${input('due', 'Due', 'date')}
    <td data-label="Status">
      <select ${attributes('status', 'Status')}>
        ${statuses
          .map((status) => `<option ${status === values.status ? 'selected' : ''}>${status}</option>`)
          .join('')}
      </select>
      ${error('status')}
    </td>
    <td class="actions">
      <form
        id="${formId}"
        novalidate
        ${id ? `hx-put="/tasks/${escapeHtml(id)}"` : 'hx-post="/tasks"'}
        hx-target="closest tr"
        hx-swap="outerHTML"
        hx-disabled-elt="find button"
      >
        <button class="btn small primary" type="submit">Save</button>
        <button
          class="btn small"
          type="button"
          ${id ? `hx-get="/tasks/${escapeHtml(id)}"` : `hx-on:click="this.closest('tr').remove()"`}
          hx-target="closest tr"
          hx-swap="outerHTML"
        >Cancel</button>
      </form>
    </td>
  </tr>`;
}

export const tasksView = (tasks) => `
  <p id="notice" class="notice" role="alert" hidden></p>

  <section class="wide">
    <h1>Task table</h1>
    <p class="hint">Every search, form and error message below is HTML from the server.</p>

    <div class="toolbar">
      <div class="field">
        <label for="search">Search tasks</label>
        <input
          id="search"
          name="q"
          type="search"
          autocomplete="off"
          placeholder="Title, owner or status"
          hx-get="/tasks"
          hx-trigger="input changed delay:300ms"
          hx-target="#task-rows"
          hx-sync="this:replace"
          hx-indicator="#searching"
        />
      </div>
      <span id="searching" class="htmx-indicator">Searching...</span>
      <button
        class="btn primary"
        hx-get="/tasks/new"
        hx-target="#task-rows"
        hx-on:click="document.getElementById('search').value = ''"
      >Add task</button>
    </div>

    ${count(tasks.length)}

    <table class="tasks">
      <thead>
        <tr>
          <th scope="col">Task</th>
          <th scope="col">Owner</th>
          <th scope="col">Due</th>
          <th scope="col">Status</th>
          <th scope="col"><span class="sr-only">Actions</span></th>
        </tr>
      </thead>
      <tbody id="task-rows">${taskRows(tasks)}</tbody>
    </table>
  </section>`;

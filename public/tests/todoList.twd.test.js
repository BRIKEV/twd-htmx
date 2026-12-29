import { twd, userEvent, screenDom, expect } from 'twd-js';
import { describe, it, beforeEach } from 'twd-js/runner';
import { openPage } from './openPage.js';

// These tests run against the REAL backend (no mocking). htmx swaps HTML
// fragments, so we exercise the actual endpoints and reset the server between
// tests via its dev-only /api/reset endpoint.

describe('Todo List (htmx, real backend)', () => {
  beforeEach(async () => {
    await fetch('/api/reset', { method: 'POST' });
  });

  it('loads the seeded todos', async () => {
    await openPage('/');
    twd.should(await screenDom.findByRole('heading', { name: 'Todos' }), 'be.visible');
    expect(screenDom.queryByText('Learn TWD')).to.equal(null);

    await userEvent.click(await screenDom.findByRole('button', { name: 'Load todos' }));

    twd.should(await screenDom.findByText('Learn TWD'), 'be.visible');
    twd.should(await screenDom.findByText('Build Todo App'), 'be.visible');
    twd.should(await screenDom.findByText('Date: 2024-12-20'), 'be.visible');
  });

  it('creates a todo and clears the form', async () => {
    await openPage('/');

    const title = await screenDom.findByLabelText('Title');
    await userEvent.type(title, 'Write htmx tests');
    await userEvent.type(await screenDom.findByLabelText('Description'), 'Cover create and delete');
    await userEvent.type(await screenDom.findByLabelText('Date'), '2026-01-01');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Create Todo' }));

    // The POST returns the full list as HTML, with what the server stored.
    twd.should(await screenDom.findByText('Write htmx tests'), 'be.visible');
    twd.should(await screenDom.findByText('Cover create and delete'), 'be.visible');
    twd.should(await screenDom.findByText('Date: 2026-01-01'), 'be.visible');
    twd.should(title, 'have.value', '');
  });

  it('deletes a todo', async () => {
    await openPage('/');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Load todos' }));
    await userEvent.click(await screenDom.findByRole('button', { name: 'Delete Learn TWD' }));

    // The first todo is removed; the second remains.
    await twd.waitFor(() => expect(screenDom.queryByText('Learn TWD')).to.equal(null));
    twd.should(await screenDom.findByText('Build Todo App'), 'be.visible');

    // Load again: the server deleted it too, not only the page.
    await userEvent.click(await screenDom.findByRole('button', { name: 'Load todos' }));
    expect(await screenDom.findAllByRole('listitem')).to.have.length(1);
  });

  it('shows a message when the todo was already deleted', async () => {
    await openPage('/');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Load todos' }));
    const deleteButton = await screenDom.findByRole('button', { name: 'Delete Learn TWD' });

    // Another person deletes it first, so the server answers 404.
    await fetch('/api/todos/1', { method: 'DELETE' });
    await userEvent.click(deleteButton);

    twd.should(await screenDom.findByText('This todo no longer exists.'), 'be.visible');
    twd.should(deleteButton, 'be.visible');
  });
});

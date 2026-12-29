import { twd, userEvent, screenDom, within, expect } from 'twd-js';
import { describe, it, beforeEach } from 'twd-js/runner';
import { openPage } from './openPage.js';

// Only a saved row has an Edit button, so this also waits for its form to close.
const rowOf = async (title) =>
  (await screenDom.findByRole('button', { name: `Edit ${title}` })).closest('tr');

const replaceText = async (label, text) => {
  const field = await screenDom.findByRole('textbox', { name: label });
  await userEvent.clear(field);
  await userEvent.type(field, text);
};

describe('Task table (htmx, real backend)', () => {
  beforeEach(async () => {
    await fetch('/api/reset', { method: 'POST' });
  });

  it('finds tasks while you type', async () => {
    await openPage('/table');
    twd.should(await screenDom.findByText('6 tasks'), 'be.visible');

    const search = await screenDom.findByRole('searchbox', { name: 'Search tasks' });
    await userEvent.type(search, 'grace');
    twd.should(await screenDom.findByText('2 tasks'), 'be.visible');
    twd.should(await screenDom.findByText('Fix the login redirect'), 'be.visible');
    twd.should(await screenDom.findByText('Plan the team offsite'), 'be.visible');
    expect(screenDom.queryByText('Review the pricing page')).to.equal(null);

    await userEvent.type(search, ' hopper');
    twd.should(await screenDom.findByText('No tasks match "grace hopper".'), 'be.visible');
    twd.should(await screenDom.findByText('0 tasks'), 'be.visible');

    await userEvent.clear(search);
    twd.should(await screenDom.findByText('6 tasks'), 'be.visible');
  });

  it('edits a task inside its row', async () => {
    await openPage('/table');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Edit Fix the login redirect' }));

    await replaceText('Owner', 'linus@example.com');
    await userEvent.selectOptions(await screenDom.findByRole('combobox', { name: 'Status' }), 'Done');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Save' }));

    const row = await rowOf('Fix the login redirect');
    twd.should(within(row).getByText('linus@example.com'), 'be.visible');
    twd.should(within(row).getByText('Done'), 'be.visible');

    // Ask the server for the page again: the change was stored.
    await openPage('/table');
    const stored = await rowOf('Fix the login redirect');
    twd.should(within(stored).getByText('linus@example.com'), 'be.visible');
  });

  it('shows the errors from the server until they are fixed', async () => {
    await openPage('/table');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Edit Review the pricing page' }));

    await replaceText('Task', 'Renew the certificates');
    await replaceText('Owner', 'linus');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Save' }));

    // The server answers 422 with the same form, the values and the messages.
    twd.should(await screenDom.findByText('Another task already has this title.'), 'be.visible');
    twd.should(await screenDom.findByText('Write a valid email.'), 'be.visible');
    const title = await screenDom.findByRole('textbox', { name: 'Task' });
    twd.should(title, 'have.value', 'Renew the certificates');
    twd.should(title, 'have.attr', 'aria-invalid', 'true');

    await replaceText('Task', 'Review the new pricing page');
    await replaceText('Owner', 'linus@example.com');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Save' }));

    const row = await rowOf('Review the new pricing page');
    twd.should(within(row).getByText('linus@example.com'), 'be.visible');
    expect(screenDom.queryByText('Write a valid email.')).to.equal(null);
  });

  it('adds a task to the table', async () => {
    await openPage('/table');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Add task' }));

    await userEvent.type(await screenDom.findByRole('textbox', { name: 'Task' }), 'Record the demo');
    await userEvent.type(await screenDom.findByRole('textbox', { name: 'Owner' }), 'ada@example.com');
    await userEvent.type(await screenDom.findByLabelText('Due'), '2026-03-20');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Save' }));

    twd.should(await screenDom.findByText('7 tasks'), 'be.visible');
    const row = await rowOf('Record the demo');
    twd.should(within(row).getByText('2026-03-20'), 'be.visible');
    twd.should(within(row).getByText('To do'), 'be.visible');
  });
});

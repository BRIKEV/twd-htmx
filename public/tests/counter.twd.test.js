import { twd, userEvent, screenDom } from 'twd-js';
import { describe, it } from 'twd-js/runner';
import { openPage } from './openPage.js';

describe('Counter', () => {
  it('increments the counter button', async () => {
    await openPage('/');

    const button = await screenDom.findByRole('button', { name: 'Count is 0' });
    await userEvent.click(button);
    twd.should(button, 'have.text', 'Count is 1');

    await userEvent.click(button);
    twd.should(button, 'have.text', 'Count is 2');
  });
});

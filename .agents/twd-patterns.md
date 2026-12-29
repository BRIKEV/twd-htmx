# TWD Project Patterns

## Project Configuration

- **Framework**: HTMX 2 (static HTML + Express HTML backend, no bundler, non-Vite)
- **Base path**: /
- **Dev server port**: 3000
- **App URL**: http://localhost:3000
- **Dev command**: npm run dev
- **Default branch**: main
- **Entry point**: public/src/main.js (manual `initTWD` block, only on `localhost`)
- **Public folder**: public (served by `server/server.js`)
- **Test lint**: npm run lint:twd
- **Closing run**: full suite

`twd-js` is not an npm dependency: `public/index.html` loads it from esm.sh through an
import map (`twd-js`, `twd-js/runner`, `twd-js/bundled`). Tests live in
`public/tests/*.twd.test.js` and must be registered by hand in the `initTWD({...})` map in
`public/src/main.js`.

Tests run against the REAL Express backend: `serviceWorker: false`, no request
mocking, no `mock-sw.js`, no contracts. `twd.mockRequest` sends its response as JSON, so it
cannot return an HTML fragment.

### Runner Commands

twd-cli drives its own headless browser and starts the server from `webServer.command` (`npm run start:coverage`) when http://localhost:3000 is not already answering. If a server is already up, it reuses that one and leaves it running.

```bash
# Run all tests (starts the server if needed)
npm run test:ci

# Run specific tests by name (matches "suite > test", case-insensitive; repeatable)
npx twd-cli run --test "loads the seeded todos"

# Record a run to video (one clip per matched test, needs ffmpeg)
npx twd-cli run --record --test "loads the seeded todos"
```

Every run writes `.twd/report/`: `run.json` (the result), `summary.md` and `index.html`. The folder is replaced on each run.

## Standard Imports

```javascript
import { twd, userEvent, screenDom, expect } from 'twd-js';
import { describe, it, beforeEach } from 'twd-js/runner';
import { openPage } from './openPage.js';
```

## Visit Paths

```javascript
await openPage('/');
await openPage('/table');
```

Use `openPage`, not `twd.visit` alone: a visit changes the URL but not the document, so the
content of the previous test would stay. `openPage` also swaps in fresh HTML from the server.

## Standard beforeEach / afterEach

```javascript
beforeEach(async () => {
  await fetch('/api/reset', { method: 'POST' });
});
```

Use `findBy*` after an action, because every swap is async. To check that something is gone,
use `await twd.waitFor(() => expect(screenDom.queryByText('...')).to.equal(null))`.

`main.js` sets `htmx.config.defaultSettleDelay = 0` on localhost, so swapped content reacts to
clicks as soon as it is visible.

## API Service Types

The backend routes (HTML fragments for HTMX) are in: `server/server.js`, seed data in `server/data.js` (todos) and `server/tasks.js` (task table).
The table's HTML is in `server/taskViews.js`. An invalid form is answered with 422 and the form row again.

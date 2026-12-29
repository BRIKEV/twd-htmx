# TWD + htmx: a mini tutorial

A small todo app built with [htmx](https://htmx.org/) and an Express server that returns HTML, tested with [TWD (Test While Developing)](https://twd.dev/). There is no bundler and no build step: htmx and TWD are loaded from a CDN. Use it to see what TWD gives you, one step at a time.

![TWD sidebar next to an htmx todo app: a test fills in the form, the server returns the new list as HTML, and then Run All runs the counter and todo tests](docs/twd-sidebar.gif)

Those are real tests, clicking through the real app in the browser. Nothing is mocked: every request goes to the Express server.

| Step | What you get |
|---|---|
| [1. Set up TWD without a bundler](#1-set-up-twd-without-a-bundler) | An import map and one function call |
| [2. Watch tests in the browser](#2-watch-tests-in-the-browser) | A sidebar next to your app that runs tests while you code |
| [3. Read a test](#3-read-a-test) | Reset the server, use the page, check the result |
| [4. What is particular to htmx](#4-what-is-particular-to-htmx) | Fresh pages, settling and error responses |
| [5. Run them headlessly](#5-run-them-headlessly) | The same tests in the terminal, ready for CI |
| [6. Contract testing, and why it is not used here](#6-contract-testing-and-why-it-is-not-used-here) | What a contract can and cannot check when the API returns HTML |
| [7. Server coverage](#7-server-coverage) | Which lines of the server your tests never reach |
| [8. Video of a test](#8-video-of-a-test) | A clip for whoever reviews your pull request |
| [9. All of it in CI](#9-all-of-it-in-ci) | Two short GitHub Actions workflows |

## Start

```sh
npm install
npm run dev
```

Open <http://localhost:3000>. The TWD sidebar is on the left.

## 1. Set up TWD without a bundler

There is no `npm install twd-js` here. An [import map](https://developer.mozilla.org/en-US/docs/Web/HTML/Element/script/type/importmap) in [`public/index.html`](public/index.html) tells the browser where to find it:

```html
<script src="https://unpkg.com/htmx.org@2.0.10/dist/htmx.min.js"></script>
<script type="importmap">
  {
    "imports": {
      "twd-js": "https://esm.sh/twd-js@1.19.0",
      "twd-js/runner": "https://esm.sh/twd-js@1.19.0/runner",
      "twd-js/bundled": "https://esm.sh/twd-js@1.19.0/bundled"
    }
  }
</script>
```

Then [`public/src/main.js`](public/src/main.js) calls `initTWD`, only on `localhost`. Each new test file is added to this list by hand:

```js
const { initTWD } = await import('twd-js/bundled');
initTWD(
  {
    './tests/counter.twd.test.js': () => import('/tests/counter.twd.test.js'),
    './tests/todoList.twd.test.js': () => import('/tests/todoList.twd.test.js'),
  },
  {
    open: true,
    position: 'left',
    search: true, // filter box
    pace: true, // speed selector
    serviceWorker: false,
  },
);
```

`serviceWorker` is off because these tests mock nothing. [Step 6](#6-contract-testing-and-why-it-is-not-used-here) explains why.

More: [TWD with htmx](https://twd.dev/frameworks#htmx-cdn-no-bundler).

## 2. Watch tests in the browser

In the sidebar:

- Press **Run All**, or the play button next to one test.
- Set **Speed** to 300 or 600 ms to follow each step.
- Click through the log of a test to see every query, event and assertion.

Now edit [`public/tests/todoList.twd.test.js`](public/tests/todoList.twd.test.js), save and reload the page.

## 3. Read a test

Most tests have three parts: reset, act and check. This is a shorter version of one in `todoList.twd.test.js`:

```js
describe('Todo List (htmx, real backend)', () => {
  // 1. Start every test with the same data
  beforeEach(async () => {
    await fetch('/api/reset', { method: 'POST' });
  });

  it('deletes a todo', async () => {
    // 2. Use the page as a person would
    await openPage('/');
    await userEvent.click(await screenDom.findByRole('button', { name: 'Load todos' }));
    await userEvent.click(await screenDom.findByRole('button', { name: 'Delete Learn TWD' }));

    // 3. Check what happened
    await twd.waitFor(() => expect(screenDom.queryByText('Learn TWD')).to.equal(null));
    twd.should(await screenDom.findByText('Build Todo App'), 'be.visible');
  });
});
```

The queries come from [Testing Library](https://testing-library.com/docs/queries/about/), so they find elements by role, label or text. `findBy*` waits for the element, which is what you want after a request.

`/api/reset` is a small endpoint in [`server/server.js`](server/server.js) that restores the seed data. It is there for the tests: do not ship one like it to production.

Since the server is real, these tests also cover it. Try it: in `server/server.js`, change the path of `app.delete` to `/api/todo/:id` and run the tests again. The two tests that delete a todo fail.

More: [writing tests](https://twd.dev/writing-tests).

## 4. What is particular to htmx

**A visit does not bring a new page.** `twd.visit` changes the URL without reloading the document, and htmx has no client router to react to it. The list from the previous test would still be there. The helper in [`public/tests/openPage.js`](public/tests/openPage.js) asks the server for the page and swaps it in:

```js
export async function openPage(path) {
  await twd.visit(path);
  await htmx.ajax('GET', path, { target: '#app', select: '#app', swap: 'outerHTML' });
}
```

**New content is visible before it works.** After a swap, htmx waits 20 ms (`defaultSettleDelay`) before it activates the `hx-*` attributes of the new content. A test can click a button in that time, and nothing happens. `main.js` removes the wait where TWD runs:

```js
htmx.config.defaultSettleDelay = 0;
```

**Error responses are not swapped.** By default htmx ignores the HTML of a 4xx or 5xx response and sends an `htmx:responseError` event. The app listens to it and shows a message. To test it without a mock, make the server fail for a real reason. Here another person deletes the todo first:

```js
await fetch('/api/todos/1', { method: 'DELETE' });
await userEvent.click(deleteButton); // the server answers 404

twd.should(await screenDom.findByText('This todo no longer exists.'), 'be.visible');
```

**JavaScript has to run again after a swap.** The counter is set up inside `htmx.onLoad`, which runs for the first page and for all swapped content.

## 5. Run them headlessly

```sh
npm run test:ci
```

[`twd-cli`](https://twd.dev/ci-execution) starts the Express server, runs the tests in headless Chrome and stops the server. It writes a report to `.twd/report/index.html`. The browser still loads htmx and TWD from the CDN, so this needs an internet connection.

Some useful options:

```sh
# Only the tests whose name matches
npx twd-cli run --test "creates a todo"

# Look for flaky tests: slow down the CPU and repeat
npx twd-cli run --cpu-throttle 6 --repeat 5
```

Lint the tests in seconds, without a browser:

```sh
npm run lint:twd
```

## 6. Contract testing, and why it is not used here

In other projects `twd-cli` checks every mock against an OpenAPI spec, so a mock cannot drift from the real API. This project has no mocks, so there is nothing that can drift.

Mocking is not a good fit for HTML endpoints today, for two reasons. We tried both with twd-js 1.19.0 and twd-cli 1.17.0:

- **`twd.mockRequest` sends the response as JSON**, even with a `text/html` header. A mock with `<li id="todo-1">` puts this in the page, with the quotes and backslashes: `"<li id=\"todo-1\">"`.
- **A contract sees HTML as text.** With a `text/html` response described as `type: string`, it catches a mock that is an object:

  ```
  MOCK ✗ GET /todos (200): mock "object"
    → response: expected string, got object
  ```

  But a mock with `<table>...</table>` where the API returns `<li>` elements passes, because both are strings.

So here the real server does that job: if its HTML changes, the tests see the change.

If your htmx app also calls a JSON API from the browser, mocks and contracts work for those requests as usual. See [contract testing](https://twd.dev/contract-testing) and the [vanilla JavaScript example](https://github.com/BRIKEV/twd-vanillajs), which has the same setup without a bundler.

## 7. Server coverage

In an htmx app most of the logic is on the server, so that is where coverage is useful. `npm run test:ci` starts the server with Node's built-in coverage turned on, and [c8](https://github.com/bcoe/c8) prints it:

```sh
npm run collect:coverage:text
npm run collect:coverage:html   # then open coverage/index.html
```

If `npm run dev` is still running, stop it first. `twd-cli` would use that server, which has no coverage turned on.

Look at the uncovered lines rather than the total. They show that no test empties the list: a good first one to write yourself.

This does not include the JavaScript in `public/src`. TWD's own [coverage](https://twd.dev/coverage) needs instrumented code, which normally comes from a bundler, so `coverage` is `false` in `twd.config.json`.

## 8. Video of a test

```sh
npx twd-cli run --record --test "creates a todo"
```

This needs [ffmpeg](https://ffmpeg.org/) 8 or later. You get one clip per test in `.twd/report/recordings/`, without the sidebar.

In a pull request, add the `record` label. The recording workflow then records the tests the branch added and comments a link to the videos. See it in [#1](https://github.com/BRIKEV/twd-htmx/pull/1), which adds a task table with search, inline editing and server validation.

The size and speed of the clips are under `record` in `twd.config.json`.

More: [recording](https://twd.dev/recording).

## 9. All of it in CI

| Workflow | When it runs | What it does |
|---|---|---|
| [`ci.yml`](.github/workflows/ci.yml) | Pushes and pull requests to `main` | Lints and runs the tests, and prints the server coverage |
| [`twd-record.yml`](.github/workflows/twd-record.yml) | A pull request gets the `record` label | Records the tests the branch added and comments a link to the videos |

## Project structure

```
public/
├── index.html           # The page, htmx and the import map for TWD
├── src/                 # Counter, error message, TWD setup and styles
└── tests/               # TWD tests
server/
├── server.js            # Routes that return HTML fragments
└── data.js              # In-memory data and its reset
twd.config.json          # twd-cli: server command and recording
```

## Learn more

- [TWD documentation](https://twd.dev/)
- [htmx documentation](https://htmx.org/docs/)
- The same idea in other projects: [vanilla JavaScript](https://github.com/BRIKEV/twd-vanillajs), [Nuxt](https://github.com/BRIKEV/twd-nuxt-example), [Vue](https://github.com/BRIKEV/twd-vue-example) and [VanJS](https://github.com/BRIKEV/twd-vanjs-example)

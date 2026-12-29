# TWD + htmx: a mini tutorial

A small todo app built with [htmx](https://htmx.org/) and an Express server that returns HTML, tested with [TWD (Test While Developing)](https://twd.dev/). There is no bundler and no build step: htmx and TWD are loaded from a CDN. Use it to see what TWD gives you, one step at a time.

![TWD sidebar next to an htmx task table: a test saves a row with a repeated title, the server sends the row back with error messages, the test fixes them, and then Run All runs every test](docs/twd-sidebar.gif)

Those are real tests, clicking through the real app in the browser. Nothing is mocked: every request goes to the Express server.

| Step | What you get |
|---|---|
| [1. Set up TWD without a bundler](#1-set-up-twd-without-a-bundler) | An import map and one function call |
| [2. Watch tests in the browser](#2-watch-tests-in-the-browser) | A sidebar next to your app that runs tests while you code |
| [3. Read a test](#3-read-a-test) | Reset the server, use the page, check the result |
| [4. What is particular to htmx](#4-what-is-particular-to-htmx) | Fresh pages, settling, error responses and out-of-band swaps |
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
    './tests/taskTable.twd.test.js': () => import('/tests/taskTable.twd.test.js'),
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

**A form with errors is a 422.** The [task table](http://localhost:3000/table) validates on the server, which answers 422 with the same row, the values and the messages. The `htmx-config` in `index.html` allows that one status to be swapped:

```html
{"code": "422", "swap": true},
```

![An htmx table row is edited: the server rejects a repeated title and a wrong email, both messages appear in the row, and the fixed row is saved while a TWD test drives the page](docs/task-table.gif)

A test sees it as any user would. In [`taskTable.twd.test.js`](public/tests/taskTable.twd.test.js):

```js
await replaceText('Task', 'Renew the certificates');
await userEvent.click(await screenDom.findByRole('button', { name: 'Save' }));

twd.should(await screenDom.findByText('Another task already has this title.'), 'be.visible');
```

**One response can update two places.** A search returns the rows and also the number of tasks, marked with `hx-swap-oob`. Wait for that number to know that the search is done:

```js
await userEvent.type(search, 'grace');
twd.should(await screenDom.findByText('2 tasks'), 'be.visible');
```

Use `hx-swap-oob` only in fragments. `openPage` found this mistake for us: when the full page also had the attribute, htmx took the number out of the page.

**Links must not replace the whole `<body>`.** The TWD sidebar is inside it. The links use `hx-boost` with `hx-target="#app"`, so only the app is swapped.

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

Look at the uncovered lines rather than the total. They show that no test empties the todo list or cancels an edit: good first ones to write yourself.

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
├── taskViews.js         # HTML of the task table and its form
├── tasks.js             # Tasks: search and validation
├── html.js              # Escaping
└── data.js              # In-memory data and its reset
twd.config.json          # twd-cli: server command and recording
```

## Learn more

- [TWD documentation](https://twd.dev/)
- [htmx documentation](https://htmx.org/docs/)
- The same idea in other projects: [vanilla JavaScript](https://github.com/BRIKEV/twd-vanillajs), [Nuxt](https://github.com/BRIKEV/twd-nuxt-example), [Vue](https://github.com/BRIKEV/twd-vue-example) and [VanJS](https://github.com/BRIKEV/twd-vanjs-example)

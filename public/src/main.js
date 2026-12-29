// Client-side counter. htmx.onLoad runs for the first page and for all the
// content htmx swaps in later, so the counter also works after a swap.
htmx.onLoad((content) => {
  const button = content.querySelector('#counter');
  if (!button) return;
  let count = 0;
  button.onclick = () => {
    count += 1;
    button.textContent = `Count is ${count}`;
  };
});

// By default htmx does not swap 4xx and 5xx responses. Show them in the notice.
function showNotice(text) {
  const notice = document.getElementById('notice');
  notice.textContent = text;
  notice.hidden = !text;
}
document.addEventListener('htmx:beforeRequest', () => showNotice(''));
document.addEventListener('htmx:responseError', ({ detail: { xhr } }) => {
  showNotice(xhr.status === 404 ? xhr.responseText : 'Something went wrong. Please try again.');
});
document.addEventListener('htmx:sendError', () => showNotice('The server did not answer. Please try again.'));

// TWD from the CDN (see the import map in index.html), localhost only.
// serviceWorker is off: this example tests against the real HTML backend rather
// than mocking, so no mock service worker is needed.
if (location.hostname === 'localhost' || location.hostname === '127.0.0.1') {
  // htmx activates new content 20 ms after it is visible. A test can click
  // sooner than that, and the click would do nothing.
  htmx.config.defaultSettleDelay = 0;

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
}

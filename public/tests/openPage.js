import { twd } from 'twd-js';

// twd.visit changes the URL without reloading the document, and an htmx app has
// no client router to render the new page. So ask the server for the page and
// swap its content in: each test starts with fresh HTML.
export async function openPage(path) {
  await twd.visit(path);
  await htmx.ajax('GET', path, { target: '#app', select: '#app', swap: 'outerHTML' });
}

'use strict';
/* BookNest: a hash-routed single page app backed by the Open Library API */

const API = 'https://openlibrary.org';
const FIELDS = 'key,title,author_name,first_publish_year,cover_i';
const SUBJECTS = ['Fantasy', 'Science Fiction', 'Mystery', 'Romance', 'History', 'Biography', 'Science', 'Poetry', 'Horror', 'Children', 'Philosophy', 'Art'];
const app = document.getElementById('app');
const books = new Map();   // every book seen this session, by work id
const cache = new Map();   // successful API responses, by URL
let renderId = 0;          // lets a newer page cancel an older, slower one

/* ---------- Storage (safe when blocked or corrupted) ---------- */
function load(key) {
  try {
    const list = JSON.parse(localStorage.getItem('booknest:' + key));
    return Array.isArray(list) ? list.filter(b => b && b.id) : [];
  } catch { return []; }
}
const saved = { favorites: load('favorites'), reading: load('reading'), recent: load('recent') };
function save(key) {
  try { localStorage.setItem('booknest:' + key, JSON.stringify(saved[key])); }
  catch { toast('Your browser blocked storage, so this will not survive a refresh.'); }
}
Object.values(saved).flat().forEach(b => books.set(b.id, b));

/* ---------- Helpers ---------- */
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function toast(message) {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('show'), 2200);
}

async function getJSON(url) {
  if (cache.has(url)) return cache.get(url);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error('Open Library returned ' + res.status);
    const data = await res.json();
    cache.set(url, data);
    return data;
  } finally { clearTimeout(timer); }
}

/* Search, normalise and remove duplicates (same work, or same title and author) */
async function search(params) {
  const data = await getJSON(`${API}/search.json?${new URLSearchParams({ fields: FIELDS, limit: 24, ...params })}`);
  const seen = new Set();
  const list = [];
  for (const d of data.docs || []) {
    const book = {
      id: String(d.key || '').replace('/works/', ''),
      title: d.title || 'Untitled',
      author: d.author_name?.join(', ') || 'Unknown author',
      year: d.first_publish_year || 'Year unknown',
      cover: d.cover_i || null
    };
    const name = `${book.title}|${book.author}`.toLowerCase();
    if (!book.id || seen.has(book.id) || seen.has(name)) continue;
    seen.add(book.id).add(name);
    books.set(book.id, book);
    list.push(book);
  }
  return list;
}

/* ---------- Templates ---------- */
function cover(book, size = 'M', link = true) {
  const img = book.cover ? `<img src="https://covers.openlibrary.org/b/id/${Number(book.cover)}-${size}.jpg" alt="Cover of ${esc(book.title)}" loading="lazy">` : '';
  const tag = link ? 'a' : 'div';
  return `<${tag} class="cover" ${link ? `href="#book/${esc(book.id)}" aria-label="${esc(book.title)}"` : ''}><span>${esc(book.title)}</span>${img}</${tag}>`;
}

function actions(id) {
  const button = (list, on, off) => {
    const active = saved[list].some(b => b.id === id);
    return `<button type="button" data-list="${list}" data-id="${esc(id)}" aria-pressed="${active}">${active ? on : off}</button>`;
  };
  return `<div class="actions">${button('favorites', '♥ Favorited', '♡ Favorite')}${button('reading', '✓ On list', '+ Reading list')}</div>`;
}

const grid = list => `<div class="grid">${list.map(b => `<article class="card">${cover(b)}<h3><a href="#book/${esc(b.id)}">${esc(b.title)}</a></h3><p class="meta">${esc(b.author)}<br>${esc(b.year)}</p>${actions(b.id)}</article>`).join('')}</div>`;
const loading = '<div class="state" role="status" aria-label="Loading"><div class="spinner"></div></div>';
const message = text => `<p class="state">${text}</p>`;
const searchForm = (q = '') => `<form class="search" role="search"><input name="q" value="${esc(q)}" placeholder="Title, author or keyword" aria-label="Search books" required><button class="primary">Search</button></form>`;

/* Fill one region of the page with API results, with loading, empty and retry states */
async function fill(target, params) {
  const id = renderId;
  target.innerHTML = loading;
  try {
    const list = await search(params);
    if (id !== renderId) return;
    target.innerHTML = list.length ? grid(list) : message('No books found. Try a different word or check the spelling.');
  } catch {
    if (id !== renderId) return;
    target.innerHTML = message('Could not reach Open Library. Check your connection, then try again. <button type="button">Try again</button>');
    target.querySelector('button').onclick = () => fill(target, params);
  }
}

/* ---------- Pages ---------- */
function home() {
  app.innerHTML = `<div class="hero"><h1>Find the next book you’ll stay up for</h1><p>Search millions of records from Open Library, keep your favorites and plan what to read.</p>${searchForm()}</div>
    <section><h2>Featured books</h2><div id="featured"></div></section>
    <section><h2>Popular books</h2><div id="popular"></div></section>
    <section><h2>Recently discovered</h2><div id="recent"></div></section>`;
  fill(app.querySelector('#featured'), { q: 'subject:classics', sort: 'rating', limit: 6 });
  fill(app.querySelector('#popular'), { q: 'subject:fiction', sort: 'readinglog', limit: 12 });
  app.querySelector('#recent').innerHTML = saved.recent.length ? grid(saved.recent) : message('Books you open will appear here.');
}

function searchPage(q) {
  app.innerHTML = `<h1>Search books</h1>${searchForm(q)}<div id="results"></div>`;
  const results = app.querySelector('#results');
  if (q) fill(results, { q });
  else results.innerHTML = message('Enter a title, author or keyword to begin.');
}

function categories(subject) {
  app.innerHTML = `<h1>${subject ? esc(subject) : 'Categories'}</h1><div class="chips">${SUBJECTS.map(s => `<a class="btn ${s === subject ? 'primary' : ''}" href="#categories/${encodeURIComponent(s)}">${s}</a>`).join('')}</div><div id="results"></div>`;
  const results = app.querySelector('#results');
  if (subject) fill(results, { q: `subject:"${subject.toLowerCase()}"`, sort: 'readinglog' });
  else results.innerHTML = message('Choose a subject to browse its books.');
}

function savedPage(key, title, empty) {
  app.innerHTML = `<h1>${title}</h1>${saved[key].length ? grid(saved[key]) : message(`${empty} <a href="#search">Search for a book</a>`)}`;
}

async function details(workId) {
  const id = renderId;
  app.innerHTML = loading;
  try {
    if (!/^OL\d+W$/.test(workId)) throw new Error('Invalid book id');
    const [work, found] = await Promise.all([
      getJSON(`${API}/works/${workId}.json`),
      books.has(workId) ? [books.get(workId)] : search({ q: `key:/works/${workId}` })
    ]);
    if (id !== renderId) return;
    const book = found[0] || { id: workId, title: work.title || 'Untitled', author: 'Unknown author', year: 'Year unknown', cover: work.covers?.find(c => c > 0) || null };
    books.set(workId, book);
    saved.recent = [book, ...saved.recent.filter(b => b.id !== workId)].slice(0, 6);
    save('recent');
    const text = typeof work.description === 'string' ? work.description : work.description?.value;
    app.innerHTML = `<button type="button" id="back">Back</button><div class="detail">${cover(book, 'L', false)}<div><h1>${esc(book.title)}</h1><p>By ${esc(book.author)}<br>First published: ${esc(book.year)}</p>${actions(workId)}<h2>Description</h2><p>${esc(text || 'Open Library has no description for this book yet.')}</p><a class="btn" href="${API}/works/${workId}" target="_blank" rel="noopener">View on Open Library</a></div></div>`;
    app.querySelector('#back').onclick = () => history.length > 1 ? history.back() : (location.hash = 'home');
  } catch {
    if (id !== renderId) return;
    app.innerHTML = message('This book could not be loaded. <button type="button" id="retry">Try again</button> <a href="#home">Go home</a>');
    app.querySelector('#retry').onclick = route;
  }
}

/* ---------- Routing and events ---------- */
function updateCounts() {
  document.getElementById('fav-count').textContent = saved.favorites.length || '';
  document.getElementById('read-count').textContent = saved.reading.length || '';
}

function route() {
  renderId++;
  const [page, ...rest] = location.hash.slice(1).split('/');
  let arg = rest.join('/');
  try { arg = decodeURIComponent(arg); } catch { arg = ''; }
  const pages = {
    home, search: () => searchPage(arg), categories: () => categories(SUBJECTS.includes(arg) ? arg : ''),
    favorites: () => savedPage('favorites', 'Favorites', 'No favorites yet.'),
    reading: () => savedPage('reading', 'My reading list', 'Your reading list is empty.'),
    book: () => details(arg)
  };
  const name = Object.hasOwn(pages, page) ? page : 'home';
  document.querySelectorAll('[data-nav]').forEach(a => a.classList.toggle('active', a.dataset.nav === name));
  pages[name]();
  window.scrollTo(0, 0);
  app.focus({ preventScroll: true });
}

app.addEventListener('submit', e => {
  e.preventDefault();
  const q = e.target.elements.q.value.trim();
  if (!q) return toast('Type something to search for.');
  const hash = '#search/' + encodeURIComponent(q);
  if (location.hash === hash) route(); else location.hash = hash;
});

app.addEventListener('click', e => {
  const button = e.target.closest('[data-list]');
  if (!button) return;
  const { list, id } = button.dataset;
  const exists = saved[list].some(b => b.id === id);
  saved[list] = exists ? saved[list].filter(b => b.id !== id) : [...saved[list], books.get(id)];
  save(list);
  updateCounts();
  toast(`${exists ? 'Removed from' : 'Added to'} ${list === 'reading' ? 'reading list' : 'favorites'}`);
  // Saved pages re-render so removed books disappear; elsewhere just refresh matching buttons
  if (location.hash === '#' + list) return route();
  app.querySelectorAll(`[data-id="${id}"]`).forEach(b => b.closest('.actions').outerHTML = actions(id));
});

// A broken cover is removed, revealing the titled placeholder underneath
app.addEventListener('error', e => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);

/* ---------- Theme ---------- */
const themeButton = document.getElementById('theme');
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.textContent = theme === 'dark' ? 'Light mode' : 'Dark mode';
}
themeButton.onclick = () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  setTheme(next);
  try { localStorage.setItem('booknest:theme', next); } catch { /* theme lasts for this visit only */ }
};
let theme;
try { theme = localStorage.getItem('booknest:theme'); } catch { /* use system setting */ }
setTheme(theme || (window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));

window.addEventListener('hashchange', route);
updateCounts();
route();

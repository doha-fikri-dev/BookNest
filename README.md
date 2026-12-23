# BookNest – Book Discovery Platform

Discover books with live data from [Open Library](https://openlibrary.org/developers/api). Built with HTML5, CSS3 and vanilla JavaScript, with no build step.

## Features
- Home with featured, popular and recently viewed books
- Search by title, author or keyword
- Book details with a link to Open Library
- 12 subject categories
- Favorites and reading list saved in LocalStorage
- Dark and light modes, responsive layout, loading, empty and error states

## Run
Open `index.html`, or serve the folder with `python3 -m http.server` and visit http://localhost:8000.

## Structure
- `index.html`: page shell and sidebar
- `style.css`: themes and responsive layout
- `script.js`: API calls, routing, storage and rendering

## Notes
"Featured" means highly rated classics and "Popular" means fiction most often added to Open Library reading logs. An internet connection is required.

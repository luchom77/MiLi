# MiLi

Offline design library. Open it, pick a category, design.

| Category | Status |
|---|---|
| Cardboard boxes & exhibitors | ✅ working |
| Wooden furniture & exhibitors | coming soon |
| Displays & photocalls | coming soon |
| Pedestals | coming soon |
| 3D prints | coming soon |

## Use it

- **Online:** open the GitHub Pages address of this repository. After a change is pushed, just reload the page (Ctrl+F5 if the old version still shows).
  Once opened, it also works offline.
- **Offline file:** download `index.html` and open it in Edge or Chrome.

Your boxes, folders and inks are stored in the browser on your computer, not in this repository.
Use **Back up** / **Restore** in the app to move them between computers or between the file and the online version.

## Build

The app is one self-contained HTML file. The sources are in `src/`; `build.py` inlines them, together with three.js and pdf.js, into `index.html`.

```
npm install          # three.js and pdf.js
python3 build.py     # writes index.html (and dist/BoxLibrary.html)
```

Commit `index.html` together with the source changes – it is the page GitHub Pages serves.

## Tests

`tests/` holds Playwright checks (`python3 tests/test29.py` …) and a Node test for the wooden box geometry (`node tests/woodtest.js`).

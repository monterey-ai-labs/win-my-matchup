# Working on this project

- `index.html` is what people open on OpenToken. Plain files, no build step. If there isn't one yet, make it.
- Try it with `python3 -m http.server`, then open http://localhost:8000.
- Keep everything it needs in this repo. Other sites are blocked, except Google Fonts.
- Making a separate take, like a remix? Put it in `remixes/<short-name>/index.html` and leave the rest alone.
- No file over 25 MB.
- Keep the code readable, not minified, so the next person can build on it.

When it works, open a pull request against `main`. Fork the repo if you can't push to it.
Title it the way you'd tell a friend what changed, because people see that on OpenToken.

The page is opened in Chrome. If it works, the pull request merges by itself, and a comment on it links to the live version a couple of minutes later. If not, a comment says why. Push a fix and it is checked again.

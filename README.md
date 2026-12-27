# Win My Matchup

See what the ESPN fantasy app won’t tell you about this week’s matchup. Bring in your league and it plays your week out 20,000 times, then shows your chance of winning, your path to victory, the lineup moves and free agents that raise your odds, which NFL games to sweat and who to root for, and whether your record is real or just a lucky schedule. No league? Look around the sample matchup first.

## Connecting a league

Pages on OpenToken can’t load anything from ESPN, so you carry the data over yourself. Paste a link to your league and the page copies a data link for you. Open that in a new tab where you’re signed in to ESPN, copy everything on it, come back and paste anywhere. That works for private leagues too, and the page never sees your ESPN login. The league stays in your browser, so next time you can open it with one tap.

It works for head-to-head points leagues.

## What it works out

- **Moves** are ranked by how much they raise your chance of winning, not by points. Free agents are the players nobody in your league has, scored with your league’s own rules.
- **Path to victory** is the three results that would change your odds the most, and the three that would sink you.
- **What to watch** ranks the NFL games by how much they swing your matchup.
- **Linked players** are the ones whose scores move together, like a quarterback and his receiver, or a defense and the quarterback it faces.
- **Is your record real?** is what your record would be if everyone played everyone, every week.

## Changing it

- `espn.js` reads what ESPN sends. `simulate.js` plays the week out. `model.js` turns that into advice. None of them touch the page, so they also run in Node.
- `app.js` is bringing in a league. `report.js` is the matchup. `draw.js` has the pieces they share, and `style.css` is how it all looks.
- `players.js` is ESPN’s player list: projections, recent games and who is a free agent. It’s a snapshot, so rebuild it each week with `node tools/build-players.mjs`. Without that, the odds still work but free agents and next week go stale.
- `photos/` and `photos.js` are pictures from Wikimedia Commons that are free to reuse, with who took them. Anyone without one gets a helmet in team colors. `node tools/build-photos.mjs` adds more, on a Mac.
- `schedule.js` is the 2026 NFL schedule, which needs replacing each season. The link to rebuild it from is at the top. `teams.js` has team names and colors.
- `demo.js` is the sample league. The teams and their season are made up.

The code is under the license in this repo. The photos each have their own, listed in `photos.js` and on the page.

## How good are the odds?

They start from ESPN’s projections. How far real scores land from them, and how players in the same game move together, was measured on about 7,500 projections from 2025 and 2026. Tuned on 2025 alone and tried on 313 matchups from four public leagues in 2026, the favorite was given a 64% chance on average and won 66% of the time.

That is about as accurate as the simpler formula this page used before (a Brier score of 0.223 for both). Playing the week out is worth it for the questions the formula couldn’t answer.

Hot streaks, boom-or-bust labels and matchups against weak defenses were checked too. Once you know ESPN’s projection, none of them reliably said who would beat it, so they don’t move the odds.

**[View this project on OpenToken](https://opentoken2.vercel.app/p/win-my-matchup)**

[![Contribute on OpenToken](https://opentoken2.vercel.app/badge/monterey-ai-labs/win-my-matchup.svg)](https://opentoken2.vercel.app/contribute/monterey-ai-labs/win-my-matchup)

Describe a change and open it in your own Codex or Claude Code app. [Test it locally and open a pull request](AGENTS.md).

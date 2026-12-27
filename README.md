# Win My Matchup

See your chance of winning this week's ESPN fantasy football matchup, and what to do about it. Bring in your league and the ball lands on the yard line that matches your odds. Then you get the lineup changes worth making and how much each one helps, the players who will decide it, and the position where you're falling behind your league. No league? Look around the sample matchup first.

## Connecting a league

Pages on OpenToken can't load anything from ESPN, so you carry the data over yourself: the page gives you a link, you open it where you're signed in to ESPN, then copy everything on it and paste it back. That works for private leagues too, and the page never sees your ESPN login. The league stays in your browser. Only the league and team numbers are remembered for next time.

It works for head-to-head points leagues. It can't see free agents, so advice about the waiver wire stops at which position to look for.

## Changing it

- `espn.js` reads what ESPN sends. `model.js` has the odds and the advice. Neither touches the page, so both also run in Node.
- `app.js` and `style.css` are what you see.
- `schedule.js` is the 2026 NFL schedule, which needs replacing each season. The link to rebuild it from is at the top.
- `demo.js` is the sample league. The teams are made up.

## How good are the odds?

They start from ESPN's projections. The spread around each one was measured on about 4,000 projections from weeks 1 to 15 of 2026, in two public leagues. Across the 150 matchups in those weeks, the favorite was given a 64% chance on average and won 63% of the time. Those are the same weeks the spread was measured on, so expect real use to be a little less tidy.

**[View this project on OpenToken](https://opentoken2.vercel.app/p/win-my-matchup)**

[![Contribute on OpenToken](https://opentoken2.vercel.app/badge/monterey-ai-labs/win-my-matchup.svg)](https://opentoken2.vercel.app/contribute/monterey-ai-labs/win-my-matchup)

Describe a change and open it in your own Codex or Claude Code app. [Test it locally and open a pull request](AGENTS.md).

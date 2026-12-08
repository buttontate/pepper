# Pepper

Pepper is a bid euchre card game. This web app plays it with the house rules of the owner's table: you and a computer partner against two computer opponents, to 30 points.

**Play it:** https://buttontate.github.io/pepper/

It runs in a browser and can be saved to a phone's home screen like an app. Once it has loaded with a connection, it keeps working with none. On an iPhone or iPad, open the home-screen copy once while still online: it does not share the browser's offline copy. Nothing leaves your device: there is no account, no tracking and no server.

## The rules in brief

- 24 cards, two partnerships, six tricks a hand. The bids are 1 to 5, then little pepper and big pepper, and both peppers promise every trick.
- Two house rules are the default, and each can be switched to the official rule in Settings: the lowest bid is 3 (official: 1), and at no trump the player to the bidder's left leads (official: the bidder).
- After naming trump the bidder either brings their partner along, or plays alone: the bidder discards one card face down and the partner hands over one card of their own, then sits the hand out. Big pepper is always played alone, with no card.
- The other team may let the bidder have the bid instead of playing the hand, unless clubs were named as trump.
- Any bid can be set, not only a pepper. On a bid of 1 to 5 the other team scores a point for each trick it takes, and loses the bid's value if it plays and takes none. A pepper (7, or 14 for big pepper) must take every trick: the bidding side gains its value if it does and loses it if not, and the other team's score moves the opposite way.

Every rule, with worked scoring examples and every other decision behind the app, is in [the design](docs/superpowers/specs/2026-12-07-pepper-web-app-design.md).

## Working on it

You need Node 26 and npm.

| Command               | What it does                                                                                  |
| --------------------- | --------------------------------------------------------------------------------------------- |
| `npm ci`              | installs the tools                                                                            |
| `npm run dev`         | runs the app on this machine                                                                  |
| `npm run check`       | type-check, lint, format check and the quick tests, which include 10,000 hands of random play |
| `npm run test:slow`   | the long tests: 300 hands played by the computer players, checked for legality                |
| `npm run e2e`         | builds the app and plays it in a real browser                                                 |
| `npm run check:floor` | checks the built code against the features of the oldest supported browsers                   |
| `npm run eval`        | the full evaluation of the computer players, on every core; it is long                        |

## How a change reaches players

GitHub Actions checks every push. A push to `main` that passes is built and deployed to GitHub Pages, on one more condition: the evaluation report in `evaluation/` must have been made from exactly the rules and computer-player code being deployed, and every gate in it must have passed.

So after any change under `src/engine/`, `src/bots/` or `eval/`, run `npm run eval` and commit the new report together with the code. Without it the push is still checked, but the site keeps its previous version, and the run says why. (A change under `eval/` alone does not stop the deploy; GitHub's repeat of the evaluation fails only if the change alters the figures.)

To release:

1. Raise the version with `npm version patch --no-git-tag-version`, and commit.
2. From the branch you are pushing, run `node scripts/audit-history.ts && git push`. The audit reads the branch you are on. It refuses a history that shows any identity but the owner's, an email address, a path on somebody's machine, or a name taken from this machine, and then nothing is pushed.
3. On GitHub, watch the run "Check and deploy" until it ends. When it has deployed, check the public address from this folder: `LIVE_URL=https://buttontate.github.io/pepper/ npx playwright test --project live` (in PowerShell: `$env:LIVE_URL = 'https://buttontate.github.io/pepper/'; npx playwright test --project live; Remove-Item Env:LIVE_URL`).
4. If the push changed `src/engine/`, `src/bots/` or `eval/`, GitHub repeats the evaluation, which takes up to about an hour. Watch it ("Evaluate the computer players"). If it fails, download the run's `evaluation-report` artifact and compare it with `evaluation/report.json` to see which figures differ; tell the owner, and fix it or push the previous engine back before sharing anything new.
5. After a change to anything in section 9 of the design (the home screen, offline play, updates, saving, the phone details of 9.5 or the privacy rules of 9.6), the owner repeats [the phone check](docs/phone-checklist.md).

In a fresh clone, made over HTTPS (`git clone https://github.com/buttontate/pepper.git`), set this repository's commit identity to the owner's before the first commit or push (`git config user.name` and `git config user.email`, with GitHub's private no-reply address for `buttontate`), run `node scripts/as-owner.ts git-setup`, and install the test browser with `npx playwright install chromium`. The identity and the sign-in live in that one clone only. `git-setup` covers pushes over HTTPS only: with an SSH remote it changes nothing.

Make every change in a clone, never in GitHub's web editor. A commit made on github.com is committed under GitHub's own identity, which the audit refuses, and every later release would then be refused until that commit is removed from the history.

The app's address is permanent. Home-screen copies and saved games belong to it, so the repository must never be renamed.

Never publish anything with a service worker at the root of `https://buttontate.github.io/`: it would take control of this app's address too.

## Licence

MIT: see [LICENSE](LICENSE).

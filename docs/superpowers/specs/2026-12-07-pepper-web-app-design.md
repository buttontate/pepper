# Pepper web app: design

- Date: 2026-12-07
- Status: approved by the owner on 2026-12-07
- Owner: the person who asked for the app and whose table's rules it plays
- Reviewed: four independent reviews on 2026-12-07 (as the builder, on the rules, on feasibility, and as a player), then independent checks of the revision (review coverage, the rules against the owner's answers, internal consistency, and platform facts). Their findings are folded in. A test run of the rule-of-thumb player in 7.3 (1,000,000 dealt hands, and 208,000 deals solved exactly) finished after the owner approved the design. It changed four things in that section and nothing outside it: the hand count, the partner-or-alone rule, the let-go rule and the wording of the discard rule.

## 1. What this is and why

Pepper is a bid-euchre card game. The owner's table plays it with a particular set of house rules, and no existing app offers that combination (section 13 lists what was checked).

This is a progressive web app (PWA) in which one person plays Pepper against three computer players, by exactly those rules. It is a website: there is no native app and nothing comes from an app store. It can be saved to a phone's home screen and opened like any other app, it works without a connection, and it costs nothing to host.

The rules are the reason to build it. If the scoring or the flow of a hand differs from the owner's table in any detail, the app has failed, however polished it is.

## 2. Goals, non-goals, anti-goals

### Goals

1. Play complete games of Pepper to 30 by the rules in section 5, with the two switchable rules in 5.12.
2. One human player (always the bottom seat) with a computer partner and two computer opponents.
3. A PWA and nothing more. It runs in the browser from a web address. Saved to the home screen on iPhone, iPad or Android, it opens full screen with its own icon. Saving it there is the player's choice.
4. Works offline once the app has finished loading once, with a connection, from the place it will be used: the browser or the home-screen icon. On iPhone and iPad those two are separate (9.2).
5. A game in progress survives closing the app and survives updates to the app, within the limits stated in 9.4.
6. Comfortable on a phone held upright, down to 320 by 450 CSS pixels with no scrolling of the table; also usable on a tablet or computer.
7. Computer players that bid and play sensibly (7.5 sets measurable bars).
8. Hosted at no cost, with no account or sign-in for players.

### Non-goals (not in this version)

- Online play between people, or passing one device around.
- Accounts, leaderboards, statistics or a win/loss record.
- Difficulty levels, undo of a completed action. Hints, except Learn mode's tips on the bidder's calls (6.9; the owner, 2026-12-08).
- A tutorial or first-game walkthrough. Each decision states what is at stake instead (6.3).
- Sound.
- Rule variations beyond the two switches (no bid of 6, no "score what you take", no "must bid to win").
- Two- or three-player Pepper.
- A native app, or anything packaged for an app store. This is a PWA only.
- Translations, alternative themes.

The rules engine is kept separate from the screen (section 8) so that online tables could be added later without rewriting the rules. Nothing else is done now for that future.

### Anti-goals (these make it a failure even if it runs)

- Any rule or score that differs from section 5.
- Computer players that can see cards they should not, or a shuffle that is anything but random (8.3).
- A computer partner so weak that the game is not worth playing.
- Anything that can produce a hosting bill, or that needs a sign-in.
- Losing a game in progress when the app is closed or updated, outside the limits stated in 9.4.
- Cards too small to tap reliably on a phone, or a table that scrolls.
- Needing a connection to play once goal 4 has been met.
- Copying another product's branding, artwork or look. All artwork is original. ("Pepper" is the traditional name of the game, not a brand.)

## 3. Constraints

- Hosting must be free with no surprise bills. The owner has no stated preference for a host. Anything published goes under the owner's personal GitHub account, `buttontate`, and no other.
- The owner has no preference for language or architecture.
- **Supported devices:** iPhone and iPad on iOS or iPadOS 15.4 or later, in Safari; Android phones and tablets with Chrome 100 or later; current desktop Chrome, Edge, Firefox and Safari. On anything older the app shows one plain line saying the device's browser is too old, never a blank page. The build must be set to this floor on purpose; the default settings of current tools exclude iOS 15.
- The development machine is Windows with Node 26, npm 11, git and the GitHub CLI (signed in). The builder has no iPhone. What only a real phone can show is checked by the owner, by hand (11.2).
- Publishing is outward-facing: creating the public repository and the first deploy happen only when the owner says so.

## 4. Approaches considered

The owner left the choice of how to build it to the designer. Three ways were weighed.

| Approach | What it means | Trade-offs |
|---|---|---|
| A. Static site that runs entirely in the browser (chosen) | TypeScript and React. Rules, computer players and saved game all live on the device. Only static files are hosted. | Free to host anywhere, works offline, small download. The computer players' thinking must be light enough for a phone. |
| B. The same in C# with Blazor WebAssembly | One language the machine already has tooling for. | Every phone downloads a runtime of several megabytes; slower start; card animation is harder to do well. |
| C. A canvas game engine | The engine draws the whole table. | Fanciest animation; much heavier download, blurrier text, poor accessibility; more than a card table needs. |

Anything with a server was dropped, because solo play does not need one and a server is where cost and upkeep come from.

**Chosen: A.** It is the only one that meets "free", "offline" and "feels like an app on a phone" without a compromise.

Two choices inside A:

- **How the computer players think.** Rules of thumb alone are quick to build but play weakly and predictably; weak computer partners are the most common complaint about existing apps. Chosen instead: simulation, scored by the actual points table, with a few fixed conventions where simulation does not apply (7.4). A reviewer measured that the exact search this needs takes a fraction of a millisecond per deal, so speed is not the risk; accuracy is, and 7.5 sets bars for it.
- **Where it is hosted.** GitHub Pages: the owner already has the account and nothing there can bill them. On a free account the repository must be public, so the code is visible to anyone; the owner agreed to that on 2026-12-07. Cloudflare's free static hosting was the alternative, had the code needed to stay private. The host is fixed before the first release, because a copy saved to a home screen is tied to its address (section 10).

## 5. The rules

Everything in this section was confirmed by the owner on 2026-12-07, apart from the items listed as the designer's calls in section 12. In published terms this is Pagat's version of Pepper with these variations: no bid of 6, lowest bid of 3, forced dealer bid, no-trump lead from the bidder's left, clubs must be played, game to 30.

### 5.1 Words used

- **Bidder**: the player who made the highest bid. **Bidding side**: the bidder and their partner.
- **Other team**: the two players opposing the bidder.
- **Set**: losing points on a hand. The bidding side is set when it fails its bid. The other team is set when it plays a hand and takes no tricks.
- **Let them have the bid**: the other team declines to play the hand.
- **Alone**: the bidder plays without their partner.
- **Bid value**: 1 to 5 for bids of 1 to 5; 7 for little pepper; 14 for big pepper.

### 5.2 Players and cards

1. Four players in two fixed partnerships, partners opposite. Seats are South (the human), West, North (the human's partner) and East. "Us" is South and North; "Them" is West and East.
2. Dealing, bidding and play go clockwise: South, West, North, East. "To the left" means the next player clockwise.
3. The deck is 24 cards: 9, 10, J, Q, K, A in each of spades, hearts, diamonds and clubs.

### 5.3 Card ranking

1. With a trump suit, the trump suit ranks, high to low: the jack of trump (right bower), the jack of the other suit of the same colour (left bower), A, K, Q, 10, 9. That is seven trumps.
2. The left bower is a trump for every purpose: following suit, leading and winning. It is not a card of the suit printed on it.
3. The other suits rank A, K, Q, J, 10, 9. The suit that lost its jack to trump has five cards.
4. At no trump there are no bowers. Every suit ranks A, K, Q, J, 10, 9.
5. Colour pairs are spades with clubs, and hearts with diamonds.

### 5.4 The deal

1. The first dealer of a game is picked at random.
2. Each player receives six cards, so all 24 are dealt.
3. The deal passes to the left after every hand, whether or not the hand was played out.

### 5.5 Bidding

1. Bidding starts with the player to the dealer's left and goes once around, ending with the dealer. Each player speaks exactly once: pass or bid.
2. The bids, low to high, are 1, 2, 3, 4, 5, little pepper, big pepper. A bid of a number promises that the bidding side takes at least that many of the six tricks. Both peppers promise all six.
3. The lowest bid allowed is 3 by default (see 5.12).
4. Each bid must be higher than the one before it. After a bid of big pepper the remaining players can only pass.
5. If the first three players pass, the dealer must bid and cannot pass. The dealer may make any bid, from the lowest bid allowed up to big pepper. The dealer cannot give the hand up: it goes on like any other bid, and the other team may still let them have it (5.8).
6. The last bid made is the highest. Its maker is the bidder.

### 5.6 Naming trump

The bidder names a suit or no trump. Any choice is allowed, including a suit the bidder holds none of.

### 5.7 Partner or alone

1. On any bid except big pepper, after naming trump the bidder chooses one of:
   - **Bring partner along.** No cards change hands and all four play.
   - **Take a card.** The bidder discards one card face down; nobody else sees it. The partner then picks one card from their own hand and passes it face down to the bidder, without seeing the discard and without discussion. The partner's other five cards are set aside face down and the partner takes no further part in the hand. Three players play, each with six cards.
2. On big pepper the bidder always plays alone. No card passes, and the partner's six cards are set aside.
3. Playing alone without taking a card is not offered below big pepper.

### 5.8 Play it or let them have it

1. After 5.7 is complete, the other team decides whether to play the hand or let them have the bid. By then they know the bid, the trump and whether the bidder is alone.
2. If they let them have it, the hand is not played. The bidding side scores the bid value and the other team's score does not change.
3. If the suit named as trump is clubs there is no choice: the hand must be played. Only the suit named counts. A spades hand, in which the jack of clubs is a trump, can still be let go.
4. Clubs is the only exception. No-trump hands, pepper hands and a forced dealer bid can all be let go.
5. The two partners talk it over. Each may say only whether they expect to take a trick with their own cards: yes, maybe or no. They may not say anything more specific. The talk is out loud, so the bidding side hears it too.
6. In the app the talk is one opinion followed by one decision:
   - When the human is on the other team, the computer partner gives its opinion and the human decides for the team.
   - When both members of the other team are computer players, the one to the bidder's left gives its opinion and its partner decides.
   - The opinion and the decision are shown at the seats that made them. They are public: every player, human or computer, knows them from then on.

### 5.9 Play

1. A hand is six tricks, unless it is let go (5.8) or a pepper is set early (rule 8 below).
2. The bidder leads to the first trick. The exception is no trump, where by default the player to the bidder's left leads (see 5.12). That player is always on the other team. The exception applies whether or not the bidder is alone, big pepper included.
3. The player leading to a trick may lead any card.
4. Play goes clockwise among the players taking part. A partner who is sitting out is skipped.
5. A player must follow the suit led if they can. A player who cannot may play any card. A left bower led or held counts as the trump suit.
6. The highest trump in a trick wins it. If the trick has no trump, the highest card of the suit led wins.
7. The winner of a trick leads to the next.
8. On a little pepper or big pepper, the hand ends the moment the other team wins a trick. The pepper is set and the remaining tricks are not played.
9. On every other bid all six tricks are played, because every trick the other team takes scores, and taking none costs them.

### 5.10 Scoring

Both sides start a game at 0. Either side's score can change on any hand. The one case where a side's score stays the same is the other team when it lets them have the bid.

| Result | Bidding side | Other team |
|---|---|---|
| Bid of 1 to 5 made (they took at least the bid) | plus the bid value; tricks beyond the bid score nothing | plus 1 for each trick they took; if they played and took no tricks, minus the bid value |
| Bid of 1 to 5 set (they took fewer than the bid) | minus the bid value | plus 1 for each trick they took |
| Little pepper made (all six tricks) | plus 7 | minus 7 |
| Little pepper set | minus 7 | plus 7 |
| Big pepper made (all six tricks) | plus 14 | minus 14 |
| Big pepper set | minus 14 | plus 14 |
| Other team let them have it (any bid) | plus the bid value | no change |

Worked examples. These are the minimum set of automated tests for scoring. Trump is not clubs unless the example says so.

| # | Situation | Us | Them |
|---|---|---|---|
| 1 | South bids 4 with partner; Us take 5, Them take 1 | +4 | +1 |
| 2 | South bids 4; Us take 4, Them take 2 | +4 | +2 |
| 3 | South bids 4; Them play; Us take all 6 | +4 | −4 |
| 4 | South bids 4; Us take 3, Them take 3 | −4 | +3 |
| 5 | West bids 3; Them take 2, Us take 4 | +4 | −3 |
| 6 | South bids 5; Them let them have it | +5 | 0 |
| 7 | North bids little pepper; Them play; Us take all 6 | +7 | −7 |
| 8 | North bids little pepper; Them win the third trick; hand stops | −7 | +7 |
| 9 | East bids big pepper; Us play; East takes all 6 | −14 | +14 |
| 10 | East bids big pepper; Us win the first trick; hand stops | +14 | −14 |
| 11 | East bids big pepper; Us let them have it | 0 | +14 |
| 12 | West bids 3 and names clubs; Us must play; Us take no tricks | −3 | +3 |
| 13 | South is the forced dealer, bids 3, takes a card and plays alone; Us take 3, Them take 3 | +3 | +3 |
| 14 | West bids 4 and names spades; Us let them have it (allowed: the suit named is spades, although the jack of clubs is a trump) | 0 | +4 |
| 15 | East bids big pepper and names clubs; Us must play; East takes all 6 | −14 | +14 |
| 16 | North bids little pepper; Them let them have it | +7 | 0 |
| 17 | West bids 3; Them take no tricks, Us take all 6 | +6 | −3 |

Example 15 is the harshest case the rules produce: a pepper named in clubs cannot be declined, and if it is made the other team loses the pepper's value.

### 5.11 Winning the game

1. After a hand is scored, if either side has 30 or more and the two scores differ, the game is over and the higher score wins.
2. If the scores are equal at 30 or more, another hand is played, and so on until rule 1 applies.
3. Scores can go below zero. There is no lower limit.
4. A side does not have to be the bidding side to win.

### 5.12 The two switchable rules

| Setting | Default (the owner's table) | Other choice (the official rule) |
|---|---|---|
| Lowest bid | 3 | 1 |
| Who leads at no trump | The player to the bidder's left | The bidder |

A change to either setting takes effect from the next hand dealt. The hand in progress finishes under the rules it started with. No other rule is switchable.

## 6. What the player sees

### 6.1 Screens

The app is one page. Its screens are states inside that page, not separate addresses.

1. **Home.** The game's name, "New game" (or "Continue game" when one is saved, with "New game" beside it), "How to play", "Settings", the note on saving the app to the home screen, and "Ready to play offline" once that is true (section 9).
2. **Table.** Where the game is played (6.2).
3. **Hand result.** Shown when a hand ends (6.4).
4. **Game over.** The winner and the final score, with "New game", "Score sheet" and "Home".
5. **How to play.** The rules of section 5 in plain words, with the scoring table, and which card the computer partner hands over when asked (7.3). It reflects the current settings, and says so when the hand in progress started under different ones.
6. **Settings.** The two rules of 5.12 and the game speed (6.5). While a hand is in progress the two rules say "applies from the next hand". It also shows the app's version.
7. **Score sheet.** One line per hand: who bid what, in which trump, whether alone, the result, and the running score.
8. **This hand.** Everything that has happened in the current hand (6.8).

**The menu** (the button at the top right of the table) holds: This hand, Score sheet, How to play, Settings, Home, New game. Opening any of these stops the computer players; closing it returns to the exact point. "Home" leaves the game saved. "New game", wherever it appears while a game is saved, asks first and shows the score that would be abandoned.

### 6.2 The table

The owner approved the playing layout from a sketch on 2026-12-07. The sketch below adds what review showed was missing: a label for the human's seat, the bid shown at the bidder's seat, and a mark on the card that was led.

During play:

```
+--------------------------------------+
| Us 14 · Them 9        Game to 30  [=]|   score strip, menu
|                                      |
|       North (partner) · dealer       |   name; dealer mark; cards left
|               [##][##]               |
|                                      |
|  West    +----------------+   East   |
|  [##]    |      10♥       |   [##]   |   the trick: one fixed spot
|  [##]    | *K♥        A♥  |   [##]   |   per player; * = card led
|          |      [ ]       |          |
|          +----------------+          |
|     Trump ♠ · tricks: Us 2, Them 1   |   trump and tricks, always
|     You · bid 4                      |   the human's seat label
|         A♠   [Q♥]  [9♥]              |   hand, trump first; playable raised
|   Your turn. West led hearts.        |   what to do now
+--------------------------------------+
```

Before the first lead, every decision is made in one panel that occupies the centre, where tricks will later be played. The hand, the other seats and their calls are never covered:

```
+--------------------------------------+
| Us 14 · Them 9        Game to 30  [=]|
|                                      |
|       North (partner) · passed       |
|             [##] x 6                 |
|                                      |
|  West    +----------------+   East   |
|  bid 3   | East bid 4.    |  bid 4   |
|  [##]    | Your call.     |  [##]    |
|          | One call each. |          |
|          | [Pass]   [5]   |          |
|          | [Little pepper]|          |
|          | [Big pepper]   |          |
|          +----------------+          |
|     You · dealer                     |
|  [J♠] [A♠] [K♠] [Q♥] [9♥] [A♣]       |
+--------------------------------------+
```

The sketch shortens the pepper buttons; each also carries its promise and value (6.3).

Requirements:

- The human's hand is along the bottom, sorted with trump first and the left bower placed among the trumps. Both bowers are marked so the left bower is not mistaken for its printed suit. *The owner's decision, 2026-12-08: in the hand, each card shows its rank at the top and a large suit symbol in the middle, and no bower word; the left bower is told by its place among the trumps and by its spoken name. The cards in the trick keep their bower words. Details: `2026-12-08-hand-card-faces-design.md`.* *The owner's decision, 2026-12-08: every trump in the hand, the left bower included, has a gold face, greyed when it may not be played. Details: `2026-12-08-hand-trump-mark-design.md`.*
- Cards that may legally be played are visibly raised; the others are visibly dimmed. Tapping a card that cannot be played does not play it, and explains why in one line ("Hearts were led, so you must play a heart").
- One tap plays a card to a trick.
- Every tappable card and button is at least 44 by 44 CSS pixels and is never covered. Six cards fit across a 320-pixel-wide screen.
- Each seat, the human's included, shows the player's name, a dealer marker when it is the dealer, the player's call, and "sitting out" when that applies. Calls stay at the seats until the first card is led. From then on the bidder's seat shows the bid, and "alone" when that applies.
- Trump and the tricks taken by each side stay visible throughout play.
- Exactly one signal shows whose turn it is.
- The card that was led to the current trick is marked.
- A finished trick stays on the table long enough to read, with the winning card marked, before it is cleared.
- A card received from the partner is marked as such for the rest of the hand.
- Tapping the score strip opens the score sheet.

### 6.3 A hand, step by step

At each step the app says in a short line what happened and what it is waiting for. Wherever a choice is particular to Pepper, the choice states what is at stake.

1. **Deal.** Cards arrive; the dealer is marked.
   *The owner's decision, 2026-12-08: at Normal and Relaxed speed the pack is shuffled at the dealer and the cards are dealt round the table, one at a time, clockwise from the dealer's left, the human's turning over together once all six are in; a tap skips it. On Fast, under reduced motion, and for a game opened from storage, the cards simply appear. Details: `2026-12-08-deal-animation-design.md`.*
2. **Bidding.** Each call appears at its seat and stays there. On the human's turn the panel names the bid to beat, says "One call each", and has one button per allowed bid plus "Pass". The pepper buttons carry their promise and value ("all six tricks · 7" and "all six, alone · 14"). Numbers and "Pass" take one tap. A pepper asks for confirmation and spells out the stakes. When the human is the forced dealer there is no "Pass" and the line says why.
3. **The bidder's declaration.** If the human is the bidder, three steps in the same panel, each with "Back" to the one before. Nothing is announced or final until the last step is confirmed.
   1. Trump: five buttons (four suits and no trump). The hand re-sorts to show the choice. Two choices state what they change: no trump names who will lead under the current setting ("West leads"), and clubs says "they must play".
   2. "Bring partner along" or "Take a card". Under "Take a card": "Your partner hands you their highest trump, or failing that their highest card, and sits out. You discard first." On big pepper this step is replaced by a line saying the human plays alone.
   3. After "Take a card": tapping a card raises it and a button names it ("Discard 9 of hearts"); tapping another card changes the choice. On confirming, the partner's card arrives in the hand, marked.
   If a computer player is the bidder, its trump and its choice of partner or alone are each announced.
4. **Handing over a card.** If the human's partner is the bidder and takes a card, the human raises a card and confirms it by name ("Hand over jack of spades"), then sits out.
5. **Play it or let them have it.** If trump is clubs the app says the hand must be played. Otherwise:
   - If the human is on the other team, North's opinion appears at North's seat ("I think I can take one", "Maybe", "I've got nothing"), and the panel has two buttons with the outcome written under each, including the totals it would lead to. For example, against a bid of 4: "Play the hand: 1 point a trick. Take none and lose 4. Set them and they lose 4." and "Let them have it: Them +4, to 27. Us no change." Against a little pepper: "Play the hand: take one trick and you gain 7 and they lose 7. Take none and you lose 7 and they gain 7." and "Let them have it: Them +7, to 21. Us no change." When a total shown would end the game, the line says so ("Them +4, to 30: they win the game").
   - If the computer players decide, the opinion appears at one seat ("West: maybe") and the decision at the other ("East: we'll play" or "East: you can have it").
   - *The owner's decision, 2026-12-08: an opinion or a decision is shown at its seat in a speech bubble, set apart from that seat's notes, so that it reads as that player speaking. At North and at the human's seat the bubble is large, in quotes; in the narrow side columns it is smaller.*
6. **Play.** As in 6.2. When the human is sitting out, the hand plays on without them and they can watch or skip to the result.
7. **Result.** See 6.4.

### 6.4 Hand result

For each side: what happened and the points, in words that match section 5.10. For example: "You bid 4 and took 5: +4" and "West and East took 1 trick: +1". Cases to cover:

- set: "set: −4";
- the other team shut out: "played and took no tricks: −4";
- let go: "let you have it: no change";
- a pepper set early, with the reason the hand stopped: "East won the third trick, so the pepper is set and the hand stops there: +7";
- a tie at 30 or more: "Tied at 31: one more hand".

Then the new totals and one button: "Next hand", or "See result" when the game is over.

### 6.5 Pace

- Computer players act after a short pause so the human can follow. One setting, "Game speed", offers Relaxed, Normal and Fast.
- The game never moves forward while the app is not visible.
- When the app is opened with a game in progress it goes straight to the table, shows one line saying where things stand (the score, the bid, whose turn), and waits for a tap before any computer player acts. The same applies after any long absence.
- Animations are skipped for people whose device asks for reduced motion.
- A new hand's deal is shown for about 1.5 seconds at Normal and 2 at Relaxed, and not at all on Fast.

### 6.6 Look

Phone-first, upright. A plain card-table look with original artwork: cards drawn in code with a large rank and suit so they read at phone size, and no picture-card art. One theme. Wording is short, sentence case, and says what to do next.

*The owner's decision, 2026-12-08: every card, in the hand and in the trick, has the proportions of a poker-size playing card, 5 wide to 7 high, and every word on it — rank, suit, bower word, "led", "wins", the mark of a card from North — lies wholly on the card. Details: `2026-12-08-card-shape-design.md`.*

*The owner's decision, 2026-12-08: the Midnight look, a navy room with seat tiles in team colours, call buttons coloured by kind, a D dealer token and a bid to beat that stands out. Details: `2026-12-08-midnight-look-design.md`.*

On wider screens the table is centred at a comfortable width. A phone on its side gets its own arrangement of the same parts and must be playable without scrolling.

### 6.7 Accessibility

- Every control is reachable and usable with a keyboard on a computer.
- Cards and buttons have spoken names ("Jack of spades, right bower").
- Whether a card is playable is never shown by colour alone.
- Text contrast of at least 4.5 to 1.

### 6.8 This hand

A hand can be interrupted for a week, so nothing important may rely on memory. "This hand" lists, in order: every call; trump and whether the bidder is alone; the human's own discard and the card that came from North, or the card the human handed to North; the opinion and decision of the other team; and each finished trick with who led and who won. It shows the human only what a player in that seat would know.

### 6.9 Learn mode

Learn mode is a setting, Off by default, in Settings after Game speed. When it is on, at the bidder's four calls (bid, trump, partner or a card, discard) the choice of the rule of thumb (7.3) is ringed or marked, one line says why, and a "Why?" sheet explains the count card by card. The whole design is in `2026-12-08-learn-mode-design.md`.

## 7. Computer players

### 7.1 What they do

Each computer player makes every decision the game has: bid or pass; trump; partner or alone; which card to discard; which card to hand to a partner who asks; its yes, maybe or no; play or let them have it; and which card to play.

### 7.2 What they know

A computer player decides using only what a person in that seat would know: its own cards; every call, opinion and decision made aloud; every card played; any card it discarded, handed over or received; and which suits other players have shown they are out of.

This is enforced by construction. The decision code is given a per-seat view, never the full game. The view holds no other player's cards, no set-aside cards, and nothing about the generator that deals future hands.

### 7.3 The rule-of-thumb player (version 1)

A second, simple computer player, defined here and then frozen under a version number. It has four jobs: the yardstick for the strength bar; the tie-breaker for the simulation player; the model of "what would a hand like this bid" when unseen cards are dealt; and the fallback if the simulation cannot run.

**Hand count.** An estimate of the tricks a hand takes, for a given trump and for playing with partner or alone.

- With a trump suit: trumps held in unbroken order from the right bower down count 1 each. Any other trump counts ½, except that the left bower and the ace of trump count 1 when the hand holds three or more trumps (every trump in the hand counts toward the three). An ace outside trump counts 1 if its suit has at most two cards in the hand, otherwise ½; the ace itself is one of those cards and a left bower is not. A king outside trump counts ½ if the hand also holds that suit's ace. Then take off ½ for each trump the hand is short of three.
- At no trump: each ace counts 1. Only on a hand where the bidder leads at no trump (the other setting in 5.12), a king also counts 1 with its suit's ace or ½ with any other card of its suit, and a queen counts ½ with both the ace and king of its suit. When the bidder's left leads, the other team runs its own suits first and those cards win almost nothing.
- With partner along, add 1.
- The count alone is always of the six cards as dealt.

**Bidding.** Take the best count with partner over the five trump choices, rounded down. Pick the highest of these that applies: big pepper when the best count alone is 6; little pepper when the best count with partner is 6 or more; otherwise the highest allowed number that is not above that figure. Make that bid only if it beats the current bid; otherwise pass. As forced dealer, make the bid these rules give, or the lowest allowed bid if they give none.

**Trump.** The choice with the best count; equal counts are settled in the order spades, hearts, diamonds, clubs, no trump.

**Partner or alone.** On little pepper or a bid of 5, take a card. On a bid of 1 to 4, bring partner along. (In the test run a bid of 5 was made 76% of the time alone with a card, against 69% with partner along.)

**Discard.** The lowest card that is neither a trump nor an ace, taken from the suit with the fewest cards in the hand, aces counted, that has such a card. If every card is a trump or an ace, the lowest trump. At no trump there are no trumps, so it is the lowest card that is not an ace, from the suit with the fewest cards that has one.

**Hand-over rule.** The highest trump. With no trump in hand, or at no trump, the highest-ranking card, an ace before anything else; equal choices are settled in the order spades, hearts, diamonds, clubs.

**Opinion.** "Yes" with the right bower; or the left bower and another trump; or the ace of trump and two more trumps; or, at no trump, an ace. "No" with no trump above the 10 and no ace (at no trump: no ace, and no king with another card of its suit). Otherwise "maybe".

**Play or let them have it.** Not asked when clubs is trump. Let it go when neither opinion is "yes" and at least one is "no". Never let it go when the bid value would win the game for the bidding side.

**Playing a card.** "Lowest" means a card outside trump before a trump, then by rank.

- Leading on the bidding side at a trump contract: the highest trump, for as long as the other team may still hold a trump (some trump is unaccounted for, and at least one of them has not shown out of trump); then the highest-ranking card outside trump. With no trump to lead, the highest-ranking card outside trump; with only trumps left, the highest trump.
- Leading otherwise: an ace outside trump if it has one; else the lowest card of its longest suit outside trump; else its lowest trump. At no trump: an ace if it has one, else the lowest card of its longest suit.
- Following: if its partner is winning the trick so far, the lowest legal card. Otherwise the lowest legal card that wins the trick so far; if none can, the lowest legal card.

Wherever a rule in this section leaves two choices equal, the order spades, hearts, diamonds, clubs, then no trump, settles it.

### 7.4 The simulation player (what ships)

The method: deal the cards the player cannot see at random, many times, each deal consistent with what is known; work out the result of each option on each deal; pick the option with the best average. What is dealt, what is worked out exactly and what a fixed rule supplies differ by decision:

| Decision | Options compared | Worked out exactly, with all cards visible | Supplied by a fixed rule |
|---|---|---|---|
| Card to play | Each legal card | The rest of the hand, both sides playing their best | Nothing |
| Trump, and partner or alone | Each of the five trump choices, with partner and alone. On big pepper the only mode is alone with no card passing | The whole hand for each | Alone: the discard is the rule-of-thumb discard; the card that comes back is the hand-over rule applied to the dealt partner hand, never picked with all cards visible. Whether the other team plays: the rule-of-thumb decision applied to their dealt hands; when the trump being tried is clubs they always play |
| Bid or pass | Pass (unless forced dealer), and each allowed bid | Uses the results of the row above for the player's best trump and mode at each level | Bids the highest level whose estimated chance of success (made, or let go) reaches a threshold set for that level; otherwise passes. As forced dealer it never passes: if no level reaches its threshold, it makes the lowest allowed bid. Thresholds are tuned to meet 7.5 |
| Discard | Each card in hand | The hand played alone after each discard | The card that comes back: the hand-over rule |
| Card to hand over | None | Nothing | Always the hand-over rule of 7.3. The human bidder can rely on it, and a computer bidder assumes it |
| Opinion | None | Whether this player's own cards take at least one trick | "Yes" above an upper threshold, "no" below a lower one, otherwise "maybe". Thresholds are tuned to meet 7.5 |
| Play or let them have it | Play, let go | The hand, if played | Never let go when the bid value would win the game for the bidding side |

Requirements on the method:

- **What is maximised.** Wherever options are compared by simulation, each is scored as the hand's points for the player's side minus the points for the other side, by the table in 5.10. It is never scored by tricks alone, or by the player's own side's points alone. When either side could reach 30 on this hand, an option is scored first by whether it wins or loses the game, and only then by points. Bidding is the one exception: what follows a pass depends on calls not yet made, so a bid is chosen by the chance-of-success thresholds in the table.
- **Ties.** Among options whose averages are within a small margin of the best, the player applies the rule-of-thumb player's rule to those options only, and anything still equal is settled by the order at the end of 7.3. It never chooses at random. (In a reviewer's trial about three choices in ten were exact ties, so this rule decides a great deal.)
- **Known bias.** With all cards visible, both sides play better than real players can. In the reviewer's trial this made the estimate too high for a bidding side with a partner (by about a third of a trick) and too low for a lone pepper. Estimates must be corrected until the calibration bar in 7.5 is met.
- **Fitting the calls.** Dealt hands are weighted toward hands that fit what each player called and said, using the rule-of-thumb hand count and opinion. It is a weighting, never an exclusion: every deal consistent with the cards stays possible, with a floor on its weight, so that a human who bids wildly cannot bluff the computer players into letting bids go. A forced dealer's lowest bid carries no weight.
- **Repeatable.** The thinking limit is a fixed number of dealt hands for each kind of decision. A clock limit of 3 seconds exists only as a safety cap. Each decision draws its random numbers from its own generator, seeded from the game's seed, the hand number, the decision number and the seat, and kept apart from the generator that deals the cards. The same position therefore gets the same answer on every device and every run.
- **Always an answer.** The first option considered is the rule-of-thumb choice.
- **Off the main thread.** Thinking never freezes the screen.
- **Its own copy of the rules.** For speed the search uses a compact model of following suit, the left bower, trick winners, the pepper stop and the lead rules. That is a second copy of rules the engine also holds, so 7.5 requires proof that the two agree.
- **Fallback.** If the simulation cannot run (its worker fails to start, or returns nothing twice running), the app uses the rule-of-thumb player for the rest of the session and says so in Settings.

Perfect play, bluffing and learning from the human are not aims.

### 7.5 Measurable bars

The numbers of dealt hands used in every bar are the numbers that ship. The gates run on fixed lists of seeds, kept with the tests and never used for tuning, and the number of seeds in each gate is fixed in advance. Tuning uses other seeds.

**Gates.** All must pass before the first release, and again whenever the engine or the computer players change (section 10).

1. **Legal.** Across 10,000 simulated hands, spread over all four combinations of the two settings in 5.12, no computer player attempts an illegal action.
2. **Fair.** The per-seat view holds no card that seat could not know, no set-aside card and no generator state. A decision does not change when the hidden cards are rearranged among the other seats.
3. **The search agrees with the engine.** For 1,000 random positions (four and three players, suit and no trump, pepper and not, both lead settings), playing the search's best line through the engine produces the tricks and points the search predicted.
4. **Stronger than rule of thumb.** 2,000 seeds, each played twice with the sides swapped, so both teams see the same deals: a simulation team against a rule-of-thumb (version 1) team, default settings. The simulation side wins at least 55% of the 4,000 games. The aim is 60% or more.
5. **Far stronger than random.** A simulation team beats a team making random legal choices in at least 95% of 200 games.
6. **Calibrated.** Measured in self-play: 1,000 games with simulation players in all four seats, default settings, because that is who defends a computer player's bid in the app. In each of these groups of bids, the average chance of success the bidder estimated (made, or let go) and the share that did succeed differ by no more than 10 points: bids of 3 to 5 with partner; bids of 3 to 5 alone; little pepper; big pepper. Each group must hold at least 400 bids. Those games supply too few of the rare ones, big pepper above all, so such a group is filled by dealing extra hands on purpose (a strong hand to one seat, the rest at random), with simulation players still in every seat. For opinions, in the same 1,000 games, with hands that were let go played out in the test harness anyway: the cards of a player who said "yes" take a trick at least 80% of the time, and those of a player who said "no" at most 20%.
7. **Not fooled by wild bidding.** A scripted player in the human's seat makes the highest bid available on every hand, whatever it holds, and makes every other decision as the rule-of-thumb player. Its partner and both opponents are simulation players. Over 300 games the opponents let go no more than 5% of the bids they are allowed to let go. (Winning is not the measure. The opponents never let go a bid that would end the game, so this player cannot win by bluffing alone, but being let go to 28 points would put it one ordinary hand from winning.)
8. **Quick.** On GitHub's standard runner, timed one decision at a time over a fixed set of recorded positions that covers every kind of decision: 95% of the decisions that have more than one legal option finish within 300 milliseconds, and none takes more than 1 second. The safety cap of 3 seconds leaves room for phones a few times slower. On a phone this is checked by hand (11.2).
9. **Right when the answer is forced.** On a fixed list of at least 20 positions, kept with the tests, each with one option that is provably best (at least as good as every other option however the hidden cards lie, and better for some), the simulation player picks that option. The list includes a hand that cannot fail a big pepper, the trick that sets a pepper, and a let-go that would end the game.

**Reported.** Recorded with the gates and shown to the designer, who investigates anything odd. They are not tuned toward a number. All come from the 1,000 self-play games of gate 6 (not the extra hands dealt for rare groups) unless they say otherwise.

- The share of bids of 3 to 5 chosen (not forced) by simulation players that are made or let go. Expected between 60% and 90%. Forced dealer bids, hands that were let go, and clubs hands each on their own line.
- The share of peppers bid by simulation players that are made or let go. Expected at least 70%.
- How often a computer team lets a bid go.
- How often the computer partner takes a card, as a share of its bids. Each time it does, the human sits the hand out, so this figure is shown to the owner.
- The result of gate 4 with both teams given the same bidding, which isolates card play.
- A scripted player in the human's seat that always bids one level above what a simulation player would bid, in 300 games of its own with a simulation partner and simulation opponents. Expected to win fewer than half.

## 8. How it is built

### 8.1 The pieces

| Piece | Does | Must not |
|---|---|---|
| Rules engine | Holds the whole game as plain data. Given a state and an action, returns the next state. Lists the legal actions. Scores hands. Produces the per-seat view. | Touch the screen, timers, storage or the network. Use any randomness other than the dealing generator carried in the state. |
| Computer players | Turn a per-seat view into a decision. | See the full state. |
| Game controller | Owns the current game. Applies the human's actions, asks the computer players when it is their turn, paces the game, saves after every change. | Contain rules. |
| Screen | Shows the state and sends the human's choices to the controller. | Decide what is legal; it asks the engine. |
| App shell | Makes it a PWA: it can be saved to the home screen and is available offline. | |

### 8.2 Sequence, pauses and saving

- The engine is deterministic: the same seed and the same actions always produce the same game.
- There are two kinds of pause, and they are kept apart. **Engine steps:** a finished trick waiting to be cleared, and a scored hand waiting for "Next hand". Each ends with a "continue" action that is in the engine's list of legal actions and is sent only by the controller. **Controller delays:** the short wait before each computer action (6.5), and the showing of a new hand's deal (6.3 step 1). Game speed, reduced motion, skipping ahead and the tests change only the delays.
- A computer player's decision that is still being worked out is never part of the saved state. Every request to a computer player carries the number of the state it was asked about, and an answer for any other state is ignored. On opening, if it is a computer player's turn, the controller asks again and, because decisions are repeatable (7.4), gets the same answer.
- The game is saved with one synchronous write after every change, under a key that is unique to this app. (All of an account's GitHub Pages sites share one origin, so storage keys and cache names must carry this app's own prefix.) If a write fails, Home says that games cannot be saved on this device.
- A test can fix the seed and remove the delays through the page's address, so that a browser test is fast and repeats exactly.

### 8.3 The shuffle

The game's seed is at least 128 bits taken from the device's secure random source. Shuffling is an unbiased Fisher-Yates shuffle driven by a generator seeded from it. Deals are never adjusted. A test deals 100,000 hands from a fixed seed and finds each card in each seat between 24,400 and 25,600 times.

### 8.4 Tools (the designer's choices)

TypeScript in strict mode, React, Vite, Vitest for unit tests, Playwright for browser tests, and a service-worker plugin for Vite. Package manager: npm. Use the current stable release of each at build time, with the build target set to the floor in section 3 (both the Safari and the iOS targets). The build target only rewrites newer syntax; it does not supply browser features an old version lacks. So the code is type-checked against the ES2022 library, and an automated check fails the build when the code uses a browser or CSS feature that Chrome 100 or Safari 15.4 lacks, unless it has a fallback. Two that matter here: the viewport-height units used for a full-screen layout need a fallback on Chrome before 108, and stopping the page bouncing (9.5) cannot rely on the usual CSS property in Safari 15. Add no other runtime dependency without a clear reason; fewer dependencies mean less upkeep for an app that will rarely be touched.

## 9. Home screen, offline and saving

### 9.1 Saving it to the home screen

A web app manifest with the name, original icons (192 and 512 pixels, a maskable icon, an Apple touch icon), standalone display and theme colours. The start address and scope are relative, so the home-screen copy opens this app wherever it is hosted.

Saving the app to the home screen is optional, and the app never nags about it. Home shows one short note on how, chosen by what the device can do, not by its name (an iPad reports itself as a Mac):

- Safari on iPhone or iPad: "Tap Share, then Add to Home Screen (you may need to scroll, or tap View More). If you cannot see Share, first tap the menu button beside the address bar. If there is an Open as Web App switch, make sure it is on. Then open Pepper from its icon once while you are still online. Do this before you start a game: a game begun in Safari stays in Safari, and Safari can delete it after a week."
- Another browser on iPhone or iPad, or a page opened inside another app: "Tap Share, then Add to Home Screen. If it is not offered, open this page in Safari."
- Safari on a Mac: "To keep your game, choose File, then Add to Dock. Safari can delete a game left in a tab for a week."
- A browser that offers its own prompt: an "Add to home screen" button that opens it.
- Android without that prompt: "Open the browser menu and choose Install app or Add to Home screen."

None of this appears when the app is already running from the home screen.

Apple moved Share in iOS 26 and again in iOS 27, and the Open as Web App switch exists only from iOS 26. The wording therefore names no button that only one version has, and it is rechecked against each new version of iOS (11.2).

### 9.2 Offline

- A service worker stores every file the app needs. When that is complete, Home shows "Ready to play offline", and from then on the app starts and plays with no connection.
- On iPhone and iPad the home-screen app keeps its own storage, separate from Safari's. The offline copy made while visiting in Safari is not available to it. The home-screen note therefore says to open the app once from its icon while still online.
- A device may drop the offline copy of an app that has gone unopened for several weeks. The saved game is stored separately and is kept; the app then needs a connection once to load again.

### 9.3 Updates

- The app looks for a new version when it starts and whenever it returns to the foreground, and downloads it in the background.
- While the app is open it switches to the new version only at Home or between hands, never in the middle of a hand, by activating it and reloading in one step. An app that was fully closed may start on the new version in the middle of a saved hand; 9.4 covers that.
- The player is never asked to do anything.

### 9.4 Saving, and its limits

- The current game and the settings are stored on the device after every change (8.2). On opening, a saved game resumes at the exact point it was left, including the middle of a trick.
- The saved data carries a version number. Every released version of the save format has a tested step that upgrades it to the next, and the tests keep an example save of each old version. If a hand in progress cannot be carried across an update, the scores, the dealer, the score sheet and the settings are kept, that one hand is dealt again, and the app says so in one line. Only a corrupt save is discarded, also with one line of explanation.
- The app asks the browser for persistent storage when a game starts, and asks again on later starts until it is granted. Chrome and Safari answer without showing anything. Firefox would show a permission prompt, so there the app does not ask.
- Limits that cannot be removed, stated in the Safari notes on Home (9.1) and in "How to play":
  - In Safari on iPhone, iPad or Mac, a game played in a browser tab can be deleted by Safari after about a week without a visit. Adding the app to the home screen, or to the Dock on a Mac, is what keeps a game.
  - A game begun in Safari does not appear in the home-screen app. They are separate.

### 9.5 Phone details

- Full-screen layout respects the notch and home indicator.
- The page does not bounce, and does not zoom on a double tap.
- Nothing relies on a browser back button. On Android, the back gesture closes an open panel, then returns to Home, then leaves the app. It never discards anything.

### 9.6 Privacy

Nothing leaves the device. There is no analytics, no account and no network request beyond loading the app's own files.

## 10. Hosting and deployment

- **Host:** GitHub Pages, deployed by a GitHub Actions workflow on every push to `main`.
- **Account:** the owner's personal GitHub account, `buttontate`. The repository, the site and every commit in the public history belong to that account. The commit identity is set for this repository alone, before its first commit, so that no other account or email address appears in the history. One exception, agreed by the owner on 2026-12-07: each commit may end with a `Co-Authored-By` line that names the coding tool and its no-reply address, which GitHub shows as a second author.
- **Address:** `https://buttontate.github.io/<repository>/`. The folder is a single build setting, and the app must work the same from a folder and from the root of a domain.
- **The address is permanent once shared.** A copy saved to a home screen and its offline files belong to the exact address it was saved from; the saved game belongs to the host name and, on iPhone and iPad, to the home-screen copy. Moving host loses all three for everyone. Renaming the repository breaks every home-screen copy, and on iPhone and iPad loses the game too. GitHub does not redirect a renamed site, so a notice would have to be left at the old address. The host and the repository name are therefore settled before the first release.
- **Cost:** none. The repository must be public on a free GitHub account, which the owner has agreed to.
- **Permission:** creating the GitHub repository, pushing to it and turning on Pages still wait for the owner's go-ahead at the time, because they make the code and the site public. The repository name, which fixes the address, is agreed in the same step.
- **Checks before a deploy.** On every push, in under about ten minutes: the rules tests, the 10,000 random-action hands, a 300-hand run of the simulation players for legality, and the browser tests. The full evaluation of the computer players (the gates and reported figures of 7.5) is a separate job. It runs when the engine or the computer players change, or on demand; spreads its work across the runner's cores, and across parallel jobs if one job would run for hours; and writes its figures to a report kept in the repository. A deploy requires that the latest full evaluation for the current engine and computer-player code has passed.

## 11. Testing and acceptance

### 11.1 What must hold

The app is done when all of these hold. Automated browser tests run in Chromium, which is the only browser where the test tool supports service workers.

1. **Rules.** Every rule in 5.2 to 5.12 has at least one automated test, including a setting changed in the middle of a hand, and the seventeen scoring examples in 5.10 pass exactly.
2. **Robustness.** 10,000 hands played by random legal actions, spread over all four combinations of the two settings, finish with no error. In every one, cards are neither lost nor duplicated, each player taking part plays exactly one card per trick, and the score changes match 5.10.
3. **Saving.** A game saved at any step and reloaded continues identically, including the computer players' later choices. A save written by each earlier released version loads.
4. **Computer players.** The nine gates in 7.5 pass, and the reported figures have been reviewed.
5. **In a browser.** Against the production build, served once from a folder and once from a root: an automated test plays a complete game through the real screen; reloads in the middle of a hand and carries on; and, once "Ready to play offline" shows, reloads with the network off and still plays. No request goes outside the app's folder, and no errors appear in the browser console.
6. **A working PWA.** The manifest's fields are asserted directly (name, short name, relative start address and scope, standalone display, the icons of 9.1); the service worker controls the page; and Chromium's own check finds nothing that would stop the app being saved to the home screen. That check is run in full Chromium from a persistent profile, because in the test tool's default headless browser it always passes and in an ordinary test context it always fails. The test first shows that a manifest with its icons removed does produce an error.
7. **Updates.** A test builds one version, starts a game, serves the next version, opens the app so that it downloads the update, closes it, reopens it, and finds the new version running with the hand intact. A second test leaves the app open in the middle of a hand and finds the old version still running until the hand ends, then the new one.
8. **Layout.** Checked at 320 by 450, 375 by 550 and 430 by 740 upright; 667 by 330 and 844 by 340 on its side; 768 by 1024; and 1280 by 800. At each: the table does not scroll in either direction; the score strip, seat labels, trick area, trump line, hand, prompt and buttons do not intersect one another; and every tappable item is at least 44 by 44 and uncovered. Each size is checked in each of these states: bidding with all eight buttons (lowest bid 1, first to speak); a pepper confirmation; each step of the bidder's declaration, the discard included; play it or let them have it; play; and the hand result.
9. **Device floor.** The checks of 8.4 pass. A test that withholds a feature the app needs sees the "too old" line, not a blank page. And the built app is loaded, and a card played, in Chromium 100 and WebKit 15.4, using the old release of the test tool that shipped them; if those browsers can no longer be obtained, the evaluation report says so and this part is skipped. *The owner's decision, 2026-12-08: the last part, running the built app in Chromium 100 and WebKit 15.4, is dropped as more than this app needs. The checks of 8.4 and the "too old" test stay.*
10. **Accessibility.** An automated accessibility scan of every screen reports no serious problems, and one hand is played by keyboard alone.
11. **Shuffle.** The test in 8.3 passes.
12. **On real phones, by the owner.** See 11.2.
13. **Deployed.** After the owner approves publishing, the public address loads and plays.

### 11.2 Real-phone checklist

The builder cannot test on a real iPhone, so the owner runs this once before the address is shared with anyone, and again after any change to section 9 and after each new major version of iOS. It takes about ten minutes, on one iPhone or iPad and, if one is to hand, one Android phone:

1. Add the app to the home screen by following the app's own instructions. Say if any step does not match what the phone shows.
2. It opens full screen with the right icon and name.
3. Once Home shows "Ready to play offline", turn on airplane mode: the app starts from its icon and a hand can be played.
4. Close it from the app switcher in the middle of a trick and reopen it: the game is where it was left.
5. Turn the phone on its side and back: the table rearranges, nothing is cut off or scrolls, and the game is where it was.
6. Nothing sits under the notch or the home indicator; the page does not bounce or zoom on a double tap.
7. With game speed on Fast, no computer player takes noticeably more than a second.
8. When the builder says a second release is live: open the app, close it, and open it again. Settings shows the new version number and the game is still there.

## 12. Who decided what

### The owner

- A PWA: a web app that can be saved to a home screen like an app. Not a native or app-store app.
- One player against three computer players.
- Free hosting; no preference for how it is built.
- The rules, in the owner's own answers: bids of 1 to 5, little pepper and big pepper; lowest bid 3 and the no-trump lead as the two switchable rules; bidding once around; a forced dealer when the first three pass; discard before receiving the partner's card; big pepper alone; the other team may let them have the bid, except in clubs; a made bid scores the bid only; a set costs the bid; the other team scores a point a trick and is set if it plays and takes none; peppers worth 7 and 14, and that value goes to the other team when a pepper is set; game to 30.
- The other team talks it over; in the app the computer partner gives its opinion and the human decides.
- A forced dealer may bid anything from the lowest bid up, and must play the hand; there is no giving it up.
- The code may be public, so the app is hosted on GitHub Pages.
- It is published under the owner's personal GitHub account, `buttontate`.
- The playing layout: the first sketch in 6.2.

### Confirmed by the owner when the rules were played back

These were the designer's wording or fill-ins, shown to the owner in a full playback of the rules, which the owner approved as "All correct":

- The first dealer is random.
- The order of steps after the bid: trump, then partner or alone, then the other team decides.
- The partner picks which card to hand over and then sits out; on big pepper no card passes.
- When a bid of 3 to 5 is set, the other team scores a point for each trick it took (example 4).
- Letting them have the bid is allowed on every bid, including peppers, no trump and a forced dealer bid; only clubs forces play.
- A pepper hand stops at the trick that sets it.
- Scores can go below zero; if both sides pass 30 in the same hand the higher score wins; a tie means another hand.

### The designer's calls not yet seen by the owner (the owner can overrule any of these)

1. The talk is limited to three answers: yes, maybe or no (5.8). The limit follows Pagat, where the words mean "I want to play", "I want to drop out" and "not sure". Here they answer "can you take a trick with your own cards?", which is how the playback the owner approved put it. The owner should check that against how their table talks.
2. The talk is public, as at a table: the human sees what West and East say, and the computer players know what North said (5.8).
3. In the app the talk is one opinion and one decision (5.8). Pagat describes the same procedure as a variation: the player on the bidder's left answers and their partner decides.
4. The computer partner always hands over its highest trump, or failing that its highest card, an ace first (7.3). The human, when handing a card over, may pick any card.
5. The no-trump lead from the bidder's left applies when the bidder is alone too, big pepper included (5.9).
6. A change to a rule setting applies from the next hand (5.12).
7. Before the first lead, every decision is made in a panel at the centre of the table (the second sketch in 6.2). In the sketch the owner approved, the bid buttons sat in a row under the table.
8. The app is called "Pepper".
9. The oldest supported devices (section 3).
10. The owner runs the ten-minute phone check in 11.2 on their own iPhone or iPad, because the builder has no iPhone.
11. Extras beyond what was asked: the "This hand" panel, the hand-by-hand score sheet, the game speed setting, the stakes written under each choice, and confirmation before a pepper bid, a discard or a hand-over.
12. The computer partner takes a card when the numbers say it is the better play. The planning trial of 7.5 found that it is usual at every level: on about 82% of its bids of 3, 89% of 4, 97% of 5 and nearly every little pepper. Counting big pepper, which is always played alone, the human can expect to sit out roughly one hand in four or five. The owner has seen these figures and keeps this: at their own table the bidder almost always asks for a card. How often it happens is reported (7.5), because each time it does the human sits out a hand.
13. The approach, the tools, and the two kinds of computer player (sections 4, 7, 8).
14. Everything listed as a non-goal in section 2.

### Still to settle before the first release

- The repository name, which fixes the app's address for good (section 10). The designer's proposal is `pepper`, giving `https://buttontate.github.io/pepper/`. The owner confirms or changes it when giving the go-ahead to publish.

## 13. What already exists

Checked on 2026-12-07. None of these plays the owner's rules:

- Bid-euchre apps with rule options (Trickster Cards, NeuralPlay) have no setting for the no-trump lead from the bidder's left, and none combines a card from partner with the option to let them have the bid.
- Two browser games named Pepper play Pagat's base rules (bids to 6, game to 42) with no settings.
- No maintained, openly licensed web Pepper with computer players was found.

Lessons taken from them: large cards and tap targets, refusing illegal cards rather than punishing mis-taps, one clear turn signal, the bid and trump always visible, a look back at earlier tricks, and an adjustable pace. Weak computer partners are the most common complaint.

## 14. Left to the builder

- Folder layout and naming inside the pieces of 8.1, and how the pieces talk to each other.
- Exact library versions, lint and formatting setup.
- Styling within 6.6, animation timings, the exact wording of messages within the tone of 6.3 and 6.4, and the icon artwork (original).
- The simulation player's internals: the number of dealt hands for each kind of decision, the size of the tie margin, how dealt hands are weighted toward the calls, the bidding and opinion thresholds, and how the known bias is corrected. Tune them to pass the gates in 7.5; do not tune toward the reported figures.
- The fixed positions for gate 9, beyond the three named there.
- How the hand result, "This hand" and the score sheet are presented (sheet, panel or screen).
- How a sitting-out human watches the hand, and how skipping ahead works.
- The player names shown at the three computer seats.
- The arrangement of the table on a phone held on its side.

## 15. Sources

- Pagat, Pepper: https://www.pagat.com/euchre/pepper.html (the published rules the owner's table most closely follows, and the source of the card-exchange procedure and of limiting the talk to yes, maybe or no)
- Bicycle, Pepper: https://bicyclecards.com/how-to-play/pepper (the "official" bid ladder of 1 to 5, little pepper, big pepper)
- GitHub Pages limits: https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits
- Vite, deploying a static site: https://vite.dev/guide/static-deploy
- WCAG 2.2 target size (enhanced), the source of the 44 by 44 minimum: https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced.html
- WebKit, tracking prevention (Safari's seven-day limit; home-screen web apps are exempt and kept apart from Safari): https://webkit.org/tracking-prevention/
- WebKit, Safari 17.2 (nothing but cookies is copied into a home-screen web app): https://webkit.org/blog/14787/webkit-features-in-safari-17-2/
- WebKit, storage policy (the persistent-storage request): https://webkit.org/blog/14403/updates-to-storage-policy/
- Apple, adding a website to the home screen on iPhone: https://support.apple.com/en-us/guide/iphone/iphea86e5236/ios

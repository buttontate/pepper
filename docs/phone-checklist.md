# Pepper: the real-phone check

The automated tests cannot run on a real iPhone, so the owner makes this check by hand:

- once, before the app's address is shared with anyone;
- again after any change to section 9 of the design: saving to the home screen, offline play, updates, saving a game, the phone details (notch, bounce, double-tap zoom, the back gesture) and privacy;
- and after each new major version of iOS.

The eight steps take about ten minutes, and "Also check" about as long again, on one iPhone or iPad and, if one is to hand, one Android phone.

The app: https://buttontate.github.io/pepper/

## The steps

1. Add the app to the home screen by following the app's own instructions. Say if any step does not match what the phone shows.
2. It opens full screen with the right icon and name.
3. Once Home shows "Ready to play offline", turn on airplane mode: the app starts from its icon and a hand can be played.
4. Close it from the app switcher in the middle of a trick and reopen it: the game is where it was left.
5. Turn the phone on its side and back: the table rearranges, nothing is cut off or scrolls, and the game is where it was.
6. Nothing sits under the notch or the home indicator; the page does not bounce or zoom on a double tap.
7. With game speed on Fast, no computer player takes noticeably more than a second.
8. When the builder says a second release is live: open the app, close it, and open it again. Settings shows the new version number and the game is still there.

Step 8 needs a second release to exist. The builder says when it is live, and which version number to look for.

## Also check

Things found while building the app that no automated test can judge.

1. At normal speed, each computer player's announcement can be read before the next one, and a finished trick stays long enough to see who won it.
2. Android only: with a game in progress, open the app from its icon, tap one of your cards, then swipe back from the edge of the screen (or press Back). Home should appear, and you should still be in the app. If the app closes, or the phone's own home screen appears, note it.
3. Android only: just after tapping "Carry on" or "Next hand", swipe back. At worst nothing visible should happen. If the app closes or goes blank, note it.
4. On the smallest phone to hand, the smallest text is readable: the "game to" note, the text in the centre panel, and the bower and trump tags on the trick's cards. The rank and suit on the cards in your hand read at a glance. Your trumps, the left bower included, stand out on a gold face, also when greyed, and a red trump on gold is easy to read.
5. Spades and clubs can be told apart at a glance.
6. A quick double tap on "Carry on" or "Next hand", or on the table to skip the deal, never lands on a bid button.
7. iPhone, in Safari: Home shows the note on adding the app to the home screen, Share then Add to Home Screen works, the icon opens the app full screen, and in airplane mode the app opens from the icon and plays.
8. Android, in Chrome: Home shows an "Add to home screen" button, or after a few seconds a note pointing to the browser's menu; installing works; offline, the app opens from the icon and plays.
9. After a release: a game left open in the middle of a hand keeps its hand, and the new version arrives at Home or at the next deal without asking anything.
10. Send yourself the app's address in a private message in Facebook Messenger or Instagram, and open it from there, inside that app. The game should start, with no "too old" message.
11. At normal speed, a new hand opens with a short shuffle at the dealer and the cards dealt round the table, and a tap on the table skips it. On Fast, or with reduce motion turned on in the phone's settings, the cards simply appear.
12. In daylight, the call buttons, the D token and the bid to beat read clearly, and the colour of each call button is not the only thing that tells the calls apart.
13. Turn Learn mode on in Settings. On your next call the counted cards show their values, one key is ringed, and the line above the keys says why; open each 'Why?' as you bid, name trump, choose partner or a card, and discard.

## Log

One line for each phone, each time the check is made.

| Date | Phone and system version | App version | Steps that passed | What did not match |
| ---- | ------------------------ | ----------- | ----------------- | ------------------ |
| 2026-12-08 | The owner's phone (model not given) | 0.1.0, then 0.1.1 | 1 to 8 | None. Asked that the partner's opinion stand out: a speech bubble from 0.1.1, which arrived as step 8 expects |

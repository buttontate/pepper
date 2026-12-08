// old-browsers/smoke.mjs
// Loads the built app in the oldest supported browser engines, starts a game and plays a card in each
// (spec 11.1 item 9).
// Usage: node smoke.mjs <folder of the built site>
//
// It uses release 1.19.2 of Playwright as a library: the last release that carried Chromium 100, with WebKit 15.4.
// It is written for Node 16, the Node inside the container image of that release, and also runs on Node 26.
// It needs nothing from the project but the built site.
import { existsSync, readFileSync, statSync } from 'fs';
import { createServer } from 'http';
import { extname, join, normalize, resolve, sep } from 'path';
import playwright from 'playwright';

const ENGINES = { chromium: /^100\./, webkit: /^15\.4/ };
const PORT = 4320;
const FOLDER = '/pepper/';
const WAIT = { timeout: 30000 };

const site = process.argv[2] ? resolve(process.argv[2]) : '';
if (!site || !existsSync(join(site, 'index.html'))) {
  console.log('Usage: node smoke.mjs <folder of the built site>. Build the app first: npm run build');
  process.exit(2);
}

/** Serves the built site under FOLDER on localhost, as GitHub Pages does for a project site. */
function serve(root) {
  const types = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'text/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
  };
  const dir = normalize(root);
  const server = createServer((req, res) => {
    const send = (status, headers, body) => {
      res.writeHead(status, headers || {});
      res.end(body);
    };
    // Routed on the decoded path alone: the query string (the app's own, or one Workbox adds) plays no part.
    let path;
    try {
      path = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
    } catch (error) {
      send(404);
      return;
    }
    if (path.indexOf(FOLDER) !== 0) {
      send(404);
      return;
    }
    const relative =
      path === FOLDER || path.slice(-1) === '/' ? path.slice(FOLDER.length) + 'index.html' : path.slice(FOLDER.length);
    const file = resolve(join(dir, relative));
    if (file !== dir && file.indexOf(dir + sep) !== 0) {
      send(404);
      return;
    }
    try {
      if (!statSync(file).isFile()) {
        send(404);
        return;
      }
      send(200, { 'Content-Type': types[extname(file)] || 'application/octet-stream' }, readFileSync(file));
    } catch (error) {
      send(404);
    }
  });
  return new Promise((done, fail) => {
    server.once('error', fail);
    // The host name, not an address, so that Node and the browser mean the same loopback address.
    server.listen(PORT, 'localhost', () => done(server));
  });
}

const server = await serve(site);
// A fixed first deal and no pauses (spec 8.2).
const address = 'http://localhost:' + PORT + FOLDER + '?seed=000102030405060708090a0b0c0d0e0f&pace=off';

// ---- The scripted human of e2e/helpers.ts, in plain JavaScript for the old tool. Keep the two in step. ----
const CENTRE = '[data-testid="centre"] ';
const HAND = '[data-testid="hand"] ';

/** Waits until the app wants something from the human, and says what. */
async function waiting(page) {
  const found = await page.waitForFunction(
    () => {
      const has = (selector) => document.querySelector(selector) !== null;
      if (has('[data-testid="game-over"]')) return 'over';
      if (has('[data-testid="carry-on"]')) return 'carry-on';
      if (has('[data-testid="result-panel"]')) return 'result';
      if (has('[data-testid="bid-panel"]')) return 'bid';
      if (has('[data-testid="declare-trump"]')) return 'declare';
      if (has('[data-testid="handover-panel"]')) return 'handover';
      if (has('[data-testid="decide-panel"]')) return 'decide';
      if (has('[data-testid="hand"] [data-state="playable"]')) return 'play';
      if (has('[data-testid="hand"] .btn')) return 'skip';
      return null;
    },
    null,
    WAIT,
  );
  return found.jsonValue();
}

/** Passes or bids lowest, names the first trump with partner, hands over a card, plays the hand, plays a card. */
async function humanStep(page) {
  const kind = await waiting(page);
  const tap = (selector) => page.locator(selector).first().click(WAIT);
  if (kind === 'carry-on') await tap(CENTRE + 'button:has-text("Carry on")');
  else if (kind === 'result' || kind === 'bid') await tap(CENTRE + 'button');
  else if (kind === 'declare') {
    await tap(CENTRE + 'button');
    await tap(CENTRE + 'button:has-text("Bring partner along")');
  } else if (kind === 'handover') {
    await tap(HAND + 'button');
    await tap(CENTRE + 'button');
  } else if (kind === 'decide') await tap(CENTRE + 'button:has-text("Play the hand")');
  else if (kind === 'play') await tap(HAND + '[data-state="playable"]');
  else if (kind === 'skip') {
    await tap(HAND + 'button:has-text("Skip to result")');
    await page.waitForSelector('[data-testid="result-panel"]', WAIT);
  }
  return kind;
}
// ---- end of the scripted human ----

const cardsInHand = (page) => page.locator(HAND + '[data-card]').count();

async function check(name) {
  let browser;
  try {
    browser = await playwright[name].launch();
    const version = browser.version();
    if (!ENGINES[name].test(version)) throw new Error('this is ' + name + ' ' + version + ', not the old engine');
    const context = await browser.newContext({ viewport: { width: 390, height: 700 } });
    let page = await context.newPage();
    await page.goto(address);

    // The gate in index.html tells Chrome 100 from Chrome 99 by one method, AbortSignal.prototype.throwIfAborted.
    // Released Chrome 100 has it. The Chromium 100 of this tool is an earlier build of 100 and does not.
    // So that build first shows what a too-old browser must see, and is then given the method and goes on.
    if (await page.evaluate(() => typeof AbortSignal.prototype.throwIfAborted !== 'function')) {
      await page.waitForFunction(() => getComputedStyle(document.getElementById('too-old')).display === 'block');
      const started = await page.evaluate(() => document.getElementById('root').childElementCount !== 0);
      if (started) throw new Error('the gate failed, but the app started all the same');
      console.log(
        '[' + name + '] ' + version + ' is an early build without throwIfAborted: it showed the "too old" line',
      );
      await context.addInitScript(() => {
        AbortSignal.prototype.throwIfAborted = function () {
          if (this.aborted) throw this.reason;
        };
      });
      await page.close();
      page = await context.newPage();
    }
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.goto(address);
    await page.click('button:has-text("New game")', WAIT); // Home is on the screen: the app started

    // Bidding and whatever follows it, up to the first card the human may play.
    let steps = 0;
    while ((await waiting(page)) !== 'play') {
      if (++steps > 200) throw new Error('never reached the play of a card');
      await humanStep(page);
    }
    const before = await cardsInHand(page);
    await humanStep(page);
    await page.waitForFunction(
      ([selector, count]) => document.querySelectorAll(selector).length === count,
      [HAND + '[data-card]', before - 1],
      WAIT,
    );
    await waiting(page); // the computer players have answered: the app waits for the human again

    await page.click('[data-testid="menu-button"]', WAIT);
    await page.click('[role="dialog"] button:has-text("Settings")', WAIT);
    await page.waitForSelector('[data-testid="version"]', WAIT);
    const seen = await page.evaluate(() => ({
      tooOld: getComputedStyle(document.getElementById('too-old')).display !== 'none',
      fills: Math.round(document.getElementById('root').getBoundingClientRect().height) === window.innerHeight,
      scrolls: document.documentElement.scrollHeight > document.documentElement.clientHeight,
      fellBack: document.querySelector('[role="dialog"]').textContent.indexOf('simpler method') !== -1,
    }));
    if (seen.tooOld) throw new Error('the "too old" line is showing');
    if (!seen.fills || seen.scrolls) throw new Error('the app does not fill the screen, or the page scrolls');
    if (seen.fellBack)
      throw new Error('the computer players fell back to their simpler method: their worker did not run');
    if (errors.length) throw new Error('errors on the page: ' + errors.join(' | '));
    console.log(
      '[' +
        name +
        '] ' +
        version +
        ': started, a card played, the computer players answered from their worker, no errors',
    );
    return true;
  } catch (error) {
    console.log('[' + name + '] FAILED: ' + ((error && error.stack) || error));
    return false;
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

let passed = true;
console.log('node ' + process.version + ' on ' + process.platform);
for (const name of Object.keys(ENGINES)) passed = (await check(name)) && passed;
server.close();
console.log(passed ? 'OK: the built app runs in Chromium 100 and WebKit 15.4' : 'FAILED');
process.exit(passed ? 0 : 1);

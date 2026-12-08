// Runs only in the "install" project: full Chromium, from a profile kept on disk.
// The default headless browser always reports no problems, and an ordinary test context always reports one.
import AxeBuilder from '@axe-core/playwright';
import { type BrowserContext, chromium, expect, type Page, test as base } from '@playwright/test';

const test = base.extend<{ context: BrowserContext; blockWorkers: boolean }>({
  blockWorkers: [false, { option: true }],
  // The second argument is usually called "use". It is "run" here because a lint rule for React takes "use" for a hook.
  context: async ({ baseURL, headless, blockWorkers }, run) => {
    const context = await chromium.launchPersistentContext('', {
      channel: 'chromium',
      headless,
      baseURL,
      serviceWorkers: blockWorkers ? 'block' : 'allow',
    });
    await run(context);
    await context.close();
  },
});

/** What Chromium itself says stands in the way of saving this page to the home screen. */
async function installProblems(page: Page): Promise<string[]> {
  const session = await page.context().newCDPSession(page);
  const { installabilityErrors } = await session.send('Page.getInstallabilityErrors');
  await session.detach();
  return installabilityErrors.map((problem) => problem.errorId);
}

test.describe('the control', () => {
  // A service worker would answer for the manifest from its own copy, past the change made below.
  test.use({ blockWorkers: true });

  test('a manifest with its icons removed is reported, so the check below means something (11.1 item 6)', async ({
    page,
    context,
  }) => {
    await context.route('**/manifest.webmanifest', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), icons: [] } });
    });
    await page.goto('./');
    await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
    expect(await installProblems(page)).toEqual(['manifest-missing-suitable-icon', 'no-acceptable-icon']);
  });
});

test('Chromium finds nothing that would stop the app being saved to the home screen (11.1 item 6)', async ({
  page,
}) => {
  await page.goto('./');
  await expect(page.getByRole('button', { name: 'New game' })).toBeVisible();
  expect(await installProblems(page)).toEqual([]);
});

test('where the browser offers its own prompt, Home shows one button that opens it (9.1)', async ({ page }) => {
  await page.addInitScript(() => {
    // Runs before the app's own listener and sees the same event: counts how often the prompt is opened.
    window.addEventListener('beforeinstallprompt', (event) => {
      (event as Event & { prompt: () => Promise<unknown> }).prompt = () => {
        document.documentElement.dataset.promptsOpened = String(
          Number(document.documentElement.dataset.promptsOpened ?? '0') + 1,
        );
        return Promise.resolve();
      };
    });
  });
  await page.goto('./');
  const button = page.getByTestId('home-notes').getByRole('button', { name: 'Add to home screen' });
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  await button.click();
  await expect(page.locator('html')).toHaveAttribute('data-prompts-opened', '1');
  await expect(button).toBeHidden(); // a prompt can be opened once
});

test('no serious accessibility problem: Home with the "Add to home screen" button (11.1 item 10)', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByTestId('home-notes').getByRole('button', { name: 'Add to home screen' })).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).analyze();
  const serious = violations.filter((v) => v.impact === 'serious' || v.impact === 'critical');
  expect(serious.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
});

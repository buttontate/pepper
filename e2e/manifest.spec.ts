import { type APIRequestContext, expect, test } from '@playwright/test';

const GREEN = '#0b5d3b';

/** Width and height of a PNG, read from its header. */
async function pngSize(request: APIRequestContext, url: string): Promise<string> {
  const response = await request.get(url);
  expect(response.status(), url).toBe(200);
  const bytes = await response.body();
  expect(bytes.subarray(1, 4).toString('latin1'), url).toBe('PNG');
  return `${bytes.readUInt32BE(16)}x${bytes.readUInt32BE(20)}`;
}

test('the manifest has the name, relative addresses, standalone display and the icons of 9.1 (11.1 item 6)', async ({
  page,
  request,
  baseURL,
}) => {
  await page.goto('./');
  const address = await page.evaluate(() => document.querySelector<HTMLLinkElement>('link[rel="manifest"]')?.href);
  expect(address).toBe(`${baseURL}manifest.webmanifest`);

  const manifest = (await (await request.get(address!)).json()) as Record<string, unknown> & {
    icons: { src: string; sizes: string; type: string; purpose?: string }[];
  };
  expect(manifest).toMatchObject({
    name: 'Pepper',
    short_name: 'Pepper',
    start_url: './',
    scope: './',
    display: 'standalone',
    theme_color: GREEN,
    background_color: GREEN,
  });
  // No id: a relative id would be read against the whole site, which this app shares with others.
  expect(manifest.id).toBeUndefined();
  // Relative addresses follow the folder the app is served from, with its closing slash.
  expect(new URL('./', address).href).toBe(baseURL);

  expect(manifest.icons).toEqual([
    { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
    { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
    { src: 'maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ]);
  for (const icon of manifest.icons) expect(await pngSize(request, new URL(icon.src, address).href)).toBe(icon.sizes);
});

test('the page names an Apple touch icon, and the launch colour is the colour of the table (9.1)', async ({
  page,
  request,
}) => {
  await page.goto('./');
  const icon = await page.evaluate(() => document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]')?.href);
  expect(await pngSize(request, icon!)).toBe('180x180');
  await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute('content', GREEN);
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(GREEN.slice(at, at + 2), 16));
  await expect(page.locator('body')).toHaveCSS('background-color', `rgb(${r}, ${g}, ${b})`);
});

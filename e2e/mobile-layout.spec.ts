import { expect, test } from '@playwright/test';

/**
 * Regression guard for the Phase 2+3 mobile bug where new player buttons
 * squeezed the track title/artist to zero width at phone sizes: the song
 * and singer simply disappeared. At common phone viewports the title and
 * artist must be visible, have real width, contain text, and the page
 * must not overflow horizontally.
 */
const VIEWPORTS = [
  { name: '360x740 (small Android)', width: 360, height: 740 },
  { name: '390x844 (iPhone)', width: 390, height: 844 },
];

for (const viewport of VIEWPORTS) {
  test.describe(`mobile layout at ${viewport.name}`, () => {
    test.use({ viewport: { width: viewport.width, height: viewport.height } });

    test('track title and artist are visible with real width, no horizontal overflow', async ({
      page,
    }) => {
      await page.goto('./');

      const title = page.getByTestId('track-title');
      const artist = page.getByTestId('track-artist');

      // The playlist chunk is lazy-loaded; wait for real content.
      await expect(title).toBeVisible();
      await expect(artist).toBeVisible();
      await expect
        .poll(async () => (await title.textContent())?.trim() ?? '')
        .not.toBe('');
      await expect
        .poll(async () => (await artist.textContent())?.trim() ?? '')
        .not.toBe('');

      for (const [label, locator] of [
        ['track-title', title],
        ['track-artist', artist],
      ] as const) {
        const box = await locator.boundingBox();
        expect(box, `${label} should have a bounding box`).not.toBeNull();
        expect(
          box!.width,
          `${label} width at ${viewport.width}px viewport (zero-width squeeze regression)`,
        ).toBeGreaterThan(40);
        expect(box!.height, `${label} height`).toBeGreaterThan(0);
      }

      const overflow = await page.evaluate(() => ({
        scrollWidth: Math.max(
          document.documentElement.scrollWidth,
          document.body?.scrollWidth ?? 0,
        ),
        innerWidth: window.innerWidth,
      }));
      expect(
        overflow.scrollWidth,
        `horizontal overflow: scrollWidth=${overflow.scrollWidth} innerWidth=${overflow.innerWidth}`,
      ).toBeLessThanOrEqual(overflow.innerWidth + 1);
    });
  });
}

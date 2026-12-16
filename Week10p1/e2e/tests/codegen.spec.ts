import { test, expect } from '@playwright/test';

// A1: recorded with codegen, then cleaned up.
// Codegen wrote page.goto('http://localhost:5174/'), a click on the search box before fill(),
// and no checks at all. baseURL replaces the full URL, fill() focuses the field itself,
// and the expects below say what should be true.
test('A1: searching for "party" shows only the Welcome Party', async ({ page }) => {
  await page.goto('/');

  await page.getByRole('searchbox', { name: 'Search' }).fill('party');
  await expect(page.getByRole('article')).toHaveCount(1);
  await expect(page.getByRole('article')).toContainText('Welcome Party');

  await page.getByRole('link', { name: 'Welcome Party' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Welcome Party');
  await expect(page.getByText('Student Hall')).toBeVisible();
});

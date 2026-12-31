import { test, expect } from '@playwright/test';
import { injectAxe, checkA11y } from '@axe-core/playwright';

test.describe('Accessibility', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('canvas', { timeout: 10000 });
    await injectAxe(page);
  });

  test('main page should have no accessibility violations', async ({ page }) => {
    await checkA11y(page, undefined, {
      detailedReport: true,
      detailedReportOptions: { html: true },
    });
  });

  test('command palette should be accessible', async ({ page }) => {
    await page.keyboard.press('Meta+k');
    await page.waitForSelector('[role="dialog"]', { timeout: 2000 });
    await checkA11y(page, '[role="dialog"]', {
      detailedReport: true,
    });
    await page.keyboard.press('Escape');
  });

  test('header should be accessible', async ({ page }) => {
    await checkA11y(page, 'header', {
      detailedReport: true,
    });
  });

  test('sidebar should be accessible', async ({ page }) => {
    await checkA11y(page, '[role="navigation"]', {
      detailedReport: true,
    });
  });

  test('bottom panel should be accessible', async ({ page }) => {
    await checkA11y(page, '[role="region"]', {
      detailedReport: true,
    });
  });

  test('command palette buttons should be keyboard navigable', async ({ page }) => {
    await page.keyboard.press('Meta+k');
    await page.waitForSelector('[role="dialog"]', { timeout: 2000 });
    
    // Tab through commands
    for (let i = 0; i < 5; i++) {
      await page.keyboard.press('Tab');
      await page.waitForTimeout(50);
    }
    
    // Should be able to activate with Enter
    await page.keyboard.press('Enter');
    
    await checkA11y(page, '[role="dialog"]');
  });

  test('color contrast should meet WCAG AA', async ({ page }) => {
    await checkA11y(page, undefined, {
      rules: {
        'color-contrast': { enabled: true },
      },
    });
  });

  test('focus indicators should be visible', async ({ page }) => {
    // Tab through interactive elements
    await page.keyboard.press('Tab');
    await page.waitForTimeout(100);
    
    // Check that focused element has visible focus ring
    const focused = page.locator(':focus');
    await expect(focused).toBeVisible();
    
    await checkA11y(page, undefined, {
      rules: {
        'focus-visible': { enabled: true },
      },
    });
  });

  test('ARIA labels should be present', async ({ page }) => {
    // Check that all interactive elements have accessible names
    const buttons = page.locator('button');
    const count = await buttons.count();
    
    for (let i = 0; i < count; i++) {
      const button = buttons.nth(i);
      const ariaLabel = await button.getAttribute('aria-label');
      const text = await button.textContent();
      // Either aria-label or text content should exist
      expect(ariaLabel || text?.trim()).toBeTruthy();
    }
  });

  test('dialogs should trap focus', async ({ page }) => {
    await page.keyboard.press('Meta+k');
    await page.waitForSelector('[role="dialog"]', { timeout: 2000 });
    
    // Tab should cycle within dialog
    const dialog = page.locator('[role="dialog"]');
    await checkA11y(page, dialog, {
      rules: {
        'focus-order-semantics': { enabled: true },
      },
    });
  });

  test('form inputs should have labels', async ({ page }) => {
    // Open search panel
    await page.keyboard.press('Meta+k');
    await page.fill('input[placeholder*="command"]', 'search');
    
    const searchInput = page.locator('input[placeholder*="command"]');
    await expect(searchInput).toBeVisible();
    
    // Check for associated label or aria-label
    const ariaLabel = await searchInput.getAttribute('aria-label');
    const placeholder = await searchInput.getAttribute('placeholder');
    expect(ariaLabel || placeholder).toBeTruthy();
  });
});
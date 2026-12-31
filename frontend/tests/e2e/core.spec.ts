import { test, expect } from '@playwright/test';

test.describe('Core User Flows', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    // Wait for canvas to be ready
    await page.waitForSelector('canvas', { timeout: 10000 });
  });

  test('should load and display the 3D canvas', async ({ page }) => {
    const canvas = page.locator('canvas');
    await expect(canvas).toBeVisible();
    
    // Check canvas has proper dimensions
    const box = await canvas.boundingBox();
    expect(box?.width).toBeGreaterThan(0);
    expect(box?.height).toBeGreaterThan(0);
  });

  test('should open command palette with Cmd+K', async ({ page }) => {
    await page.keyboard.press('Meta+k');
    
    const palette = page.locator('[role="dialog"]:has-text("Type a command")');
    await expect(palette).toBeVisible({ timeout: 2000 });
    
    // Close with Escape
    await page.keyboard.press('Escape');
    await expect(palette).toBeHidden();
  });

  test('should switch visualization modes', async ({ page }) => {
    // Open command palette
    await page.keyboard.press('Meta+k');
    
    // Search for terrain view
    await page.fill('input[placeholder*="command"]', 'terrain');
    await page.waitForTimeout(200);
    
    // Click terrain view command
    await page.click('button:has-text("Terrain View")');
    
    // Verify mode changed (check URL or store if exposed)
    // For now just verify palette closed
    const palette = page.locator('[role="dialog"]:has-text("Type a command")');
    await expect(palette).toBeHidden();
  });

  test('should measure distance', async ({ page }) => {
    // Open command palette
    await page.keyboard.press('Meta+k');
    
    // Search for distance measurement
    await page.fill('input[placeholder*="command"]', 'distance');
    await page.waitForTimeout(200);
    
    // Click measure distance command
    await page.click('button:has-text("Measure Distance")');
    
    // Click on canvas to add points
    const canvas = page.locator('canvas');
    await canvas.click({ position: { x: 200, y: 200 } });
    await page.waitForTimeout(100);
    await canvas.click({ position: { x: 400, y: 300 } });
    
    // Check measurement result appears in bottom panel
    const measurementResult = page.locator('[data-measurement-result], text=km, text=m, text=mi');
    await expect(measurementResult.first()).toBeVisible({ timeout: 3000 });
  });

  test('should add point annotation', async ({ page }) => {
    // Open command palette
    await page.keyboard.press('Meta+k');
    
    // Search for point annotation
    await page.fill('input[placeholder*="command"]', 'point');
    await page.waitForTimeout(200);
    
    // Click add point command
    await page.click('button:has-text("Add Point")');
    
    // Click on canvas
    const canvas = page.locator('canvas');
    await canvas.click({ position: { x: 300, y: 300 } });
    
    // Check annotation appears
    const annotation = page.locator('text=Point Annotation');
    await expect(annotation.first()).toBeVisible({ timeout: 3000 });
  });

  test('should toggle fullscreen', async ({ page }) => {
    const fullscreenBtn = page.locator('button[aria-label="Enter fullscreen"]');
    await expect(fullscreenBtn).toBeVisible();
    
    await fullscreenBtn.click();
    
    // Check exit fullscreen button appears
    const exitBtn = page.locator('button[aria-label="Exit fullscreen"]');
    await expect(exitBtn).toBeVisible();
    
    await exitBtn.click();
    await expect(fullscreenBtn).toBeVisible();
  });

  test('should open theme customizer', async ({ page }) => {
    await page.keyboard.press('Meta+k');
    await page.fill('input[placeholder*="command"]', 'theme');
    await page.waitForTimeout(200);
    await page.click('button:has-text("Dark Theme")');
    
    // Verify theme changed
    const html = page.locator('html');
    await expect(html).toHaveClass(/dark/);
  });

  test('should measure area', async ({ page }) => {
    await page.keyboard.press('Meta+k');
    await page.fill('input[placeholder*="command"]', 'area');
    await page.waitForTimeout(200);
    await page.click('button:has-text("Measure Area")');
    
    const canvas = page.locator('canvas');
    // Add 4 points to make a polygon
    await canvas.click({ position: { x: 200, y: 200 } });
    await canvas.click({ position: { x: 400, y: 200 } });
    await canvas.click({ position: { x: 400, y: 400 } });
    await canvas.click({ position: { x: 200, y: 400 } });
    // Press Enter to finish
    await page.keyboard.press('Enter');
    
    const result = page.locator('text=km², text=m², text=mi², text=acres');
    await expect(result.first()).toBeVisible({ timeout: 3000 });
  });

  test('should create elevation profile', async ({ page }) => {
    await page.keyboard.press('Meta+k');
    await page.fill('input[placeholder*="command"]', 'profile');
    await page.waitForTimeout(200);
    await page.click('button:has-text("Elevation Profile")');
    
    const canvas = page.locator('canvas');
    await canvas.click({ position: { x: 200, y: 200 } });
    await page.waitForTimeout(100);
    await canvas.click({ position: { x: 500, y: 400 } });
    
    // Check profile panel opens
    const profilePanel = page.locator('text=Elevation Profile');
    await expect(profilePanel).toBeVisible({ timeout: 3000 });
  });

  test('should reset camera', async ({ page }) => {
    await page.keyboard.press('Meta+k');
    await page.fill('input[placeholder*="command"]', 'reset');
    await page.waitForTimeout(200);
    await page.click('button:has-text("Reset Camera")');
    
    // Camera should reset - verify by checking no error
    await expect(page.locator('canvas')).toBeVisible();
  });

  test('should toggle layers', async ({ page }) => {
    await page.keyboard.press('Meta+k');
    await page.fill('input[placeholder*="command"]', 'layer');
    await page.waitForTimeout(200);
    await page.click('button:has-text("Toggle Active Layer")');
    
    // Layer should toggle - verify no error
    await expect(page.locator('canvas')).toBeVisible();
  });

  test('should change quality settings', async ({ page }) => {
    await page.keyboard.press('Meta+k');
    await page.fill('input[placeholder*="command"]', 'quality');
    await page.waitForTimeout(200);
    await page.click('button:has-text("Low Quality")');
    
    // Should apply without error
    await expect(page.locator('canvas')).toBeVisible();
  });
});
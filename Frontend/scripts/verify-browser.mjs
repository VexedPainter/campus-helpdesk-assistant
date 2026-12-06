import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, '..');
const BASE = 'http://127.0.0.1:3200';

let passcode = '';
try {
  const envRaw = fs.readFileSync(path.join(appDir, '.env.local'), 'utf8');
  const line = envRaw.split(/\r?\n/).find((l) => l.startsWith('STAFF_PASSCODE='));
  if (line) passcode = line.slice('STAFF_PASSCODE='.length).trim();
} catch {
  // ignore
}

const results = [];
const check = (name, ok, detail = '') => {
  results.push({ name, ok, detail });
  console.log(`  ${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? `  (${detail})` : ''}`);
};

const browser = await chromium.launch();
try {
  // 1440px checks
  {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();

    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    const hero = await page.evaluate(() => {
      const h1 = document.querySelector('#hero-title');
      const fontsLoaded = document.fonts ? Array.from(document.fonts).some((f) => /manrope/i.test(f.family) && f.status === 'loaded') : false;
      return { text: h1?.textContent?.trim(), fontsLoaded };
    });
    check('1440px: hero first paint + Manrope font loaded', Boolean(hero.text) && hero.fontsLoaded, JSON.stringify(hero));

    // Anchor scroll with Lenis
    await page.click('button:has-text("See how it works")');
    await page.waitForTimeout(700);
    const scrollYAfter = await page.evaluate(() => window.scrollY);
    check('1440px: Lenis anchor scroll moves to #pipeline', scrollYAfter > 200, `scrollY=${Math.round(scrollYAfter)}`);

    // Marquee pause toggle
    const pauseBtn = page.locator('button[aria-pressed]').first();
    await pauseBtn.click();
    const pressed = await pauseBtn.getAttribute('aria-pressed');
    check('1440px: marquee pause button toggles aria-pressed', pressed === 'true', `aria-pressed=${pressed}`);

    // /ask: cursor never blocks typing + 1000-char question
    await page.goto(`${BASE}/ask`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(400);
    const longQ = 'A'.repeat(1000);
    await page.fill('#ask-name', 'Test Student');
    await page.fill('#ask-email', 'student@example.edu');
    await page.fill('#ask-question', longQ);
    const qLen = await page.inputValue('#ask-question');
    const counterText = await page.locator('text=1000 / 1000').count();
    check('1440px: cursor does not block typing & 1000-char question', qLen.length === 1000 && counterText > 0, `len=${qLen.length}`);

    // /kit drawer Escape key
    await page.goto(`${BASE}/kit`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(400);
    await page.click('button:has-text("Open drawer")');
    const drawerVisible = await page.locator('[role="dialog"]').isVisible();
    await page.keyboard.press('Escape');
    const drawerClosed = (await page.locator('[role="dialog"]').count()) === 0;
    check('1440px: drawer opens and closes on Escape', drawerVisible && drawerClosed);

    // /knowledge: slow network skeleton + backend offline state
    await page.route('**/api/documents', async (route) => {
      await new Promise((r) => setTimeout(r, 400));
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Backend unreachable', offline: true }) });
    });
    await page.goto(`${BASE}/knowledge`, { waitUntil: 'domcontentloaded' });
    const skeletonSeen = (await page.locator('[aria-busy="true"]').count()) > 0;
    await page.waitForSelector('text=Backend offline', { timeout: 5000 });
    const offlineSeen = await page.locator('text=Backend offline').isVisible();
    check('1440px: slow network skeleton & backend offline state', skeletonSeen && offlineSeen, `skeleton=${skeletonSeen} offline=${offlineSeen}`);
    await page.unroute('**/api/documents');

    // /staff/tickets: 100 tickets in list
    if (passcode) {
      await page.goto(`${BASE}/staff/login`, { waitUntil: 'domcontentloaded' });
      await page.fill('#staff-passcode', passcode);
      await page.click('button[type="submit"]');
      await page.waitForURL('**/staff', { timeout: 8000 });

      const hundred = Array.from({ length: 100 }, (_, i) => ({
        ticket_id: `TKT-2026-${String(i + 1).padStart(4, '0')}`,
        student_name: `Student ${i + 1}`,
        question: `Sample policy question number ${i + 1}`,
        status: i % 2 === 0 ? 'AWAITING_APPROVAL' : 'EMAIL_VERIFIED',
        escalation_reasons: ['LOW_CONFIDENCE'],
        updated_at: new Date(Date.now() - i * 60000).toISOString(),
        created_at: new Date(Date.now() - (i + 5) * 60000).toISOString(),
      }));
      await page.route('**/api/staff/tickets*', (route) =>
        route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(hundred) })
      );
      await page.goto(`${BASE}/staff/tickets`, { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('tbody tr', { timeout: 5000 });
      const rowCount = await page.locator('tbody tr').count();
      const overflow1440 = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
      check('1440px: 100 tickets render cleanly without horizontal overflow', rowCount === 100 && !overflow1440, `rows=${rowCount} overflow=${overflow1440}`);
    }

    await ctx.close();
  }

  // 390px mobile + reduced motion checks
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
    const page = await ctx.newPage();

    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);
    const m = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > window.innerWidth,
      heroState: document.querySelector('#hero-title')?.dataset.fxState,
    }));
    check('390px + reduced motion: no horizontal overflow & static hero', !m.overflow && m.heroState === 'reduced', JSON.stringify(m));

    // Mobile nav drawer + Escape
    await page.click('button.mobile-menu-btn');
    const mobileDrawer = await page.locator('#mobile-nav-drawer').isVisible();
    await page.keyboard.press('Escape');
    const mobileClosed = (await page.locator('#mobile-nav-drawer').count()) === 0;
    check('390px: mobile nav drawer opens and closes on Escape', mobileDrawer && mobileClosed);

    await ctx.close();
  }
} finally {
  await browser.close();
}

const failed = results.filter((r) => !r.ok).length;
console.log(`\nverify-browser: ${results.length - failed}/${results.length} passed`);
process.exit(failed > 0 ? 1 : 0);

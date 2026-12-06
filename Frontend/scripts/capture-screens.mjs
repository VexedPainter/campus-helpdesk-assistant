import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, '..');
const outDir = path.join(appDir, 'docs', 'screens');
fs.mkdirSync(outDir, { recursive: true });

// Read STAFF_PASSCODE silently from .env.local without logging it
let passcode = '';
try {
  const envRaw = fs.readFileSync(path.join(appDir, '.env.local'), 'utf8');
  const line = envRaw.split(/\r?\n/).find((l) => l.startsWith('STAFF_PASSCODE='));
  if (line) passcode = line.slice('STAFF_PASSCODE='.length).trim();
} catch {
  // ignore
}

const BASE = 'http://127.0.0.1:3200';
const PUBLIC_ROUTES = [
  { name: 'home', path: '/' },
  { name: 'ask', path: '/ask' },
  { name: 'track', path: '/track' },
  { name: 'knowledge', path: '/knowledge' },
  { name: 'staff-login', path: '/staff/login' },
  { name: 'kit', path: '/kit' },
];
const STAFF_ROUTES = [
  { name: 'staff-queue', path: '/staff' },
  { name: 'staff-tickets', path: '/staff/tickets' },
  { name: 'staff-insights', path: '/staff/insights' },
];

const browser = await chromium.launch();
try {
  for (const vp of [
    { label: '1440', width: 1440, height: 900 },
    { label: '390', width: 390, height: 844 },
  ]) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height } });
    const page = await ctx.newPage();

    for (const r of PUBLIC_ROUTES) {
      await page.goto(`${BASE}${r.path}`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(800);
      await page.screenshot({ path: path.join(outDir, `${r.name}-${vp.label}.png`), fullPage: false });
    }

    if (passcode) {
      await page.goto(`${BASE}/staff/login`, { waitUntil: 'domcontentloaded' });
      await page.waitForTimeout(400);
      await page.fill('#staff-passcode', passcode);
      await page.click('button[type="submit"]');
      await page.waitForURL('**/staff', { timeout: 8000 }).catch(() => {});
      for (const r of STAFF_ROUTES) {
        await page.goto(`${BASE}${r.path}`, { waitUntil: 'domcontentloaded' });
        await page.waitForTimeout(800);
        await page.screenshot({ path: path.join(outDir, `${r.name}-${vp.label}.png`), fullPage: false });
      }
    }
    await ctx.close();
  }
  console.log(`Saved screenshots to ${outDir}`);
} finally {
  await browser.close();
}

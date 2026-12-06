import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildTokens, tokensToCss, describeSpec, fontPreloadTags } from 'jks-engine/design';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const appDir = path.resolve(__dirname, '..');
const specPath = path.join(appDir, 'DESIGN-SPEC.json');
const outDir = path.join(appDir, '.design');
const fontsDir = path.join(appDir, 'public', 'fonts');
const engineFontsDir = path.join(appDir, 'node_modules', 'jks-engine', 'fonts');

const FONT_FILES = {
  manrope: 'manrope/manrope-latin.woff2',
  'jetbrains-mono': 'jetbrains-mono/jetbrains-mono-latin.woff2',
  inter: 'inter/inter-latin.woff2',
  archivo: 'archivo/archivo-latin.woff2',
  fraunces: 'fraunces/fraunces-latin.woff2',
  cormorant: 'cormorant/cormorant-latin.woff2',
  'dm-sans': 'dm-sans/dm-sans-latin.woff2',
};

const spec = JSON.parse(fs.readFileSync(specPath, 'utf8'));
fs.mkdirSync(outDir, { recursive: true });

const tokens = buildTokens(spec);
fs.writeFileSync(path.join(outDir, 'design-tokens.json'), JSON.stringify(tokens, null, 2) + '\n');
fs.writeFileSync(path.join(outDir, 'design.css'), tokensToCss(tokens, { fontBaseUrl: '/fonts/' }));
fs.writeFileSync(path.join(outDir, 'fonts-preload.html'), fontPreloadTags(tokens, { baseUrl: '/fonts/' }) + '\n');
fs.writeFileSync(path.join(outDir, 'DESIGN.md'), describeSpec(spec));

for (const id of tokens.font.files) {
  const rel = FONT_FILES[id];
  if (!rel) throw new Error(`Unknown font id "${id}"`);
  const src = path.join(engineFontsDir, rel);
  const dest = path.join(fontsDir, rel);
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.copyFileSync(src, dest);
  const licenseSrc = path.join(engineFontsDir, id, 'LICENSE.txt');
  if (fs.existsSync(licenseSrc)) {
    fs.copyFileSync(licenseSrc, path.join(path.dirname(dest), 'LICENSE.txt'));
  }
}

console.log(`Built ${tokens.concept} r${tokens.revision}; fonts: ${tokens.font.files.join(', ') || 'none'}`);

import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DIST = join(ROOT, 'dist');
const PUBLIC_ENTRIES = ['index.html', 'css', 'js', 'images'];
const RESERVED_SEGMENTS = new Set([
  'api',
  'lib',
  'generated',
  'scripts',
  'tests',
  'admin-src',
  'supabase',
  'node_modules',
  'docs',
  'dist',
  'css',
  'js',
  'images',
  'index.html',
]);

export function normalizeAdminPath(rawPath) {
  if (typeof rawPath !== 'string' || !rawPath.trim()) {
    throw new TypeError('ADMIN_PANEL_PATH is required');
  }

  const trimmed = rawPath.trim().replace(/^\/+|\/+$/g, '');
  if (!trimmed) {
    throw new TypeError('ADMIN_PANEL_PATH cannot be empty');
  }
  if (trimmed.includes('\\') || trimmed.includes('..')) {
    throw new TypeError('ADMIN_PANEL_PATH contains invalid path segments');
  }
  if (!/^[a-zA-Z0-9/_-]+$/.test(trimmed)) {
    throw new TypeError('ADMIN_PANEL_PATH has unsupported characters');
  }

  const segments = trimmed.split('/').filter(Boolean);
  if (segments.some((segment) => RESERVED_SEGMENTS.has(segment.toLowerCase()))) {
    throw new TypeError('ADMIN_PANEL_PATH collides with a reserved public path');
  }

  return segments.join('/');
}

function copyPublicAssets() {
  for (const entry of PUBLIC_ENTRIES) {
    const source = join(ROOT, entry);
    if (!existsSync(source)) continue;
    cpSync(source, join(DIST, entry), { recursive: true });
  }
}

function writeAdminPanel(adminPath) {
  const adminSourceDir = join(ROOT, 'admin-src');
  const targetDir = join(DIST, ...adminPath.split('/'));
  mkdirSync(targetDir, { recursive: true });

  if (!existsSync(adminSourceDir)) {
    writeFileSync(
      join(targetDir, 'index.html'),
      '<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>Admin</title></head><body><p>Admin panel kaynaklari henuz eklenmedi.</p></body></html>\n',
    );
    return;
  }

  for (const name of readdirSync(adminSourceDir)) {
    cpSync(join(adminSourceDir, name), join(targetDir, name), {
      recursive: true,
    });
  }
}

function assertInsideDist(targetPath) {
  const resolved = resolve(targetPath);
  const root = resolve(DIST) + sep;
  if (!(resolved + sep).startsWith(root) && resolved !== resolve(DIST)) {
    throw new Error('Refusing to write outside dist/');
  }
}

export function buildSite({
  env = process.env,
  exists = existsSync,
} = {}) {
  const adminPath = normalizeAdminPath(env.ADMIN_PANEL_PATH);
  if (!exists(join(ROOT, 'generated', 'icloud-egress-ranges.json.gz'))) {
    throw new Error(
      'Missing generated/icloud-egress-ranges.json.gz. Run npm run generate:icloud-ranges first.',
    );
  }

  rmSync(DIST, { recursive: true, force: true });
  mkdirSync(DIST, { recursive: true });
  copyPublicAssets();
  assertInsideDist(join(DIST, adminPath));
  writeAdminPanel(adminPath);

  return {
    adminPath,
    dist: DIST,
  };
}

const isDirectRun =
  process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1]);

if (isDirectRun) {
  try {
    const result = buildSite();
    console.log(`Build complete. Admin path: /${result.adminPath}`);
  } catch (error) {
    console.error(error instanceof Error ? error.message : 'Build failed');
    process.exitCode = 1;
  }
}

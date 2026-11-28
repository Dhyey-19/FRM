const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const serverPkgRoot = 'C:\\Users\\Paras-TV\\Desktop\\FRM-Server-Package';

if (!fs.existsSync(serverPkgRoot)) {
  console.error('FRM-Server-Package directory not found at:', serverPkgRoot);
  process.exit(1);
}

console.log('[Deploy] Starting sync to FRM-Server-Package...');

// 1. Backup old server.js
const serverJsDest = path.join(serverPkgRoot, 'backend', 'server.js');
const serverJsBackup = path.join(serverPkgRoot, 'backend', 'server.js.bak');
if (fs.existsSync(serverJsDest)) {
  fs.copyFileSync(serverJsDest, serverJsBackup);
  console.log('[Deploy] Backed up old server.js to server.js.bak');
}

// 2. Copy compiled backend server.js
const serverJsSrc = path.join(repoRoot, 'dist', 'backend', 'server.js');
if (!fs.existsSync(serverJsSrc)) {
  console.error('[Deploy] Compiled backend not found at:', serverJsSrc);
  process.exit(1);
}
fs.copyFileSync(serverJsSrc, serverJsDest);
console.log('[Deploy] Copied new compiled server.js to FRM-Server-Package/backend/server.js');

// 3. Sync public/ frontend assets
const publicSrc = path.join(repoRoot, 'public');
const publicDest = path.join(serverPkgRoot, 'public');
if (fs.existsSync(publicSrc)) {
  // Clear old assets
  const assetsDest = path.join(publicDest, 'assets');
  if (fs.existsSync(assetsDest)) {
    fs.rmSync(assetsDest, { recursive: true, force: true });
  }
  // Copy all from repo public
  fs.cpSync(publicSrc, publicDest, { recursive: true });
  console.log('[Deploy] Synced public/ frontend assets to FRM-Server-Package/public');
} else {
  console.warn('[Deploy] Warning: repo public/ directory not found');
}

// 4. Update version.json
const versionSrc = path.join(repoRoot, 'version.json');
const versionDest = path.join(serverPkgRoot, 'version.json');
if (fs.existsSync(versionSrc)) {
  fs.copyFileSync(versionSrc, versionDest);
  console.log('[Deploy] Synced version.json');
}

// 5. Update package.json version in FRM-Server-Package
const pkgDest = path.join(serverPkgRoot, 'package.json');
if (fs.existsSync(pkgDest)) {
  const pkg = JSON.parse(fs.readFileSync(pkgDest, 'utf8'));
  const repoPkg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'package.json'), 'utf8'));
  pkg.version = repoPkg.version || '20261122.0.0';
  fs.writeFileSync(pkgDest, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
  console.log('[Deploy] Updated package.json version to', pkg.version);
}

console.log('[Deploy] All updates successfully deployed to FRM-Server-Package!');

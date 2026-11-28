const fs = require('fs');
const path = require('path');
const { builtinModules } = require('module');

const RUNTIME_DEPENDENCIES = [
  'cors',
  'dotenv',
  'exceljs',
  'express',
  'mssql',
  'multer',
  'nodemailer',
  'pdf-parse',
  'selfsigned'
];

const EXTERNAL_SET = new Set([
  ...builtinModules,
  ...builtinModules.map((m) => `node:${m}`),
  ...RUNTIME_DEPENDENCIES,
  'sql.js'
]);

function isExternalModule(id) {
  if (!id || id.startsWith('.') || path.isAbsolute(id)) return false;
  const parts = id.split('/');
  const pkgName = id.startsWith('@') ? `${parts[0]}/${parts[1]}` : parts[0];
  return EXTERNAL_SET.has(id) || EXTERNAL_SET.has(pkgName);
}

async function bundle() {
  const rootDir = path.resolve(__dirname, '..');
  const entryFile = path.join(rootDir, 'backend', 'server.js');
  const outFile = path.join(rootDir, 'dist', 'backend', 'server.js');

  fs.mkdirSync(path.dirname(outFile), { recursive: true });

  console.log('[Bundle] Bundling backend with rolldown...');
  const { rolldown } = await import('rolldown');
  const bundle = await rolldown({
    input: entryFile,
    platform: 'node',
    external: isExternalModule
  });

  try {
    await bundle.write({
      file: outFile,
      format: 'cjs',
      minify: true
    });
    console.log('[Bundle] Backend bundled successfully to:', outFile);
  } finally {
    await bundle.close();
  }
}

bundle().catch(err => {
  console.error('[Bundle Error]:', err);
  process.exit(1);
});

const path = require('path');
const fs = require('fs');
const os = require('os');
const { exec } = require('child_process');
const { sql, connectDB, config, resolveDatabasePath, resolveBackupDir, reloadDatabase } = require('../config/db');
const { runMssqlMigrations, runSQLiteMigrations } = require('../database/migrator');
const { resolveAppRoots } = require('../utils/appPaths');

const { backendRoot: BACKEND_ROOT, projectRoot: PROJECT_ROOT } = resolveAppRoots(__dirname);
const VERSION_FILE_NAME = 'version.json';

function getBackupDir() {
  if (typeof resolveBackupDir === 'function') {
    return resolveBackupDir();
  }
  const defaultDir = path.join(BACKEND_ROOT, 'database', 'backups');
  if (!fs.existsSync(defaultDir)) {
    fs.mkdirSync(defaultDir, { recursive: true });
  }
  return defaultDir;
}

const BACKUP_DIR = getBackupDir();

function ensureBackupDir() {
  return getBackupDir();
}

function formatBytes(bytes) {
  if (bytes === 0) return '0 Bytes';
  const k = 1024;
  const sizes = ['Bytes', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

function execAsync(cmd, cwd) {
  return new Promise((resolve) => {
    exec(cmd, { cwd: cwd || PROJECT_ROOT }, (err, stdout, stderr) => {
      if (err) {
        return resolve({ success: false, error: err.message, stderr, stdout });
      }
      resolve({ success: true, stdout, stderr });
    });
  });
}

function readJsonSafe(filePath) {
  try {
    if (fs.existsSync(filePath)) {
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    }
  } catch (err) {
    console.warn(`Could not parse JSON at ${filePath}:`, err.message);
  }
  return null;
}

function getVersionInfo() {
  const pkgJson = readJsonSafe(path.join(PROJECT_ROOT, 'package.json')) || {};
  const versionJson = readJsonSafe(path.join(PROJECT_ROOT, VERSION_FILE_NAME)) || {};

  const rawVersion = versionJson.version || pkgJson.version || '20261115';
  const match = String(rawVersion).match(/^(\d{8})/);
  const appVersion = match ? match[1] : rawVersion;
  const buildDate = versionJson.buildDate || (versionJson.builtAt ? versionJson.builtAt.slice(0, 10) : 'Production Build');

  return {
    appVersion,
    rawVersion,
    buildDate,
    builtAt: versionJson.builtAt || null,
    isBundledServer: !fs.existsSync(path.join(BACKEND_ROOT, 'controllers'))
  };
}

function copyServerPackageContents(stagedDir) {
  // 1. Replace compiled frontend public/ cleanly so old hashed assets don't accumulate
  const stagedPublic = path.join(stagedDir, 'public');
  const targetPublic = path.join(PROJECT_ROOT, 'public');
  if (fs.existsSync(stagedPublic)) {
    if (fs.existsSync(targetPublic)) {
      fs.rmSync(targetPublic, { recursive: true, force: true });
    }
    fs.cpSync(stagedPublic, targetPublic, { recursive: true });
  }

  // 2. Copy compiled backend/ safely while preserving certs/, database/backups/, and node_modules/
  const stagedBackend = path.join(stagedDir, 'backend');
  if (fs.existsSync(stagedBackend)) {
    const serverEntry = path.join(stagedBackend, 'server.js');
    if (fs.existsSync(serverEntry)) {
      fs.copyFileSync(serverEntry, path.join(BACKEND_ROOT, 'server.js'));
    }

    // If package uses single compiled backend bundle (no plain controllers/), clean legacy source folders
    const hasPlainControllers = fs.existsSync(path.join(stagedBackend, 'controllers'));
    if (!hasPlainControllers && !fs.existsSync(path.join(PROJECT_ROOT, '.git'))) {
      for (const legacyDir of ['config', 'controllers', 'routes', 'middlewares', 'services', 'utils']) {
        const legacyPath = path.join(BACKEND_ROOT, legacyDir);
        if (fs.existsSync(legacyPath)) {
          fs.rmSync(legacyPath, { recursive: true, force: true });
        }
      }
      const legacyMigrator = path.join(BACKEND_ROOT, 'database', 'migrator.js');
      if (fs.existsSync(legacyMigrator)) fs.unlinkSync(legacyMigrator);
    } else {
      for (const dir of ['config', 'controllers', 'routes', 'middlewares', 'services', 'utils']) {
        const srcDir = path.join(stagedBackend, dir);
        if (fs.existsSync(srcDir)) {
          fs.cpSync(srcDir, path.join(BACKEND_ROOT, dir), { recursive: true });
        }
      }
    }

    const stagedDb = path.join(stagedBackend, 'database');
    const targetDb = path.join(BACKEND_ROOT, 'database');
    if (fs.existsSync(stagedDb)) {
      fs.mkdirSync(targetDb, { recursive: true });
      for (const dbFile of ['backup.js', 'migrator.js', 'db.js', 'mssql_init_FRM_DB.sql']) {
        const srcFile = path.join(stagedDb, dbFile);
        if (fs.existsSync(srcFile)) {
          fs.copyFileSync(srcFile, path.join(targetDb, dbFile));
        }
      }
      const stagedMigrations = path.join(stagedDb, 'migrations');
      if (fs.existsSync(stagedMigrations)) {
        fs.cpSync(stagedMigrations, path.join(targetDb, 'migrations'), { recursive: true });
      }
    }
  }

  // 3. Copy scripts/ and root launchers (never touching .env!)
  const stagedScripts = path.join(stagedDir, 'scripts');
  if (fs.existsSync(stagedScripts)) {
    fs.cpSync(stagedScripts, path.join(PROJECT_ROOT, 'scripts'), { recursive: true });
  }

  const rootCopyFiles = [
    'Setup-Server.bat',
    'Start-FRM.bat',
    'RUN_SERVER.bat',
    'Create-Desktop-Icon.bat',
    'Enable-AutoStart-On-Boot.bat',
    'backup-database.bat',
    'SERVER_SETUP.md',
    '.env.example',
    'package.json',
    VERSION_FILE_NAME
  ];
  for (const file of rootCopyFiles) {
    const srcFile = path.join(stagedDir, file);
    if (fs.existsSync(srcFile)) {
      fs.copyFileSync(srcFile, path.join(PROJECT_ROOT, file));
    }
  }
}

// GET /api/system/status
exports.getSystemStatus = async (req, res) => {
  try {
    ensureBackupDir();
    const isMSSQL = config.type === 'mssql';

    let migrationsCount = 0;
    let latestMigration = 'None';

    try {
      const pool = await connectDB();
      const migRes = await pool.request().query('SELECT name, executed_at FROM _Migrations ORDER BY id DESC');
      if (migRes.recordset && migRes.recordset.length > 0) {
        migrationsCount = migRes.recordset.length;
        latestMigration = migRes.recordset[0].name;
      }
    } catch (e) {
      console.warn('Could not query _Migrations:', e.message);
    }

    const versionInfo = getVersionInfo();

    const backupFiles = fs.readdirSync(BACKUP_DIR).filter((f) => f.endsWith('.bak') || f.endsWith('.db'));
    let latestBackupTime = null;
    if (backupFiles.length > 0) {
      const stats = backupFiles.map((f) => fs.statSync(path.join(BACKUP_DIR, f)));
      stats.sort((a, b) => b.mtime - a.mtime);
      latestBackupTime = stats[0].mtime;
    }

    res.status(200).json({
      dbType: isMSSQL ? 'Microsoft SQL Server 2022' : 'SQLite Local',
      dbName: config.database || 'FRM_DB',
      dbServer: config.server || 'localhost:1433',
      ...versionInfo,
      migrationsCount,
      latestMigration,
      backupCount: backupFiles.length,
      latestBackupTime
    });
  } catch (error) {
    console.error('Error fetching system status:', error);
    res.status(500).json({ message: 'Error fetching system status' });
  }
};

// GET /api/system/backups
exports.getBackups = async (req, res) => {
  try {
    const backupDir = getBackupDir();
    const files = fs.readdirSync(backupDir)
      .filter((f) => f.endsWith('.bak') || f.endsWith('.db'))
      .map((filename) => {
        const filePath = path.join(backupDir, filename);
        const stat = fs.statSync(filePath);
        return {
          filename,
          size: formatBytes(stat.size),
          sizeBytes: stat.size,
          createdAt: stat.mtime
        };
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.status(200).json(files);
  } catch (error) {
    console.error('Error fetching backups:', error);
    res.status(500).json({ message: 'Error fetching backups' });
  }
};

// POST /api/system/backup
exports.createBackup = async (req, res) => {
  try {
    const backupDir = getBackupDir();
    const isMSSQL = config.type === 'mssql';
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '-');

    if (isMSSQL) {
      const fileName = `FRM_DB_backup_${dateStr}_${timeStr}.bak`;
      const backupPath = path.join(backupDir, fileName);

      const pool = await connectDB();
      await pool.request().query(`
        BACKUP DATABASE [FRM_DB] 
        TO DISK = '${backupPath.replace(/'/g, "''")}' 
        WITH FORMAT, MEDIANAME = 'FRM_Backup', NAME = 'Full Backup of FRM_DB';
      `);

      const stat = fs.statSync(backupPath);
      res.status(201).json({
        message: 'Database backup created successfully',
        filename: fileName,
        size: formatBytes(stat.size),
        createdAt: stat.mtime
      });
    } else {
      const sqlitePath = typeof resolveDatabasePath === 'function' ? resolveDatabasePath() : path.join(BACKEND_ROOT, 'database', 'FRM-BBP.db');
      const fileName = `frm_bbp_backup_${dateStr}_${timeStr}.db`;
      const backupPath = path.join(backupDir, fileName);

      if (fs.existsSync(sqlitePath)) {
        fs.copyFileSync(sqlitePath, backupPath);
        const stat = fs.statSync(backupPath);
        res.status(201).json({
          message: 'SQLite database backup created successfully',
          filename: fileName,
          size: formatBytes(stat.size),
          createdAt: stat.mtime
        });
      } else {
        res.status(404).json({ message: 'SQLite database file not found' });
      }
    }
  } catch (error) {
    console.error('Error creating database backup:', error);
    res.status(500).json({ message: 'Error creating database backup: ' + error.message });
  }
};

// GET /api/system/backups/download/:filename
exports.downloadBackup = async (req, res) => {
  try {
    const filename = path.basename(req.params.filename);
    const backupDir = getBackupDir();
    const filePath = path.join(backupDir, filename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'Backup file not found' });
    }

    res.download(filePath, filename);
  } catch (error) {
    console.error('Error downloading backup:', error);
    res.status(500).json({ message: 'Error downloading backup' });
  }
};

// DELETE /api/system/backups/:filename
exports.deleteBackup = async (req, res) => {
  try {
    const filename = path.basename(req.params.filename);
    const backupDir = getBackupDir();
    const filePath = path.join(backupDir, filename);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ message: 'Backup file not found' });
    }

    fs.unlinkSync(filePath);
    res.status(200).json({ message: 'Backup deleted successfully' });
  } catch (error) {
    console.error('Error deleting backup:', error);
    res.status(500).json({ message: 'Error deleting backup' });
  }
};

<<<<<<< HEAD
// POST /api/system/restore and POST /api/system/restore-upload
exports.restoreBackup = async (req, res) => {
  try {
    ensureBackupDir();
    const filename = req.file ? req.file.filename : (req.body?.filename ? path.basename(req.body.filename) : null);
    if (!filename) {
      return res.status(400).json({ message: 'No backup file specified to restore.' });
    }

    const backupPath = path.join(BACKUP_DIR, filename);
    if (!fs.existsSync(backupPath)) {
      return res.status(404).json({ message: `Backup file "${filename}" not found on server.` });
    }

    const isMSSQL = config.type === 'mssql';

    if (isMSSQL) {
      const dbName = config.database || 'FRM_DB';
      const mssqlModule = require('mssql');
      const mssqlMasterConfig = {
        user: process.env.DB_USER || 'sa',
        password: process.env.DB_PASSWORD || '',
        server: process.env.DB_SERVER || 'localhost',
        database: 'master',
        port: parseInt(process.env.DB_PORT || '1433', 10),
        options: {
          encrypt: process.env.DB_ENCRYPT === 'true',
          trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false',
          enableArithAbort: true
        }
      };

      console.log(`[Database Restore] Connecting to master database to restore [${dbName}] from ${backupPath}...`);
      const masterPool = await mssqlModule.connect(mssqlMasterConfig);
      try {
        await masterPool.request().query(`
          ALTER DATABASE [${dbName}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE;
          RESTORE DATABASE [${dbName}] FROM DISK = '${backupPath.replace(/'/g, "''")}' WITH REPLACE;
          ALTER DATABASE [${dbName}] SET MULTI_USER;
        `);
        console.log(`[Database Restore] Successfully restored [${dbName}] from ${backupPath}!`);
      } finally {
        try { await masterPool.close(); } catch (_) {}
      }

      // Reconnect/reset pool
      const { resetPool } = require('../config/db');
      if (typeof resetPool === 'function') {
        await resetPool();
      }

      return res.status(200).json({
        success: true,
        message: `Database [${dbName}] restored successfully from ${filename}`,
        filename
      });
    } else {
      // SQLite restore
      const primarySqlite = path.join(BACKEND_ROOT, 'database', 'FRM-BBP.db');
      const legacySqlite = path.join(BACKEND_ROOT, 'database', 'factoryflow.db');
      const targetSqlite = fs.existsSync(primarySqlite) ? primarySqlite : (fs.existsSync(legacySqlite) ? legacySqlite : primarySqlite);

      // Verify header if it's a SQLite database
      const buffer = Buffer.alloc(16);
      const fd = fs.openSync(backupPath, 'r');
      fs.readSync(fd, buffer, 0, 16, 0);
      fs.closeSync(fd);
      const header = buffer.toString('utf8');

      if (!header.startsWith('SQLite format 3')) {
        return res.status(400).json({
          message: `The file "${filename}" is a Microsoft SQL Server .bak file. The application is currently running in local SQLite mode (DB_TYPE=sqlite). Please switch to MSSQL mode to restore this .bak file into SQL Server.`
        });
      }

      const { resetPool } = require('../config/db');
      if (typeof resetPool === 'function') {
        await resetPool();
      }

      fs.copyFileSync(backupPath, targetSqlite);

      // Reconnect
      await connectDB();

      return res.status(200).json({
        success: true,
        message: `Database restored successfully from ${filename}`,
        filename
      });
    }
  } catch (error) {
    console.error('Error restoring backup:', error);
    res.status(500).json({ message: 'Database restore failed: ' + error.message });
=======
// POST /api/system/backups/restore/:filename
exports.restoreBackup = async (req, res) => {
  try {
    const filename = path.basename(req.params.filename);
    const backupDir = getBackupDir();
    const backupFilePath = path.join(backupDir, filename);

    if (!fs.existsSync(backupFilePath)) {
      return res.status(404).json({ message: 'Backup file not found: ' + filename });
    }

    const isMSSQL = config.type === 'mssql';
    if (isMSSQL) {
      return res.status(400).json({ message: 'Direct in-app restore is only supported for SQLite mode. For MS SQL Server, use SQL Server Management Studio (SSMS).' });
    }

    const currentDbPath = typeof resolveDatabasePath === 'function' ? resolveDatabasePath() : path.join(BACKEND_ROOT, 'database', 'FRM-BBP.db');

    // 1. Create a safety snapshot of current active DB first
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '-');
    const safetySnapshot = path.join(backupDir, `frm_bbp_pre_restore_${dateStr}_${timeStr}.db`);
    if (fs.existsSync(currentDbPath)) {
      try {
        fs.copyFileSync(currentDbPath, safetySnapshot);
      } catch (e) {
        console.warn('Could not create pre-restore snapshot:', e.message);
      }
    }

    // 2. Overwrite the active DB with the backup
    fs.copyFileSync(backupFilePath, currentDbPath);

    // 3. Reload in-memory SQLite database
    if (typeof reloadDatabase === 'function') {
      const db = await reloadDatabase();
      const { autoHealSQLiteSchema } = require('../database/migrator');
      if (typeof autoHealSQLiteSchema === 'function' && db) {
        autoHealSQLiteSchema(db);
      }
    }

    res.status(200).json({
      success: true,
      message: `Database restored successfully from "${filename}". A safety snapshot was saved.`,
      restoredFrom: filename
    });
  } catch (error) {
    console.error('Error restoring database backup:', error);
    res.status(500).json({ message: 'Error restoring database: ' + error.message });
  }
};

// POST /api/system/backups/upload-restore
exports.uploadAndRestoreBackup = async (req, res) => {
  const uploadedFile = req.file;
  if (!uploadedFile || !uploadedFile.path) {
    return res.status(400).json({ message: 'Please select a valid .db file to upload and restore.' });
  }

  try {
    const isMSSQL = config.type === 'mssql';
    if (isMSSQL) {
      return res.status(400).json({ message: 'Upload & restore is only supported for SQLite mode.' });
    }

    const currentDbPath = typeof resolveDatabasePath === 'function' ? resolveDatabasePath() : path.join(BACKEND_ROOT, 'database', 'FRM-BBP.db');
    const backupDir = getBackupDir();

    // 1. Create safety snapshot of current DB
    const now = new Date();
    const dateStr = now.toISOString().slice(0, 10);
    const timeStr = now.toTimeString().slice(0, 8).replace(/:/g, '-');
    const safetySnapshot = path.join(backupDir, `frm_bbp_pre_upload_${dateStr}_${timeStr}.db`);
    if (fs.existsSync(currentDbPath)) {
      try {
        fs.copyFileSync(currentDbPath, safetySnapshot);
      } catch (e) {
        console.warn('Could not create pre-upload snapshot:', e.message);
      }
    }

    // Archive uploaded file in backup directory
    const archivedUpload = path.join(backupDir, `frm_bbp_uploaded_${dateStr}_${timeStr}.db`);
    try {
      fs.copyFileSync(uploadedFile.path, archivedUpload);
    } catch (e) {}

    // 2. Overwrite current active DB with uploaded DB
    fs.copyFileSync(uploadedFile.path, currentDbPath);

    // 3. Reload in-memory SQLite database
    if (typeof reloadDatabase === 'function') {
      const db = await reloadDatabase();
      const { autoHealSQLiteSchema } = require('../database/migrator');
      if (typeof autoHealSQLiteSchema === 'function' && db) {
        autoHealSQLiteSchema(db);
      }
    }

    res.status(200).json({
      success: true,
      message: `Database uploaded and restored successfully! A safety snapshot was saved to ${path.basename(safetySnapshot)}.`,
      uploadedFile: uploadedFile.originalname
    });
  } catch (error) {
    console.error('Error uploading and restoring backup:', error);
    res.status(500).json({ message: 'Error restoring uploaded database: ' + error.message });
  } finally {
    try {
      if (uploadedFile && uploadedFile.path && fs.existsSync(uploadedFile.path)) {
        fs.unlinkSync(uploadedFile.path);
      }
    } catch (e) {}
>>>>>>> fed756bb9bf6c6c7498de491cd03c9d67689d70b
  }
};

// POST /api/system/upload-update
exports.uploadAndApplyUpdate = async (req, res) => {
  const uploadedFile = req.file;
  const logs = [];

  if (!uploadedFile || !uploadedFile.path) {
    return res.status(400).json({ message: 'Please upload a valid FRM Server Package (.zip) file.' });
  }

  const stageDir = path.join(os.tmpdir(), `frm-update-stage-${Date.now()}`);

  try {
    logs.push(`[1/4] Received update package: ${uploadedFile.originalname} (${formatBytes(uploadedFile.size)})`);

    logs.push('[2/4] Extracting and verifying package files...');
    fs.mkdirSync(stageDir, { recursive: true });
    if (process.platform === 'win32') {
      const escapedZip = uploadedFile.path.replace(/'/g, "''");
      const escapedStage = stageDir.replace(/'/g, "''");
      const unzipRes = await execAsync(
        `powershell -NoProfile -Command "Expand-Archive -Path '${escapedZip}' -DestinationPath '${escapedStage}' -Force"`,
        PROJECT_ROOT
      );
      if (!unzipRes.success) {
        throw new Error('Failed to extract ZIP package: ' + (unzipRes.stderr || unzipRes.error));
      }
    } else {
      const unzipRes = await execAsync(`unzip -oq "${uploadedFile.path}" -d "${stageDir}"`, PROJECT_ROOT);
      if (!unzipRes.success) {
        throw new Error('Failed to extract ZIP package: ' + (unzipRes.stderr || unzipRes.error));
      }
    }

    if (!fs.existsSync(path.join(stageDir, 'public', 'index.html')) || !fs.existsSync(path.join(stageDir, 'backend', 'server.js'))) {
      throw new Error('Invalid update archive: expected public/index.html and backend/server.js inside ZIP.');
    }

    const currentPkg = readJsonSafe(path.join(PROJECT_ROOT, 'package.json')) || {};
    const nextPkg = readJsonSafe(path.join(stageDir, 'package.json')) || {};
    const depsChanged = JSON.stringify(currentPkg.dependencies || {}) !== JSON.stringify(nextPkg.dependencies || {});

    logs.push('[3/4] Installing compiled frontend & backend files (keeping .env, certs & backups safe)...');
    copyServerPackageContents(stageDir);

    if (depsChanged) {
      logs.push('      Package dependencies updated; installing runtime packages...');
      const npmRes = await execAsync('npm install --omit=dev', PROJECT_ROOT);
      if (!npmRes.success) {
        logs.push('      Notice: npm install returned a warning; verify internet if new dependencies are required.');
      }
    }

    logs.push('[4/4] Checking and applying pending database migrations...');
    if (config.type === 'mssql') {
      const pool = await connectDB();
      await runMssqlMigrations(pool, sql);
    } else {
      const { getDatabase } = require('../config/db');
      const db = await getDatabase();
      await runSQLiteMigrations(db);
    }

    const updatedVersion = getVersionInfo();
    logs.push(`✓ Updated to v${updatedVersion.appVersion} (${updatedVersion.buildDate}).`);
    logs.push('↻ Restarting FRM server process to activate updated modules...');

    res.status(200).json({
      success: true,
      restartRequired: true,
      version: updatedVersion,
      message: 'Update installed cleanly! Restarting server...',
      logs: logs.join('\n')
    });

    setTimeout(() => {
      process.exit(42);
    }, 800);
  } catch (error) {
    console.error('Error applying uploaded update:', error);
    logs.push('✗ Error: ' + error.message);
    res.status(500).json({
      success: false,
      message: error.message,
      logs: logs.join('\n')
    });
  } finally {
    try {
      if (fs.existsSync(uploadedFile.path)) fs.unlinkSync(uploadedFile.path);
      if (fs.existsSync(stageDir)) fs.rmSync(stageDir, { recursive: true, force: true });
    } catch {
      // Ignore cleanup warnings
    }
  }
};

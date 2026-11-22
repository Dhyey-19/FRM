const express = require('express');
const os = require('os');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const router = express.Router();
const systemController = require('../controllers/systemController');
const { resolveAppRoots } = require('../utils/appPaths');

const { backendRoot: BACKEND_ROOT } = resolveAppRoots(__dirname);
const BACKUP_DIR = path.join(BACKEND_ROOT, 'database', 'backups');

const backupUpload = multer({
  storage: multer.diskStorage({
    destination: (req, file, cb) => {
      if (!fs.existsSync(BACKUP_DIR)) {
        fs.mkdirSync(BACKUP_DIR, { recursive: true });
      }
      cb(null, BACKUP_DIR);
    },
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase();
      const base = path.basename(file.originalname || 'restore_backup', ext).replace(/[^a-zA-Z0-9_-]/g, '_');
      cb(null, `${base}_${Date.now()}${ext || '.bak'}`);
    }
  }),
  limits: { fileSize: 1024 * 1024 * 1024 }, // 1GB
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.bak' && ext !== '.db') {
      return cb(new Error('Only database backup files (.bak, .db) are supported.'));
    }
    cb(null, true);
  }
});

const updateUpload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (req, file, cb) => {
      const safeExt = path.extname(file.originalname || '').toLowerCase() === '.zip' ? '.zip' : '.upload';
      cb(null, `frm-pkg-upload-${Date.now()}${safeExt}`);
    }
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    if (!file.originalname || !file.originalname.toLowerCase().endsWith('.zip')) {
      return cb(new Error('Only .zip server update packages are supported.'));
    }
    cb(null, true);
  }
});

const dbUpload = multer({
  storage: multer.diskStorage({
    destination: os.tmpdir(),
    filename: (req, file, cb) => {
      const ext = path.extname(file.originalname || '').toLowerCase() || '.db';
      cb(null, `frm-db-upload-${Date.now()}${ext}`);
    }
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase();
    if (ext !== '.db' && ext !== '.sqlite' && ext !== '.bak') {
      return cb(new Error('Only .db, .sqlite, and .bak database files are supported.'));
    }
    cb(null, true);
  }
});

// Status & diagnostics
router.get('/status', systemController.getSystemStatus);

<<<<<<< HEAD
// Database Backups & Restores
=======
// Database Backups & Restore
>>>>>>> fed756bb9bf6c6c7498de491cd03c9d67689d70b
router.get('/backups', systemController.getBackups);
router.post('/backup', systemController.createBackup);
router.get('/backups/download/:filename', systemController.downloadBackup);
router.delete('/backups/:filename', systemController.deleteBackup);
<<<<<<< HEAD
router.post('/restore', systemController.restoreBackup);
router.post('/restore-upload', (req, res, next) => {
  backupUpload.single('backupFile')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Invalid database backup file.' });
    }
    next();
  });
}, systemController.restoreBackup);
=======
router.post('/backups/restore/:filename', systemController.restoreBackup);
router.post('/backups/upload-restore', (req, res, next) => {
  dbUpload.single('dbFile')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Invalid database upload file.' });
    }
    next();
  });
}, systemController.uploadAndRestoreBackup);
>>>>>>> fed756bb9bf6c6c7498de491cd03c9d67689d70b

// Offline compiled package update upload
router.post('/upload-update', (req, res, next) => {
  updateUpload.single('updatePackage')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ message: err.message || 'Invalid update package file.' });
    }
    next();
  });
}, systemController.uploadAndApplyUpdate);

module.exports = router;

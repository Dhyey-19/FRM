const fs = require('fs');
const path = require('path');
const { resolveAppRoots } = require('../utils/appPaths');

const { backendRoot: BACKEND_ROOT } = resolveAppRoots(__dirname);

/**
 * Ensures all required application tables and columns exist in the SQLite database.
 * Completely idempotent and safe to run on every startup.
 */
function autoHealSQLiteSchema(db, saveToDisk) {
  if (!db) return;
  let didModify = false;

  // 1. NotificationLogStatus
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS "NotificationLogStatus" (
        "NotificationId" TEXT NOT NULL PRIMARY KEY,
        "NotificationType" TEXT,
        "Title" TEXT,
        "Message" TEXT,
        "Status" TEXT NOT NULL DEFAULT 'Open',
        "GeneratedAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "ClosedAt" DATETIME,
        "ClosedBy" TEXT,
        "ClosedReason" TEXT,
        "UpdatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    didModify = true;
  } catch (e) {
    console.warn('[AutoHeal] NotificationLogStatus check:', e.message);
  }

  // 2. Tasks
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS "Tasks" (
        "TaskId" INTEGER PRIMARY KEY AUTOINCREMENT,
        "Title" TEXT NOT NULL,
        "Description" TEXT,
        "Priority" TEXT NOT NULL DEFAULT 'Medium',
        "Deadline" TEXT,
        "Status" TEXT NOT NULL DEFAULT 'Pending',
        "CreatedByUserId" INTEGER NOT NULL,
        "CreatedByUsername" TEXT NOT NULL,
        "CreatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "UpdatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "CompletedAt" DATETIME,
        "CompletedByUserId" INTEGER,
        "CompletedByUsername" TEXT
      );
    `);
    didModify = true;
  } catch (e) {
    console.warn('[AutoHeal] Tasks check:', e.message);
  }

  // 3. TaskAssignees
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS "TaskAssignees" (
        "AssigneeId" INTEGER PRIMARY KEY AUTOINCREMENT,
        "TaskId" INTEGER NOT NULL,
        "UserId" INTEGER NOT NULL,
        "Username" TEXT NOT NULL,
        "Status" TEXT NOT NULL DEFAULT 'Pending',
        "AssignedAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "AcceptedAt" DATETIME,
        "UpdatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP
      );
    `);
    didModify = true;
  } catch (e) {
    console.warn('[AutoHeal] TaskAssignees check:', e.message);
  }

  // 4. TaskNotifications
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS "TaskNotifications" (
        "NotificationId" INTEGER PRIMARY KEY AUTOINCREMENT,
        "TaskId" INTEGER NOT NULL,
        "UserId" INTEGER NOT NULL,
        "FromUserId" INTEGER NOT NULL,
        "FromUsername" TEXT NOT NULL,
        "Type" TEXT NOT NULL,
        "Title" TEXT NOT NULL,
        "Message" TEXT NOT NULL,
        "Status" TEXT NOT NULL DEFAULT 'Open',
        "CreatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "ClosedAt" DATETIME,
        "ClosedBy" TEXT
      );
      CREATE INDEX IF NOT EXISTS "IX_TaskNotifications_User_Status" ON "TaskNotifications"("UserId", "Status");
    `);
    didModify = true;
  } catch (e) {
    console.warn('[AutoHeal] TaskNotifications check:', e.message);
  }

  // 5. CRM_Leads
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS "CRM_Leads" (
        "LeadID" INTEGER PRIMARY KEY AUTOINCREMENT,
        "DateAdded" DATE NOT NULL DEFAULT (CURRENT_DATE),
        "Customer" TEXT NOT NULL,
        "Country" TEXT DEFAULT 'India',
        "Contact" TEXT,
        "ProductRequirement" TEXT,
        "ItemCode" TEXT,
        "Stage" TEXT NOT NULL DEFAULT 'New',
        "NextAction" TEXT,
        "FollowUpDate" DATE,
        "DealValue" NUMERIC NOT NULL DEFAULT 0,
        "Remarks" TEXT,
        "Source" TEXT,
        "QtyAsked" NUMERIC,
        "OurPrice" NUMERIC,
        "TargetPrice" NUMERIC,
        "BuyerType" TEXT,
        "CanWeMake" TEXT,
        "LostReason" TEXT,
        "CreatedBy" TEXT DEFAULT 'Admin',
        "UpdatedBy" TEXT DEFAULT 'Admin',
        "CreatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "UpdatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS "IX_CRM_Leads_DateAdded" ON "CRM_Leads" ("DateAdded");
      CREATE INDEX IF NOT EXISTS "IX_CRM_Leads_Stage" ON "CRM_Leads" ("Stage");
      CREATE INDEX IF NOT EXISTS "IX_CRM_Leads_FollowUpDate" ON "CRM_Leads" ("FollowUpDate");
      CREATE INDEX IF NOT EXISTS "IX_CRM_Leads_Customer" ON "CRM_Leads" ("Customer");
    `);
    didModify = true;
  } catch (e) {
    console.warn('[AutoHeal] CRM_Leads check:', e.message);
  }

  // 6. Ensure Costing column exists in DepartmentMaster
  try {
    const dmInfo = db.exec('PRAGMA table_info("DepartmentMaster");');
    const cols = (dmInfo.length > 0 && dmInfo[0].values) ? dmInfo[0].values.map(r => r[1]) : [];
    if (!cols.includes('Costing')) {
      db.exec('ALTER TABLE "DepartmentMaster" ADD COLUMN "Costing" NUMERIC DEFAULT 0;');
      didModify = true;
    }
  } catch (e) {
    console.warn('[AutoHeal] DepartmentMaster.Costing check:', e.message);
  }

  // 8. Ensure ItemCategory column exists in ItemMaster
  try {
    const imInfo = db.exec('PRAGMA table_info("ItemMaster");');
    const cols = (imInfo.length > 0 && imInfo[0].values) ? imInfo[0].values.map(r => r[1]) : [];
    if (!cols.includes('ItemCategory')) {
      db.exec('ALTER TABLE "ItemMaster" ADD COLUMN "ItemCategory" TEXT NULL;');
      didModify = true;
    }
  } catch (e) {
    console.warn('[AutoHeal] ItemMaster.ItemCategory check:', e.message);
  }

  // 9. Ensure Description column exists in ItemTypeMaster
  try {
    const itInfo = db.exec('PRAGMA table_info("ItemTypeMaster");');
    const cols = (itInfo.length > 0 && itInfo[0].values) ? itInfo[0].values.map(r => r[1]) : [];
    if (!cols.includes('Description')) {
      db.exec('ALTER TABLE "ItemTypeMaster" ADD COLUMN "Description" TEXT NULL;');
      db.exec("UPDATE \"ItemTypeMaster\" SET \"Description\" = 'Finished Goods' WHERE UPPER(\"ItemType\") = 'FG';");
      db.exec("UPDATE \"ItemTypeMaster\" SET \"Description\" = 'Raw Material' WHERE UPPER(\"ItemType\") = 'RM';");
      db.exec("UPDATE \"ItemTypeMaster\" SET \"Description\" = 'Semi-Finished Goods' WHERE UPPER(\"ItemType\") = 'SF';");
      db.exec("UPDATE \"ItemTypeMaster\" SET \"Description\" = 'Bought Out Parts' WHERE UPPER(\"ItemType\") = 'BOP';");
      db.exec("UPDATE \"ItemTypeMaster\" SET \"Description\" = 'Consumable' WHERE UPPER(\"ItemType\") = 'CONSUMABLE';");
      db.exec("UPDATE \"ItemTypeMaster\" SET \"Description\" = 'Scrap Material' WHERE UPPER(\"ItemType\") = 'SCRAP';");
      didModify = true;
    }
  } catch (e) {
    console.warn('[AutoHeal] ItemTypeMaster.Description check:', e.message);
  }

  // 10. Ensure EmployeeMaster table exists in SQLite
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS "EmployeeMaster" (
        "EmployeeId" INTEGER PRIMARY KEY AUTOINCREMENT,
        "EmployeeCode" VARCHAR(30),
        "EmployeeName" VARCHAR(100) NOT NULL,
        "BiometricCode" VARCHAR(30),
        "MobileNo" VARCHAR(15),
        "Department" VARCHAR(50) DEFAULT 'LABOUR',
        "Designation" VARCHAR(50) DEFAULT 'Operator',
        "SalaryType" VARCHAR(20) DEFAULT 'Monthly',
        "MonthlySalary" DECIMAL(12, 2) DEFAULT 15000.00,
        "DailyRate" DECIMAL(10, 2) DEFAULT 600.00,
        "HourlyRate" DECIMAL(10, 2) DEFAULT 75.00,
        "OvertimeRatePerHour" DECIMAL(10, 2) DEFAULT 0.00,
        "StandardWorkingHours" DECIMAL(4, 2) DEFAULT 8.00,
        "DateOfJoining" DATE,
        "IsActive" INTEGER DEFAULT 1,
        "Remarks" TEXT,
        "CreatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP,
        "UpdatedAt" DATETIME DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS "IX_EmployeeMaster_BiometricCode" ON "EmployeeMaster"("BiometricCode");
    `);

    // Migrate salaried users from Users to EmployeeMaster if any exist
    db.exec(`
      INSERT INTO "EmployeeMaster" (
        "EmployeeCode", "EmployeeName", "BiometricCode", "MobileNo", "Department", "Designation",
        "SalaryType", "MonthlySalary", "DailyRate", "HourlyRate", "OvertimeRatePerHour", "StandardWorkingHours",
        "IsActive", "Remarks"
      )
      SELECT 
        COALESCE("BiometricCode", "Username"),
        COALESCE("FullName", "Username"),
        "BiometricCode",
        "MobileNo",
        COALESCE("Department", 'LABOUR'),
        COALESCE("Designation", 'Operator'),
        COALESCE("SalaryType", 'Monthly'),
        COALESCE("MonthlySalary", 15000.00),
        COALESCE("DailyRate", 600.00),
        COALESCE("HourlyRate", 75.00),
        COALESCE("OvertimeRatePerHour", 0.00),
        COALESCE("StandardWorkingHours", 8.00),
        "IsActive",
        'Migrated from User Master'
      FROM "Users"
      WHERE ("BiometricCode" IS NOT NULL OR "Username" LIKE 'emp_%')
        AND NOT EXISTS (
          SELECT 1 FROM "EmployeeMaster" em 
          WHERE em."BiometricCode" = "Users"."BiometricCode" AND "Users"."BiometricCode" IS NOT NULL
        );

      DELETE FROM "Users" WHERE "Username" LIKE 'emp_%';
    `);

    // Ensure EmployeeId column in AttendanceMonthlySummary
    const attInfo = db.exec('PRAGMA table_info("AttendanceMonthlySummary");');
    const attCols = (attInfo.length > 0 && attInfo[0].values) ? attInfo[0].values.map(r => r[1]) : [];
    if (!attCols.includes('EmployeeId')) {
      db.exec('ALTER TABLE "AttendanceMonthlySummary" ADD COLUMN "EmployeeId" INTEGER NULL;');
      db.exec(`
        UPDATE "AttendanceMonthlySummary"
        SET "EmployeeId" = (
          SELECT em."EmployeeId" FROM "EmployeeMaster" em
          WHERE em."BiometricCode" = "AttendanceMonthlySummary"."BiometricCode"
          LIMIT 1
        )
        WHERE "EmployeeId" IS NULL;
      `);
    }

    didModify = true;
  } catch (e) {
    console.warn('[AutoHeal] EmployeeMaster check:', e.message);
  }

  // 11. Rename OPERATOR to SUPERVISOR in Users and add Pincode, PAN, UdhyamNo to LedgerMaster
  try {
    db.exec(`UPDATE "Users" SET "UserRole" = 'SUPERVISOR' WHERE UPPER("UserRole") = 'OPERATOR';`);
    const lmInfo = db.exec('PRAGMA table_info("LedgerMaster");');
    const lmCols = (lmInfo.length > 0 && lmInfo[0].values) ? lmInfo[0].values.map(r => r[1]) : [];
    if (!lmCols.includes('Pincode')) {
      db.exec('ALTER TABLE "LedgerMaster" ADD COLUMN "Pincode" VARCHAR(10) NULL;');
      didModify = true;
    }
    if (!lmCols.includes('PAN')) {
      db.exec('ALTER TABLE "LedgerMaster" ADD COLUMN "PAN" VARCHAR(15) NULL;');
      didModify = true;
    }
    if (!lmCols.includes('UdhyamNo')) {
      db.exec('ALTER TABLE "LedgerMaster" ADD COLUMN "UdhyamNo" VARCHAR(30) NULL;');
      didModify = true;
    }

    // 12. Ensure GSTPer column exists in ItemMaster, InwardDetail, OutwardDetail
    const imColsGst = db.exec('PRAGMA table_info("ItemMaster");');
    const imGstList = (imColsGst.length > 0 && imColsGst[0].values) ? imColsGst[0].values.map(r => r[1]) : [];
    if (!imGstList.includes('GSTPer')) {
      db.exec('ALTER TABLE "ItemMaster" ADD COLUMN "GSTPer" DECIMAL(5, 2) DEFAULT 0;');
      didModify = true;
    }
    const inwColsGst = db.exec('PRAGMA table_info("InwardDetail");');
    const inwGstList = (inwColsGst.length > 0 && inwColsGst[0].values) ? inwColsGst[0].values.map(r => r[1]) : [];
    if (!inwGstList.includes('GSTPER')) {
      db.exec('ALTER TABLE "InwardDetail" ADD COLUMN "GSTPER" DECIMAL(5, 2) DEFAULT 0;');
      didModify = true;
    }
    const outColsGst = db.exec('PRAGMA table_info("OutwardDetail");');
    const outGstList = (outColsGst.length > 0 && outColsGst[0].values) ? outColsGst[0].values.map(r => r[1]) : [];
    if (!outGstList.includes('GSTPER')) {
      db.exec('ALTER TABLE "OutwardDetail" ADD COLUMN "GSTPER" DECIMAL(5, 2) DEFAULT 0;');
      didModify = true;
    }

    // 13. Ensure NETWT and GROSSWT exist in OutwardHeader
    const outHdrInfo = db.exec('PRAGMA table_info("OutwardHeader");');
    const outHdrCols = (outHdrInfo.length > 0 && outHdrInfo[0].values) ? outHdrInfo[0].values.map(r => r[1]) : [];
    if (!outHdrCols.includes('NETWT')) {
      db.exec('ALTER TABLE "OutwardHeader" ADD COLUMN "NETWT" DECIMAL(10, 3) DEFAULT 0;');
      didModify = true;
    }
    if (!outHdrCols.includes('GROSSWT')) {
      db.exec('ALTER TABLE "OutwardHeader" ADD COLUMN "GROSSWT" DECIMAL(10, 3) DEFAULT 0;');
      didModify = true;
    }
    if (!outHdrCols.includes('PackingListData')) {
      db.exec('ALTER TABLE "OutwardHeader" ADD COLUMN "PackingListData" TEXT NULL;');
      didModify = true;
    }
  } catch (e) {
    console.warn('[AutoHeal] LedgerMaster/Users check:', e.message);
  }

  if (didModify && typeof saveToDisk === 'function') {
    saveToDisk();
  }
}

async function runSQLiteMigrations(db, saveToDisk) {
  autoHealSQLiteSchema(db, saveToDisk);
}

async function runMssqlMigrations(pool, sqlLib) {
  if (!pool) return;
  try {
    // 1. Ensure EmployeeMaster table exists in MSSQL
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sys.tables WHERE name = 'EmployeeMaster')
      BEGIN
        CREATE TABLE EmployeeMaster (
          EmployeeId INT IDENTITY(1,1) PRIMARY KEY,
          EmployeeCode VARCHAR(30) NULL,
          EmployeeName VARCHAR(100) NOT NULL,
          BiometricCode VARCHAR(30) NULL,
          MobileNo VARCHAR(15) NULL,
          Department VARCHAR(50) DEFAULT 'LABOUR',
          Designation VARCHAR(50) DEFAULT 'Operator',
          SalaryType VARCHAR(20) DEFAULT 'Monthly',
          MonthlySalary DECIMAL(12, 2) DEFAULT 15000.00,
          DailyRate DECIMAL(10, 2) DEFAULT 600.00,
          HourlyRate DECIMAL(10, 2) DEFAULT 75.00,
          OvertimeRatePerHour DECIMAL(10, 2) DEFAULT 0.00,
          StandardWorkingHours DECIMAL(4, 2) DEFAULT 8.00,
          DateOfJoining DATE NULL,
          IsActive BIT DEFAULT 1,
          Remarks NVARCHAR(MAX) NULL,
          CreatedAt DATETIME DEFAULT GETDATE(),
          UpdatedAt DATETIME DEFAULT GETDATE()
        );
      END
    `);

    // 2. Migrate existing salaried users into EmployeeMaster and remove them from Users table
    await pool.request().query(`
      IF EXISTS (SELECT * FROM sys.tables WHERE name = 'EmployeeMaster')
      BEGIN
        INSERT INTO EmployeeMaster (
          EmployeeCode, EmployeeName, BiometricCode, MobileNo, Department, Designation,
          SalaryType, MonthlySalary, DailyRate, HourlyRate, OvertimeRatePerHour, StandardWorkingHours,
          IsActive, Remarks, CreatedAt, UpdatedAt
        )
        SELECT 
          ISNULL(u.BiometricCode, u.Username),
          ISNULL(u.FullName, u.Username),
          u.BiometricCode,
          u.MobileNo,
          ISNULL(u.Department, 'LABOUR'),
          ISNULL(u.Designation, 'Operator'),
          ISNULL(u.SalaryType, 'Monthly'),
          ISNULL(u.MonthlySalary, 15000.00),
          ISNULL(u.DailyRate, 600.00),
          ISNULL(u.HourlyRate, 75.00),
          ISNULL(u.OvertimeRatePerHour, 0.00),
          ISNULL(u.StandardWorkingHours, 8.00),
          u.IsActive,
          'Migrated from User Master',
          GETDATE(),
          GETDATE()
        FROM Users u
        WHERE (u.BiometricCode IS NOT NULL OR u.Username LIKE 'emp_%')
          AND NOT EXISTS (
            SELECT 1 FROM EmployeeMaster em 
            WHERE (em.BiometricCode = u.BiometricCode AND u.BiometricCode IS NOT NULL)
               OR em.EmployeeName = ISNULL(u.FullName, u.Username)
          );

        -- Keep only genuine application users in Users table
        DELETE FROM Users 
        WHERE Username LIKE 'emp_%';
      END
    `);

    // 3. Ensure EmployeeId column in AttendanceMonthlySummary
    const checkCol = await pool.request().query(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_NAME = 'AttendanceMonthlySummary' AND COLUMN_NAME = 'EmployeeId'
    `);
    if (checkCol.recordset.length === 0) {
      await pool.request().query(`ALTER TABLE AttendanceMonthlySummary ADD EmployeeId INT NULL;`);
    }

    await pool.request().query(`
      UPDATE s
      SET s.EmployeeId = em.EmployeeId
      FROM AttendanceMonthlySummary s
      JOIN EmployeeMaster em ON s.BiometricCode = em.BiometricCode
      WHERE s.EmployeeId IS NULL;
    `);

    // 4. Rename UserRole 'OPERATOR' to 'SUPERVISOR'
    await pool.request().query(`
      UPDATE Users SET UserRole = 'SUPERVISOR' WHERE UPPER(UserRole) = 'OPERATOR';
    `);

    // 5. Ensure Pincode, PAN, UdhyamNo columns exist in LedgerMaster
    const lmColsRes = await pool.request().query(`
      SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_NAME = 'LedgerMaster'
    `);
    const lmCols = lmColsRes.recordset.map(r => r.COLUMN_NAME);
    if (!lmCols.includes('Pincode')) {
      await pool.request().query(`ALTER TABLE LedgerMaster ADD Pincode VARCHAR(10) NULL;`);
    }
    if (!lmCols.includes('PAN')) {
      await pool.request().query(`ALTER TABLE LedgerMaster ADD PAN VARCHAR(15) NULL;`);
    }
    if (!lmCols.includes('UdhyamNo')) {
      await pool.request().query(`ALTER TABLE LedgerMaster ADD UdhyamNo VARCHAR(30) NULL;`);
    }

    // 6. Ensure GSTPer column exists in ItemMaster, InwardDetail, OutwardDetail
    await pool.request().query(`
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('ItemMaster') AND name = 'GSTPer')
        ALTER TABLE ItemMaster ADD GSTPer DECIMAL(5, 2) DEFAULT 0;
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('InwardDetail') AND name = 'GSTPER')
        ALTER TABLE InwardDetail ADD GSTPER DECIMAL(5, 2) DEFAULT 0;
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('OutwardDetail') AND name = 'GSTPER')
        ALTER TABLE OutwardDetail ADD GSTPER DECIMAL(5, 2) DEFAULT 0;
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('OutwardHeader') AND name = 'NETWT')
        ALTER TABLE OutwardHeader ADD NETWT DECIMAL(10, 3) DEFAULT 0;
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('OutwardHeader') AND name = 'GROSSWT')
        ALTER TABLE OutwardHeader ADD GROSSWT DECIMAL(10, 3) DEFAULT 0;
      IF NOT EXISTS (SELECT * FROM sys.columns WHERE object_id = OBJECT_ID('OutwardHeader') AND name = 'PackingListData')
        ALTER TABLE OutwardHeader ADD PackingListData NVARCHAR(MAX) NULL;
    `);

    console.log('[Migrations] MSSQL EmployeeMaster and Attendance schemas verified successfully.');
  } catch (err) {
    console.error('[Migrations] Error running MSSQL migrations:', err.message);
  }
}

async function autoHealMssqlSchema() {}

module.exports = {
  runMigrations: runSQLiteMigrations,
  runSQLiteMigrations,
  runMssqlMigrations,
  autoHealMssqlSchema,
  autoHealSQLiteSchema
};

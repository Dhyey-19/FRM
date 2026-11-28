const { sql, connectDB } = require('../config/db');

// Helper to calculate salary from AttendanceMonthlySummary if needed
const { calculateEmployeeSalary } = require('./attendanceController');

// GET /api/employees
exports.getEmployees = async (req, res) => {
  try {
    const { department, salaryType, status, search } = req.query;
    const pool = await connectDB();

    let query = `
      SELECT EmployeeId, EmployeeCode, EmployeeName, BiometricCode, MobileNo,
             Department, Designation, SalaryType, MonthlySalary, DailyRate, HourlyRate,
             OvertimeRatePerHour, StandardWorkingHours, DateOfJoining, IsActive, Remarks,
             CreatedAt, UpdatedAt
      FROM EmployeeMaster
      WHERE 1=1
    `;

    const request = pool.request();

    if (department && department !== 'ALL') {
      request.input('Department', sql.VarChar(50), department);
      query += ` AND UPPER(Department) = UPPER(@Department)`;
    }

    if (salaryType && salaryType !== 'ALL') {
      request.input('SalaryType', sql.VarChar(20), salaryType);
      query += ` AND UPPER(SalaryType) = UPPER(@SalaryType)`;
    }

    if (status === 'active') {
      query += ` AND IsActive = 1`;
    } else if (status === 'inactive') {
      query += ` AND IsActive = 0`;
    }

    if (search && search.trim()) {
      request.input('Search', sql.VarChar(100), `%${search.trim()}%`);
      query += ` AND (EmployeeName LIKE @Search OR BiometricCode LIKE @Search OR EmployeeCode LIKE @Search OR MobileNo LIKE @Search)`;
    }

    query += ` ORDER BY CAST(BiometricCode AS INT) ASC, BiometricCode ASC, EmployeeName ASC`;

    const result = await request.query(query);
    res.status(200).json(result.recordset);
  } catch (error) {
    console.error('Error fetching employees:', error);
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
};

// GET /api/employees/:id
exports.getEmployeeById = async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await connectDB();
    const result = await pool.request()
      .input('EmployeeId', sql.Int, id)
      .query(`
        SELECT EmployeeId, EmployeeCode, EmployeeName, BiometricCode, MobileNo,
               Department, Designation, SalaryType, MonthlySalary, DailyRate, HourlyRate,
               OvertimeRatePerHour, StandardWorkingHours, DateOfJoining, IsActive, Remarks,
               CreatedAt, UpdatedAt
        FROM EmployeeMaster
        WHERE EmployeeId = @EmployeeId
      `);

    if (result.recordset.length === 0) {
      return res.status(404).json({ message: 'Employee not found' });
    }
    res.status(200).json(result.recordset[0]);
  } catch (error) {
    console.error('Error fetching employee by id:', error);
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
};

// POST /api/employees
exports.createEmployee = async (req, res) => {
  const {
    EmployeeCode, EmployeeName, BiometricCode, MobileNo, Department, Designation,
    SalaryType, MonthlySalary, DailyRate, HourlyRate, OvertimeRatePerHour, StandardWorkingHours,
    DateOfJoining, IsActive, Remarks
  } = req.body;

  if (!EmployeeName || !EmployeeName.trim()) {
    return res.status(400).json({ message: 'Employee Name is required' });
  }

  const bioCode = BiometricCode ? String(BiometricCode).trim() : null;

  try {
    const pool = await connectDB();

    // Check if biometric code already exists (if provided)
    if (bioCode) {
      const checkBio = await pool.request()
        .input('BiometricCode', sql.VarChar(30), bioCode)
        .query('SELECT EmployeeId FROM EmployeeMaster WHERE BiometricCode = @BiometricCode');

      if (checkBio.recordset.length > 0) {
        return res.status(400).json({ message: `Biometric Code ${bioCode} already exists for another employee.` });
      }
    }

    const empCode = EmployeeCode ? String(EmployeeCode).trim() : (bioCode || null);

    const result = await pool.request()
      .input('EmployeeCode', sql.VarChar(30), empCode)
      .input('EmployeeName', sql.VarChar(100), EmployeeName.trim())
      .input('BiometricCode', sql.VarChar(30), bioCode)
      .input('MobileNo', sql.VarChar(15), MobileNo || null)
      .input('Department', sql.VarChar(50), Department || 'LABOUR')
      .input('Designation', sql.VarChar(50), Designation || 'Operator')
      .input('SalaryType', sql.VarChar(20), SalaryType || 'Monthly')
      .input('MonthlySalary', sql.Decimal(12, 2), MonthlySalary !== undefined && MonthlySalary !== null && MonthlySalary !== '' ? parseFloat(MonthlySalary) : 15000.00)
      .input('DailyRate', sql.Decimal(10, 2), DailyRate !== undefined && DailyRate !== null && DailyRate !== '' ? parseFloat(DailyRate) : 600.00)
      .input('HourlyRate', sql.Decimal(10, 2), HourlyRate !== undefined && HourlyRate !== null && HourlyRate !== '' ? parseFloat(HourlyRate) : 75.00)
      .input('OvertimeRatePerHour', sql.Decimal(10, 2), OvertimeRatePerHour !== undefined && OvertimeRatePerHour !== null && OvertimeRatePerHour !== '' ? parseFloat(OvertimeRatePerHour) : 0.00)
      .input('StandardWorkingHours', sql.Decimal(4, 2), StandardWorkingHours !== undefined && StandardWorkingHours !== null && StandardWorkingHours !== '' ? parseFloat(StandardWorkingHours) : 8.00)
      .input('DateOfJoining', sql.Date, DateOfJoining || null)
      .input('IsActive', sql.Bit, IsActive !== undefined ? (IsActive ? 1 : 0) : 1)
      .input('Remarks', sql.NVarChar(sql.MAX), Remarks || null)
      .query(`
        INSERT INTO EmployeeMaster (
          EmployeeCode, EmployeeName, BiometricCode, MobileNo, Department, Designation,
          SalaryType, MonthlySalary, DailyRate, HourlyRate, OvertimeRatePerHour, StandardWorkingHours,
          DateOfJoining, IsActive, Remarks, CreatedAt, UpdatedAt
        )
        VALUES (
          @EmployeeCode, @EmployeeName, @BiometricCode, @MobileNo, @Department, @Designation,
          @SalaryType, @MonthlySalary, @DailyRate, @HourlyRate, @OvertimeRatePerHour, @StandardWorkingHours,
          @DateOfJoining, @IsActive, @Remarks, GETDATE(), GETDATE()
        );
        SELECT SCOPE_IDENTITY() AS EmployeeId;
      `);

    const newId = result.recordset && result.recordset[0] ? result.recordset[0].EmployeeId : null;
    res.status(201).json({ message: 'Employee created successfully', EmployeeId: newId });
  } catch (error) {
    console.error('Error creating employee:', error);
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
};

// PUT /api/employees/:id
exports.updateEmployee = async (req, res) => {
  const { id } = req.params;
  const {
    EmployeeCode, EmployeeName, BiometricCode, MobileNo, Department, Designation,
    SalaryType, MonthlySalary, DailyRate, HourlyRate, OvertimeRatePerHour, StandardWorkingHours,
    DateOfJoining, IsActive, Remarks
  } = req.body;

  if (!EmployeeName || !EmployeeName.trim()) {
    return res.status(400).json({ message: 'Employee Name is required' });
  }

  const bioCode = BiometricCode ? String(BiometricCode).trim() : null;

  try {
    const pool = await connectDB();

    // Check if biometric code belongs to another employee
    if (bioCode) {
      const checkBio = await pool.request()
        .input('BiometricCode', sql.VarChar(30), bioCode)
        .input('EmployeeId', sql.Int, id)
        .query('SELECT EmployeeId FROM EmployeeMaster WHERE BiometricCode = @BiometricCode AND EmployeeId != @EmployeeId');

      if (checkBio.recordset.length > 0) {
        return res.status(400).json({ message: `Biometric Code ${bioCode} is already assigned to another employee.` });
      }
    }

    const empCode = EmployeeCode ? String(EmployeeCode).trim() : (bioCode || null);

    const updateRes = await pool.request()
      .input('EmployeeId', sql.Int, id)
      .input('EmployeeCode', sql.VarChar(30), empCode)
      .input('EmployeeName', sql.VarChar(100), EmployeeName.trim())
      .input('BiometricCode', sql.VarChar(30), bioCode)
      .input('MobileNo', sql.VarChar(15), MobileNo || null)
      .input('Department', sql.VarChar(50), Department || 'LABOUR')
      .input('Designation', sql.VarChar(50), Designation || 'Operator')
      .input('SalaryType', sql.VarChar(20), SalaryType || 'Monthly')
      .input('MonthlySalary', sql.Decimal(12, 2), MonthlySalary !== undefined && MonthlySalary !== null && MonthlySalary !== '' ? parseFloat(MonthlySalary) : 15000.00)
      .input('DailyRate', sql.Decimal(10, 2), DailyRate !== undefined && DailyRate !== null && DailyRate !== '' ? parseFloat(DailyRate) : 600.00)
      .input('HourlyRate', sql.Decimal(10, 2), HourlyRate !== undefined && HourlyRate !== null && HourlyRate !== '' ? parseFloat(HourlyRate) : 75.00)
      .input('OvertimeRatePerHour', sql.Decimal(10, 2), OvertimeRatePerHour !== undefined && OvertimeRatePerHour !== null && OvertimeRatePerHour !== '' ? parseFloat(OvertimeRatePerHour) : 0.00)
      .input('StandardWorkingHours', sql.Decimal(4, 2), StandardWorkingHours !== undefined && StandardWorkingHours !== null && StandardWorkingHours !== '' ? parseFloat(StandardWorkingHours) : 8.00)
      .input('DateOfJoining', sql.Date, DateOfJoining || null)
      .input('IsActive', sql.Bit, IsActive !== undefined ? (IsActive ? 1 : 0) : 1)
      .input('Remarks', sql.NVarChar(sql.MAX), Remarks || null)
      .query(`
        UPDATE EmployeeMaster
        SET EmployeeCode = @EmployeeCode,
            EmployeeName = @EmployeeName,
            BiometricCode = @BiometricCode,
            MobileNo = @MobileNo,
            Department = @Department,
            Designation = @Designation,
            SalaryType = @SalaryType,
            MonthlySalary = @MonthlySalary,
            DailyRate = @DailyRate,
            HourlyRate = @HourlyRate,
            OvertimeRatePerHour = @OvertimeRatePerHour,
            StandardWorkingHours = @StandardWorkingHours,
            DateOfJoining = @DateOfJoining,
            IsActive = @IsActive,
            Remarks = @Remarks,
            UpdatedAt = GETDATE()
        WHERE EmployeeId = @EmployeeId
      `);

    if (updateRes.rowsAffected[0] === 0) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    // Auto-sync updated salary parameters with any existing AttendanceMonthlySummary records for this employee
    try {
      const checkAtt = await pool.request()
        .input('EmployeeId', sql.Int, id)
        .input('BiometricCode', sql.VarChar(30), bioCode || '')
        .query(`
          SELECT * FROM AttendanceMonthlySummary 
          WHERE EmployeeId = @EmployeeId OR (BiometricCode = @BiometricCode AND @BiometricCode != '')
        `);

      if (checkAtt.recordset && checkAtt.recordset.length > 0) {
        const empConfig = {
          EmployeeId: id,
          EmployeeName: EmployeeName,
          BiometricCode: bioCode,
          Department: Department || 'LABOUR',
          Designation: Designation || 'Operator',
          SalaryType: SalaryType || 'Monthly',
          MonthlySalary: MonthlySalary !== undefined && MonthlySalary !== null && MonthlySalary !== '' ? parseFloat(MonthlySalary) : 15000.00,
          DailyRate: DailyRate !== undefined && DailyRate !== null && DailyRate !== '' ? parseFloat(DailyRate) : 600.00,
          HourlyRate: HourlyRate !== undefined && HourlyRate !== null && HourlyRate !== '' ? parseFloat(HourlyRate) : 75.00,
          OvertimeRatePerHour: OvertimeRatePerHour !== undefined && OvertimeRatePerHour !== null && OvertimeRatePerHour !== '' ? parseFloat(OvertimeRatePerHour) : 0.00,
          StandardWorkingHours: StandardWorkingHours !== undefined && StandardWorkingHours !== null && StandardWorkingHours !== '' ? parseFloat(StandardWorkingHours) : 8.00
        };

        for (const record of checkAtt.recordset) {
          const calc = calculateEmployeeSalary(record, empConfig, record.TotalDaysInMonth || 31);
          await pool.request()
            .input('Id', sql.Int, record.Id)
            .input('EmployeeId', sql.Int, id)
            .input('Department', sql.VarChar(50), empConfig.Department)
            .input('Designation', sql.VarChar(50), empConfig.Designation)
            .input('SalaryType', sql.VarChar(20), calc.salaryType)
            .input('BaseSalary', sql.Decimal(12, 2), calc.baseSalary)
            .input('PayableDays', sql.Decimal(5, 2), calc.payableDays)
            .input('CalculatedSalary', sql.Decimal(12, 2), calc.calculatedSalary)
            .input('TotalOvertimeHoursDecimal', sql.Decimal(8, 2), calc.otHours)
            .input('OvertimePay', sql.Decimal(12, 2), calc.overtimePay)
            .input('NetSalary', sql.Decimal(12, 2), calc.netSalary)
            .query(`
              UPDATE AttendanceMonthlySummary
              SET EmployeeId = @EmployeeId,
                  Department = @Department,
                  Designation = @Designation,
                  SalaryType = @SalaryType,
                  BaseSalary = @BaseSalary,
                  PayableDays = @PayableDays,
                  CalculatedSalary = @CalculatedSalary,
                  TotalOvertimeHoursDecimal = @TotalOvertimeHoursDecimal,
                  OvertimePay = @OvertimePay,
                  NetSalary = @NetSalary
              WHERE Id = @Id
            `);
        }
      }
    } catch (syncErr) {
      console.warn('Could not auto-sync attendance records on employee update:', syncErr.message);
    }

    res.status(200).json({ message: 'Employee updated successfully' });
  } catch (error) {
    console.error('Error updating employee:', error);
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
};

// DELETE /api/employees/:id
exports.deleteEmployee = async (req, res) => {
  const { id } = req.params;
  try {
    const pool = await connectDB();

    // Check if employee has attendance records
    const checkAtt = await pool.request()
      .input('EmployeeId', sql.Int, id)
      .query('SELECT TOP 1 Id FROM AttendanceMonthlySummary WHERE EmployeeId = @EmployeeId');

    if (checkAtt.recordset.length > 0) {
      // Soft-delete (deactivate) if attendance history exists
      await pool.request()
        .input('EmployeeId', sql.Int, id)
        .query('UPDATE EmployeeMaster SET IsActive = 0, UpdatedAt = GETDATE() WHERE EmployeeId = @EmployeeId');

      return res.status(200).json({ message: 'Employee has attendance records. Status set to Inactive.' });
    }

    const result = await pool.request()
      .input('EmployeeId', sql.Int, id)
      .query('DELETE FROM EmployeeMaster WHERE EmployeeId = @EmployeeId');

    if (result.rowsAffected[0] === 0) {
      return res.status(404).json({ message: 'Employee not found' });
    }

    res.status(200).json({ message: 'Employee deleted successfully' });
  } catch (error) {
    console.error('Error deleting employee:', error);
    res.status(500).json({ message: 'Server error: ' + error.message });
  }
};

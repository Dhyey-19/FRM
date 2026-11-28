import React, { useState, useEffect } from 'react';
import { hasAddPermission, hasEditPermission, hasDeletePermission } from '../utils/auth';
import { 
  Box, 
  Typography, 
  Breadcrumbs, 
  Link as MuiLink, 
  Paper, 
  Toolbar, 
  Button, 
  TextField, 
  InputAdornment,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TablePagination,
  IconButton,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  FormControlLabel,
  Checkbox,
  MenuItem,
  Alert,
  TableSortLabel,
  Tooltip,
  Card,
  CardContent,
  Grid
} from '@mui/material';
import { 
  Add as AddIcon, 
  Search as SearchIcon, 
  Edit as EditIcon, 
  Delete as DeleteIcon,
  Home as HomeIcon,
  FileDownload as ExportIcon,
  Badge as EmployeeIcon,
  Fingerprint as FingerprintIcon,
  Payments as PaymentsIcon,
  Refresh as RefreshIcon
} from '@mui/icons-material';
import DeleteConfirmModal from '../components/common/DeleteConfirmModal';
import * as XLSX from 'xlsx';

const API_BASE = `${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/employees`;

const defaultForm = {
  EmployeeCode: '',
  EmployeeName: '',
  BiometricCode: '',
  MobileNo: '',
  Department: 'LABOUR',
  Designation: 'Operator',
  SalaryType: 'Monthly',
  MonthlySalary: 15000,
  DailyRate: 600,
  HourlyRate: 75,
  OvertimeRatePerHour: 0,
  StandardWorkingHours: 8,
  DateOfJoining: '',
  IsActive: true,
  Remarks: ''
};

const EmployeeMaster = () => {
  const [employees, setEmployees] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [searchTerm, setSearchTerm] = useState('');
  const [deptFilter, setDeptFilter] = useState('ALL');
  const [salaryTypeFilter, setSalaryTypeFilter] = useState('ALL');
  const [sortConfig, setSortConfig] = useState({ key: 'BiometricCode', direction: 'asc' });

  // Dialog States
  const [openDialog, setOpenDialog] = useState(false);
  const [dialogMode, setDialogMode] = useState('add'); // 'add' or 'edit'
  const [dialogError, setDialogError] = useState('');
  const [selectedEmpId, setSelectedEmpId] = useState(null);
  const [formData, setFormData] = useState(defaultForm);

  // Delete Confirm States
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [empToDelete, setEmpToDelete] = useState(null);

  const fetchEmployees = async () => {
    setLoading(true);
    try {
      const res = await fetch(API_BASE);
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        setEmployees(data);
      } else {
        setEmployees([]);
      }
    } catch (err) {
      console.error('Error fetching employees:', err);
      setEmployees([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  // Distinct departments for filter
  const departments = Array.from(new Set(employees.map(e => e.Department).filter(Boolean))).sort();

  // Filtered employees
  const filteredEmployees = employees.filter(emp => {
    const s = searchTerm.toLowerCase();
    const matchesSearch = !s || (
      (emp.EmployeeName && emp.EmployeeName.toLowerCase().includes(s)) ||
      (emp.BiometricCode && String(emp.BiometricCode).toLowerCase().includes(s)) ||
      (emp.EmployeeCode && emp.EmployeeCode.toLowerCase().includes(s)) ||
      (emp.Department && emp.Department.toLowerCase().includes(s)) ||
      (emp.Designation && emp.Designation.toLowerCase().includes(s)) ||
      (emp.MobileNo && emp.MobileNo.includes(s))
    );

    const matchesDept = deptFilter === 'ALL' || (emp.Department && emp.Department.toUpperCase() === deptFilter.toUpperCase());
    const matchesType = salaryTypeFilter === 'ALL' || (emp.SalaryType && emp.SalaryType.toUpperCase() === salaryTypeFilter.toUpperCase());

    return matchesSearch && matchesDept && matchesType;
  });

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortedEmployees = [...filteredEmployees].sort((a, b) => {
    let valA = a[sortConfig.key];
    let valB = b[sortConfig.key];

    if (sortConfig.key === 'BiometricCode') {
      valA = parseInt(valA, 10) || 0;
      valB = parseInt(valB, 10) || 0;
    } else {
      valA = String(valA || '').toLowerCase();
      valB = String(valB || '').toLowerCase();
    }

    if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
    if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
    return 0;
  });

  const handleOpenDialog = (mode, emp = null) => {
    setDialogMode(mode);
    setDialogError('');
    if (mode === 'edit' && emp) {
      setSelectedEmpId(emp.EmployeeId);
      setFormData({
        EmployeeCode: emp.EmployeeCode || '',
        EmployeeName: emp.EmployeeName || '',
        BiometricCode: emp.BiometricCode || '',
        MobileNo: emp.MobileNo || '',
        Department: emp.Department || 'LABOUR',
        Designation: emp.Designation || 'Operator',
        SalaryType: emp.SalaryType || 'Monthly',
        MonthlySalary: emp.MonthlySalary !== undefined && emp.MonthlySalary !== null ? emp.MonthlySalary : 15000,
        DailyRate: emp.DailyRate !== undefined && emp.DailyRate !== null ? emp.DailyRate : 600,
        HourlyRate: emp.HourlyRate !== undefined && emp.HourlyRate !== null ? emp.HourlyRate : 75,
        OvertimeRatePerHour: emp.OvertimeRatePerHour !== undefined && emp.OvertimeRatePerHour !== null ? emp.OvertimeRatePerHour : 0,
        StandardWorkingHours: emp.StandardWorkingHours !== undefined && emp.StandardWorkingHours !== null ? emp.StandardWorkingHours : 8,
        DateOfJoining: emp.DateOfJoining ? emp.DateOfJoining.split('T')[0] : '',
        IsActive: emp.IsActive === 1 || emp.IsActive === true,
        Remarks: emp.Remarks || ''
      });
    } else {
      setSelectedEmpId(null);
      setFormData(defaultForm);
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setSelectedEmpId(null);
    setDialogError('');
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.EmployeeName.trim()) {
      setDialogError('Employee Name is required');
      return;
    }

    try {
      const url = dialogMode === 'add' ? API_BASE : `${API_BASE}/${selectedEmpId}`;
      const method = dialogMode === 'add' ? 'POST' : 'PUT';

      const payload = {
        ...formData,
        BiometricCode: formData.BiometricCode ? formData.BiometricCode.trim() : null,
        EmployeeCode: formData.EmployeeCode ? formData.EmployeeCode.trim() : (formData.BiometricCode ? formData.BiometricCode.trim() : null),
        MonthlySalary: parseFloat(formData.MonthlySalary) || 0,
        DailyRate: parseFloat(formData.DailyRate) || 0,
        HourlyRate: parseFloat(formData.HourlyRate) || 0,
        OvertimeRatePerHour: parseFloat(formData.OvertimeRatePerHour) || 0,
        StandardWorkingHours: parseFloat(formData.StandardWorkingHours) || 8,
        DateOfJoining: formData.DateOfJoining || null
      };

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await res.json();
      if (!res.ok) {
        setDialogError(result.message || 'Operation failed');
        return;
      }

      handleCloseDialog();
      fetchEmployees();
    } catch (err) {
      console.error('Error saving employee:', err);
      setDialogError('Network or server error');
    }
  };

  const handleDeleteClick = (emp) => {
    setEmpToDelete(emp);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!empToDelete) return;
    try {
      const res = await fetch(`${API_BASE}/${empToDelete.EmployeeId}`, { method: 'DELETE' });
      if (res.ok) {
        setDeleteConfirmOpen(false);
        setEmpToDelete(null);
        fetchEmployees();
      } else {
        const err = await res.json();
        alert(err.message || 'Error deleting employee');
      }
    } catch (err) {
      console.error('Error deleting employee:', err);
      alert('Network or server error');
    }
  };

  const handleExportExcel = () => {
    const dataToExport = sortedEmployees.map((emp, index) => ({
      'Sr No': index + 1,
      'Biometric ID': emp.BiometricCode || '',
      'Employee Code': emp.EmployeeCode || '',
      'Employee Name': emp.EmployeeName,
      'Department': emp.Department || '',
      'Designation': emp.Designation || '',
      'Mobile No': emp.MobileNo || '',
      'Salary Type': emp.SalaryType || 'Monthly',
      'Base Monthly Salary (₹)': emp.MonthlySalary || 0,
      'Daily Rate (₹)': emp.DailyRate || 0,
      'Hourly Rate (₹)': emp.HourlyRate || 0,
      'OT Rate / Hr (₹)': emp.OvertimeRatePerHour || 0,
      'Std Hours': emp.StandardWorkingHours || 8,
      'Date of Joining': emp.DateOfJoining ? emp.DateOfJoining.split('T')[0] : '',
      'Status': emp.IsActive ? 'Active' : 'Inactive',
      'Remarks': emp.Remarks || ''
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Employee_Master');
    XLSX.writeFile(wb, `Employee_Master_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const canAdd = hasAddPermission('User Master') || hasAddPermission('Users');
  const canEdit = hasEditPermission('User Master') || hasEditPermission('Users');
  const canDelete = hasDeletePermission('User Master') || hasDeletePermission('Users');

  return (
    <Box sx={{ p: 3, backgroundColor: '#f8fafc', minHeight: '100vh' }}>
      {/* Breadcrumbs & Header */}
      <Box sx={{ mb: 3 }}>
        <Breadcrumbs aria-label="breadcrumb" sx={{ mb: 1 }}>
          <MuiLink color="inherit" href="/dashboard" sx={{ display: 'flex', alignItems: 'center' }}>
            <HomeIcon sx={{ mr: 0.5 }} fontSize="inherit" />
            Dashboard
          </MuiLink>
          <Typography color="text.primary" sx={{ display: 'flex', alignItems: 'center', fontWeight: 600 }}>
            <EmployeeIcon sx={{ mr: 0.5 }} fontSize="inherit" />
            Employee Master
          </Typography>
        </Breadcrumbs>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 700, color: '#0F3B66' }}>
              Employee Master
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Directory of salaried employees and factory workers for Biometric Attendance & Wage/Salary Payroll
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <Button
              variant="outlined"
              startIcon={<RefreshIcon />}
              onClick={fetchEmployees}
              sx={{ borderColor: '#cbd5e1', color: '#475569' }}
            >
              Refresh
            </Button>
            <Button
              variant="outlined"
              startIcon={<ExportIcon />}
              onClick={handleExportExcel}
              sx={{ borderColor: '#cbd5e1', color: '#475569' }}
            >
              Export Excel
            </Button>
            {canAdd && (
              <Button
                variant="contained"
                startIcon={<AddIcon />}
                onClick={() => handleOpenDialog('add')}
                sx={{
                  backgroundColor: '#0F3B66',
                  '&:hover': { backgroundColor: '#0A2540' },
                  px: 2.5
                }}
              >
                Add Employee
              </Button>
            )}
          </Box>
        </Box>
      </Box>

      {/* Summary KPI Cards */}
      <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr 1fr 1fr' }, gap: 2, mb: 3 }}>
        <Card sx={{ border: '1px solid #e2e8f0', borderRadius: 2, boxShadow: 'none' }}>
          <CardContent sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase' }}>
              Total Employees
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, color: '#0F3B66', mt: 0.5 }}>
              {employees.length}
            </Typography>
          </CardContent>
        </Card>
        <Card sx={{ border: '1px solid #e2e8f0', borderRadius: 2, boxShadow: 'none' }}>
          <CardContent sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase' }}>
              Active Employees
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, color: '#16a34a', mt: 0.5 }}>
              {employees.filter(e => e.IsActive).length}
            </Typography>
          </CardContent>
        </Card>
        <Card sx={{ border: '1px solid #e2e8f0', borderRadius: 2, boxShadow: 'none' }}>
          <CardContent sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase' }}>
              Monthly Salaried
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, color: '#0284c7', mt: 0.5 }}>
              {employees.filter(e => e.SalaryType === 'Monthly').length}
            </Typography>
          </CardContent>
        </Card>
        <Card sx={{ border: '1px solid #e2e8f0', borderRadius: 2, boxShadow: 'none' }}>
          <CardContent sx={{ p: 2 }}>
            <Typography variant="caption" color="text.secondary" sx={{ fontWeight: 600, textTransform: 'uppercase' }}>
              Hourly / Daily Wages
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 700, color: '#d97706', mt: 0.5 }}>
              {employees.filter(e => e.SalaryType === 'Hourly' || e.SalaryType === 'Daily').length}
            </Typography>
          </CardContent>
        </Card>
      </Box>

      {/* Main Table Paper */}
      <Paper sx={{ border: '1px solid #e2e8f0', borderRadius: 2, overflow: 'hidden', boxShadow: 'none' }}>
        {/* Filter Toolbar */}
        <Toolbar sx={{ p: 2, gap: 2, flexWrap: 'wrap', backgroundColor: '#fff', borderBottom: '1px solid #f1f5f9' }}>
          <TextField
            size="small"
            placeholder="Search by employee name, biometric code, mobile..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            InputProps={{
              startAdornment: (
                <InputAdornment position="start">
                  <SearchIcon fontSize="small" sx={{ color: '#94a3b8' }} />
                </InputAdornment>
              )
            }}
            sx={{ minWidth: 320, flexGrow: 1 }}
          />

          <TextField
            size="small"
            select
            label="Department"
            value={deptFilter}
            onChange={(e) => setDeptFilter(e.target.value)}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="ALL">All Departments</MenuItem>
            {departments.map(d => (
              <MenuItem key={d} value={d}>{d}</MenuItem>
            ))}
          </TextField>

          <TextField
            size="small"
            select
            label="Salary Type"
            value={salaryTypeFilter}
            onChange={(e) => setSalaryTypeFilter(e.target.value)}
            sx={{ minWidth: 160 }}
          >
            <MenuItem value="ALL">All Salary Types</MenuItem>
            <MenuItem value="Monthly">Monthly Fixed</MenuItem>
            <MenuItem value="Daily">Daily Wages</MenuItem>
            <MenuItem value="Hourly">Hourly Rate</MenuItem>
          </TextField>
        </Toolbar>

        {/* Table */}
        <TableContainer sx={{ maxHeight: 'calc(100vh - 360px)' }}>
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: '#f8fafc' }}>
                <TableCell sx={{ fontWeight: 700, color: '#334155', width: 90 }}>
                  <TableSortLabel
                    active={sortConfig.key === 'BiometricCode'}
                    direction={sortConfig.direction}
                    onClick={() => handleSort('BiometricCode')}
                  >
                    Bio ID
                  </TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155' }}>
                  <TableSortLabel
                    active={sortConfig.key === 'EmployeeName'}
                    direction={sortConfig.direction}
                    onClick={() => handleSort('EmployeeName')}
                  >
                    Employee Name
                  </TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155' }}>Department</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155' }}>Designation</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155' }}>Salary Model</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155', textAlign: 'right' }}>Base Rate / Salary</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155', textAlign: 'right' }}>OT Rate / Hr</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155' }}>Mobile</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155', textAlign: 'center' }}>Status</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155', textAlign: 'center', width: 100 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={10} sx={{ textAlign: 'center', py: 4 }}>
                    <Typography variant="body2" color="text.secondary">Loading employees...</Typography>
                  </TableCell>
                </TableRow>
              ) : sortedEmployees.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={10} sx={{ textAlign: 'center', py: 4 }}>
                    <Typography variant="body2" color="text.secondary">No employees found matching the filters.</Typography>
                  </TableCell>
                </TableRow>
              ) : (
                sortedEmployees
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((emp) => {
                    let rateDisplay = '₹0';
                    if (emp.SalaryType === 'Monthly') {
                      rateDisplay = `₹${(parseFloat(emp.MonthlySalary) || 0).toLocaleString('en-IN')}/mo`;
                    } else if (emp.SalaryType === 'Daily') {
                      rateDisplay = `₹${(parseFloat(emp.DailyRate) || 0).toLocaleString('en-IN')}/day`;
                    } else if (emp.SalaryType === 'Hourly') {
                      rateDisplay = `₹${(parseFloat(emp.HourlyRate) || 0).toLocaleString('en-IN')}/hr`;
                    }

                    return (
                      <TableRow key={emp.EmployeeId} hover sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
                        <TableCell sx={{ fontWeight: 700, color: '#0F3B66' }}>
                          <Box sx={{ display: 'flex', alignItems: 'center', gap: 0.5 }}>
                            <FingerprintIcon sx={{ fontSize: 16, color: '#0F3B66' }} />
                            {emp.BiometricCode || emp.EmployeeCode || '-'}
                          </Box>
                        </TableCell>
                        <TableCell sx={{ fontWeight: 600, color: '#1e293b' }}>
                          {emp.EmployeeName}
                        </TableCell>
                        <TableCell>
                          <Chip 
                            label={emp.Department || 'LABOUR'} 
                            size="small" 
                            sx={{ fontSize: '0.72rem', height: 20, bgcolor: '#f1f5f9', color: '#334155', fontWeight: 600 }} 
                          />
                        </TableCell>
                        <TableCell sx={{ color: '#475569' }}>
                          {emp.Designation || 'Operator'}
                        </TableCell>
                        <TableCell>
                          <Chip 
                            label={emp.SalaryType || 'Monthly'} 
                            size="small" 
                            color={emp.SalaryType === 'Monthly' ? 'primary' : emp.SalaryType === 'Daily' ? 'warning' : 'info'}
                            variant="outlined"
                            sx={{ fontSize: '0.72rem', height: 20, fontWeight: 600 }}
                          />
                        </TableCell>
                        <TableCell sx={{ textAlign: 'right', fontWeight: 700, color: '#0F3B66' }}>
                          {rateDisplay}
                        </TableCell>
                        <TableCell sx={{ textAlign: 'right', color: '#64748b' }}>
                          {parseFloat(emp.OvertimeRatePerHour) > 0 ? `₹${emp.OvertimeRatePerHour}/hr` : '-'}
                        </TableCell>
                        <TableCell sx={{ color: '#64748b' }}>
                          {emp.MobileNo || '-'}
                        </TableCell>
                        <TableCell sx={{ textAlign: 'center' }}>
                          <Chip 
                            label={emp.IsActive ? 'Active' : 'Inactive'} 
                            size="small" 
                            color={emp.IsActive ? 'success' : 'default'}
                            sx={{ fontSize: '0.7rem', height: 20 }}
                          />
                        </TableCell>
                        <TableCell sx={{ textAlign: 'center' }}>
                          <Box sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}>
                            {canEdit && (
                              <Tooltip title="Edit Employee & Salary">
                                <IconButton size="small" onClick={() => handleOpenDialog('edit', emp)} sx={{ color: '#0284c7' }}>
                                  <EditIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                            {canDelete && (
                              <Tooltip title="Delete Employee">
                                <IconButton size="small" onClick={() => handleDeleteClick(emp)} sx={{ color: '#ef4444' }}>
                                  <DeleteIcon fontSize="small" />
                                </IconButton>
                              </Tooltip>
                            )}
                          </Box>
                        </TableCell>
                      </TableRow>
                    );
                  })
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <TablePagination
          rowsPerPageOptions={[10, 25, 50, 100]}
          component="div"
          count={sortedEmployees.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={(e, newPage) => setPage(newPage)}
          onRowsPerPageChange={(e) => {
            setRowsPerPage(parseInt(e.target.value, 10));
            setPage(0);
          }}
        />
      </Paper>

      {/* Add / Edit Employee Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <DialogTitle sx={{ backgroundColor: '#0F3B66', color: '#fff', fontWeight: 700 }}>
          {dialogMode === 'add' ? 'Add New Employee' : `Edit Employee: ${formData.EmployeeName}`}
        </DialogTitle>
        <DialogContent sx={{ p: 3, mt: 1 }}>
          {dialogError && <Alert severity="error" sx={{ mb: 2 }}>{dialogError}</Alert>}

          <Box component="form" sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
            {/* Section 1: Personal & Organization Info */}
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0F3B66', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              1. Employee & Biometric Information
            </Typography>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Employee Full Name *"
                  name="EmployeeName"
                  value={formData.EmployeeName}
                  onChange={handleInputChange}
                  required
                  placeholder="e.g. AKSHAY LOKHIL"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Biometric ID / Code"
                  name="BiometricCode"
                  value={formData.BiometricCode}
                  onChange={handleInputChange}
                  placeholder="e.g. 0001"
                  helperText="Exact User ID in Biometric Machine"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 3 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Employee Code"
                  name="EmployeeCode"
                  value={formData.EmployeeCode}
                  onChange={handleInputChange}
                  placeholder="e.g. EMP-001"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Department"
                  name="Department"
                  value={formData.Department}
                  onChange={handleInputChange}
                  placeholder="e.g. LABOUR, TURNING, OFFICE"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Designation"
                  name="Designation"
                  value={formData.Designation}
                  onChange={handleInputChange}
                  placeholder="e.g. Operator, Supervisor, Helper"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  label="Mobile No"
                  name="MobileNo"
                  value={formData.MobileNo}
                  onChange={handleInputChange}
                  placeholder="10-digit mobile"
                />
              </Grid>
            </Grid>

            {/* Section 2: Salary & Compensation Configuration */}
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0F3B66', textTransform: 'uppercase', letterSpacing: 0.5, mt: 1 }}>
              2. Salary & Compensation Parameters
            </Typography>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  select
                  label="Salary Type *"
                  name="SalaryType"
                  value={formData.SalaryType}
                  onChange={handleInputChange}
                >
                  <MenuItem value="Monthly">Monthly Fixed Salary</MenuItem>
                  <MenuItem value="Daily">Daily Wages Rate</MenuItem>
                  <MenuItem value="Hourly">Hourly Working Rate</MenuItem>
                </TextField>
              </Grid>

              {formData.SalaryType === 'Monthly' && (
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Monthly Base Salary (₹) *"
                    name="MonthlySalary"
                    value={formData.MonthlySalary}
                    onChange={handleInputChange}
                    helperText="Fixed salary for full calendar month"
                  />
                </Grid>
              )}

              {formData.SalaryType === 'Daily' && (
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Daily Rate (₹) *"
                    name="DailyRate"
                    value={formData.DailyRate}
                    onChange={handleInputChange}
                    helperText="Calculated per full day of presence"
                  />
                </Grid>
              )}

              {formData.SalaryType === 'Hourly' && (
                <Grid size={{ xs: 12, sm: 4 }}>
                  <TextField
                    fullWidth
                    size="small"
                    type="number"
                    label="Hourly Rate (₹) *"
                    name="HourlyRate"
                    value={formData.HourlyRate}
                    onChange={handleInputChange}
                    helperText="Calculated per net working hour"
                  />
                </Grid>
              )}

              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Overtime Rate / Hour (₹)"
                  name="OvertimeRatePerHour"
                  value={formData.OvertimeRatePerHour}
                  onChange={handleInputChange}
                  helperText="Leave 0 if OT is not applicable"
                />
              </Grid>

              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="number"
                  label="Standard Working Hours / Day"
                  name="StandardWorkingHours"
                  value={formData.StandardWorkingHours}
                  onChange={handleInputChange}
                  helperText="Default: 8.00 hours"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <TextField
                  fullWidth
                  size="small"
                  type="date"
                  label="Date of Joining"
                  name="DateOfJoining"
                  value={formData.DateOfJoining}
                  onChange={handleInputChange}
                  InputLabelProps={{ shrink: true }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 4 }}>
                <Box sx={{ pt: 1 }}>
                  <FormControlLabel
                    control={
                      <Checkbox
                        name="IsActive"
                        checked={formData.IsActive}
                        onChange={handleInputChange}
                        color="success"
                      />
                    }
                    label={<Typography variant="body2" sx={{ fontWeight: 600 }}>Active Employee</Typography>}
                  />
                </Box>
              </Grid>
            </Grid>

            {/* Remarks */}
            <TextField
              fullWidth
              size="small"
              label="Remarks / Notes"
              name="Remarks"
              value={formData.Remarks}
              onChange={handleInputChange}
              multiline
              rows={2}
              placeholder="Bank details, emergency contacts, or notes"
            />
          </Box>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2.5 }}>
          <Button onClick={handleCloseDialog} sx={{ color: '#64748b' }}>
            Cancel
          </Button>
          <Button
            onClick={handleSubmit}
            variant="contained"
            sx={{
              backgroundColor: '#0F3B66',
              '&:hover': { backgroundColor: '#0A2540' },
              px: 3
            }}
          >
            {dialogMode === 'add' ? 'Create Employee' : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete Employee"
        message={`Are you sure you want to delete employee "${empToDelete?.EmployeeName}" (Bio ID: ${empToDelete?.BiometricCode || empToDelete?.EmployeeCode})?`}
      />
    </Box>
  );
};

export default EmployeeMaster;

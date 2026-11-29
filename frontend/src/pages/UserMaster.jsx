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
  Divider,
  Grid
} from '@mui/material';
import { 
  Add as AddIcon, 
  Search as SearchIcon, 
  Edit as EditIcon, 
  Delete as DeleteIcon,
  Home as HomeIcon,
  Visibility,
  VisibilityOff,
  FileDownload as ExportIcon,
  People as UsersIcon,
  CheckCircle as CheckIcon,
  Cancel as CancelIcon,
  Badge as EmployeeIcon
} from '@mui/icons-material';
import DeleteConfirmModal from '../components/common/DeleteConfirmModal';
import * as XLSX from 'xlsx';
import { MENU_STRUCTURE, getAllMenuPaths } from '../config/menuConfig';

const defaultForm = {
  Username: '',
  Password: '',
  MobileNo: '',
  UserRole: 'SUPERVISOR',
  IsActive: true,
  IsAdd: false,
  IsEdit: false,
  IsDelete: false,
  AllowedMenus: []
};

const UserMaster = () => {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [searchTerm, setSearchTerm] = useState('');
  const [sortConfig, setSortConfig] = useState({ key: 'UserId', direction: 'asc' });
  
  // Dialog States
  const [openDialog, setOpenDialog] = useState(false);
  const [dialogMode, setDialogMode] = useState('add'); // 'add' or 'edit'
  const [dialogError, setDialogError] = useState('');
  const [selectedUserId, setSelectedUserId] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  
  // Delete Confirm States
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [userToDelete, setUserToDelete] = useState(null);

  const [formData, setFormData] = useState(defaultForm);

  const fetchUsers = async () => {
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/users`);
      const data = await response.json();
      if (response.ok && Array.isArray(data)) {
        setUsers(data);
      } else {
        setUsers([]);
      }
      setLoading(false);
    } catch (error) {
      console.error('Error fetching users:', error);
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleChangePage = (event, newPage) => {
    setPage(newPage);
  };

  const handleChangeRowsPerPage = (event) => {
    setRowsPerPage(parseInt(event.target.value, 10));
    setPage(0);
  };

  // Filter users based on search
  const filteredUsers = users.filter(user => {
    const searchLower = searchTerm.toLowerCase();
    return (
      (user.Username && user.Username.toLowerCase().includes(searchLower)) ||
      (user.UserRole && user.UserRole.toLowerCase().includes(searchLower)) ||
      (user.MobileNo && user.MobileNo.includes(searchTerm))
    );
  });

  const handleSort = (key) => {
    let direction = 'asc';
    if (sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc';
    }
    setSortConfig({ key, direction });
  };

  const sortedUsers = [...filteredUsers].sort((a, b) => {
    if (a[sortConfig.key] < b[sortConfig.key]) {
      return sortConfig.direction === 'asc' ? -1 : 1;
    }
    if (a[sortConfig.key] > b[sortConfig.key]) {
      return sortConfig.direction === 'asc' ? 1 : -1;
    }
    return 0;
  });

  const handleOpenDialog = (mode, user = null) => {
    setDialogMode(mode);
    setDialogError('');
    setShowPassword(false);
    if (mode === 'edit' && user) {
      setSelectedUserId(user.UserId);
      const isAdmin = user.UserRole === 'ADMIN';
      setFormData({
        Username: user.Username,
        Password: user.Password || '',
        MobileNo: user.MobileNo || '',
        UserRole: user.UserRole || 'SUPERVISOR',
        IsActive: !!user.IsActive,
        IsAdd: isAdmin ? true : !!user.IsAdd,
        IsEdit: isAdmin ? true : !!user.IsEdit,
        IsDelete: isAdmin ? true : !!user.IsDelete,
        AllowedMenus: (user.AllowedMenus !== undefined && user.AllowedMenus !== null)
          ? (user.AllowedMenus ? user.AllowedMenus.split(',').map(s => s.trim()).filter(Boolean) : [])
          : getAllMenuPaths()
      });
    } else {
      setSelectedUserId(null);
      setFormData({
        ...defaultForm,
        AllowedMenus: getAllMenuPaths()
      });
    }
    setOpenDialog(true);
  };

  const handleCloseDialog = () => {
    setOpenDialog(false);
    setSelectedUserId(null);
    setDialogError('');
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    if (name === 'UserRole' && value === 'ADMIN') {
      setFormData(prev => ({
        ...prev,
        UserRole: value,
        IsAdd: true,
        IsEdit: true,
        IsDelete: true
      }));
    } else {
      setFormData(prev => ({
        ...prev,
        [name]: type === 'checkbox' ? checked : value
      }));
    }
  };

  const handleMenuToggle = (path) => {
    setFormData(prev => {
      const current = prev.AllowedMenus;
      if (current.includes(path)) {
        return { ...prev, AllowedMenus: current.filter(p => p !== path) };
      } else {
        return { ...prev, AllowedMenus: [...current, path] };
      }
    });
  };

  const handleSelectAllMenus = (select) => {
    setFormData(prev => ({
      ...prev,
      AllowedMenus: select ? getAllMenuPaths() : []
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.Username.trim()) {
      setDialogError('Username is required');
      return;
    }
    if (dialogMode === 'add' && !formData.Password.trim()) {
      setDialogError('Password is required for new users');
      return;
    }

    try {
      const url = dialogMode === 'add' 
        ? `${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/users` 
        : `${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/users/${selectedUserId}`;
      
      const method = dialogMode === 'add' ? 'POST' : 'PUT';
      
      const payload = {
        ...formData,
        AllowedMenus: Array.isArray(formData.AllowedMenus) ? formData.AllowedMenus.join(',') : ''
      };

      const response = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const result = await response.json();

      if (response.ok) {
        handleCloseDialog();
        fetchUsers();
      } else {
        setDialogError(result.message || 'Operation failed');
      }
    } catch (error) {
      console.error('Error submitting form:', error);
      setDialogError('Network or server error occurred');
    }
  };

  const handleDeleteClick = (user) => {
    setUserToDelete(user);
    setDeleteConfirmOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!userToDelete) return;
    try {
      const response = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/users/${userToDelete.UserId}`, {
        method: 'DELETE'
      });
      if (response.ok) {
        setDeleteConfirmOpen(false);
        setUserToDelete(null);
        fetchUsers();
      } else {
        const result = await response.json();
        alert(result.message || 'Error deleting user');
      }
    } catch (error) {
      console.error('Error deleting user:', error);
      alert('Network or server error occurred');
    }
  };

  const handleExportExcel = () => {
    const dataToExport = sortedUsers.map((user, index) => ({
      'Sr No': index + 1,
      'User ID': user.UserId,
      'Username': user.Username,
      'Role': user.UserRole,
      'Mobile No': user.MobileNo || '',
      'Can Add': user.IsAdd ? 'Yes' : 'No',
      'Can Edit': user.IsEdit ? 'Yes' : 'No',
      'Can Delete': user.IsDelete ? 'Yes' : 'No',
      'Status': user.IsActive ? 'Active' : 'Inactive'
    }));

    const ws = XLSX.utils.json_to_sheet(dataToExport);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Users');
    XLSX.writeFile(wb, `User_Master_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const canAdd = hasAddPermission('User Master') || hasAddPermission('Users');
  const canEdit = hasEditPermission('User Master') || hasEditPermission('Users');
  const canDelete = hasDeletePermission('User Master') || hasDeletePermission('Users');

  return (
    <Box sx={{ p: 3, backgroundColor: '#f8fafc', minHeight: '100vh' }}>
      {/* Header & Breadcrumb */}
      <Box sx={{ mb: 3 }}>
        <Breadcrumbs aria-label="breadcrumb" sx={{ mb: 1 }}>
          <MuiLink color="inherit" href="/dashboard" sx={{ display: 'flex', alignItems: 'center' }}>
            <HomeIcon sx={{ mr: 0.5 }} fontSize="inherit" />
            Dashboard
          </MuiLink>
          <Typography color="text.primary" sx={{ display: 'flex', alignItems: 'center', fontWeight: 600 }}>
            <UsersIcon sx={{ mr: 0.5 }} fontSize="inherit" />
            User Master
          </Typography>
        </Breadcrumbs>
        <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 2 }}>
          <Box>
            <Typography variant="h5" sx={{ fontWeight: 700, color: '#0F3B66' }}>
              User Master
            </Typography>
            <Typography variant="body2" color="text.secondary">
              Application user accounts and login access permissions for FRM ERP
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', gap: 1.5 }}>
            <Button
              variant="outlined"
              href="/dashboard/employees"
              startIcon={<EmployeeIcon />}
              sx={{ borderColor: '#0F3B66', color: '#0F3B66', fontWeight: 600 }}
            >
              Go to Employee Master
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
                Add User
              </Button>
            )}
          </Box>
        </Box>
      </Box>

      {/* Main Table Paper */}
      <Paper sx={{ border: '1px solid #e2e8f0', borderRadius: 2, overflow: 'hidden', boxShadow: 'none' }}>
        <Toolbar sx={{ p: 2, backgroundColor: '#fff', borderBottom: '1px solid #f1f5f9' }}>
          <TextField
            size="small"
            placeholder="Search by username, role, mobile..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            slotProps={{
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchIcon fontSize="small" sx={{ color: '#94a3b8' }} />
                  </InputAdornment>
                )
              }
            }}
            sx={{ minWidth: 320, maxWidth: 450 }}
          />
        </Toolbar>

        <TableContainer sx={{ maxHeight: 'calc(100vh - 280px)' }}>
          <Table stickyHeader size="small">
            <TableHead>
              <TableRow sx={{ backgroundColor: '#f8fafc' }}>
                <TableCell sx={{ fontWeight: 700, color: '#334155', width: 80 }}>
                  <TableSortLabel
                    active={sortConfig.key === 'UserId'}
                    direction={sortConfig.direction}
                    onClick={() => handleSort('UserId')}
                  >
                    User ID
                  </TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155' }}>
                  <TableSortLabel
                    active={sortConfig.key === 'Username'}
                    direction={sortConfig.direction}
                    onClick={() => handleSort('Username')}
                  >
                    Username
                  </TableSortLabel>
                </TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155' }}>Role</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155' }}>Mobile</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155', textAlign: 'center' }}>Can Add</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155', textAlign: 'center' }}>Can Edit</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155', textAlign: 'center' }}>Can Delete</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155', textAlign: 'center' }}>Status</TableCell>
                <TableCell sx={{ fontWeight: 700, color: '#334155', textAlign: 'center', width: 100 }}>Actions</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={9} sx={{ textAlign: 'center', py: 4 }}>
                    <Typography variant="body2" color="text.secondary">Loading users...</Typography>
                  </TableCell>
                </TableRow>
              ) : sortedUsers.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={9} sx={{ textAlign: 'center', py: 4 }}>
                    <Typography variant="body2" color="text.secondary">No application users found.</Typography>
                  </TableCell>
                </TableRow>
              ) : (
                sortedUsers
                  .slice(page * rowsPerPage, page * rowsPerPage + rowsPerPage)
                  .map((user) => (
                    <TableRow key={user.UserId} hover sx={{ '&:last-child td, &:last-child th': { border: 0 } }}>
                      <TableCell sx={{ fontWeight: 700, color: '#0F3B66' }}>
                        #{user.UserId}
                      </TableCell>
                      <TableCell sx={{ fontWeight: 600, color: '#1e293b' }}>
                        {user.Username}
                      </TableCell>
                      <TableCell>
                        <Chip 
                          label={user.UserRole || 'SUPERVISOR'} 
                          size="small" 
                          color={user.UserRole === 'ADMIN' ? 'error' : user.UserRole === 'MANAGER' ? 'primary' : 'default'}
                          sx={{ fontSize: '0.72rem', height: 20, fontWeight: 700 }}
                        />
                      </TableCell>
                      <TableCell sx={{ color: '#64748b' }}>
                        {user.MobileNo || '-'}
                      </TableCell>
                      <TableCell sx={{ textAlign: 'center' }}>
                        {user.IsAdd ? <CheckIcon sx={{ color: '#16a34a', fontSize: 18 }} /> : <CancelIcon sx={{ color: '#cbd5e1', fontSize: 18 }} />}
                      </TableCell>
                      <TableCell sx={{ textAlign: 'center' }}>
                        {user.IsEdit ? <CheckIcon sx={{ color: '#16a34a', fontSize: 18 }} /> : <CancelIcon sx={{ color: '#cbd5e1', fontSize: 18 }} />}
                      </TableCell>
                      <TableCell sx={{ textAlign: 'center' }}>
                        {user.IsDelete ? <CheckIcon sx={{ color: '#16a34a', fontSize: 18 }} /> : <CancelIcon sx={{ color: '#cbd5e1', fontSize: 18 }} />}
                      </TableCell>
                      <TableCell sx={{ textAlign: 'center' }}>
                        <Chip 
                          label={user.IsActive ? 'Active' : 'Inactive'} 
                          size="small" 
                          color={user.IsActive ? 'success' : 'default'}
                          sx={{ fontSize: '0.7rem', height: 20 }}
                        />
                      </TableCell>
                      <TableCell sx={{ textAlign: 'center' }}>
                        <Box sx={{ display: 'flex', justifyContent: 'center', gap: 0.5 }}>
                          {canEdit && (
                            <Tooltip title="Edit User">
                              <IconButton size="small" onClick={() => handleOpenDialog('edit', user)} sx={{ color: '#0284c7' }}>
                                <EditIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                          {canDelete && user.Username.toLowerCase() !== 'admin' && (
                            <Tooltip title="Delete User">
                              <IconButton size="small" onClick={() => handleDeleteClick(user)} sx={{ color: '#ef4444' }}>
                                <DeleteIcon fontSize="small" />
                              </IconButton>
                            </Tooltip>
                          )}
                        </Box>
                      </TableCell>
                    </TableRow>
                  ))
              )}
            </TableBody>
          </Table>
        </TableContainer>

        <TablePagination
          rowsPerPageOptions={[10, 25, 50, 100]}
          component="div"
          count={sortedUsers.length}
          rowsPerPage={rowsPerPage}
          page={page}
          onPageChange={handleChangePage}
          onRowsPerPageChange={handleChangeRowsPerPage}
        />
      </Paper>

      {/* Add / Edit User Dialog */}
      <Dialog open={openDialog} onClose={handleCloseDialog} maxWidth="md" fullWidth>
        <DialogTitle sx={{ backgroundColor: '#0F3B66', color: '#fff', fontWeight: 700 }}>
          {dialogMode === 'add' ? 'Add New Application User' : `Edit User: ${formData.Username}`}
        </DialogTitle>
        <DialogContent sx={{ p: 3, mt: 1 }}>
          {dialogError && <Alert severity="error" sx={{ mb: 2 }}>{dialogError}</Alert>}

          <Box component="form" sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
            {/* Section 1: User Credentials */}
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0F3B66', textTransform: 'uppercase', letterSpacing: 0.5 }}>
              1. User Credentials & Role
            </Typography>
            <Grid container spacing={2}>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField 
                  label="Username *" 
                  name="Username" 
                  value={formData.Username} 
                  onChange={handleInputChange} 
                  fullWidth 
                  size="small" 
                  required 
                  disabled={dialogMode === 'edit' && formData.Username.toLowerCase() === 'admin'}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField 
                  label={dialogMode === 'edit' ? 'Password (leave blank to keep current)' : 'Password *'} 
                  name="Password" 
                  value={formData.Password} 
                  onChange={handleInputChange} 
                  type={showPassword ? 'text' : 'password'} 
                  fullWidth 
                  size="small" 
                  required={dialogMode === 'add'}
                  slotProps={{
                    input: {
                      endAdornment: (
                        <InputAdornment position="end">
                          <IconButton
                            aria-label="toggle password visibility"
                            onClick={() => setShowPassword((prev) => !prev)}
                            onMouseDown={(e) => e.preventDefault()}
                            edge="end"
                            size="small"
                            sx={{ p: 0.5, color: '#64748b' }}
                          >
                            {showPassword ? <VisibilityOff fontSize="small" /> : <Visibility fontSize="small" />}
                          </IconButton>
                        </InputAdornment>
                      )
                    }
                  }}
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField 
                  label="Mobile No" 
                  name="MobileNo" 
                  value={formData.MobileNo} 
                  onChange={handleInputChange} 
                  fullWidth 
                  size="small" 
                  placeholder="10-digit mobile"
                />
              </Grid>
              <Grid size={{ xs: 12, sm: 6 }}>
                <TextField 
                  label="System Role *" 
                  name="UserRole" 
                  value={formData.UserRole} 
                  onChange={handleInputChange} 
                  select 
                  fullWidth 
                  size="small"
                >
                  <MenuItem value="ADMIN">ADMIN</MenuItem>
                  <MenuItem value="MANAGER">MANAGER</MenuItem>
                  <MenuItem value="SUPERVISOR">SUPERVISOR</MenuItem>
                  <MenuItem value="ACCOUNTANT">ACCOUNTANT</MenuItem>
                </TextField>
              </Grid>
            </Grid>

            {/* Section 2: Permissions & Account Status */}
            <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0F3B66', textTransform: 'uppercase', letterSpacing: 0.5, mt: 1 }}>
              2. Permissions & Account Status
            </Typography>
            <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap', p: 1.5, bgcolor: '#f8fafc', borderRadius: 1.5, border: '1px solid #e2e8f0' }}>
              <FormControlLabel
                control={<Checkbox name="IsActive" checked={formData.IsActive} onChange={handleInputChange} color="success" />}
                label={<Typography variant="body2" sx={{ fontWeight: 600 }}>Active Account</Typography>}
              />
              <FormControlLabel
                control={<Checkbox name="IsAdd" checked={formData.UserRole === 'ADMIN' ? true : formData.IsAdd} onChange={handleInputChange} disabled={formData.UserRole === 'ADMIN'} />}
                label="Can Add Data"
              />
              <FormControlLabel
                control={<Checkbox name="IsEdit" checked={formData.UserRole === 'ADMIN' ? true : formData.IsEdit} onChange={handleInputChange} disabled={formData.UserRole === 'ADMIN'} />}
                label="Can Edit Data"
              />
              <FormControlLabel
                control={<Checkbox name="IsDelete" checked={formData.UserRole === 'ADMIN' ? true : formData.IsDelete} onChange={handleInputChange} disabled={formData.UserRole === 'ADMIN'} />}
                label="Can Delete Data"
              />
            </Box>

            {/* Section 3: Navigation Menu Access Permissions */}
            <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mt: 1 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, color: '#0F3B66', textTransform: 'uppercase', letterSpacing: 0.5 }}>
                3. Sidebar Menu Access Permissions
              </Typography>
              <Box sx={{ display: 'flex', gap: 1 }}>
                <Button size="small" onClick={() => handleSelectAllMenus(true)} disabled={formData.UserRole === 'ADMIN'} sx={{ fontSize: '0.75rem', p: 0.5 }}>
                  Select All
                </Button>
                <Button size="small" onClick={() => handleSelectAllMenus(false)} disabled={formData.UserRole === 'ADMIN'} sx={{ fontSize: '0.75rem', p: 0.5, color: '#ef4444' }}>
                  Clear All
                </Button>
              </Box>
            </Box>

            <Paper sx={{ p: 2, border: '1px solid #e2e8f0', borderRadius: 1.5, maxHeight: 250, overflowY: 'auto', bgcolor: formData.UserRole === 'ADMIN' ? '#f8fafc' : '#fafafa' }}>
              {MENU_STRUCTURE.map((section, idx) => {
                if (section.adminOnly) return null;

                const renderCheckbox = (item) => {
                  if (!item || !item.path) return null;
                  return (
                    <FormControlLabel
                      key={item.path}
                      control={
                        <Checkbox
                          size="small"
                          checked={formData.UserRole === 'ADMIN' || formData.AllowedMenus.includes(item.path)}
                          onChange={() => handleMenuToggle(item.path)}
                          disabled={formData.UserRole === 'ADMIN'}
                          sx={{ padding: '4px' }}
                        />
                      }
                      label={<Typography variant="caption" sx={{ color: '#334155', fontSize: '0.82rem' }}>{item.title}</Typography>}
                      sx={{ minWidth: '160px', m: 0, mr: 2 }}
                    />
                  );
                };

                return (
                  <Box key={section.id || section.path || idx} sx={{ mb: 1.5 }}>
                    <Typography variant="caption" sx={{ fontWeight: 700, color: '#0F3B66', textTransform: 'uppercase' }}>
                      {section.title}
                    </Typography>
                    <Box sx={{ display: 'flex', flexWrap: 'wrap', ml: 1, mt: 0.5 }}>
                      {section.path && renderCheckbox(section)}
                      {Array.isArray(section.children) && section.children.map(renderCheckbox)}
                      {Array.isArray(section.groups) && section.groups.map(group => (
                        <Box key={group.groupTitle} sx={{ width: '100%', mt: 0.5 }}>
                          <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748b' }}>
                            {group.groupTitle}
                          </Typography>
                          <Box sx={{ display: 'flex', flexWrap: 'wrap', ml: 1 }}>
                            {Array.isArray(group.children) && group.children.map(renderCheckbox)}
                          </Box>
                        </Box>
                      ))}
                    </Box>
                  </Box>
                );
              })}
            </Paper>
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
            {dialogMode === 'add' ? 'Create User' : 'Save Changes'}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Modal */}
      <DeleteConfirmModal
        open={deleteConfirmOpen}
        onClose={() => setDeleteConfirmOpen(false)}
        onConfirm={handleConfirmDelete}
        title="Delete User"
        message={`Are you sure you want to delete user account "${userToDelete?.Username}"?`}
      />
    </Box>
  );
};

export default UserMaster;

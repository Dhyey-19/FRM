import React, { useState, useEffect } from 'react';
import {
  Dialog, DialogTitle, DialogContent, DialogActions,
  Button, TextField, Grid, Alert, MenuItem, FormControl, InputLabel, Select,
  IconButton, Typography, Box
} from '@mui/material';
import { Close as CloseIcon, PersonAdd as PersonAddIcon } from '@mui/icons-material';

const indianStates = [
  'Andaman and Nicobar Islands', 'Andhra Pradesh', 'Arunachal Pradesh', 'Assam',
  'Bihar', 'Chandigarh', 'Chhattisgarh', 'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi', 'Goa', 'Gujarat', 'Haryana', 'Himachal Pradesh', 'Jammu and Kashmir',
  'Jharkhand', 'Karnataka', 'Kerala', 'Ladakh', 'Lakshadweep', 'Madhya Pradesh',
  'Maharashtra', 'Manipur', 'Meghalaya', 'Mizoram', 'Nagaland', 'Odisha', 'Puducherry',
  'Punjab', 'Rajasthan', 'Sikkim', 'Tamil Nadu', 'Telangana', 'Tripura', 'Uttar Pradesh',
  'Uttarakhand', 'West Bengal'
];

const initialForm = {
  LedgerName: '',
  AccountGroupID: '',
  MobileNo: '',
  GSTIN: '',
  PAN: '',
  UdhyamNo: '',
  Address: '',
  City: '',
  State: '',
  Pincode: '',
  PaymentTerm: '',
  DeliveryDays: ''
};

/**
 * Reusable Quick-Add Account Name / Ledger dialog for transaction pages
 * (Purchase Order, Sales Order, Purchase, Sales, Sub-Contract).
 */
const QuickAddLedgerModal = ({ open, onClose, onSuccess, defaultGroupHint = '' }) => {
  const [formData, setFormData] = useState(initialForm);
  const [accountGroups, setAccountGroups] = useState([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    setError('');
    setFormData(initialForm);

    const loadGroups = async () => {
      try {
        const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/account-groups`);
        const data = await res.json();
        if (res.ok && Array.isArray(data)) {
          setAccountGroups(data);
          let defaultGroup = null;
          if (defaultGroupHint) {
            const hint = defaultGroupHint.toLowerCase();
            defaultGroup = data.find(g => (g.GroupName || '').toLowerCase().includes(hint));
          }
          if (!defaultGroup && data.length > 0) {
            defaultGroup = data[0];
          }
          if (defaultGroup) {
            setFormData(prev => ({ ...prev, AccountGroupID: defaultGroup.Id }));
          }
        }
      } catch (err) {
        console.error('Error fetching account groups:', err);
      }
    };

    loadGroups();
  }, [open, defaultGroupHint]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleSave = async () => {
    const cleanName = (formData.LedgerName || '').trim();
    if (!cleanName || !formData.AccountGroupID) {
      setError('Account Name and Account Group are required.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const res = await fetch(`${import.meta.env.VITE_API_URL || 'http://localhost:5000/api'}/ledgers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          LedgerName: cleanName
        })
      });
      const data = await res.json();
      if (res.ok) {
        if (onSuccess) {
          await onSuccess(cleanName);
        }
        onClose();
      } else {
        setError(data.message || 'Error creating account');
      }
    } catch (err) {
      console.error('Error saving quick ledger:', err);
      setError('Network error. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onClose={(event, reason) => {
        if (reason !== 'backdropClick' && !saving) onClose();
      }}
      maxWidth="sm"
      fullWidth
      PaperProps={{ sx: { borderRadius: 2 } }}
    >
      <DialogTitle sx={{ bgcolor: '#0F3B66', color: 'white', display: 'flex', alignItems: 'center', justifyContent: 'space-between', py: 1.5 }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
          <PersonAddIcon fontSize="small" />
          <Typography variant="h6" fontWeight={700} fontSize="1rem">
            Add New Account Name
          </Typography>
        </Box>
        <IconButton size="small" sx={{ color: 'white' }} onClick={onClose} disabled={saving}>
          <CloseIcon fontSize="small" />
        </IconButton>
      </DialogTitle>
      <DialogContent dividers sx={{ pt: 2 }}>
        {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
        <Grid container spacing={1.75}>
          <Grid size={{ xs: 12, sm: 7 }}>
            <TextField
              label="Account Name"
              name="LedgerName"
              value={formData.LedgerName}
              onChange={handleChange}
              size="small"
              fullWidth
              required
              autoFocus
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 5 }}>
            <FormControl size="small" fullWidth required>
              <InputLabel>Account Group</InputLabel>
              <Select
                name="AccountGroupID"
                value={formData.AccountGroupID}
                label="Account Group"
                onChange={handleChange}
              >
                {accountGroups.map(g => (
                  <MenuItem key={g.Id} value={g.Id}>{g.GroupName}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Mobile No"
              name="MobileNo"
              value={formData.MobileNo}
              onChange={handleChange}
              size="small"
              fullWidth
              inputProps={{ maxLength: 10 }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="GSTIN"
              name="GSTIN"
              value={formData.GSTIN}
              onChange={handleChange}
              size="small"
              fullWidth
              inputProps={{ style: { textTransform: 'uppercase' }, maxLength: 15 }}
            />
          </Grid>
          <Grid size={{ xs: 12 }}>
            <TextField
              label="Address"
              name="Address"
              value={formData.Address}
              onChange={handleChange}
              size="small"
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="City"
              name="City"
              value={formData.City}
              onChange={handleChange}
              size="small"
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <FormControl size="small" fullWidth>
              <InputLabel>State</InputLabel>
              <Select
                name="State"
                value={formData.State}
                label="State"
                onChange={handleChange}
              >
                <MenuItem value=""><em>None</em></MenuItem>
                {indianStates.map(st => (
                  <MenuItem key={st} value={st}>{st}</MenuItem>
                ))}
              </Select>
            </FormControl>
          </Grid>
          <Grid size={{ xs: 12, sm: 4 }}>
            <TextField
              label="Pincode"
              name="Pincode"
              value={formData.Pincode}
              onChange={handleChange}
              size="small"
              fullWidth
              inputProps={{ maxLength: 10 }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="PAN"
              name="PAN"
              value={formData.PAN}
              onChange={handleChange}
              size="small"
              fullWidth
              inputProps={{ style: { textTransform: 'uppercase' }, maxLength: 15 }}
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Udhyam No"
              name="UdhyamNo"
              value={formData.UdhyamNo}
              onChange={handleChange}
              size="small"
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="Credit Days"
              name="PaymentTerm"
              type="number"
              value={formData.PaymentTerm}
              onChange={handleChange}
              size="small"
              fullWidth
            />
          </Grid>
          <Grid size={{ xs: 12, sm: 6 }}>
            <TextField
              label="POD Delivery Days"
              name="DeliveryDays"
              type="number"
              value={formData.DeliveryDays}
              onChange={handleChange}
              size="small"
              fullWidth
            />
          </Grid>
        </Grid>
      </DialogContent>
      <DialogActions sx={{ px: 3, py: 1.5 }}>
        <Button onClick={onClose} color="inherit" disabled={saving}>Cancel</Button>
        <Button onClick={handleSave} variant="contained" color="primary" disabled={saving} sx={{ fontWeight: 600 }}>
          {saving ? 'Saving...' : 'Save Account'}
        </Button>
      </DialogActions>
    </Dialog>
  );
};

export default QuickAddLedgerModal;

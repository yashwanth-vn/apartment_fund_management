import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { api, apiError } from '../services/api';
import { Input } from './ui/Input';
import { Button } from './ui/Button';
import type { User } from '../types';
import { PASSWORD_RULES, passwordProblem } from '../lib/password';

interface Props {
  onDone: (user: User) => void;
  onCancel?: () => void;
  submitLabel?: string;
}

/** Current/new/confirm password form that calls /auth/change-password. */
export const PasswordForm: React.FC<Props> = ({ onDone, onCancel, submitLabel = 'Update Password' }) => {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setMessage('');
    setError('');
    if (newPassword !== confirmPassword) return setError('New passwords do not match');
    const problem = passwordProblem(newPassword);
    if (problem) return setError(problem);

    setSubmitting(true);
    try {
      const res = await api.post('/auth/change-password', {
        current_password: currentPassword,
        new_password: newPassword,
      });
      setMessage('Password updated successfully!');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      onDone(res.data);
    } catch (err) {
      setError(apiError(err, 'Failed to change password'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {message && (
        <div className="p-3 bg-emerald-500/10 border border-emerald-500/20 rounded-xl text-xs text-emerald-400 font-medium flex items-center gap-1.5">
          <CheckCircle2 size={16} /> {message}
        </div>
      )}
      {error && (
        <div className="p-3 bg-rose-500/10 border border-rose-500/20 rounded-xl text-xs text-rose-400 font-medium">{error}</div>
      )}
      <Input label="Current Password" type="password" autoComplete="current-password" value={currentPassword}
        onChange={(e) => setCurrentPassword(e.target.value)} required />
      <Input label="New Password" type="password" autoComplete="new-password" value={newPassword}
        onChange={(e) => setNewPassword(e.target.value)} required />
      <Input label="Confirm New Password" type="password" autoComplete="new-password" value={confirmPassword}
        onChange={(e) => setConfirmPassword(e.target.value)} required />
      <p className="text-[11px] text-slate-400">{PASSWORD_RULES}</p>
      <div className="pt-2 flex justify-end space-x-3">
        {onCancel && <Button variant="secondary" onClick={onCancel} type="button">Cancel</Button>}
        <Button type="submit" disabled={submitting}>{submitting ? 'Updating...' : submitLabel}</Button>
      </div>
    </form>
  );
};

// Mirrors backend/app/core/security.py validate_password_strength
export const PASSWORD_RULES = 'At least 8 characters, with at least one letter and one number.';

export function passwordProblem(pw: string): string | null {
  if (pw.length < 8) return 'Password must be at least 8 characters';
  if (!/[A-Za-z]/.test(pw)) return 'Password must contain a letter';
  if (!/[0-9]/.test(pw)) return 'Password must contain a number';
  return null;
}

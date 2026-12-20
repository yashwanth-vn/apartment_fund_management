export type UserRole = 'super_admin' | 'apartment_admin' | 'treasurer' | 'viewer' | 'house_owner';
export type ApartmentStatus = 'active' | 'suspended';
export type OccupancyStatus = 'occupied' | 'vacant' | 'rented';
export type HouseStatus = 'active' | 'inactive';
export type PaymentMode = 'cash' | 'upi' | 'bank_transfer' | 'cheque';
export type ExpenseStatus = 'unsettled' | 'settled';
export type SettlementStatus = 'completed' | 'reversed';
export type PaymentRequestStatus = 'pending' | 'approved' | 'rejected';
export type LedgerEntryType = 'contribution' | 'opening_balance' | 'settlement' | 'refund' | 'adjustment';

export interface User {
  id: number;
  email: string;
  full_name: string;
  role: UserRole;
  apartment_id?: number | null;
  house_id?: number | null;
  house_number?: string | null;
  balance?: number;
  phone?: string | null;
  status?: string;
  apartment_name?: string | null;
  must_change_password?: boolean;
  permissions?: string[];
  last_login_at?: string | null;
  temporary_password?: string | null;
}

export interface ManagedUser {
  id: number;
  apartment_id?: number | null;
  email: string;
  role: UserRole;
  full_name: string;
  phone?: string | null;
  status: 'active' | 'inactive';
  must_change_password: boolean;
  last_login_at?: string | null;
  house_id?: number | null;
  house_number?: string | null;
  created_at: string;
}

export interface UserCredential {
  user: ManagedUser;
  temporary_password: string;
}

export interface AuditLog {
  id: number;
  apartment_id?: number | null;
  user_id?: number | null;
  user_name?: string | null;
  action: string;
  target_entity: string;
  details?: string | null;
  timestamp: string;
}

export interface Apartment {
  id: number;
  name: string;
  code: string;
  logo_url?: string | null;
  address: string;
  contact_email: string;
  contact_phone: string;
  upi_id?: string | null;
  upi_payee_name?: string | null;
  status: ApartmentStatus;
  created_at: string;
}

export interface House {
  id: number;
  apartment_id: number;
  house_number: string;
  block?: string | null;
  floor?: number | null;
  owner_id?: number | null;
  owner_name?: string | null;
  owner_email?: string | null;
  occupancy_status: OccupancyStatus;
  status: HouseStatus;
  balance: number;
  created_at: string;
  temporary_password?: string | null;
}

export interface Contribution {
  id: number;
  apartment_id: number;
  house_id: number;
  house_number: string;
  owner_id?: number | null;
  owner_name?: string | null;
  amount: number;
  payment_mode: PaymentMode;
  reference_number?: string | null;
  receipt_url?: string | null;
  payment_date: string;
  remarks?: string | null;
  ledger_entry_id?: number | null;
  reversed_at?: string | null;
  reversal_reason?: string | null;
  created_at: string;
}

export interface ExpenseCategory {
  id: number;
  apartment_id: number;
  name: string;
  description?: string | null;
  is_default: boolean;
  created_at: string;
}

export interface Expense {
  id: number;
  apartment_id: number;
  category_id: number;
  category_name: string;
  description: string;
  amount: number;
  paid_to: string;
  receipt_url?: string | null;
  expense_date: string;
  remarks?: string | null;
  status: ExpenseStatus;
  settlement_id?: number | null;
  created_at: string;
}

export interface SettlementPreview {
  pending_expenses_count: number;
  total_amount: number;
  active_houses_count: number;
  per_house_share: number;
  houses_with_extra_cent: number;
  expense_ids: number[];
}

export interface Settlement {
  id: number;
  apartment_id: number;
  settlement_number: string;
  settlement_date: string;
  total_amount: number;
  active_houses_count: number;
  per_house_share: number;
  status: SettlementStatus;
  created_at: string;
  reversed_at?: string | null;
}

export interface LedgerEntry {
  id: number;
  apartment_id: number;
  house_id: number;
  house_number: string;
  entry_type: LedgerEntryType;
  debit_amount: number;
  credit_amount: number;
  running_balance: number;
  description: string;
  reference_id?: number | null;
  reference_type?: string | null;
  transaction_date: string;
  created_at: string;
}

export interface Notice {
  id: number;
  apartment_id: number;
  title: string;
  content: string;
  is_pinned: boolean;
  created_at: string;
  updated_at: string;
}

export interface DashboardStats {
  current_fund_balance: number;
  total_contributions: number;
  total_settled_expenses: number;
  total_pending_expenses: number;
  total_houses: number;
  category_breakdown: { category: string; total: number }[];
}

export interface OwnerStatement {
  house_number: string;
  block?: string | null;
  floor?: number | null;
  owner_name: string;
  owner_email: string;
  current_balance: number;
  ledger_entries: {
    id: number;
    date: string;
    type: string;
    description: string;
    debit: number;
    credit: number;
    running_balance: number;
  }[];
}

export interface PaymentRequest {
  id: number;
  house_id: number;
  house_number: string;
  submitted_by_name?: string | null;
  amount: number;
  utr: string;
  payment_date: string;
  note?: string | null;
  status: PaymentRequestStatus;
  contribution_id?: number | null;
  reviewed_by_name?: string | null;
  reviewed_at?: string | null;
  rejection_reason?: string | null;
  created_at: string;
}

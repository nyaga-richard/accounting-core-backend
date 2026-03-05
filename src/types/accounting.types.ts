// src/types/accounting.types.ts

export enum AccountType {
  ASSET = 'asset',
  LIABILITY = 'liability',
  EQUITY = 'equity',
  REVENUE = 'revenue',
  EXPENSE = 'expense'
}

export enum NormalBalance {
  DEBIT = 'debit',
  CREDIT = 'credit'
}

export interface AccountCodeSegment {
  name: string;
  length: number;
  padding?: 'left' | 'right';
  padChar?: string;
  description?: string;
}

export interface AccountStructure {
  id: string;
  name: string;
  segments: AccountCodeSegment[];
  separator: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface Account {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  normalBalance: NormalBalance;
  description?: string;
  isActive: boolean;
  isHeader: boolean;  // Header accounts can't post transactions directly
  parentId?: string;
  level: number;
  path: string;
  metadata?: Record<string, any>;
  createdAt: Date;
  updatedAt: Date;
}

export interface LedgerEntry {
  id: string;
  transactionId: string;
  entryNumber: number;  // Sequential number within transaction
  date: Date;
  accountId: string;
  accountCode: string;
  debitAmount: number;
  creditAmount: number;
  description?: string;
  reference?: string;
  createdBy?: string;
  createdAt: Date;
  metadata?: Record<string, any>;
}

export interface JournalEntry {
  id: string;
  transactionId: string;
  date: Date;
  description: string;
  reference?: string;
  entries: LedgerEntry[];
  createdBy?: string;
  createdAt: Date;
  metadata?: Record<string, any>;
}

export interface AccountBalance {
  accountId: string;
  accountCode: string;
  period: string;  // YYYY-MM
  openingBalance: number;
  debitSum: number;
  creditSum: number;
  closingBalance: number;
  lastCalculatedAt: Date;
}
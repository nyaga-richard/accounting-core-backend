// src/services/ledger-engine.service.ts

import { Transaction as DbTransaction, Op } from 'sequelize';
import { sequelize } from '../config/database';
import { LedgerEntry, LedgerEntryCreationAttributes } from '../models/ledger-entry.model';
import { Account } from '../models/account.model';
import { v4 as uuidv4 } from 'uuid';
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'ledger-error.log', level: 'error' }),
    new winston.transports.File({ filename: 'ledger.log' })
  ]
});

export interface PostingEntry {
  accountId: string;
  debit?: number;
  credit?: number;
  description?: string;
}

export interface JournalPosting {
  date: Date;
  description: string;
  reference?: string;
  entries: PostingEntry[];
  createdBy?: string;
  metadata?: Record<string, any>;
}

export interface PostedTransaction {
  transactionId: string;
  entries: LedgerEntry[];
  date: Date;
  description: string;
  reference?: string;
}

export class LedgerEngine {
  
  /**
   * Post a journal entry with double-entry validation
   */
  async postJournalEntry(posting: JournalPosting): Promise<PostedTransaction> {
    // Validate entries
    this.validatePosting(posting);
    
    // Start a database transaction
    const dbTransaction = await sequelize.transaction();
    
    try {
      // Verify all accounts exist and are active
      await this.verifyAccounts(posting.entries, dbTransaction);
      
      // Generate transaction ID
      const transactionId = uuidv4();
      
      // Create ledger entries
      const ledgerEntries = await this.createLedgerEntries(
        transactionId,
        posting,
        dbTransaction
      );
      
      // Verify the transaction balances (double-entry check)
      this.verifyTransactionBalance(ledgerEntries);
      
      // Commit the transaction
      await dbTransaction.commit();
      
      logger.info(`Posted journal entry: ${transactionId}`, {
        transactionId,
        entryCount: ledgerEntries.length,
        totalDebit: ledgerEntries.reduce((sum, e) => sum + Number(e.debitAmount), 0)
      });
      
      return {
        transactionId,
        entries: ledgerEntries,
        date: posting.date,
        description: posting.description,
        reference: posting.reference
      };
      
    } catch (error) {
      // Rollback on error
      await dbTransaction.rollback();
      logger.error('Failed to post journal entry:', error);
      throw error;
    }
  }

  /**
   * Validate posting structure
   */
  private validatePosting(posting: JournalPosting): void {
    if (!posting.date) {
      throw new Error('Posting date is required');
    }
    
    if (!posting.description) {
      throw new Error('Posting description is required');
    }
    
    if (!posting.entries || posting.entries.length < 2) {
      throw new Error('Journal entry must have at least 2 entries');
    }
    
    // Check each entry has at least one amount
    posting.entries.forEach((entry, index) => {
      const hasDebit = entry.debit !== undefined && entry.debit > 0;
      const hasCredit = entry.credit !== undefined && entry.credit > 0;
      
      if (!hasDebit && !hasCredit) {
        throw new Error(`Entry ${index} must have either debit or credit amount`);
      }
      
      if (hasDebit && hasCredit) {
        throw new Error(`Entry ${index} cannot have both debit and credit`);
      }
      
      if (!entry.accountId) {
        throw new Error(`Entry ${index} must have an account ID`);
      }
    });
  }

  /**
   * Verify all accounts exist and are valid for posting
   */
  private async verifyAccounts(
    entries: PostingEntry[],
    transaction: DbTransaction
  ): Promise<void> {
    const accountIds = [...new Set(entries.map(e => e.accountId))];
    
    const accounts = await Account.findAll({
      where: { id: { [Op.in]: accountIds } },
      transaction
    });
    
    if (accounts.length !== accountIds.length) {
      const foundIds = accounts.map(a => a.id);
      const missingIds = accountIds.filter(id => !foundIds.includes(id));
      throw new Error(`Accounts not found: ${missingIds.join(', ')}`);
    }
    
    // Check for header accounts (can't post to them)
    const headerAccounts = accounts.filter(a => a.isHeader);
    if (headerAccounts.length > 0) {
      throw new Error(`Cannot post to header accounts: ${headerAccounts.map(a => a.code).join(', ')}`);
    }
    
    // Check for inactive accounts
    const inactiveAccounts = accounts.filter(a => !a.isActive);
    if (inactiveAccounts.length > 0) {
      throw new Error(`Cannot post to inactive accounts: ${inactiveAccounts.map(a => a.code).join(', ')}`);
    }
  }

  /**
   * Create ledger entries in the database
   */
  private async createLedgerEntries(
    transactionId: string,
    posting: JournalPosting,
    dbTransaction: DbTransaction
  ): Promise<LedgerEntry[]> {
    const entries: LedgerEntryCreationAttributes[] = [];
    
    // Fetch account codes for all entries
    const accounts = await Account.findAll({
      where: { id: { [Op.in]: posting.entries.map(e => e.accountId) } },
      transaction: dbTransaction
    });
    
    const accountMap = new Map(accounts.map(a => [a.id, a]));
    
    // Build entries
    posting.entries.forEach((entry, index) => {
      const account = accountMap.get(entry.accountId);
      if (!account) {
        throw new Error(`Account not found: ${entry.accountId}`);
      }
      
      entries.push({
        transactionId,
        entryNumber: index + 1,
        date: posting.date,
        accountId: entry.accountId,
        accountCode: account.code,
        debitAmount: entry.debit || 0,
        creditAmount: entry.credit || 0,
        description: entry.description || posting.description,
        reference: posting.reference,
        createdBy: posting.createdBy,
        metadata: posting.metadata
      });
    });
    
    // Bulk create entries
    return await LedgerEntry.bulkCreate(entries, { 
      transaction: dbTransaction,
      returning: true 
    });
  }

  /**
   * Verify that total debits equal total credits
   */
  private verifyTransactionBalance(entries: LedgerEntry[]): void {
    const totalDebits = entries.reduce((sum, e) => sum + Number(e.debitAmount), 0);
    const totalCredits = entries.reduce((sum, e) => sum + Number(e.creditAmount), 0);
    
    // Use a small epsilon for floating point comparison
    const epsilon = 0.0001;
    if (Math.abs(totalDebits - totalCredits) > epsilon) {
      throw new Error(
        `Transaction does not balance. Debits: ${totalDebits}, Credits: ${totalCredits}`
      );
    }
    
    logger.debug('Transaction balance verified', { totalDebits, totalCredits });
  }

  /**
   * Get account balance as of a specific date
   */
  async getAccountBalance(
    accountId: string,
    asOfDate: Date = new Date()
  ): Promise<number> {
    const result = await LedgerEntry.findAll({
      where: {
        accountId,
        date: { [Op.lte]: asOfDate }
      },
      attributes: [
        [sequelize.fn('SUM', sequelize.col('debit_amount')), 'totalDebits'],
        [sequelize.fn('SUM', sequelize.col('credit_amount')), 'totalCredits']
      ],
      raw: true
    });
    
    const totalDebits = Number((result[0] as any).totalDebits || 0);
    const totalCredits = Number((result[0] as any).totalCredits || 0);
    
    // Get account to determine normal balance
    const account = await Account.findByPk(accountId);
    if (!account) {
      throw new Error(`Account not found: ${accountId}`);
    }
    
    // Calculate balance based on normal balance
    const balance = account.normalBalance === 'debit' 
      ? totalDebits - totalCredits
      : totalCredits - totalDebits;
    
    return balance;
  }

  /**
   * Get trial balance as of a date
   */
  async getTrialBalance(asOfDate: Date = new Date()): Promise<any[]> {
    const accounts = await Account.findAll({
      where: { isHeader: false, isActive: true },
      order: [['code', 'ASC']]
    });
    
    const trialBalance = [];
    
    for (const account of accounts) {
      const balance = await this.getAccountBalance(account.id, asOfDate);
      
      trialBalance.push({
        accountCode: account.code,
        accountName: account.name,
        accountType: account.type,
        normalBalance: account.normalBalance,
        balance: Math.abs(balance),
        isDebitBalance: account.normalBalance === 'debit' ? balance > 0 : balance < 0,
        isCreditBalance: account.normalBalance === 'credit' ? balance > 0 : balance < 0
      });
    }
    
    return trialBalance;
  }

  /**
   * Get transaction history for an account
   */
  async getAccountTransactions(
    accountId: string,
    startDate?: Date,
    endDate?: Date,
    limit: number = 100,
    offset: number = 0
  ): Promise<{ transactions: LedgerEntry[]; total: number }> {
    const whereClause: any = { accountId };
    
    if (startDate || endDate) {
      whereClause.date = {};
      if (startDate) whereClause.date[Op.gte] = startDate;
      if (endDate) whereClause.date[Op.lte] = endDate;
    }
    
    const { count, rows } = await LedgerEntry.findAndCountAll({
      where: whereClause,
      order: [['date', 'DESC'], ['entryNumber', 'ASC']],
      limit,
      offset
    });
    
    return {
      transactions: rows,
      total: count
    };
  }
}
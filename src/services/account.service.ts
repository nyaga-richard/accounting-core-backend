// src/services/account.service.ts

import { Op } from 'sequelize';
import { sequelize } from '../config/database';
import { Account } from '../models/account.model';
import { AccountType, NormalBalance } from '../types/accounting.types';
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
    new winston.transports.File({ filename: 'account-error.log', level: 'error' })
  ]
});

export interface CreateAccountDto {
  code: string;
  name: string;
  type: AccountType;
  normalBalance: NormalBalance;
  description?: string;
  isHeader?: boolean;
  parentId?: string;
  metadata?: Record<string, any>;
}

export interface UpdateAccountDto {
  name?: string;
  description?: string;
  isActive?: boolean;
  metadata?: Record<string, any>;
}

export class AccountService {
  
  /**
   * Create a new account
   */
  async createAccount(dto: CreateAccountDto): Promise<Account> {
    const transaction = await sequelize.transaction();
    
    try {
      // Check if account code already exists
      const existingAccount = await Account.findOne({
        where: { code: dto.code },
        transaction
      });
      
      if (existingAccount) {
        throw new Error(`Account with code ${dto.code} already exists`);
      }
      
      // Determine level and path based on parent
      let level = 0;
      let path = '';
      
      if (dto.parentId) {
        const parent = await Account.findByPk(dto.parentId, { transaction });
        if (!parent) {
          throw new Error(`Parent account not found: ${dto.parentId}`);
        }
        
        level = parent.level + 1;
        path = parent.path ? `${parent.path}.${parent.id}` : parent.id;
      }
      
      // Create account
      const account = await Account.create({
        id: uuidv4(),
        ...dto,
        isActive: true,
        isHeader: dto.isHeader ?? false,
        level,
        path
      }, { transaction });
      
      await transaction.commit();
      
      logger.info(`Account created: ${account.code} - ${account.name}`);
      
      return account;
      
    } catch (error) {
      await transaction.rollback();
      logger.error('Failed to create account:', error);
      throw error;
    }
  }

  /**
   * Update an account
   */
  async updateAccount(id: string, dto: UpdateAccountDto): Promise<Account> {
    const account = await Account.findByPk(id);
    
    if (!account) {
      throw new Error(`Account not found: ${id}`);
    }
    
    // Don't allow code or type changes once account has transactions
    if (dto.name || dto.description || dto.metadata !== undefined) {
      await account.update(dto);
    }
    
    return account;
  }

  /**
   * Get account by ID
   */
  async getAccountById(id: string): Promise<Account | null> {
    return await Account.findByPk(id, {
      include: [
        { model: Account, as: 'parent' },
        { model: Account, as: 'children' }
      ]
    });
  }

  /**
   * Get account by code
   */
  async getAccountByCode(code: string): Promise<Account | null> {
    return await Account.findOne({
      where: { code },
      include: [
        { model: Account, as: 'parent' },
        { model: Account, as: 'children' }
      ]
    });
  }

  /**
   * List accounts with filtering
   */
  async listAccounts(
    filter: {
      type?: AccountType;
      isActive?: boolean;
      isHeader?: boolean;
      parentId?: string | null;
      search?: string;
    } = {},
    pagination: { page?: number; limit?: number } = {}
  ): Promise<{ accounts: Account[]; total: number }> {
    const where: any = {};
    
    if (filter.type) where.type = filter.type;
    if (filter.isActive !== undefined) where.isActive = filter.isActive;
    if (filter.isHeader !== undefined) where.isHeader = filter.isHeader;
    if (filter.parentId !== undefined) where.parentId = filter.parentId;
    
    if (filter.search) {
      where[Op.or] = [
        { code: { [Op.iLike]: `%${filter.search}%` } },
        { name: { [Op.iLike]: `%${filter.search}%` } }
      ];
    }
    
    const page = pagination.page || 1;
    const limit = pagination.limit || 100;
    const offset = (page - 1) * limit;
    
    const { count, rows } = await Account.findAndCountAll({
      where,
      limit,
      offset,
      order: [['code', 'ASC']],
      include: [
        { model: Account, as: 'parent' }
      ]
    });
    
    return {
      accounts: rows,
      total: count
    };
  }

  /**
   * Get account hierarchy tree
   */
  async getAccountTree(rootAccountId?: string): Promise<any[]> {
    const where: any = {};
    if (rootAccountId) {
      where.id = rootAccountId;
    } else {
      where.parentId = null; // Start from root level
    }
    
    const rootAccounts = await Account.findAll({
      where,
      order: [['code', 'ASC']]
    });
    
    const buildTree = async (account: Account): Promise<any> => {
      const children = await Account.findAll({
        where: { parentId: account.id },
        order: [['code', 'ASC']]
      });
      
      return {
        id: account.id,
        code: account.code,
        name: account.name,
        type: account.type,
        isHeader: account.isHeader,
        level: account.level,
        children: await Promise.all(children.map(child => buildTree(child)))
      };
    };
    
    return await Promise.all(rootAccounts.map(account => buildTree(account)));
  }

  /**
   * Deactivate an account
   */
  async deactivateAccount(id: string): Promise<Account> {
    const account = await Account.findByPk(id);
    
    if (!account) {
      throw new Error(`Account not found: ${id}`);
    }
    
    // Check if account has any transactions
    const hasTransactions = await this.accountHasTransactions(id);
    if (hasTransactions) {
      throw new Error('Cannot deactivate account with existing transactions');
    }
    
    // Check if account has active children
    const activeChildren = await Account.count({
      where: { parentId: id, isActive: true }
    });
    
    if (activeChildren > 0) {
      throw new Error('Cannot deactivate account with active child accounts');
    }
    
    account.isActive = false;
    await account.save();
    
    return account;
  }

  /**
   * Check if account has any ledger entries
   */
  private async accountHasTransactions(accountId: string): Promise<boolean> {
    const { LedgerEntry } = require('../models/ledger-entry.model');
    const count = await LedgerEntry.count({
      where: { accountId }
    });
    
    return count > 0;
  }


    /**
     * Get current balance of an account
     */
    async getAccountBalance(accountId: string): Promise<number> {
    const { LedgerEntry } = require('../models/ledger-entry.model');

    const entries = await LedgerEntry.findAll({
        where: { accountId }
    });

    if (!entries || entries.length === 0) return 0;

    // Fetch account type to determine normal balance
    const account = await Account.findByPk(accountId);
    if (!account) throw new Error(`Account not found: ${accountId}`);

    let balance = 0;
    entries.forEach((entry: { debit: any; credit: any; }) => {
        if (account.normalBalance === NormalBalance.DEBIT) {
        balance += (entry.debit || 0) - (entry.credit || 0);
        } else {
        // CREDIT normal balance
        balance += (entry.credit || 0) - (entry.debit || 0);
        }
    });

    return balance;
    }

  /**
   * Validate account structure consistency
   */
  async validateAccountStructure(): Promise<{
    valid: boolean;
    issues: string[];
  }> {
    const issues: string[] = [];
    
    // Get all accounts
    const accounts = await Account.findAll({
      order: [['code', 'ASC']]
    });
    
    const accountMap = new Map(accounts.map(a => [a.id, a]));
    
    // Check for circular references
    const visited = new Set<string>();
    const checkCircular = (accountId: string, path: string[] = []): boolean => {
      if (visited.has(accountId)) return false;
      
      const account = accountMap.get(accountId);
      if (!account) return false;
      
      if (path.includes(accountId)) {
        issues.push(`Circular reference detected: ${path.join(' -> ')} -> ${account.code}`);
        return true;
      }
      
      path.push(accountId);
      
      if (account.parentId) {
        return checkCircular(account.parentId, [...path]);
      }
      
      return false;
    };
    
    accounts.forEach(account => {
      if (!visited.has(account.id)) {
        checkCircular(account.id);
      }
    });
    
    // Check for invalid parent-child type relationships
    accounts.forEach(account => {
      if (account.parentId) {
        const parent = accountMap.get(account.parentId);
        if (parent && parent.type !== account.type) {
          issues.push(
            `Type mismatch: Account ${account.code} (${account.type}) ` +
            `cannot be child of ${parent.code} (${parent.type})`
          );
        }
      }
    });
    
    return {
      valid: issues.length === 0,
      issues
    };
  }
}
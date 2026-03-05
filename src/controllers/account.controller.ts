// src/controllers/account.controller.ts

import { Request, Response } from 'express';
import { AccountService } from '../services/account.service';
import { AccountType, NormalBalance } from '../types/accounting.types';

const accountService = new AccountService();

export class AccountController {
  
  /**
   * Create a new account
   */
  async createAccount(req: Request, res: Response): Promise<void> {
    try {
      const account = await accountService.createAccount(req.body);
      res.status(201).json({
        success: true,
        data: account
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create account'
      });
    }
  }

  /**
   * Update an account
   */
  async updateAccount(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const idString = Array.isArray(id) ? id[0] : id;
      const account = await accountService.updateAccount(idString, req.body);
      res.json({
        success: true,
        data: account
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update account'
      });
    }
  }

  /**
   * Get account by ID
   */
  async getAccountById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const idString = Array.isArray(id) ? id[0] : id;
      const account = await accountService.getAccountById(idString);
      
      if (!account) {
        res.status(404).json({
          success: false,
          error: 'Account not found'
        });
        return;
      }
      
      res.json({
        success: true,
        data: account
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get account'
      });
    }
  }

  /**
   * Get account by code
   */
  async getAccountByCode(req: Request, res: Response): Promise<void> {
    try {
      const { code } = req.params;
      const codeString = Array.isArray(code) ? code[0] : code;
      const account = await accountService.getAccountByCode(codeString);
      
      if (!account) {
        res.status(404).json({
          success: false,
          error: 'Account not found'
        });
        return;
      }
      
      res.json({
        success: true,
        data: account
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get account'
      });
    }
  }

  /**
   * List accounts with filters
   */
  async listAccounts(req: Request, res: Response): Promise<void> {
    try {
      const {
        type,
        isActive,
        isHeader,
        parentId,
        search,
        page,
        limit
      } = req.query;
      
      const filter: any = {};
      if (type) filter.type = type as AccountType;
      if (isActive !== undefined) filter.isActive = isActive === 'true';
      if (isHeader !== undefined) filter.isHeader = isHeader === 'true';
      if (parentId !== undefined) filter.parentId = parentId === 'null' ? null : parentId as string;
      if (search) filter.search = search as string;
      
      const pagination = {
        page: page ? parseInt(page as string) : undefined,
        limit: limit ? parseInt(limit as string) : undefined
      };
      
      const result = await accountService.listAccounts(filter, pagination);
      
      res.json({
        success: true,
        data: result.accounts,
        pagination: {
          page: pagination.page || 1,
          limit: pagination.limit || 100,
          total: result.total,
          pages: Math.ceil(result.total / (pagination.limit || 100))
        }
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to list accounts'
      });
    }
  }

  /**
   * Get account tree
   */
  async getAccountTree(req: Request, res: Response): Promise<void> {
    try {
      const { rootId } = req.query;
      const tree = await accountService.getAccountTree(rootId as string);
      
      res.json({
        success: true,
        data: tree
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get account tree'
      });
    }
  }

  /**
   * Deactivate account
   */
  async deactivateAccount(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const idString = Array.isArray(id) ? id[0] : id;
      const account = await accountService.deactivateAccount(idString);
      
      res.json({
        success: true,
        data: account
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to deactivate account'
      });
    }
  }

  /**
   * Validate account structure
   */
  async validateStructure(req: Request, res: Response): Promise<void> {
    try {
      const result = await accountService.validateAccountStructure();
      
      res.json({
        success: true,
        data: result
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to validate structure'
      });
    }
  }

  /**
   * Get account types enum
   */
  getAccountTypes(req: Request, res: Response): void {
    res.json({
      success: true,
      data: Object.values(AccountType)
    });
  }

  /**
   * Get normal balance types enum
   */
  getNormalBalanceTypes(req: Request, res: Response): void {
    res.json({
      success: true,
      data: Object.values(NormalBalance)
    });
  }
}
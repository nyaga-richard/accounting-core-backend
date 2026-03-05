// src/controllers/ledger.controller.ts

import { Request, Response } from 'express';
import { LedgerEngine, JournalPosting } from '../services/ledger-engine.service';

const ledgerEngine = new LedgerEngine();

export class LedgerController {
  
  /**
   * Post a journal entry
   */
  async postJournalEntry(req: Request, res: Response): Promise<void> {
    try {
      const posting: JournalPosting = {
        date: new Date(req.body.date),
        description: req.body.description,
        reference: req.body.reference,
        entries: req.body.entries,
        createdBy: req.body.createdBy,
        metadata: req.body.metadata
      };
      
      const result = await ledgerEngine.postJournalEntry(posting);
      
      res.status(201).json({
        success: true,
        data: result
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to post journal entry'
      });
    }
  }

  /**
   * Get account balance
   */
  async getAccountBalance(req: Request, res: Response): Promise<void> {
    try {
      const { accountId } = req.params;
      const { asOfDate } = req.query;
      
      const date = asOfDate ? new Date(asOfDate as string) : new Date();
      const accountIdString = Array.isArray(accountId) ? accountId[0] : accountId;
      const balance = await ledgerEngine.getAccountBalance(accountIdString, date);
      
      res.json({
        success: true,
        data: {
          accountId,
          balance,
          asOfDate: date
        }
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get account balance'
      });
    }
  }

  /**
   * Get trial balance
   */
  async getTrialBalance(req: Request, res: Response): Promise<void> {
    try {
      const { asOfDate } = req.query;
      const date = asOfDate ? new Date(asOfDate as string) : new Date();
      
      const trialBalance = await ledgerEngine.getTrialBalance(date);
      
      // Calculate totals
      const totalDebits = trialBalance
        .filter(item => item.isDebitBalance)
        .reduce((sum, item) => sum + item.balance, 0);
      
      const totalCredits = trialBalance
        .filter(item => item.isCreditBalance)
        .reduce((sum, item) => sum + item.balance, 0);
      
      res.json({
        success: true,
        data: {
          asOfDate: date,
          accounts: trialBalance,
          totals: {
            totalDebits,
            totalCredits,
            difference: Math.abs(totalDebits - totalCredits)
          }
        }
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get trial balance'
      });
    }
  }

  /**
   * Get account transactions
   */
  async getAccountTransactions(req: Request, res: Response): Promise<void> {
    try {
      const { accountId } = req.params;
      const {
        startDate,
        endDate,
        page = '1',
        limit = '100'
      } = req.query;
      
      const accountIdString = Array.isArray(accountId) ? accountId[0] : accountId;
      const result = await ledgerEngine.getAccountTransactions(        
        accountIdString,
        startDate ? new Date(startDate as string) : undefined,
        endDate ? new Date(endDate as string) : undefined,
        parseInt(limit as string),
        (parseInt(page as string) - 1) * parseInt(limit as string)
      );
      
      res.json({
        success: true,
        data: result.transactions,
        pagination: {
          page: parseInt(page as string),
          limit: parseInt(limit as string),
          total: result.total,
          pages: Math.ceil(result.total / parseInt(limit as string))
        }
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get account transactions'
      });
    }
  }
}
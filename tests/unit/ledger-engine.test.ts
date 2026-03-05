import { LedgerEngine } from '../../src/services/ledger-engine.service';
import { AccountService } from '../../src/services/account.service';
import { LedgerEntry } from '../../src/models/ledger-entry.model';
import { AccountType, NormalBalance } from '../../src/types/accounting.types';

describe('LedgerEngine', () => {
  let ledgerEngine: LedgerEngine;
  let accountService: AccountService;
  let cashAccount: any;
  let revenueAccount: any;
  let expenseAccount: any;

  beforeEach(async () => {
    ledgerEngine = new LedgerEngine();
    accountService = new AccountService();

    // Create test accounts
    cashAccount = await accountService.createAccount({
      code: '1000',
      name: 'Cash',
      type: AccountType.ASSET,
      normalBalance: NormalBalance.DEBIT
    });

    revenueAccount = await accountService.createAccount({
      code: '4000',
      name: 'Revenue',
      type: AccountType.REVENUE,
      normalBalance: NormalBalance.CREDIT
    });

    expenseAccount = await accountService.createAccount({
      code: '5000',
      name: 'Expense',
      type: AccountType.EXPENSE,
      normalBalance: NormalBalance.DEBIT
    });
  });

  describe('postJournalEntry', () => {
    it('should post a valid journal entry', async () => {
      const posting = {
        date: new Date(),
        description: 'Test transaction',
        reference: 'TEST-001',
        entries: [
          {
            accountId: cashAccount.id,
            debit: 1000
          },
          {
            accountId: revenueAccount.id,
            credit: 1000
          }
        ]
      };

      const result = await ledgerEngine.postJournalEntry(posting);

      expect(result.transactionId).toBeDefined();
      expect(result.entries.length).toBe(2);
      
      // Verify entries in database
      const entries = await LedgerEntry.findAll({
        where: { transactionId: result.transactionId }
      });
      expect(entries.length).toBe(2);
    });

    it('should throw error when entries dont balance', async () => {
      const posting = {
        date: new Date(),
        description: 'Unbalanced transaction',
        entries: [
          {
            accountId: cashAccount.id,
            debit: 1000
          },
          {
            accountId: revenueAccount.id,
            credit: 500
          }
        ]
      };

      await expect(ledgerEngine.postJournalEntry(posting))
        .rejects
        .toThrow('Transaction does not balance');
    });

    it('should throw error when posting to header account', async () => {
      // Create header account
      const headerAccount = await accountService.createAccount({
        code: '3000',
        name: 'Header Account',
        type: AccountType.ASSET,
        normalBalance: NormalBalance.DEBIT,
        isHeader: true
      });

      const posting = {
        date: new Date(),
        description: 'Test transaction',
        entries: [
          {
            accountId: headerAccount.id,
            debit: 1000
          },
          {
            accountId: revenueAccount.id,
            credit: 1000
          }
        ]
      };

      await expect(ledgerEngine.postJournalEntry(posting))
        .rejects
        .toThrow('Cannot post to header accounts');
    });

    it('should throw error when posting to inactive account', async () => {
      // Deactivate account
      await accountService.deactivateAccount(cashAccount.id);

      const posting = {
        date: new Date(),
        description: 'Test transaction',
        entries: [
          {
            accountId: cashAccount.id,
            debit: 1000
          },
          {
            accountId: revenueAccount.id,
            credit: 1000
          }
        ]
      };

      await expect(ledgerEngine.postJournalEntry(posting))
        .rejects
        .toThrow('Cannot post to inactive accounts');
    });

    it('should handle multiple entries in one transaction', async () => {
      const posting = {
        date: new Date(),
        description: 'Complex transaction',
        entries: [
          {
            accountId: cashAccount.id,
            debit: 1000
          },
          {
            accountId: expenseAccount.id,
            debit: 500
          },
          {
            accountId: revenueAccount.id,
            credit: 1500
          }
        ]
      };

      const result = await ledgerEngine.postJournalEntry(posting);
      expect(result.entries.length).toBe(3);
      
      // Verify entry numbers are sequential
      expect(result.entries[0].entryNumber).toBe(1);
      expect(result.entries[1].entryNumber).toBe(2);
      expect(result.entries[2].entryNumber).toBe(3);
    });
  });

  describe('getAccountBalance', () => {
    it('should calculate correct balance for asset account', async () => {
      // Post some transactions
      await ledgerEngine.postJournalEntry({
        date: new Date('2024-01-01'),
        description: 'Transaction 1',
        entries: [
          { accountId: cashAccount.id, debit: 1000 },
          { accountId: revenueAccount.id, credit: 1000 }
        ]
      });

      await ledgerEngine.postJournalEntry({
        date: new Date('2024-01-02'),
        description: 'Transaction 2',
        entries: [
          { accountId: expenseAccount.id, debit: 300 },
          { accountId: cashAccount.id, credit: 300 }
        ]
      });

      const balance = await ledgerEngine.getAccountBalance(
        cashAccount.id,
        new Date('2024-01-03')
      );

      expect(balance).toBe(700); // 1000 - 300
    });

    it('should calculate correct balance for liability account', async () => {
      const liabilityAccount = await accountService.createAccount({
        code: '2000',
        name: 'Loan Payable',
        type: AccountType.LIABILITY,
        normalBalance: NormalBalance.CREDIT
      });

      await ledgerEngine.postJournalEntry({
        date: new Date('2024-01-01'),
        description: 'Take loan',
        entries: [
          { accountId: cashAccount.id, debit: 5000 },
          { accountId: liabilityAccount.id, credit: 5000 }
        ]
      });

      await ledgerEngine.postJournalEntry({
        date: new Date('2024-01-15'),
        description: 'Payment',
        entries: [
          { accountId: liabilityAccount.id, debit: 1000 },
          { accountId: cashAccount.id, credit: 1000 }
        ]
      });

      const balance = await ledgerEngine.getAccountBalance(
        liabilityAccount.id,
        new Date('2024-01-16')
      );

      expect(balance).toBe(4000); // 5000 - 1000
    });
  });

  describe('getTrialBalance', () => {
    it('should generate correct trial balance', async () => {
      // Post transactions
      await ledgerEngine.postJournalEntry({
        date: new Date('2024-01-01'),
        description: 'Revenue',
        entries: [
          { accountId: cashAccount.id, debit: 5000 },
          { accountId: revenueAccount.id, credit: 5000 }
        ]
      });

      await ledgerEngine.postJournalEntry({
        date: new Date('2024-01-02'),
        description: 'Expense',
        entries: [
          { accountId: expenseAccount.id, debit: 2000 },
          { accountId: cashAccount.id, credit: 2000 }
        ]
      });

      const trialBalance = await ledgerEngine.getTrialBalance(new Date('2024-01-03'));

      // Find accounts in trial balance
      const cash = trialBalance.find(a => a.accountCode === '1000');
      const revenue = trialBalance.find(a => a.accountCode === '4000');
      const expense = trialBalance.find(a => a.accountCode === '5000');

      expect(cash).toBeDefined();
      expect(revenue).toBeDefined();
      expect(expense).toBeDefined();

      expect(cash.balance).toBe(3000); // 5000 - 2000
      expect(revenue.balance).toBe(5000);
      expect(expense.balance).toBe(2000);
    });
  });
});
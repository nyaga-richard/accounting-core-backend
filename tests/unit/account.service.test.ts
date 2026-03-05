import { AccountService } from '../../src/services/account.service';
import { AccountType, NormalBalance } from '../../src/types/accounting.types';
import { faker } from '@faker-js/faker';

describe('AccountService', () => {
  let accountService: AccountService;

  beforeEach(() => {
    accountService = new AccountService();
  });

  describe('createAccount', () => {
    it('should create a new account successfully', async () => {
      const accountData = {
        code: '1000',
        name: 'Cash',
        type: AccountType.ASSET,
        normalBalance: NormalBalance.DEBIT,
        description: 'Main cash account'
      };

      const account = await accountService.createAccount(accountData);

      expect(account).toBeDefined();
      expect(account.code).toBe('1000');
      expect(account.name).toBe('Cash');
      expect(account.type).toBe(AccountType.ASSET);
      expect(account.normalBalance).toBe(NormalBalance.DEBIT);
      expect(account.isActive).toBe(true);
      expect(account.isHeader).toBe(false);
      expect(account.level).toBe(0);
    });

    it('should throw error when creating duplicate account code', async () => {
      const accountData = {
        code: '1000',
        name: 'Cash',
        type: AccountType.ASSET,
        normalBalance: NormalBalance.DEBIT
      };

      await accountService.createAccount(accountData);

      await expect(accountService.createAccount(accountData))
        .rejects
        .toThrow('Account with code 1000 already exists');
    });

    it('should create a child account with correct level and path', async () => {
      // Create parent
      const parent = await accountService.createAccount({
        code: '1000',
        name: 'Current Assets',
        type: AccountType.ASSET,
        normalBalance: NormalBalance.DEBIT,
        isHeader: true
      });

      // Create child
      const child = await accountService.createAccount({
        code: '1100',
        name: 'Cash',
        type: AccountType.ASSET,
        normalBalance: NormalBalance.DEBIT,
        parentId: parent.id
      });

      expect(child.level).toBe(1);
      expect(child.path).toContain(parent.id);
    });

    it('should throw error when parent account not found', async () => {
      await expect(accountService.createAccount({
        code: '1100',
        name: 'Cash',
        type: AccountType.ASSET,
        normalBalance: NormalBalance.DEBIT,
        parentId: faker.datatype.uuid()
      })).rejects.toThrow('Parent account not found');
    });
  });

  describe('updateAccount', () => {
    it('should update account details', async () => {
      const account = await accountService.createAccount({
        code: '2000',
        name: 'Accounts Payable',
        type: AccountType.LIABILITY,
        normalBalance: NormalBalance.CREDIT
      });

      const updated = await accountService.updateAccount(account.id, {
        name: 'Trade Payables',
        description: 'Money owed to suppliers'
      });

      expect(updated.name).toBe('Trade Payables');
      expect(updated.description).toBe('Money owed to suppliers');
    });

    it('should throw error when account not found', async () => {
      await expect(accountService.updateAccount(faker.datatype.uuid(), {
        name: 'New Name'
      })).rejects.toThrow('Account not found');
    });
  });

  describe('listAccounts', () => {
    beforeEach(async () => {
      // Create test accounts
      await accountService.createAccount({ code: '1000', name: 'Cash', type: AccountType.ASSET, normalBalance: NormalBalance.DEBIT });
      await accountService.createAccount({ code: '2000', name: 'AP', type: AccountType.LIABILITY, normalBalance: NormalBalance.CREDIT });
      await accountService.createAccount({ code: '3000', name: 'Equity', type: AccountType.EQUITY, normalBalance: NormalBalance.CREDIT, isHeader: true });
    });

    it('should list all accounts', async () => {
      const result = await accountService.listAccounts();
      expect(result.accounts.length).toBe(3);
      expect(result.total).toBe(3);
    });

    it('should filter by account type', async () => {
      const result = await accountService.listAccounts({ type: AccountType.ASSET });
      expect(result.accounts.length).toBe(1);
      expect(result.accounts[0].code).toBe('1000');
    });

    it('should filter by header status', async () => {
      const result = await accountService.listAccounts({ isHeader: true });
      expect(result.accounts.length).toBe(1);
      expect(result.accounts[0].code).toBe('3000');
    });

    it('should search by code or name', async () => {
      const result = await accountService.listAccounts({ search: 'cash' });
      expect(result.accounts.length).toBe(1);
      expect(result.accounts[0].code).toBe('1000');
    });
  });

  describe('deactivateAccount', () => {
    it('should deactivate an account with no transactions', async () => {
      const account = await accountService.createAccount({
        code: '4000',
        name: 'Test Account',
        type: AccountType.ASSET,
        normalBalance: NormalBalance.DEBIT
      });

      const deactivated = await accountService.deactivateAccount(account.id);
      expect(deactivated.isActive).toBe(false);
    });

    it('should throw error when deactivating account with children', async () => {
      const parent = await accountService.createAccount({
        code: '5000',
        name: 'Parent',
        type: AccountType.ASSET,
        normalBalance: NormalBalance.DEBIT,
        isHeader: true
      });

      await accountService.createAccount({
        code: '5100',
        name: 'Child',
        type: AccountType.ASSET,
        normalBalance: NormalBalance.DEBIT,
        parentId: parent.id
      });

      await expect(accountService.deactivateAccount(parent.id))
        .rejects
        .toThrow('Cannot deactivate account with active child accounts');
    });
  });
});
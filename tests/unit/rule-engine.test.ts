import { RuleEvaluator } from '../../src/services/rule-evaluator.service';
import { PolicyManager } from '../../src/services/policy-manager.service';
import { EventProcessor } from '../../src/services/event-processor.service';
import { 
  AccountSelectionType, 
  ActionType, 
  AmountCalculationType, 
  BusinessEventType, 
  ConditionOperator 
} from '../../src/types/rule-engine.types';
import { AccountService } from '../../src/services/account.service';
import { AccountType, NormalBalance } from '../../src/types/accounting.types';
import { v4 as uuidv4 } from 'uuid';

const userId = uuidv4();

describe('Rule Engine', () => {
  let ruleEvaluator: RuleEvaluator;
  let policyManager: PolicyManager;
  let eventProcessor: EventProcessor;
  let accountService: AccountService;

  beforeEach(() => {
    ruleEvaluator = new RuleEvaluator();
    policyManager = new PolicyManager();
    eventProcessor = new EventProcessor();
    accountService = new AccountService();
  });

  // ---------------- RuleEvaluator Tests ----------------
  describe('RuleEvaluator', () => {
    it('should evaluate simple equality conditions', () => {
      const context: any = { data: { amount: 1000, type: 'sale' } };
      const condition = { id: '1', field: 'data.type', operator: ConditionOperator.EQUALS, value: 'sale' };
      expect(ruleEvaluator.evaluateCondition(condition, context)).toBe(true);
    });

    it('should evaluate numeric comparisons', () => {
      const context: any = { data: { amount: 1500 } };
      const condition = { id: '1', field: 'data.amount', operator: ConditionOperator.GREATER_THAN, value: 1000 };
      expect(ruleEvaluator.evaluateCondition(condition, context)).toBe(true);
    });

    it('should evaluate "in" operator', () => {
      const context: any = { data: { status: 'approved' } };
      const condition = { id: '1', field: 'data.status', operator: ConditionOperator.IN, value: ['pending', 'approved', 'completed'] };
      expect(ruleEvaluator.evaluateCondition(condition, context)).toBe(true);
    });

    it('should evaluate expressions', () => {
      const context: any = { data: { quantity: 5, unitPrice: 100 } };
      const result = ruleEvaluator.evaluateExpression('data.quantity * data.unitPrice', context);
      expect(result).toBe(500);
    });

    it('should apply templates', () => {
      const context: any = { data: { customer: { name: 'Acme Corp' }, invoiceNumber: 'INV-001' } };
      const template = `Invoice ##{data.invoiceNumber} for #{data.customer.name}`;
      const result = ruleEvaluator.applyTemplate(template, context);
      expect(result).toBe('Invoice #INV-001 for Acme Corp');
    });
  });

  // ---------------- PolicyManager Tests ----------------
  describe('PolicyManager', () => {
    it('should create and retrieve policies', async () => {
      const policy = await policyManager.createPolicy({
        name: 'Test Policy',
        description: 'A test policy',
        eventType: BusinessEventType.INVOICE_CREATED,
        priority: 100,
        isActive: true,
        conditions: [],
        actions: [
          {
            type: ActionType.CREATE_LEDGER_ENTRY, // ✅ use enum
            debitAccount: { type: AccountSelectionType.FIXED, fixedAccountId: '1000' },
            creditAccount: { type: AccountSelectionType.FIXED, fixedAccountId: '4000' },
            amount: { type: AmountCalculationType.FROM_CONTEXT, contextPath: 'data.amount' }
          }
        ],
        createdBy: userId
        // version removed — handled internally
      });

      // ✅ use policy in scope
      expect(policy.id).toBeDefined();
      expect(policy.name).toBe('Test Policy');

      const policies = await policyManager.getPoliciesForEvent(BusinessEventType.INVOICE_CREATED);
      expect(policies.length).toBeGreaterThan(0);
    });
  });

  // ---------------- EventProcessor Tests ----------------
  describe('EventProcessor', () => {
    it('should process events through policies', async () => {
      // Create test accounts
      const cashAccount = await accountService.createAccount({
        code: '1000',
        name: 'Cash',
        type: AccountType.ASSET,
        normalBalance: NormalBalance.DEBIT
      });

      const revenueAccount = await accountService.createAccount({
        code: '4000',
        name: 'Revenue',
        type: AccountType.REVENUE,
        normalBalance: NormalBalance.CREDIT
      });

      // Create policy
      await policyManager.createPolicy({
        name: 'Revenue Recognition',
        eventType: BusinessEventType.INVOICE_CREATED,
        priority: 100,
        isActive: true,
        conditions: [
          { id: '1', field: 'data.type', operator: ConditionOperator.EQUALS, value: 'service' }
        ],
        actions: [
          {
            type: ActionType.CREATE_LEDGER_ENTRY,
            debitAccount: { type: AccountSelectionType.FIXED, fixedAccountId: cashAccount.id },
            creditAccount: { type: AccountSelectionType.FIXED, fixedAccountId: revenueAccount.id },
            amount: { type: AmountCalculationType.FROM_CONTEXT, contextPath: 'data.amount' },
            descriptionTemplate: 'Revenue from ${data.customer} - ${data.invoiceNumber}'
          }
        ],
        createdBy: userId
      });

      // Emit event
      const results = await eventProcessor.emitEvent(
        BusinessEventType.INVOICE_CREATED,
        { type: 'service', amount: 1000, customer: 'Acme Corp', invoiceNumber: 'INV-001' }
      );

      expect(results.length).toBe(1);
      expect(results[0].conditionsMet).toBe(true);
      expect(results[0].executedActions.length).toBe(1);
      expect(results[0].transactionIds).toBeDefined();

      const balance = await accountService.getAccountBalance(cashAccount.id);
      expect(balance).toBe(1000);
    });

    it('should skip policies when conditions not met', async () => {
      // Create policy
      await policyManager.createPolicy({
        name: 'Product Only Policy',
        eventType: BusinessEventType.INVOICE_CREATED,
        priority: 100,
        isActive: true,
        conditions: [
          { id: '1', field: 'data.type', operator: ConditionOperator.EQUALS, value: 'product' }
        ],
        actions: [
          {
            type: ActionType.CREATE_LEDGER_ENTRY,
            debitAccount: { type: AccountSelectionType.FIXED, fixedAccountId: '1000' },
            creditAccount: { type: AccountSelectionType.FIXED, fixedAccountId: '4000' },
            amount: { type: AmountCalculationType.FROM_CONTEXT, contextPath: 'data.amount' }
          }
        ],
        createdBy: userId
      });

      const results = await eventProcessor.emitEvent(
        BusinessEventType.INVOICE_CREATED,
        { type: 'service', amount: 1000 }
      );

      expect(results.length).toBe(1);
      expect(results[0].conditionsMet).toBe(false);
      expect(results[0].executedActions.length).toBe(0);
    });
  });
});
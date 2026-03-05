// examples/policies.ts

/**
 * Example 1: Revenue Recognition for Services
 * 
 * When a service invoice is created, recognize revenue immediately
 */
const serviceRevenuePolicy = {
  name: 'Service Revenue Recognition',
  description: 'Recognize revenue immediately for service invoices',
  eventType: 'invoice.created',
  priority: 100,
  isActive: true,
  conditions: [
    {
      id: '1',
      field: 'data.type',
      operator: 'equals',
      value: 'service'
    }
  ],
  actions: [
    {
      type: 'createLedgerEntry',
      debitAccount: {
        type: 'fromContext',
        contextPath: 'data.paymentMethod === "cash" ? "1000" : "1200"'
      },
      creditAccount: {
        type: 'fixed',
        fixedAccountCode: '4000' // Service Revenue
      },
      amount: {
        type: 'fromContext',
        contextPath: 'data.amount'
      },
      descriptionTemplate: 'Service revenue - ${data.customer}'
    }
  ],
  createdBy: 'system'
};

/**
 * Example 2: Deferred Revenue for Subscriptions
 * 
 * When an annual subscription is sold, defer revenue and recognize monthly
 */
const deferredRevenuePolicy = {
  name: 'Subscription Deferred Revenue',
  description: 'Defer revenue for annual subscriptions and recognize monthly',
  eventType: 'invoice.created',
  priority: 100,
  isActive: true,
  conditions: [
    {
      id: '1',
      field: 'data.type',
      operator: 'equals',
      value: 'subscription'
    },
    {
      id: '2',
      field: 'data.billingPeriod',
      operator: 'equals',
      value: 'annual'
    }
  ],
  actions: [
    {
      type: 'createLedgerEntry',
      debitAccount: {
        type: 'fixed',
        fixedAccountCode: '1000' // Cash
      },
      creditAccount: {
        type: 'fixed',
        fixedAccountCode: '2300' // Deferred Revenue
      },
      amount: {
        type: 'fromContext',
        contextPath: 'data.amount'
      },
      descriptionTemplate: 'Annual subscription - ${data.customer}'
    }
  ],
  createdBy: 'system'
};

/**
 * Example 3: Accrued Expenses
 * 
 * When a bill is received, record expense even if not paid
 */
const accruedExpensePolicy = {
  name: 'Accrued Expenses',
  description: 'Record expenses when bill is received',
  eventType: 'bill.created',
  priority: 100,
  isActive: true,
  conditions: [], // Always apply
  actions: [
    {
      type: 'createLedgerEntry',
      debitAccount: {
        type: 'fromContext',
        contextPath: 'data.expenseType' // Map to appropriate expense account
      },
      creditAccount: {
        type: 'fixed',
        fixedAccountCode: '2000' // Accounts Payable
      },
      amount: {
        type: 'fromContext',
        contextPath: 'data.amount'
      },
      descriptionTemplate: 'Bill from ${data.vendor} - ${data.invoiceNumber}'
    }
  ],
  createdBy: 'system'
};

/**
 * Example 4: Depreciation
 * 
 * Time-based policy for monthly depreciation
 */
const depreciationPolicy = {
  name: 'Monthly Depreciation',
  description: 'Record monthly depreciation for fixed assets',
  eventType: 'period.closing',
  priority: 100,
  isActive: true,
  schedule: {
    type: 'recurring',
    expression: '0 0 1 * *' // First day of each month
  },
  conditions: [
    {
      id: '1',
      field: 'data.assetType',
      operator: 'equals',
      value: 'equipment'
    }
  ],
  actions: [
    {
      type: 'createLedgerEntry',
      debitAccount: {
        type: 'fixed',
        fixedAccountCode: '5000' // Depreciation Expense
      },
      creditAccount: {
        type: 'fixed',
        fixedAccountCode: '1500' // Accumulated Depreciation
      },
      amount: {
        type: 'formula',
        formula: 'data.assetCost / data.usefulLife / 12'
      },
      descriptionTemplate: 'Monthly depreciation - ${data.assetName}'
    }
  ],
  createdBy: 'system'
};

/**
 * Example 5: Multi-currency with Tax
 */
const internationalSalePolicy = {
  name: 'International Sale with Tax',
  description: 'Handle international sales with VAT',
  eventType: 'invoice.created',
  priority: 100,
  isActive: true,
  conditions: [
    {
      id: '1',
      field: 'data.country',
      operator: 'notIn',
      value: ['US', 'CA']
    }
  ],
  actions: [
    {
      type: 'createLedgerEntry',
      debitAccount: {
        type: 'fixed',
        fixedAccountCode: '1000'
      },
      creditAccount: {
        type: 'fromProduct',
        attributePath: 'revenueAccount'
      },
      amount: {
        type: 'formula',
        formula: 'data.amount * data.exchangeRate'
      },
      descriptionTemplate: 'International sale - ${data.customer}'
    },
    {
      type: 'createLedgerEntry',
      debitAccount: {
        type: 'fixed',
        fixedAccountCode: '1000'
      },
      creditAccount: {
        type: 'fixed',
        fixedAccountCode: '2500' // VAT Payable
      },
      amount: {
        type: 'percentage',
        percentageOf: 'data.amount',
        percentage: 20 // 20% VAT
      }
    }
  ],
  createdBy: 'system'
};
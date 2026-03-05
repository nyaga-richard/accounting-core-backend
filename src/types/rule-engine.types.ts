// src/types/rule-engine.types.ts

//import { AccountType } from './accounting.types';

/**
 * Business events that can trigger accounting rules
 */
export enum BusinessEventType {
  // Sales events
  INVOICE_CREATED = 'invoice.created',
  INVOICE_APPROVED = 'invoice.approved',
  PAYMENT_RECEIVED = 'payment.received',
  PAYMENT_APPLIED = 'payment.applied',
  
  // Purchase events
  BILL_CREATED = 'bill.created',
  BILL_APPROVED = 'bill.approved',
  PAYMENT_MADE = 'payment.made',
  
  // Inventory events
  GOODS_RECEIVED = 'goods.received',
  GOODS_ISSUED = 'goods.issued',
  INVENTORY_ADJUSTED = 'inventory.adjusted',
  
  // Time-based events
  PERIOD_CLOSING = 'period.closing',
  PERIOD_OPENING = 'period.opening',
  
  // Custom events
  CUSTOM_EVENT = 'custom.event'
}

/**
 * Condition operators for rule evaluation
 */
export enum ConditionOperator {
  EQUALS = 'equals',
  NOT_EQUALS = 'notEquals',
  GREATER_THAN = 'greaterThan',
  LESS_THAN = 'lessThan',
  GREATER_THAN_OR_EQUAL = 'greaterThanOrEqual',
  LESS_THAN_OR_EQUAL = 'lessThanOrEqual',
  IN = 'in',
  NOT_IN = 'notIn',
  CONTAINS = 'contains',
  MATCHES = 'matches', // Regex
  BETWEEN = 'between'
}

/**
 * Action types for policy execution
 */
export enum ActionType {
  CREATE_LEDGER_ENTRY = 'createLedgerEntry',
  UPDATE_ACCOUNT = 'updateAccount',
  TRIGGER_WORKFLOW = 'triggerWorkflow',
  SEND_NOTIFICATION = 'sendNotification',
  UPDATE_BUDGET = 'updateBudget',
  CREATE_ALERT = 'createAlert',
  CALL_WEBHOOK = 'callWebhook'
}

/**
 * Account selection methods
 */
export enum AccountSelectionType {
  FIXED = 'fixed',           // Use a specific account
  FROM_CONTEXT = 'fromContext', // Get from event data
  LOOKUP = 'lookup',         // Lookup based on rules
  EXPRESSION = 'expression',  // Evaluate expression
  FROM_PRODUCT = 'fromProduct', // Get from product configuration
  FROM_CUSTOMER = 'fromCustomer' // Get from customer settings
}

/**
 * Amount calculation methods
 */
export enum AmountCalculationType {
  FIXED = 'fixed',           // Fixed amount
  FROM_CONTEXT = 'fromContext', // From event data
  PERCENTAGE = 'percentage',   // Percentage of another amount
  FORMULA = 'formula',        // Mathematical formula
  TAX_CALCULATION = 'taxCalculation', // Tax calculation
  PRO_RATA = 'proRata'        // Pro-rata based on time
}

/**
 * A policy condition definition
 */
export interface PolicyCondition {
  id: string;
  field: string;           // Path to the field in event data
  operator: ConditionOperator;
  value: any;              // Can be primitive, array, or regex
  description?: string;
}

/**
 * Account selection rule
 */
export interface AccountSelectionRule {
  type: AccountSelectionType;
  
  // For FIXED type
  fixedAccountId?: string;
  fixedAccountCode?: string;
  
  // For FROM_CONTEXT type
  contextPath?: string;
  
  // For LOOKUP type
  lookupTable?: string;    // e.g., 'productRevenueAccounts'
  lookupKey?: string;      // Path to key in context
  defaultValue?: string;   // Default account if not found
  
  // For EXPRESSION type
  expression?: string;     // JavaScript expression
  
  // For FROM_PRODUCT/FROM_CUSTOMER
  attributePath?: string;  // Path in product/customer data
}

/**
 * Amount calculation rule
 */
export interface AmountRule {
  type: AmountCalculationType;
  
  // For FIXED type
  fixedAmount?: number;
  
  // For FROM_CONTEXT type
  contextPath?: string;
  
  // For PERCENTAGE type
  percentageOf?: string;   // Path to base amount
  percentage?: number;     // Percentage value
  
  // For FORMULA type
  formula?: string;        // Mathematical expression
  
  // For PRO_RATA type
  proRataField?: string;   // Field to prorate (e.g., 'quantity')
  proRataTotal?: string;   // Total field
  
  // Rounding
  rounding?: 'none' | 'up' | 'down' | 'nearest';
  roundingPrecision?: number; // Decimal places
}

/**
 * Accounting action - creates ledger entries
 */
export interface AccountingAction {
  type: ActionType.CREATE_LEDGER_ENTRY;
  
  // Debit account configuration
  debitAccount: AccountSelectionRule;
  
  // Credit account configuration
  creditAccount: AccountSelectionRule;
  
  // Amount configuration
  amount: AmountRule;
  
  // Description template
  descriptionTemplate?: string;
  
  // Reference template
  referenceTemplate?: string;
  
  // Additional metadata to include
  metadata?: Record<string, string>; // Templates for metadata
  
  // Posting date (defaults to event date)
  dateRule?: {
    type: 'eventDate' | 'fixed' | 'plusDays' | 'endOfMonth';
    value?: any;
  };
}

/**
 * Workflow action
 */
export interface WorkflowAction {
  type: ActionType.TRIGGER_WORKFLOW;
  workflowId: string;
  parameters?: Record<string, string>; // Templates for parameters
}

/**
 * Notification action
 */
export interface NotificationAction {
  type: ActionType.SEND_NOTIFICATION;
  channel: 'email' | 'slack' | 'webhook' | 'inApp';
  recipients?: string[] | string; // Template or array
  subjectTemplate?: string;
  bodyTemplate: string;
}

/**
 * A complete accounting policy
 */
export interface AccountingPolicy {
  id: string;
  name: string;
  description?: string;
  eventType: BusinessEventType | string; // Can be custom
  priority: number; // Lower number = higher priority
  isActive: boolean;
  
  // Conditions that must be met
  conditions: PolicyCondition[];
  
  // Actions to execute
  actions: Array<AccountingAction | WorkflowAction | NotificationAction>;
  
  // Schedule for time-based policies
  schedule?: {
    type: 'once' | 'recurring' | 'cron';
    expression: string; // Cron expression for recurring
    timezone?: string;
  };
  
  // Validity period
  validFrom?: Date;
  validTo?: Date;
  
  // Audit info
  createdBy: string;
  createdAt: Date;
  updatedBy?: string;
  updatedAt?: Date;
  
  // Version control
  version: number;
  previousVersionId?: string;
  
  // Tags for organization
  tags?: string[];
  
  // Additional configuration
  config?: Record<string, any>;
}

/**
 * Event context passed through the rule engine
 */
export interface EventContext {
  eventId: string;
  eventType: BusinessEventType | string;
  timestamp: Date;
  tenantId?: string;
  userId?: string;
  
  // Event-specific data
  data: Record<string, any>;
  
  // Computed values (added during processing)
  computed?: Record<string, any>;
  
  // Previous state (for updates)
  previousData?: Record<string, any>;
  
  // Audit trail
  audit: {
    policyExecutions: Array<{
      policyId: string;
      executedAt: Date;
      result: any;
    }>;
  };
}

/**
 * Result of policy execution
 */
export interface PolicyExecutionResult {
  policyId: string;
  policyName: string;
  conditionsMet: boolean;
  executedActions: Array<{
    actionType: ActionType;
    result: any;
    error?: string;
  }>;
  transactionIds?: string[]; // For ledger entries
}
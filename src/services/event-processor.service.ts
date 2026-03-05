// src/services/event-processor.service.ts

import { EventEmitter } from 'events';
import { PolicyManager } from './policy-manager.service';
import { LedgerEngine } from './ledger-engine.service';
import { AccountService } from './account.service';
import { RuleEvaluator } from './rule-evaluator.service';
import { 
  EventContext, 
  BusinessEventType,
  AccountingPolicy,
  AccountingAction,
  PolicyExecutionResult,
  ActionType
} from '../types/rule-engine.types';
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
    new winston.transports.File({ filename: 'event-processor.log' })
  ]
});

export class EventProcessor extends EventEmitter {
  private policyManager: PolicyManager;
  private ledgerEngine: LedgerEngine;
  private accountService: AccountService;
  private ruleEvaluator: RuleEvaluator;
  
  // Queue for async processing
  private eventQueue: Array<{
    context: EventContext;
    retryCount: number;
  }> = [];
  
  private isProcessing = false;

  constructor() {
    super();
    this.policyManager = new PolicyManager();
    this.ledgerEngine = new LedgerEngine();
    this.accountService = new AccountService();
    this.ruleEvaluator = new RuleEvaluator();
    
    // Start queue processor
    setInterval(() => this.processQueue(), 1000);
  }

  /**
   * Emit a business event for processing
   */
  async emitEvent(
    eventType: BusinessEventType | string,
    data: Record<string, any>,
    options: {
      tenantId?: string;
      userId?: string;
      previousData?: Record<string, any>;
      async?: boolean;
    } = {}
  ): Promise<PolicyExecutionResult[]> {
    
    const context: EventContext = {
      eventId: uuidv4(),
      eventType,
      timestamp: new Date(),
      tenantId: options.tenantId,
      userId: options.userId,
      data,
      previousData: options.previousData,
      computed: {},
      audit: {
        policyExecutions: []
      }
    };
    
    logger.info(`Processing event: ${eventType}`, { eventId: context.eventId });
    
    if (options.async) {
      // Queue for async processing
      this.eventQueue.push({ context, retryCount: 0 });
      this.emit('queued', { eventId: context.eventId });
      return [];
    } else {
      // Process synchronously
      return await this.processEvent(context);
    }
  }

  /**
   * Process a single event through all applicable policies
   */
  private async processEvent(context: EventContext): Promise<PolicyExecutionResult[]> {
    const results: PolicyExecutionResult[] = [];
    
    try {
      // Get applicable policies
      const policies = await this.policyManager.getPoliciesForEvent(
        context.eventType,
        context
      );
      
      logger.debug(`Found ${policies.length} policies for event ${context.eventType}`);
      
      // Apply each policy in priority order
      for (const policy of policies) {
        const result = await this.executePolicy(policy, context);
        results.push(result);
        
        context.audit.policyExecutions.push({
          policyId: policy.id,
          executedAt: new Date(),
          result
        });
      }
      
      this.emit('processed', {
        eventId: context.eventId,
        policyCount: results.length
      });
      
      return results;
      
    } catch (error) {
      logger.error('Event processing error:', error);
      this.emit('error', { eventId: context.eventId, error });
      throw error;
    }
  }

  /**
   * Execute a single policy
   */
  private async executePolicy(
    policy: AccountingPolicy,
    context: EventContext
  ): Promise<PolicyExecutionResult> {
    
    const result: PolicyExecutionResult = {
      policyId: policy.id,
      policyName: policy.name,
      conditionsMet: false,
      executedActions: []
    };
    
    try {
      // Evaluate conditions
      const conditionsMet = this.ruleEvaluator.evaluateConditions(
        policy.conditions,
        context
      );
      
      result.conditionsMet = conditionsMet;
      
      if (!conditionsMet) {
        logger.debug(`Policy ${policy.name} conditions not met`);
        return result;
      }
      
      logger.info(`Executing policy: ${policy.name}`);
      
      // Execute actions
      for (const action of policy.actions) {
        try {
          const actionResult = await this.executeAction(action, policy, context);
          result.executedActions.push({
            actionType: action.type,
            result: actionResult
          });
          
          // Track transaction IDs for accounting actions
          if (action.type === ActionType.CREATE_LEDGER_ENTRY && actionResult.transactionId) {
            if (!result.transactionIds) result.transactionIds = [];
            result.transactionIds.push(actionResult.transactionId);
          }
        } catch (actionError: unknown) {
            let errorMessage: string;

            if (actionError instanceof Error) {
                errorMessage = actionError.message;
            } else {
                errorMessage = String(actionError); // fallback for anything else
            }

            logger.error(`Action execution failed:`, actionError);

            result.executedActions.push({
                actionType: action.type,
                result: null,
                error: errorMessage
            });

            if (policy.config?.stopOnError && actionError instanceof Error) {
                throw actionError;
            }
        }

      }
      
      return result;
      
    } catch (error) {
      logger.error(`Policy ${policy.name} execution failed:`, error);
      throw error;
    }
  }

  /**
   * Execute a single action based on its type
   */
  private async executeAction(
    action: any,
    policy: AccountingPolicy,
    context: EventContext
  ): Promise<any> {
    
    switch (action.type) {
      case ActionType.CREATE_LEDGER_ENTRY:
        return await this.executeAccountingAction(action, policy, context);
        
      case ActionType.TRIGGER_WORKFLOW:
        return await this.executeWorkflowAction(action, context);
        
      case ActionType.SEND_NOTIFICATION:
        return await this.executeNotificationAction(action, context);
        
      case ActionType.CALL_WEBHOOK:
        return await this.executeWebhookAction(action, context);
        
      default:
        logger.warn(`Unknown action type: ${action.type}`);
        return null;
    }
  }

  /**
   * Execute accounting action - create ledger entries
   */
  private async executeAccountingAction(
    action: AccountingAction,
    policy: AccountingPolicy,
    context: EventContext
  ): Promise<any> {
    
    // Resolve debit account
    const debitAccountId = await this.resolveAccount(action.debitAccount, context);
    if (!debitAccountId) {
      throw new Error('Could not resolve debit account');
    }
    
    // Resolve credit account
    const creditAccountId = await this.resolveAccount(action.creditAccount, context);
    if (!creditAccountId) {
      throw new Error('Could not resolve credit account');
    }
    
    // Calculate amount
    const amount = await this.calculateAmount(action.amount, context);
    if (amount <= 0) {
      throw new Error(`Invalid amount: ${amount}`);
    }
    
    // Generate description
    const description = action.descriptionTemplate 
      ? this.ruleEvaluator.applyTemplate(action.descriptionTemplate, context)
      : policy.description || 'Generated by policy';
    
    // Generate reference
    const reference = action.referenceTemplate
      ? this.ruleEvaluator.applyTemplate(action.referenceTemplate, context)
      : `${policy.name}-${context.eventId}`;
    
    // Post to ledger
    const result = await this.ledgerEngine.postJournalEntry({
      date: context.timestamp,
      description,
      reference,
      entries: [
        {
          accountId: debitAccountId,
          debit: amount
        },
        {
          accountId: creditAccountId,
          credit: amount
        }
      ],
      createdBy: context.userId,
      metadata: {
        policyId: policy.id,
        eventId: context.eventId,
        ...action.metadata
      }
    });
    
    return result;
  }

  /**
   * Resolve an account based on selection rule
   */
  private async resolveAccount(
    rule: any,
    context: EventContext
  ): Promise<string | null> {
    
    switch (rule.type) {
      case 'fixed':
        return rule.fixedAccountId;
        
      case 'fromContext':
        const accountCode = this.ruleEvaluator.getValueFromPath(
          context,
          rule.contextPath
        );
        if (accountCode) {
          const account = await this.accountService.getAccountByCode(accountCode);
          return account?.id || null;
        }
        return null;
        
      case 'expression':
        const result = this.ruleEvaluator.evaluateExpression(
          rule.expression,
          context
        );
        if (typeof result === 'string') {
          const account = await this.accountService.getAccountByCode(result);
          return account?.id || null;
        }
        return result;
        
      default:
        logger.warn(`Unknown account selection type: ${rule.type}`);
        return null;
    }
  }

  /**
   * Calculate amount based on rule
   */
  private async calculateAmount(
    rule: any,
    context: EventContext
  ): Promise<number> {
    
    let amount: number;
    
    switch (rule.type) {
      case 'fixed':
        amount = rule.fixedAmount;
        break;
        
      case 'fromContext':
        amount = this.ruleEvaluator.getValueFromPath(context, rule.contextPath);
        break;
        
      case 'percentage':
        const baseAmount = this.ruleEvaluator.getValueFromPath(
          context,
          rule.percentageOf
        );
        amount = baseAmount * (rule.percentage / 100);
        break;
        
      case 'formula':
        amount = this.ruleEvaluator.evaluateExpression(rule.formula, context);
        break;
        
      default:
        throw new Error(`Unknown amount type: ${rule.type}`);
    }
    
    // Apply rounding
    if (rule.rounding && rule.rounding !== 'none') {
      const precision = rule.roundingPrecision || 2;
      const factor = Math.pow(10, precision);
      
      switch (rule.rounding) {
        case 'up':
          amount = Math.ceil(amount * factor) / factor;
          break;
        case 'down':
          amount = Math.floor(amount * factor) / factor;
          break;
        case 'nearest':
          amount = Math.round(amount * factor) / factor;
          break;
      }
    }
    
    return amount;
  }

  /**
   * Execute workflow action (placeholder)
   */
  private async executeWorkflowAction(action: any, context: EventContext): Promise<any> {
    logger.info(`Would trigger workflow: ${action.workflowId}`);
    return { workflowId: action.workflowId, status: 'triggered' };
  }

  /**
   * Execute notification action (placeholder)
   */
  private async executeNotificationAction(action: any, context: EventContext): Promise<any> {
    const body = this.ruleEvaluator.applyTemplate(action.bodyTemplate, context);
    logger.info(`Would send notification: ${body.substring(0, 100)}...`);
    return { channel: action.channel, body };
  }

  /**
   * Execute webhook action (placeholder)
   */
  private async executeWebhookAction(action: any, context: EventContext): Promise<any> {
    logger.info(`Would call webhook: ${action.url}`);
    return { url: action.url, status: 'called' };
  }

  /**
   * Process event queue
   */
  private async processQueue(): Promise<void> {
    if (this.isProcessing || this.eventQueue.length === 0) {
      return;
    }
    
    this.isProcessing = true;
    
    try {
      const item = this.eventQueue.shift();
      if (item) {
        try {
          await this.processEvent(item.context);
        } catch (error) {
          // Retry logic
          if (item.retryCount < 3) {
            item.retryCount++;
            this.eventQueue.push(item);
            logger.warn(`Retrying event ${item.context.eventId}, attempt ${item.retryCount}`);
          } else {
            logger.error(`Event ${item.context.eventId} failed after 3 retries`);
            this.emit('failed', { eventId: item.context.eventId, error });
          }
        }
      }
    } finally {
      this.isProcessing = false;
    }
  }

  /**
   * Get queue status
   */
  getQueueStatus(): { queued: number; processing: boolean } {
    return {
      queued: this.eventQueue.length,
      processing: this.isProcessing
    };
  }
}
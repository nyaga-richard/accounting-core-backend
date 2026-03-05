// src/services/policy-manager.service.ts

import { Op } from 'sequelize';
import { Policy } from '../models/policy.model';
import { AccountingPolicy, BusinessEventType, EventContext } from '../types/rule-engine.types';
//import { RuleEvaluator } from './rule-evaluator.service';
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
    new winston.transports.File({ filename: 'policy-manager.log' })
  ]
});

export class PolicyManager {
  private policyCache: Map<string, AccountingPolicy[]> = new Map();
  private cacheTimestamp: Map<string, number> = new Map();
  private readonly CACHE_TTL = 5 * 60 * 1000; // 5 minutes

  constructor() {
  }

  /**
   * Create a new policy
   */
  async createPolicy(policyData: Omit<AccountingPolicy, 'id' | 'createdAt' | 'version'>): Promise<Policy> {
    // Validate policy structure
    this.validatePolicy(policyData);
    
    const policy = await Policy.create({
      id: uuidv4(),
      ...policyData,
      version: 1,
      createdAt: new Date(),
      updatedAt: new Date()
    });
    
    logger.info(`Policy created: ${policy.name} (${policy.id})`);
    
    // Invalidate cache for this event type
    this.invalidateCache(policy.eventType);
    
    return policy;
  }

  /**
   * Update an existing policy
   */
  async updatePolicy(id: string, updates: Partial<AccountingPolicy>): Promise<Policy> {
    const existingPolicy = await Policy.findByPk(id);
    
    if (!existingPolicy) {
      throw new Error(`Policy not found: ${id}`);
    }
    
    // Create new version
    const newVersion = await Policy.create({
      ...existingPolicy.toJSON(),
      id: uuidv4(),
      ...updates,
      version: existingPolicy.version + 1,
      previousVersionId: existingPolicy.id,
      updatedAt: new Date()
    });
    
    // Deactivate old version
    await existingPolicy.update({ isActive: false });
    
    logger.info(`Policy updated: ${newVersion.name} v${newVersion.version}`);
    
    // Invalidate cache
    this.invalidateCache(newVersion.eventType);
    
    return newVersion;
  }

  /**
   * Get policies for an event type
   */
  async getPoliciesForEvent(
    eventType: BusinessEventType | string,
    context?: Partial<EventContext>
  ): Promise<AccountingPolicy[]> {
    // Check cache
    const cached = this.getCachedPolicies(eventType);
    if (cached) {
      return cached;
    }
    
    // Build query
    const where: any = {
      eventType,
      isActive: true
    };
    
    // Add date validity checks
    const now = new Date();
    where[Op.and] = [
      {
        [Op.or]: [
          { validFrom: { [Op.lte]: now } },
          { validFrom: null }
        ]
      },
      {
        [Op.or]: [
          { validTo: { [Op.gte]: now } },
          { validTo: null }
        ]
      }
    ];
    
    // Fetch from database
    const policies = await Policy.findAll({
      where,
      order: [
        ['priority', 'ASC'],
        ['createdAt', 'DESC']
      ]
    });
    
    const result = policies.map(p => p.toJSON() as AccountingPolicy);
    
    // Cache the result
    this.cachePolicies(eventType, result);
    
    return result;
  }

  /**
   * Validate policy structure
   */
  private validatePolicy(policy: Partial<AccountingPolicy>): void {
    if (!policy.name) {
      throw new Error('Policy name is required');
    }
    
    if (!policy.eventType) {
      throw new Error('Policy event type is required');
    }
    
    if (!policy.actions || policy.actions.length === 0) {
      throw new Error('Policy must have at least one action');
    }
    
    // Validate each action
    policy.actions?.forEach((action: any, index: number) => {
      if (!action.type) {
        throw new Error(`Action ${index} must have a type`);
      }
      
      // Additional validation based on action type
      switch (action.type) {
        case 'createLedgerEntry':
          if (!action.debitAccount || !action.creditAccount || !action.amount) {
            throw new Error(`Accounting action ${index} missing required fields`);
          }
          break;
          
        case 'triggerWorkflow':
          if (!action.workflowId) {
            throw new Error(`Workflow action ${index} missing workflowId`);
          }
          break;
          
        case 'sendNotification':
          if (!action.bodyTemplate) {
            throw new Error(`Notification action ${index} missing bodyTemplate`);
          }
          break;
      }
    });
  }

  /**
   * Cache management
   */
  private getCachedPolicies(eventType: string): AccountingPolicy[] | null {
    const cached = this.policyCache.get(eventType);
    const timestamp = this.cacheTimestamp.get(eventType);
    
    if (cached && timestamp && Date.now() - timestamp < this.CACHE_TTL) {
      return cached;
    }
    
    return null;
  }

  private cachePolicies(eventType: string, policies: AccountingPolicy[]): void {
    this.policyCache.set(eventType, policies);
    this.cacheTimestamp.set(eventType, Date.now());
  }

  private invalidateCache(eventType?: string): void {
    if (eventType) {
      this.policyCache.delete(eventType);
      this.cacheTimestamp.delete(eventType);
    } else {
      this.policyCache.clear();
      this.cacheTimestamp.clear();
    }
  }

  /**
   * List policies with filters
   */
  async listPolicies(filter: {
    eventType?: string;
    isActive?: boolean;
    tags?: string[];
    search?: string;
  } = {}): Promise<{ policies: Policy[]; total: number }> {
    const where: any = {};
    
    if (filter.eventType) {
      where.eventType = filter.eventType;
    }
    
    if (filter.isActive !== undefined) {
      where.isActive = filter.isActive;
    }
    
    if (filter.tags && filter.tags.length > 0) {
      where.tags = { [Op.overlap]: filter.tags };
    }
    
    if (filter.search) {
      where[Op.or] = [
        { name: { [Op.iLike]: `%${filter.search}%` } },
        { description: { [Op.iLike]: `%${filter.search}%` } }
      ];
    }
    
    const policies = await Policy.findAll({
      where,
      order: [['eventType', 'ASC'], ['priority', 'ASC']]
    });
    
    return {
      policies,
      total: policies.length
    };
  }

  /**
   * Delete a policy (soft delete by deactivating)
   */
  async deletePolicy(id: string): Promise<void> {
    const policy = await Policy.findByPk(id);
    
    if (!policy) {
      throw new Error(`Policy not found: ${id}`);
    }
    
    await policy.update({ isActive: false });
    
    this.invalidateCache(policy.eventType);
    
    logger.info(`Policy deactivated: ${policy.name}`);
  }
}
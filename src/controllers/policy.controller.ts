// src/controllers/policy.controller.ts

import { Request, Response } from 'express';
import { PolicyManager } from '../services/policy-manager.service';
import { EventProcessor } from '../services/event-processor.service';
import { BusinessEventType } from '../types/rule-engine.types';
import { Policy } from '../models/policy.model';

const policyManager = new PolicyManager();
const eventProcessor = new EventProcessor();

export class PolicyController {
  
  /**
   * Create a new policy
   */
  async createPolicy(req: Request, res: Response): Promise<void> {
    try {
      const policy = await policyManager.createPolicy({
        ...req.body,
        createdBy: req.body.createdBy || 'system'
      });
      
      res.status(201).json({
        success: true,
        data: policy
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to create policy'
      });
    }
  }

  /**
   * Update a policy
   */
  async updatePolicy(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const idString = Array.isArray(id) ? id[0] : id;
      const policy = await policyManager.updatePolicy(idString, req.body);
      
      res.json({
        success: true,
        data: policy
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update policy'
      });
    }
  }

  /**
   * List policies
   */
  async listPolicies(req: Request, res: Response): Promise<void> {
    try {
      const { eventType, isActive, tags, search } = req.query;
      
      const result = await policyManager.listPolicies({
        eventType: eventType as string,
        isActive: isActive === 'true' ? true : isActive === 'false' ? false : undefined,
        tags: tags ? (tags as string).split(',') : undefined,
        search: search as string
      });
      
      res.json({
        success: true,
        data: result.policies,
        total: result.total
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to list policies'
      });
    }
  }

  /**
   * Get policy by ID
   */
  async getPolicyById(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const idString = Array.isArray(id) ? id[0] : id;
      const policy = await Policy.findByPk(idString);
      
      if (!policy) {
        res.status(404).json({
          success: false,
          error: 'Policy not found'
        });
        return;
      }
      
      res.json({
        success: true,
        data: policy
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get policy'
      });
    }
  }

  /**
   * Delete policy
   */
  async deletePolicy(req: Request, res: Response): Promise<void> {
    try {
      const { id } = req.params;
      const idString = Array.isArray(id) ? id[0] : id;
      await policyManager.deletePolicy(idString);
      
      res.json({
        success: true,
        message: 'Policy deleted successfully'
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete policy'
      });
    }
  }

  /**
   * Emit a business event
   */
  async emitEvent(req: Request, res: Response): Promise<void> {
    try {
      const { eventType, data, async } = req.body;
      
      const results = await eventProcessor.emitEvent(eventType, data, {
        tenantId: req.body.tenantId,
        userId: req.body.userId,
        async: async === true
      });
      
      res.status(202).json({
        success: true,
        data: results,
        queueStatus: eventProcessor.getQueueStatus()
      });
    } catch (error) {
      res.status(400).json({
        success: false,
        error: error instanceof Error ? error.message : 'Failed to emit event'
      });
    }
  }

  /**
   * Get available event types
   */
  getEventTypes(req: Request, res: Response): void {
    res.json({
      success: true,
      data: Object.values(BusinessEventType)
    });
  }

  /**
   * Get queue status
   */
  getQueueStatus(req: Request, res: Response): void {
    res.json({
      success: true,
      data: eventProcessor.getQueueStatus()
    });
  }
}
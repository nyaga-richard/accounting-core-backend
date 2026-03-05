// src/services/rule-evaluator.service.ts

import * as vm from 'vm';
import { ConditionOperator, PolicyCondition, EventContext } from '../types/rule-engine.types';
import winston from 'winston';

const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console(),
    new winston.transports.File({ filename: 'rule-evaluator.log' })
  ]
});

export class RuleEvaluator {
  
  /**
   * Evaluate a single condition against context
   */
  evaluateCondition(condition: PolicyCondition, context: EventContext): boolean {
    try {
      const actualValue = this.getValueFromPath(context, condition.field);
      
      switch (condition.operator) {
        case ConditionOperator.EQUALS:
          return actualValue === condition.value;
          
        case ConditionOperator.NOT_EQUALS:
          return actualValue !== condition.value;
          
        case ConditionOperator.GREATER_THAN:
          return actualValue > condition.value;
          
        case ConditionOperator.LESS_THAN:
          return actualValue < condition.value;
          
        case ConditionOperator.GREATER_THAN_OR_EQUAL:
          return actualValue >= condition.value;
          
        case ConditionOperator.LESS_THAN_OR_EQUAL:
          return actualValue <= condition.value;
          
        case ConditionOperator.IN:
          return Array.isArray(condition.value) && 
                 condition.value.includes(actualValue);
          
        case ConditionOperator.NOT_IN:
          return Array.isArray(condition.value) && 
                 !condition.value.includes(actualValue);
          
        case ConditionOperator.CONTAINS:
          if (typeof actualValue === 'string') {
            return actualValue.includes(String(condition.value));
          }
          if (Array.isArray(actualValue)) {
            return actualValue.includes(condition.value);
          }
          return false;
          
        case ConditionOperator.MATCHES:
          if (typeof actualValue === 'string') {
            const regex = new RegExp(condition.value);
            return regex.test(actualValue);
          }
          return false;
          
        case ConditionOperator.BETWEEN:
          if (Array.isArray(condition.value) && condition.value.length === 2) {
            return actualValue >= condition.value[0] && 
                   actualValue <= condition.value[1];
          }
          return false;
          
        default:
          logger.warn(`Unknown operator: ${condition.operator}`);
          return false;
      }
    } catch (error) {
      logger.error('Error evaluating condition:', error);
      return false;
    }
  }

  /**
   * Evaluate all conditions for a policy
   */
  evaluateConditions(conditions: PolicyCondition[], context: EventContext): boolean {
    if (!conditions || conditions.length === 0) {
      return true; // No conditions means always true
    }
    
    return conditions.every(condition => 
      this.evaluateCondition(condition, context)
    );
  }

  /**
   * Get value from context using dot notation
   */
  public getValueFromPath(context: EventContext, path: string): any {
    if (path === 'context') return context;
    if (path === 'data') return context.data;
    if (path === 'computed') return context.computed;
    
    // Handle paths like "data.customer.type" or "computed.total"
    const parts = path.split('.');
    let current: any = context;
    
    for (const part of parts) {
      if (current === null || current === undefined) {
        return undefined;
      }
      current = current[part];
    }
    
    return current;
  }

  /**
   * Evaluate a mathematical expression safely
   */
  evaluateExpression(expression: string, context: EventContext): any {
    try {
      const sandbox = {
        context: context,
        data: context.data,
        computed: context.computed || {},
        Math: Math,
        Date: Date,
        // Add helper functions
        sum: (arr: number[]) => arr.reduce((a, b) => a + b, 0),
        avg: (arr: number[]) => arr.reduce((a, b) => a + b, 0) / arr.length,
        round: (num: number, decimals: number) => {
          return Math.round(num * Math.pow(10, decimals)) / Math.pow(10, decimals);
        }
      };
      
      const script = new vm.Script(`(${expression})`);
      return script.runInNewContext(sandbox);
    } catch (error) {
      logger.error('Expression evaluation error:', error);
      throw new Error(`Failed to evaluate expression: ${expression}`);
    }
  }

  /**
   * Apply a template string with context values
   * Example: "Invoice #{data.invoiceNumber} for ${data.customer.name}"
   */
    applyTemplate(template: string, context: EventContext): string {
    return template.replace(/#\{([^}]+)\}/g, (match, path) => {
        const value = this.getValueFromPath(context, path.trim());
        return value !== undefined ? String(value) : match;
    });
    }
}
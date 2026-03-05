// src/models/policy.model.ts

import { Model, DataTypes, Optional } from 'sequelize';
import { sequelize } from '../config/database';
import { AccountingPolicy, BusinessEventType } from '../types/rule-engine.types';

export interface PolicyAttributes extends AccountingPolicy {
  id: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PolicyCreationAttributes extends Optional<PolicyAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

export class Policy extends Model<PolicyAttributes, PolicyCreationAttributes> implements PolicyAttributes {
  public id!: string;
  public name!: string;
  public description?: string;
  public eventType!: BusinessEventType | string;
  public priority!: number;
  public isActive!: boolean;
  public conditions!: any[];
  public actions!: any[];
  public schedule?: any;
  public validFrom?: Date;
  public validTo?: Date;
  public createdBy!: string;
  public createdAt!: Date;
  public updatedBy?: string;
  public updatedAt!: Date;
  public version!: number;
  public previousVersionId?: string;
  public tags?: string[];
  public config?: Record<string, any>;
}

Policy.init(
  {
      id: {
          type: DataTypes.UUID,
          defaultValue: DataTypes.UUIDV4,
          primaryKey: true
      },
      name: {
          type: DataTypes.STRING(255),
          allowNull: false,
          validate: {
              notEmpty: true
          }
      },
      description: {
          type: DataTypes.TEXT
      },
      eventType: {
          type: DataTypes.STRING(100),
          allowNull: false,
          field: 'event_type'
      },
      priority: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 100
      },
      isActive: {
          type: DataTypes.BOOLEAN,
          defaultValue: true,
          field: 'is_active'
      },
      conditions: {
          type: DataTypes.JSONB,
          allowNull: false,
          defaultValue: []
      },
      actions: {
          type: DataTypes.JSONB,
          allowNull: false,
          defaultValue: []
      },
      schedule: {
          type: DataTypes.JSONB
      },
      validFrom: {
          type: DataTypes.DATE,
          field: 'valid_from'
      },
      validTo: {
          type: DataTypes.DATE,
          field: 'valid_to'
      },
      createdBy: {
          type: DataTypes.UUID,
          allowNull: false,
          field: 'created_by'
      },
      updatedBy: {
          type: DataTypes.UUID,
          field: 'updated_by'
      },
      version: {
          type: DataTypes.INTEGER,
          allowNull: false,
          defaultValue: 1
      },
      previousVersionId: {
          type: DataTypes.UUID,
          field: 'previous_version_id'
      },
      tags: {
          type: DataTypes.ARRAY(DataTypes.STRING),
          defaultValue: []
      },
      config: {
          type: DataTypes.JSONB,
          defaultValue: {}
      },
      createdAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      },
      updatedAt: {
        type: DataTypes.DATE,
        allowNull: false,
        defaultValue: DataTypes.NOW
      }
  },
  {
    sequelize,
    tableName: 'policies',
    underscored: true,
    indexes: [
      {
        fields: ['event_type']
      },
      {
        fields: ['is_active']
      },
      {
        fields: ['priority']
      },
      {
        fields: ['tags']
      }
    ]
  }
);
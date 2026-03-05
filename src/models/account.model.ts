// src/models/account.model.ts

import { 
  Model, 
  DataTypes, 
  Optional,
  BelongsToGetAssociationMixin,
  HasManyGetAssociationsMixin
} from 'sequelize';
import { sequelize } from '../config/database';
import { AccountType, NormalBalance } from '../types/accounting.types';

export interface AccountAttributes {
  id: string;
  code: string;
  name: string;
  type: AccountType;
  normalBalance: NormalBalance;
  description?: string;
  isActive: boolean;
  isHeader: boolean;
  parentId?: string;
  level: number;
  path: string;
  metadata?: Record<string, any>;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface AccountCreationAttributes extends Optional<AccountAttributes, 'id' | 'createdAt' | 'updatedAt'> {}

export class Account extends Model<AccountAttributes, AccountCreationAttributes> implements AccountAttributes {
  public id!: string;
  public code!: string;
  public name!: string;
  public type!: AccountType;
  public normalBalance!: NormalBalance;
  public description?: string;
  public isActive!: boolean;
  public isHeader!: boolean;
  public parentId?: string;
  public level!: number;
  public path!: string;
  public metadata?: Record<string, any>;
  
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;

  // Association methods
  public getParent!: BelongsToGetAssociationMixin<Account>;
  public getChildren!: HasManyGetAssociationsMixin<Account>;
  
  // Timestamps
  public static readonly createdAtField = 'created_at';
  public static readonly updatedAtField = 'updated_at';
}

Account.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    code: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
      validate: {
        notEmpty: true
      }
    },
    name: {
      type: DataTypes.STRING(255),
      allowNull: false,
      validate: {
        notEmpty: true
      }
    },
    type: {
      type: DataTypes.ENUM(...Object.values(AccountType)),
      allowNull: false
    },
    normalBalance: {
      type: DataTypes.ENUM(...Object.values(NormalBalance)),
      allowNull: false
    },
    description: {
      type: DataTypes.TEXT
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true
    },
    isHeader: {
      type: DataTypes.BOOLEAN,
      defaultValue: false
    },
    parentId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'accounts',
        key: 'id'
      }
    },
    level: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0
    },
    path: {
      type: DataTypes.TEXT,
      allowNull: false,
      defaultValue: ''
    },
    metadata: {
      type: DataTypes.JSONB,
      defaultValue: {}
    }
  },
  {
    sequelize,
    tableName: 'accounts',
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['code']
      },
      {
        fields: ['type']
      },
      {
        fields: ['parent_id']
      },
      {
        fields: ['path']
      }
    ]
  }
);

// Self-referential association
Account.belongsTo(Account, { as: 'parent', foreignKey: 'parentId' });
Account.hasMany(Account, { as: 'children', foreignKey: 'parentId' });
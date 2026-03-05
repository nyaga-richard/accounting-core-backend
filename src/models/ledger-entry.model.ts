// src/models/ledger-entry.model.ts

import { Model, DataTypes, Optional } from 'sequelize';
import { sequelize } from '../config/database';
import { Account } from './account.model';

export interface LedgerEntryAttributes {
  id: string;
  transactionId: string;
  entryNumber: number;
  date: Date;
  accountId: string;
  accountCode: string;
  debitAmount: number;
  creditAmount: number;
  description?: string;
  reference?: string;
  createdBy?: string;
  metadata?: Record<string, any>;
  createdAt?: Date;
}

export interface LedgerEntryCreationAttributes extends Optional<LedgerEntryAttributes, 'id' | 'createdAt'> {}

export class LedgerEntry extends Model<LedgerEntryAttributes, LedgerEntryCreationAttributes> implements LedgerEntryAttributes {
  public id!: string;
  public transactionId!: string;
  public entryNumber!: number;
  public date!: Date;
  public accountId!: string;
  public accountCode!: string;
  public debitAmount!: number;
  public creditAmount!: number;
  public description?: string;
  public reference?: string;
  public createdBy?: string;
  public metadata?: Record<string, any>;
  
  public readonly createdAt!: Date;

  // Timestamps
  public static readonly createdAtField = 'created_at';
}

LedgerEntry.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true
    },
    transactionId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'transaction_id'
    },
    entryNumber: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'entry_number'
    },
    date: {
      type: DataTypes.DATE,
      allowNull: false
    },
    accountId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'account_id',
      references: {
        model: 'accounts',
        key: 'id'
      }
    },
    accountCode: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'account_code'
    },
    debitAmount: {
      type: DataTypes.DECIMAL(19, 4),
      allowNull: false,
      defaultValue: 0,
      field: 'debit_amount',
      validate: {
        min: 0
      }
    },
    creditAmount: {
      type: DataTypes.DECIMAL(19, 4),
      allowNull: false,
      defaultValue: 0,
      field: 'credit_amount',
      validate: {
        min: 0
      }
    },
    description: {
      type: DataTypes.TEXT
    },
    reference: {
      type: DataTypes.STRING(255)
    },
    createdBy: {
      type: DataTypes.UUID,
      field: 'created_by'
    },
    metadata: {
      type: DataTypes.JSONB,
      defaultValue: {}
    }
  },
  {
    sequelize,
    tableName: 'ledger_entries',
    underscored: true,
    timestamps: true,
    updatedAt: false, // Ledger entries are immutable, no updated_at
    indexes: [
      {
        fields: ['transaction_id']
      },
      {
        fields: ['account_id']
      },
      {
        fields: ['date']
      },
      {
        fields: ['account_id', 'date']
      }
    ],
    validate: {
      eitherDebitOrCredit(this: LedgerEntry) {
        if (this.debitAmount === 0 && this.creditAmount === 0) {
          throw new Error('Entry must have either debit or credit amount');
        }
        if (this.debitAmount > 0 && this.creditAmount > 0) {
          throw new Error('Entry cannot have both debit and credit amounts');
        }
      }
    }
  }
);

// Associations
LedgerEntry.belongsTo(Account, { foreignKey: 'accountId' });
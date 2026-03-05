import { sequelize } from '../src/config/database';

import '../src/models/account.model';
import '../src/models/policy.model';
import '../src/models/ledger-entry.model';

beforeAll(async () => {
  // Use test database
  process.env.NODE_ENV = 'test';
  process.env.DB_NAME = 'accounting_test';
  
  await sequelize.sync({ force: true });
});

afterAll(async () => {
  await sequelize.close();
});

afterEach(async () => {
  // Clean up tables but keep structure
  const tables = ['ledger_entries', 'accounts', 'policies'];
  for (const table of tables) {
    await sequelize.query(`TRUNCATE TABLE ${table} CASCADE;`);
  }
});
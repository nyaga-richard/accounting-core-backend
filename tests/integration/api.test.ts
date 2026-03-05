import request from 'supertest';
import App from '../../src/app';
import { Account } from '../../src/models/account.model';

describe('API Integration Tests', () => {
  let app: App;
  let server: any;

  beforeAll(() => {
    app = new App();
    server = app.app.listen(3001);
  });

  afterAll((done) => {
    server.close(done);
  });

  describe('Health Check', () => {
    it('should return 200 OK', async () => {
      const response = await request(app.app)
        .get('/health')
        .expect(200);

      expect(response.body.status).toBe('OK');
      expect(response.body.uptime).toBeDefined();
    });
  });

  describe('Account API', () => {
    it('should create and retrieve an account', async () => {
      // Create account
      const createResponse = await request(app.app)
        .post('/api/v1/accounts')
        .send({
          code: '1000',
          name: 'Cash',
          type: 'asset',
          normalBalance: 'debit',
          description: 'Test cash account'
        })
        .expect(201);

      expect(createResponse.body.success).toBe(true);
      expect(createResponse.body.data.id).toBeDefined();

      const accountId = createResponse.body.data.id;

      // Get account by ID
      const getResponse = await request(app.app)
        .get(`/api/v1/accounts/${accountId}`)
        .expect(200);

      expect(getResponse.body.data.code).toBe('1000');
      expect(getResponse.body.data.name).toBe('Cash');
    });

    it('should list accounts with pagination', async () => {
      // Create multiple accounts
      for (let i = 0; i < 15; i++) {
        await request(app.app)
          .post('/api/v1/accounts')
          .send({
            code: `${2000 + i}`,
            name: `Account ${i}`,
            type: i % 2 === 0 ? 'asset' : 'liability',
            normalBalance: i % 2 === 0 ? 'debit' : 'credit'
          });
      }

      // Test pagination
      const response = await request(app.app)
        .get('/api/v1/accounts?page=2&limit=5')
        .expect(200);

      expect(response.body.data.length).toBe(5);
      expect(response.body.pagination.page).toBe(2);
      expect(response.body.pagination.limit).toBe(5);
      expect(response.body.pagination.total).toBe(15);
    });

    it('should filter accounts by type', async () => {
      const response = await request(app.app)
        .get('/api/v1/accounts?type=asset')
        .expect(200);

      response.body.data.forEach((account: Account) => {
        expect(account.type).toBe('asset');
      });
    });
  });

  describe('Ledger API', () => {
    let cashAccount: any;
    let revenueAccount: any;

    beforeEach(async () => {
      // Create test accounts
      const cashRes = await request(app.app)
        .post('/api/v1/accounts')
        .send({
          code: '1100',
          name: 'Cash',
          type: 'asset',
          normalBalance: 'debit'
        });
      cashAccount = cashRes.body.data;

      const revenueRes = await request(app.app)
        .post('/api/v1/accounts')
        .send({
          code: '4100',
          name: 'Revenue',
          type: 'revenue',
          normalBalance: 'credit'
        });
      revenueAccount = revenueRes.body.data;
    });

    it('should post and verify a journal entry', async () => {
      // Post journal entry
      const postResponse = await request(app.app)
        .post('/api/v1/ledger/journal')
        .send({
          date: new Date().toISOString(),
          description: 'Test sale',
          reference: 'INV-001',
          entries: [
            {
              accountId: cashAccount.id,
              debit: 1000
            },
            {
              accountId: revenueAccount.id,
              credit: 1000
            }
          ]
        })
        .expect(201);

      expect(postResponse.body.success).toBe(true);
      expect(postResponse.body.data.transactionId).toBeDefined();
      expect(postResponse.body.data.entries.length).toBe(2);

      // Get trial balance
      const trialResponse = await request(app.app)
        .get('/api/v1/ledger/trial-balance')
        .expect(200);

      expect(trialResponse.body.success).toBe(true);
      
      // Find our accounts in trial balance
      const cashInTrial = trialResponse.body.data.accounts.find(
        (a: any) => a.accountCode === '1100'
      );
      const revenueInTrial = trialResponse.body.data.accounts.find(
        (a: any) => a.accountCode === '4100'
      );

      expect(cashInTrial.balance).toBe(1000);
      expect(revenueInTrial.balance).toBe(1000);
    });

    it('should get account balance', async () => {
      // Post a transaction
      await request(app.app)
        .post('/api/v1/ledger/journal')
        .send({
          date: new Date().toISOString(),
          description: 'Test transaction',
          entries: [
            {
              accountId: cashAccount.id,
              debit: 500
            },
            {
              accountId: revenueAccount.id,
              credit: 500
            }
          ]
        });

      // Get balance
      const balanceResponse = await request(app.app)
        .get(`/api/v1/ledger/accounts/${cashAccount.id}/balance`)
        .expect(200);

      expect(balanceResponse.body.data.balance).toBe(500);
    });

    it('should handle invalid journal entries', async () => {
      // Try to post unbalanced entry
      const response = await request(app.app)
        .post('/api/v1/ledger/journal')
        .send({
          date: new Date().toISOString(),
          description: 'Invalid entry',
          entries: [
            {
              accountId: cashAccount.id,
              debit: 1000
            },
            {
              accountId: revenueAccount.id,
              credit: 900
            }
          ]
        })
        .expect(400);

      expect(response.body.success).toBe(false);
      expect(response.body.error).toContain('does not balance');
    });
  });
});
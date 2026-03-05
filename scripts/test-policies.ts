import axios from 'axios';

import { v4 as uuidv4 } from 'uuid';

const userId = uuidv4();

const API_BASE = 'http://localhost:3000/api/v1';

async function testPolicyEngine() {
  console.log('🧪 Testing Policy Engine...\n');

  try {
    // 1. Create accounts
    console.log('📊 Creating test accounts...');
    
    const cashRes = await axios.post(`${API_BASE}/accounts`, {
      code: '1257',
      name: 'Cash',
      type: 'asset',
      normalBalance: 'debit'
    });
    const cashAccount = cashRes.data.data;

    const revenueRes = await axios.post(`${API_BASE}/accounts`, {
      code: '1258',
      name: 'Service Revenue',
      type: 'revenue',
      normalBalance: 'credit'
    });
    const revenueAccount = revenueRes.data.data;

    const deferredRes = await axios.post(`${API_BASE}/accounts`, {
      code: '1259',
      name: 'Deferred Revenue',
      type: 'liability',
      normalBalance: 'credit'
    });
    const deferredAccount = deferredRes.data.data;

    console.log('✅ Accounts created\n');

    // 2. Create policies
    console.log('📊 Creating policies...');

    // Immediate revenue policy
    const immediatePolicy = await axios.post(`${API_BASE}/policies`, {
      name: 'Immediate Revenue',
      description: 'Recognize revenue immediately for services',
      eventType: 'invoice.created',
      priority: 100,
      isActive: true,
      conditions: [
        {
          id: '1',
          field: 'data.type',
          operator: 'equals',
          value: 'service'
        }
      ],
      actions: [
        {
          type: 'createLedgerEntry',
          debitAccount: {
            type: 'fixed',
            fixedAccountId: cashAccount.id
          },
          creditAccount: {
            type: 'fixed',
            fixedAccountId: revenueAccount.id
          },
          amount: {
            type: 'fromContext',
            contextPath: 'data.amount'
          },
          descriptionTemplate: 'Service: ${data.description}'
        }
      ],
      createdBy: userId
    });
    console.log('✅ Immediate revenue policy created');

    // Deferred revenue policy
    const deferredPolicy = await axios.post(`${API_BASE}/policies`, {
      name: 'Deferred Revenue',
      description: 'Defer revenue for subscriptions',
      eventType: 'invoice.created',
      priority: 200,
      isActive: true,
      conditions: [
        {
          id: '1',
          field: 'data.type',
          operator: 'equals',
          value: 'subscription'
        }
      ],
      actions: [
        {
          type: 'createLedgerEntry',
          debitAccount: {
            type: 'fixed',
            fixedAccountId: cashAccount.id
          },
          creditAccount: {
            type: 'fixed',
            fixedAccountId: deferredAccount.id
          },
          amount: {
            type: 'fromContext',
            contextPath: 'data.amount'
          },
          descriptionTemplate: 'Subscription: ${data.description}'
        }
      ],
      createdBy: userId
    });
    console.log('✅ Deferred revenue policy created\n');

    console.log('Immediate policy ID:', immediatePolicy.data.data.id);
    console.log('Deferred policy ID:', deferredPolicy.data.data.id);

    // 3. Test immediate revenue
    console.log('📊 Testing immediate revenue...');
    const serviceEvent = await axios.post(`${API_BASE}/policies/events`, {
      eventType: 'invoice.created',
      data: {
        type: 'service',
        amount: 1000,
        description: 'Consulting services',
        customer: 'Acme Corp'
      }
    });
    console.log('✅ Service event processed:', serviceEvent.data);

    // 4. Test deferred revenue
    console.log('\n📊 Testing deferred revenue...');
    const subscriptionEvent = await axios.post(`${API_BASE}/policies/events`, {
      eventType: 'invoice.created',
      data: {
        type: 'subscription',
        amount: 1200,
        description: 'Annual subscription',
        customer: 'Beta Inc',
        billingPeriod: 'annual'
      }
    });
    console.log('✅ Subscription event processed:', subscriptionEvent.data);

    // 5. Check trial balance
    console.log('\n📊 Checking trial balance...');
    const trialBalance = await axios.get(`${API_BASE}/ledger/trial-balance`);
    console.log('Trial Balance:');
    trialBalance.data.data.accounts.forEach((item: any) => {
      console.log(`  ${item.accountCode}: $${item.balance} ${item.isDebitBalance ? 'Dr' : 'Cr'}`);
    });

    // 6. Check queue status
    console.log('\n📊 Queue status:');
    const queueStatus = await axios.get(`${API_BASE}/policies/queue-status`);
    console.log(queueStatus.data.data);

  } catch (error: any) {
    console.error('❌ Test failed:', error.response?.data || error.message);
  }
}

testPolicyEngine();
import axios from 'axios';

const API_BASE = 'http://localhost:3000/api/v1';

// async function sleep(ms: number) {
//   return new Promise(resolve => setTimeout(resolve, ms));
// }

async function testAccountingSystem() {
  console.log('🧪 Starting Accounting System Tests...\n');

  try {
    // Test 1: Health Check
    console.log('📊 Test 1: Health Check');
    const health = await axios.get('http://localhost:3000/health');
    console.log('✅ Health OK:', health.data);
    console.log();

    // Test 2: Create Accounts
    console.log('📊 Test 2: Creating Accounts');
    
    const cashAccount = await axios.post(`${API_BASE}/accounts`, {
      code: '1000',
      name: 'Cash - Operating',
      type: 'asset',
      normalBalance: 'debit',
      description: 'Main operating cash account'
    });
    console.log('✅ Cash Account Created:', cashAccount.data.data.code);

    const revenueAccount = await axios.post(`${API_BASE}/accounts`, {
      code: '4000',
      name: 'Service Revenue',
      type: 'revenue',
      normalBalance: 'credit',
      description: 'Revenue from services'
    });
    console.log('✅ Revenue Account Created:', revenueAccount.data.data.code);

    const expenseAccount = await axios.post(`${API_BASE}/accounts`, {
      code: '5000',
      name: 'Salaries Expense',
      type: 'expense',
      normalBalance: 'debit',
      description: 'Employee salaries'
    });
    console.log('✅ Expense Account Created:', expenseAccount.data.data.code);

    const arAccount = await axios.post(`${API_BASE}/accounts`, {
      code: '1200',
      name: 'Accounts Receivable',
      type: 'asset',
      normalBalance: 'debit',
      description: 'Money owed by customers'
    });
    console.log('✅ AR Account Created:', arAccount.data.data.code);

    console.log();

    // Test 3: List Accounts
    console.log('📊 Test 3: Listing All Accounts');
    const accounts = await axios.get(`${API_BASE}/accounts`);
    console.log(`✅ Found ${accounts.data.data.length} accounts`);
    accounts.data.data.forEach((acc: any) => {
      console.log(`   ${acc.code} - ${acc.name} (${acc.type})`);
    });
    console.log();

    // Test 4: Post Revenue Transaction
    console.log('📊 Test 4: Posting Revenue Transaction');
    const revenueTx = await axios.post(`${API_BASE}/ledger/journal`, {
      date: new Date().toISOString(),
      description: 'Service revenue for January',
      reference: 'INV-2024-001',
      entries: [
        {
          accountId: cashAccount.data.data.id,
          debit: 5000
        },
        {
          accountId: revenueAccount.data.data.id,
          credit: 5000
        }
      ]
    });
    console.log('✅ Revenue Transaction Posted:', revenueTx.data.data.transactionId);
    console.log(`   Entries: ${revenueTx.data.data.entries.length}`);
    console.log();

    // Test 5: Post Expense Transaction
    console.log('📊 Test 5: Posting Expense Transaction');
    const expenseTx = await axios.post(`${API_BASE}/ledger/journal`, {
      date: new Date().toISOString(),
      description: 'January salaries',
      reference: 'PAYROLL-2024-01',
      entries: [
        {
          accountId: expenseAccount.data.data.id,
          debit: 3000
        },
        {
          accountId: cashAccount.data.data.id,
          credit: 3000
        }
      ]
    });
    console.log('✅ Expense Transaction Posted:', expenseTx.data.data.transactionId);
    console.log();

    // Test 6: Post Credit Sale (AR transaction)
    console.log('📊 Test 6: Posting Credit Sale');
    const creditTx = await axios.post(`${API_BASE}/ledger/journal`, {
      date: new Date().toISOString(),
      description: 'Credit sale to customer',
      reference: 'INV-2024-002',
      entries: [
        {
          accountId: arAccount.data.data.id,
          debit: 2000
        },
        {
          accountId: revenueAccount.data.data.id,
          credit: 2000
        }
      ]
    });
    console.log('✅ Credit Sale Posted:', creditTx.data.data.transactionId);
    console.log();

    // Test 7: Get Account Balances
    console.log('📊 Test 7: Getting Account Balances');
    
    const cashBalance = await axios.get(
      `${API_BASE}/ledger/accounts/${cashAccount.data.data.id}/balance`
    );
    console.log(`💰 Cash Balance: $${cashBalance.data.data.balance}`);

    const revenueBalance = await axios.get(
      `${API_BASE}/ledger/accounts/${revenueAccount.data.data.id}/balance`
    );
    console.log(`💰 Revenue Balance: $${revenueBalance.data.data.balance}`);

    const expenseBalance = await axios.get(
      `${API_BASE}/ledger/accounts/${expenseAccount.data.data.id}/balance`
    );
    console.log(`💰 Expense Balance: $${expenseBalance.data.data.balance}`);

    const arBalance = await axios.get(
      `${API_BASE}/ledger/accounts/${arAccount.data.data.id}/balance`
    );
    console.log(`💰 AR Balance: $${arBalance.data.data.balance}`);
    console.log();

    // Test 8: Get Trial Balance
    console.log('📊 Test 8: Generating Trial Balance');
    const trialBalance = await axios.get(`${API_BASE}/ledger/trial-balance`);
    console.log('📋 Trial Balance:');
    trialBalance.data.data.accounts.forEach((item: any) => {
      const type = item.isDebitBalance ? 'Dr' : 'Cr';
      console.log(`   ${item.accountCode} - ${item.accountName}: $${item.balance} ${type}`);
    });
    console.log(`\n   Totals: Dr $${trialBalance.data.data.totals.totalDebits} | Cr $${trialBalance.data.data.totals.totalCredits}`);
    console.log(`   Difference: $${trialBalance.data.data.totals.difference}`);
    console.log();

    // Test 9: Get Account Transactions
    console.log('📊 Test 9: Getting Cash Account Transactions');
    const transactions = await axios.get(
      `${API_BASE}/ledger/accounts/${cashAccount.data.data.id}/transactions`
    );
    console.log(`✅ Found ${transactions.data.data.length} transactions`);
    transactions.data.data.forEach((tx: any) => {
      const amount = tx.debitAmount > 0 ? `+$${tx.debitAmount}` : `-$${tx.creditAmount}`;
      console.log(`   ${new Date(tx.date).toLocaleDateString()}: ${tx.description} ${amount}`);
    });
    console.log();

    // Test 10: Test Error Handling - Unbalanced Transaction
    console.log('📊 Test 10: Testing Error Handling - Unbalanced Transaction');
    try {
      await axios.post(`${API_BASE}/ledger/journal`, {
        date: new Date().toISOString(),
        description: 'Unbalanced transaction',
        entries: [
          {
            accountId: cashAccount.data.data.id,
            debit: 1000
          },
          {
            accountId: revenueAccount.data.data.id,
            credit: 900
          }
        ]
      });
    } catch (error: any) {
      console.log('✅ Correctly caught error:', error.response.data.error);
    }
    console.log();

    // Test 11: Validate Account Structure
    console.log('📊 Test 11: Validating Account Structure');
    const validation = await axios.get(`${API_BASE}/accounts/validate-structure`);
    console.log('✅ Structure Validation:', validation.data.data);
    console.log();

    console.log('🎉 All tests completed successfully!');

  } catch (error) {
    console.error('❌ Test failed:', error);
  }
}

// Run the tests
testAccountingSystem();
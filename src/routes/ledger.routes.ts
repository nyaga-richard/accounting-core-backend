// src/routes/ledger.routes.ts

import { Router } from 'express';
import { LedgerController } from '../controllers/ledger.controller';

const router = Router();
const ledgerController = new LedgerController();

// Journal entries
router.post('/journal', ledgerController.postJournalEntry);

// Balances and reports
router.get('/trial-balance', ledgerController.getTrialBalance);
router.get('/accounts/:accountId/balance', ledgerController.getAccountBalance);
router.get('/accounts/:accountId/transactions', ledgerController.getAccountTransactions);

export default router;
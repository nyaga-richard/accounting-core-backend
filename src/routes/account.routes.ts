// src/routes/account.routes.ts

import { Router } from 'express';
import { AccountController } from '../controllers/account.controller';

const router = Router();
const accountController = new AccountController();

// Enum endpoints
router.get('/types', accountController.getAccountTypes);
router.get('/normal-balance-types', accountController.getNormalBalanceTypes);

// Account management
router.post('/', accountController.createAccount);
router.get('/', accountController.listAccounts);
router.get('/tree', accountController.getAccountTree);
router.get('/validate-structure', accountController.validateStructure);
router.get('/code/:code', accountController.getAccountByCode);
router.get('/:id', accountController.getAccountById);
router.put('/:id', accountController.updateAccount);
router.delete('/:id/deactivate', accountController.deactivateAccount);

export default router;
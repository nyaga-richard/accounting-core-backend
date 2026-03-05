// src/routes/policy.routes.ts

import { Router } from 'express';
import { PolicyController } from '../controllers/policy.controller';

const router = Router();
const policyController = new PolicyController();

// Event types
router.get('/event-types', policyController.getEventTypes);

// Event emission
router.post('/events', policyController.emitEvent);
router.get('/queue-status', policyController.getQueueStatus);

// Policy CRUD
router.post('/', policyController.createPolicy);
router.get('/', policyController.listPolicies);
router.get('/:id', policyController.getPolicyById);
router.put('/:id', policyController.updatePolicy);
router.delete('/:id', policyController.deletePolicy);

export default router;
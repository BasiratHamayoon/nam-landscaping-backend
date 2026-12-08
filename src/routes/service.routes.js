import { Router } from 'express';
import {
  getPublicServices,
  getPublicServiceBySlug,
  getPublicSubServiceBySlug,
  getAdminServices,
  getAdminSubServiceById,
  createSubService,
  updateSubService,
  toggleSubServiceStatus,
  deleteSubService,
  getAdminPillars,
  createServicePillar,
  updateServicePillar,
  deleteServicePillar,
} from '../controllers/service.controller.js';
import {
  validateCreateSubService,
  validateUpdateSubService,
  validateServicePillar,
} from '../validators/service.validator.js';
import { protect } from '../middlewares/auth.middleware.js';
import { upload } from '../middlewares/multer.middleware.js';

const router = Router();

// ============================================================================
// PROTECTED ADMIN ROUTES (`/dashboard/services`, `/new`, `/[id]`)
// ============================================================================
router.get('/admin/all', protect, getAdminServices);

router.get('/admin/pillars', protect, getAdminPillars);

router.post(
  '/admin/pillars',
  protect,
  upload.single('image'),
  validateServicePillar,
  createServicePillar
);

router.put(
  '/admin/pillars/:id',
  protect,
  upload.single('image'),
  updateServicePillar
);

router.delete('/admin/pillars/:id', protect, deleteServicePillar);

router.get('/admin/:id', protect, getAdminSubServiceById);

router.post(
  '/admin',
  protect,
  upload.single('image'),
  validateCreateSubService,
  createSubService
);

router.put(
  '/admin/:id',
  protect,
  upload.single('image'),
  validateUpdateSubService,
  updateSubService
);

router.patch('/admin/:id/toggle-status', protect, toggleSubServiceStatus);

router.delete('/admin/:id', protect, deleteSubService);

// ============================================================================
// PUBLIC STOREFRONT & NAVBAR ROUTES (`/services`, `/[service]`, `/[service]/[subService]`)
// ============================================================================
router.get('/', getPublicServices);
router.get('/:serviceSlug', getPublicServiceBySlug);
router.get('/:serviceSlug/:subServiceSlug', getPublicSubServiceBySlug);

export default router;
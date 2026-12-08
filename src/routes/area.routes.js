import { Router } from 'express';
import {
  getPublicAreas,
  getPublicAreaBySlug,
  getAdminAreas,
  getAdminAreaById,
  createArea,
  updateArea,
  deleteArea,
} from '../controllers/area.controller.js';
import {
  validateCreateArea,
  validateUpdateArea,
} from '../validators/area.validator.js';
import { protect } from '../middlewares/auth.middleware.js';
import { upload } from '../middlewares/multer.middleware.js';

const router = Router();

// ============================================================================
// PROTECTED ADMIN ROUTES (`/dashboard/areas`, `/new`, `/[id]`)
// ============================================================================
router.get('/admin/all', protect, getAdminAreas);

router.get('/admin/:id', protect, getAdminAreaById);

router.post(
  '/admin',
  protect,
  upload.single('coverImage'),
  validateCreateArea,
  createArea
);

router.put(
  '/admin/:id',
  protect,
  upload.single('coverImage'),
  validateUpdateArea,
  updateArea
);

router.delete('/admin/:id', protect, deleteArea);

// ============================================================================
// PUBLIC STOREFRONT ROUTES (`/area-we-serve`, `/area-we-serve/[area]`)
// ============================================================================
router.get('/', getPublicAreas);
router.get('/:slug', getPublicAreaBySlug);

export default router;
import { Router } from "express"
import { protect } from "../middlewares/auth.middleware.js"
import { upload } from "../middlewares/multer.middleware.js"
import { validateRequest } from "../middlewares/validate.middleware.js"
import {
  createProductValidator,
  updateProductValidator,
  productIdParamValidator,
  filterQueryValidator,
} from "../validators/product.validator.js"
import {
  getAdminProducts,
  createProduct,
  updateProduct,
  deleteProduct,
  toggleProductStatus,
  getPublicProducts,
  getProductByIdOrSlug,
  searchGlobal,
  getCategoriesSummary,
} from "../controllers/product.controller.js"

const router = Router()

// ==========================================
// PUBLIC USER STOREFRONT ROUTES
// ==========================================
router.get("/search/global", searchGlobal)
router.get("/categories/summary", getCategoriesSummary)
router.get("/", filterQueryValidator, validateRequest, getPublicProducts)
router.get("/:idOrSlug", getProductByIdOrSlug)

// ==========================================
// PROTECTED ADMIN DASHBOARD ROUTES
// ==========================================
router.use(protect)

router.get("/admin/all", getAdminProducts)

router.post(
  "/admin",
  upload.single("image"),
  createProductValidator,
  validateRequest,
  createProduct
)

router.put(
  "/admin/:id",
  upload.single("image"),
  updateProductValidator,
  validateRequest,
  updateProduct
)

router.patch(
  "/admin/:id/toggle-status",
  productIdParamValidator,
  validateRequest,
  toggleProductStatus
)

router.delete(
  "/admin/:id",
  productIdParamValidator,
  validateRequest,
  deleteProduct
)

export default router
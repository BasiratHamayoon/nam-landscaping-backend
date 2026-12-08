import { Router } from "express";
import {
  getPublicSettings,
  getAdminSettings,
  updateCompanyProfile,
  updateNotifications,
  updatePricingRules,
  updateSecurity,
  updateAllSettings,
} from "../controllers/settings.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = Router();

// Public route (for Navbar phone/email/banner, Footer, Cart VAT rate)
router.get("/public", getPublicSettings);

// Protected Admin routes (for SettingsPage.jsx)
router.use(protect);

router.get("/", getAdminSettings);
router.get("/admin", getAdminSettings);
router.put("/", updateAllSettings);

router.put("/profile", updateCompanyProfile);
router.patch("/profile", updateCompanyProfile);

router.put("/notifications", updateNotifications);
router.patch("/notifications", updateNotifications);

router.put("/pricing", updatePricingRules);
router.patch("/pricing", updatePricingRules);

router.put("/security", updateSecurity);
router.patch("/security", updateSecurity);

export default router;
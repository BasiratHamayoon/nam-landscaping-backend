import { Router } from "express";
import {
  publicGlobalSearch,
  getPublicNavMenus,
  adminGlobalSearch,
} from "../controllers/search.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = Router();

// Public User Search & Dynamic Navigation Menus (SearchModal.jsx & Navbar.jsx)
router.get("/", publicGlobalSearch);
router.get("/nav-menus", getPublicNavMenus);

// Protected Admin Quick Search (AdminHeader.jsx)
router.get("/admin", protect, adminGlobalSearch);

export default router;
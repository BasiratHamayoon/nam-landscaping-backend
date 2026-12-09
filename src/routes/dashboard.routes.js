import { Router } from "express"
import { protect } from "../middlewares/auth.middleware.js"
import {
  getDashboardOverview,
  getSidebarBadges,
  markInquiryAsRead,
} from "../controllers/dashboard.controller.js"

const router = Router()

router.use(protect)

router.get("/", getDashboardOverview)
router.get("/sidebar-badges", getSidebarBadges)
router.patch("/inquiries/:id/read", markInquiryAsRead)

export default router
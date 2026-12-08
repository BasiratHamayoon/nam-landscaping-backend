import { Router } from "express";
import {
  getAdminNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  createNotification,
  deleteNotification,
  clearReadNotifications,
} from "../controllers/notification.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = Router();

router.use(protect);

router.get("/", getAdminNotifications);
router.get("/header", getAdminNotifications);
router.post("/", createNotification);

router.patch("/mark-all-read", markAllNotificationsRead);
router.put("/read-all", markAllNotificationsRead);
router.delete("/clear-read", clearReadNotifications);

router.patch("/:id/read", markNotificationRead);
router.delete("/:id", deleteNotification);

export default router;
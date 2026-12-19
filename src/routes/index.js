import { Router } from "express";
import authRoutes from "./auth.routes.js";
import productRoutes from "./product.routes.js";
import serviceRoutes from "./service.routes.js";
import areaRoutes from "./area.routes.js";
import inquiryRoutes from "./inquiry.routes.js";
import orderRoutes from "./order.routes.js";
import cartRoutes from "./cart.routes.js";
import whatsappRoutes from "./whatsapp.routes.js";
import settingsRoutes from "./settings.routes.js";
import notificationRoutes from "./notification.routes.js";
import searchRoutes from "./search.routes.js";
import dashboardRoutes from "./dashboard.routes.js";

const router = Router();

router.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "The Maple Landscaping API is running",
    timestamp: new Date().toISOString(),
  });
});

router.use("/auth", authRoutes);
router.use("/products", productRoutes);
router.use("/services", serviceRoutes);
router.use("/areas", areaRoutes);
router.use("/inquiries", inquiryRoutes);
router.use("/contacts", inquiryRoutes); // Alias for public ContactForm
router.use("/orders", orderRoutes);
router.use("/cart", cartRoutes);
router.use("/whatsapp", whatsappRoutes);
router.use("/settings", settingsRoutes);
router.use("/notifications", notificationRoutes);
router.use("/search", searchRoutes);
router.use("/dashboard", dashboardRoutes);

export default router;
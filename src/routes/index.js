import { Router } from "express";
import authRoutes from "./auth.routes.js";
import serviceRoutes from "./service.routes.js";
import settingsRoutes from "./settings.routes.js";
import productRoutes from "./product.routes.js";
import areaRoutes from "./area.routes.js";
import inquiryRoutes from "./inquiry.routes.js";

const router = Router();

router.get("/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "The Maple Landscaping API is running",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
  });
});

router.use("/auth", authRoutes);
router.use("/products", productRoutes);
router.use("/services", serviceRoutes);
router.use("/areas", areaRoutes);
router.use("/inquiries", inquiryRoutes);
router.use("/contacts", inquiryRoutes); 
router.use("/settings", settingsRoutes);

export default router;
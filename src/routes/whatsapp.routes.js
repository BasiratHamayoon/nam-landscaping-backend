import { Router } from "express";
import {
  getWhatsappInfoPublic,
  getOrderWhatsappLinkPublic,
  getProductWhatsappLinkPublic,
  getServiceWhatsappLinkPublic,
  logWhatsappClick,
  updateWhatsappConfigAdmin,
  getWhatsappLeadsAdmin,
  deleteWhatsappLeadAdmin,
} from "../controllers/whatsapp.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = Router();

// Public contact links
router.get("/", getWhatsappInfoPublic);
router.get("/order/:id", getOrderWhatsappLinkPublic);
router.get("/product", getProductWhatsappLinkPublic);
router.get("/service", getServiceWhatsappLinkPublic);
router.post("/click", logWhatsappClick);

// Admin
router.use(protect);
router.get("/admin/leads", getWhatsappLeadsAdmin);
router.put("/admin/config", updateWhatsappConfigAdmin);
router.delete("/admin/leads/:id", deleteWhatsappLeadAdmin);

export default router;
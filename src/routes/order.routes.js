import { Router } from "express";
import {
  checkoutEcommerceOrder,
  createContractRequest,
  trackOrderPublic,
  getPublicInvoice,
  getAllOrdersAdmin,
  getOrderByIdAdmin,
  createOrderAdmin,
  updateOrderStatusAdmin,
  updatePaymentStatusAdmin,
  assignProjectManagerAdmin,
  addOrderNoteAdmin,
  updateOrderDetailsAdmin,
  deleteOrderAdmin,
  exportOrdersCsvAdmin,
  getInvoiceDataAdmin,
} from "../controllers/order.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = Router();

// ==========================================
// 🛍️ PUBLIC STOREFRONT (NO AUTH REQUIRED)
// ==========================================
router.post("/checkout", checkoutEcommerceOrder);
router.post("/", checkoutEcommerceOrder); // Alias
router.post("/contract", createContractRequest);
router.post("/contract-request", createContractRequest); // Alias
router.get("/track/:id", trackOrderPublic);
router.get("/invoice/:id", getPublicInvoice);

// ==========================================
// 🔒 ADMIN ONLY ROUTES (STRICT PROTECT)
// ==========================================
router.use(protect);

router.get("/admin/all", getAllOrdersAdmin);
router.get("/admin/export-csv", exportOrdersCsvAdmin);
router.post("/admin", createOrderAdmin);
router.get("/admin/:id/invoice", getInvoiceDataAdmin);
router.get("/admin/:id", getOrderByIdAdmin);
router.patch("/admin/:id/status", updateOrderStatusAdmin);
router.put("/admin/:id", updateOrderStatusAdmin);
router.put("/admin/:id/details", updateOrderDetailsAdmin);
router.patch("/admin/:id/payment", updatePaymentStatusAdmin);
router.patch("/admin/:id/assign", assignProjectManagerAdmin);
router.post("/admin/:id/notes", addOrderNoteAdmin);
router.delete("/admin/:id", deleteOrderAdmin);

export default router;
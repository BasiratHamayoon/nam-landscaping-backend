import { Router } from "express";
import {
  submitPublicInquiry,
  getAllInquiriesAdmin,
  getInquiryByIdAdmin,
  updateInquiryStatusAdmin,
  assignConsultantAdmin,
  addInquiryNoteAdmin,
  deleteInquiryAdmin,
  exportInquiriesCsvAdmin,
} from "../controllers/inquiry.controller.js";
import { protect } from "../middlewares/auth.middleware.js";

const router = Router();

// ==================================================
// Public Route (Contact page form submissions)
// POST /api/v1/inquiries (or /api/v1/contacts)
// ==================================================
router.post("/", submitPublicInquiry);

// ==================================================
// Protected Admin Routes
// ==================================================
router.use(protect);

router.get("/admin/all", getAllInquiriesAdmin);
router.get("/admin/export-csv", exportInquiriesCsvAdmin);
router.get("/admin/:id", getInquiryByIdAdmin);

// Status, schedule & general lead updates
router.patch("/admin/:id/status", updateInquiryStatusAdmin);
router.put("/admin/:id", updateInquiryStatusAdmin);

// Consultant assignment
router.patch("/admin/:id/assign", assignConsultantAdmin);

// Internal team notes
router.post("/admin/:id/notes", addInquiryNoteAdmin);

// Delete inquiry
router.delete("/admin/:id", deleteInquiryAdmin);

export default router;
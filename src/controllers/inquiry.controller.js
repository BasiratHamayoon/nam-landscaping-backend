import mongoose from "mongoose";
import Inquiry from "../models/Inquiry.model.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import {
  publicInquiryValidation,
  updateStatusValidation,
  assignConsultantValidation,
  addNoteValidation,
} from "../validators/inquiry.validator.js";

const formatDateTime = (date = new Date()) => {
  const d = new Date(date);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  const strTime = `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
  return `${yyyy}-${mm}-${dd} ${strTime}`;
};

// Helper to look up an inquiry by MongoDB _id OR customId ("INQ-XXXX")
const findInquiryByIdOrCustomId = async (idParam) => {
  if (mongoose.Types.ObjectId.isValid(idParam)) {
    const doc = await Inquiry.findById(idParam);
    if (doc) return doc;
  }
  return await Inquiry.findOne({ customId: String(idParam).toUpperCase() });
};

// ==========================================
// PUBLIC: Submit Contact / Consultation Lead
// ==========================================
export const submitPublicInquiry = asyncHandler(async (req, res) => {
  const { error, value } = publicInquiryValidation.validate(req.body);

  if (error) {
    const errorMessages = error.details.map((detail) => detail.message);
    throw new ApiError(400, "Validation failed", errorMessages);
  }

  const clientName = value.clientName || value.name;

  const inquiry = await Inquiry.create({
    clientName,
    email: value.email,
    phone: value.phone,
    company: value.company || "Private Owner",
    serviceCategory: value.serviceCategory || "Villa Landscape Design",
    propertyType: value.propertyType || "Residential Villa",
    location: value.location || "Dubai, UAE",
    estimatedBudget: value.estimatedBudget || "AED 50,000 - 150,000",
    priority: value.priority || "Standard",
    message: value.message,
    status: "New Lead",
    timeline: [
      {
        status: "New Lead",
        date: formatDateTime(),
        note: "Consultation inquiry received via online storefront form.",
      },
    ],
  });

  return res.status(201).json(
    new ApiResponse(
      201,
      {
        inquiry,
        referenceId: inquiry.customId,
      },
      "Your consultation inquiry has been submitted successfully. Our landscape team will contact you within 24 hours."
    )
  );
});

// ==========================================
// ADMIN: Get All Inquiries + Pipeline KPIs
// ==========================================
export const getAllInquiriesAdmin = asyncHandler(async (req, res) => {
  const { search, status, category, priority } = req.query;

  const filter = {};

  if (status && status !== "all") {
    filter.status = status;
  }

  if (priority && priority !== "all") {
    filter.priority = priority;
  }

  if (category && category !== "all") {
    filter.serviceCategory = category;
  }

  if (search && search.trim() !== "") {
    const queryRegex = new RegExp(search.trim(), "i");
    filter.$or = [
      { customId: queryRegex },
      { clientName: queryRegex },
      { company: queryRegex },
      { serviceCategory: queryRegex },
      { location: queryRegex },
      { phone: queryRegex },
      { email: queryRegex },
    ];
  }

  const [inquiries, allForKpis] = await Promise.all([
    Inquiry.find(filter).sort({ createdAt: -1 }),
    Inquiry.find({}, "status priority"),
  ]);

  const kpis = {
    total: allForKpis.length,
    vipCount: allForKpis.filter((i) => i.priority === "VIP High").length,
    scheduledCount: allForKpis.filter(
      (i) => i.status === "Consultation Scheduled"
    ).length,
    closedCount: allForKpis.filter((i) => i.status === "Contract Closed").length,
  };

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        inquiries,
        kpis,
      },
      "Inquiries and pipeline statistics retrieved successfully"
    )
  );
});

// ==========================================
// ADMIN: Get Single Inquiry Details
// ==========================================
export const getInquiryByIdAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const inquiry = await findInquiryByIdOrCustomId(id);

  if (!inquiry) {
    throw new ApiError(404, `Inquiry record '${id}' not found`);
  }

  return res
    .status(200)
    .json(new ApiResponse(200, inquiry, "Inquiry details retrieved successfully"));
});

// ==========================================
// ADMIN: Update Status, Schedule, Log Note
// ==========================================
export const updateInquiryStatusAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const { error, value } = updateStatusValidation.validate(req.body);

  if (error) {
    const errorMessages = error.details.map((detail) => detail.message);
    throw new ApiError(400, "Validation failed", errorMessages);
  }

  const inquiry = await findInquiryByIdOrCustomId(id);

  if (!inquiry) {
    throw new ApiError(404, `Inquiry record '${id}' not found`);
  }

  const statusChanged = inquiry.status !== value.status;
  inquiry.status = value.status;

  if (value.consultationDate !== undefined) {
    inquiry.consultationDate = value.consultationDate;
  }

  if (value.consultant) {
    inquiry.assignedConsultant = value.consultant;
  }

  const nowFormatted = formatDateTime();
  const logNote =
    value.note ||
    (statusChanged
      ? `Status updated to ${value.status}`
      : "Inquiry record updated by administrator");

  inquiry.timeline.unshift({
    status: value.status,
    date: nowFormatted,
    note: logNote,
  });

  await inquiry.save();

  return res
    .status(200)
    .json(new ApiResponse(200, inquiry, "Inquiry status updated successfully"));
});

// ==========================================
// ADMIN: Assign Senior Consultant
// ==========================================
export const assignConsultantAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const { error, value } = assignConsultantValidation.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const inquiry = await findInquiryByIdOrCustomId(id);

  if (!inquiry) {
    throw new ApiError(404, `Inquiry record '${id}' not found`);
  }

  inquiry.assignedConsultant = value.consultant;

  inquiry.timeline.unshift({
    status: inquiry.status,
    date: formatDateTime(),
    note: `Assigned senior landscape consultant: ${value.consultant}`,
  });

  await inquiry.save();

  return res
    .status(200)
    .json(new ApiResponse(200, inquiry, "Consultant assigned successfully"));
});

// ==========================================
// ADMIN: Add Internal Team Note
// ==========================================
export const addInquiryNoteAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const { error, value } = addNoteValidation.validate(req.body);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const inquiry = await findInquiryByIdOrCustomId(id);

  if (!inquiry) {
    throw new ApiError(404, `Inquiry record '${id}' not found`);
  }

  const authorName = req.admin?.name || value.author || "Admin";

  const newNote = {
    text: value.text,
    author: authorName,
    date: formatDateTime(),
  };

  inquiry.notes.unshift(newNote);
  await inquiry.save();

  return res
    .status(201)
    .json(new ApiResponse(201, inquiry, "Internal note logged successfully"));
});

// ==========================================
// ADMIN: Delete Inquiry
// ==========================================
export const deleteInquiryAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;

  const inquiry = await findInquiryByIdOrCustomId(id);

  if (!inquiry) {
    throw new ApiError(404, `Inquiry record '${id}' not found`);
  }

  await Inquiry.findByIdAndDelete(inquiry._id);

  return res
    .status(200)
    .json(new ApiResponse(200, { id: inquiry.customId || id }, "Inquiry deleted successfully"));
});

// ==========================================
// ADMIN: Export Leads as CSV
// ==========================================
export const exportInquiriesCsvAdmin = asyncHandler(async (req, res) => {
  const inquiries = await Inquiry.find().sort({ createdAt: -1 });

  const headers = [
    "Lead ID",
    "Submitted Date",
    "Client Name",
    "Email",
    "Phone",
    "Company",
    "Service Category",
    "Property Type",
    "Location",
    "Estimated Budget",
    "Priority",
    "Pipeline Status",
    "Assigned Consultant",
    "Consultation Date",
    "Project Scope Message",
  ];

  const escapeCsv = (str) => {
    if (!str) return '""';
    const cleanStr = String(str).replace(/"/g, '""');
    return `"${cleanStr}"`;
  };

  const rows = inquiries.map((i) => [
    escapeCsv(i.customId),
    escapeCsv(i.submittedAt),
    escapeCsv(i.clientName),
    escapeCsv(i.email),
    escapeCsv(i.phone),
    escapeCsv(i.company),
    escapeCsv(i.serviceCategory),
    escapeCsv(i.propertyType),
    escapeCsv(i.location),
    escapeCsv(i.estimatedBudget),
    escapeCsv(i.priority),
    escapeCsv(i.status),
    escapeCsv(i.assignedConsultant),
    escapeCsv(i.consultationDate),
    escapeCsv(i.message),
  ]);

  const csvContent = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");

  res.setHeader("Content-Type", "text/csv");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="inquiries-leads-${Date.now()}.csv"`
  );

  return res.status(200).send(csvContent);
});
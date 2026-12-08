import mongoose from "mongoose";
import Order from "../models/Order.model.js";
import { WhatsappConfig, WhatsappLead } from "../models/Whatsapp.model.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import { logClickValidation, updateConfigValidation } from "../validators/whatsapp.validator.js";

const buildWaLink = (phone, message) =>
  `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

const getConfig = async () => {
  let cfg = await WhatsappConfig.findOne();
  if (!cfg) cfg = await WhatsappConfig.create({});
  return cfg;
};

export const getWhatsappInfoPublic = asyncHandler(async (req, res) => {
  const cfg = await getConfig();
  return res.status(200).json(
    new ApiResponse(
      200,
      {
        phoneNumber: cfg.phoneNumber,
        displayNumber: cfg.displayNumber,
        defaultMessage: cfg.defaultMessage,
        isActive: cfg.isActive,
        chatLink: buildWaLink(cfg.phoneNumber, cfg.defaultMessage),
        whatsappLink: buildWaLink(cfg.phoneNumber, cfg.defaultMessage),
        callLink: `tel:${cfg.displayNumber.replace(/\s/g, "")}`,
      },
      "WhatsApp contact info retrieved"
    )
  );
});

export const getOrderWhatsappLinkPublic = asyncHandler(async (req, res) => {
  const idParam = (req.params.id || "").toString().trim();
  let order = null;
  if (mongoose.Types.ObjectId.isValid(idParam)) order = await Order.findById(idParam);
  if (!order) order = await Order.findOne({ customId: idParam.toUpperCase() });
  if (!order) throw new ApiError(404, "Order not found");
  const cfg = await getConfig();
  const message = `Hello Royal Plantscape! I need assistance with order ${order.customId} - ${order.serviceTitle} (AED ${Number(order.totalAmount).toLocaleString()}). Name: ${order.customerName}.`;
  return res.status(200).json(
    new ApiResponse(200, { orderId: order.customId, phoneNumber: cfg.phoneNumber, message, whatsappLink: buildWaLink(cfg.phoneNumber, message) }, "Order WhatsApp link generated")
  );
});

export const getProductWhatsappLinkPublic = asyncHandler(async (req, res) => {
  const cfg = await getConfig();
  const title = (req.query.title || req.query.name || "this product").toString().trim();
  const id = (req.query.id || req.query.productId || "").toString().trim();
  const priceQ = req.query.price ? ` priced at AED ${Number(req.query.price).toLocaleString()}` : "";
  const message = `Hello! I'm interested in "${title}"${id ? ` (ID: ${id})` : ""}${priceQ}. Is it available for delivery in Dubai?`;
  return res.status(200).json(
    new ApiResponse(200, { phoneNumber: cfg.phoneNumber, message, whatsappLink: buildWaLink(cfg.phoneNumber, message) }, "Product WhatsApp link generated")
  );
});

export const getServiceWhatsappLinkPublic = asyncHandler(async (req, res) => {
  const cfg = await getConfig();
  const service = (req.query.service || req.query.serviceTitle || "landscaping service").toString().trim();
  const location = (req.query.location || "Dubai").toString().trim();
  const message = `Hello! I would like a free consultation for "${service}" at ${location}. Please share availability and quotation process.`;
  return res.status(200).json(
    new ApiResponse(200, { phoneNumber: cfg.phoneNumber, message, whatsappLink: buildWaLink(cfg.phoneNumber, message) }, "Service WhatsApp link generated")
  );
});

export const logWhatsappClick = asyncHandler(async (req, res) => {
  const { value } = logClickValidation.validate(req.body);
  const cfg = await getConfig();
  const finalMessage = value.message || cfg.defaultMessage;
  const link = buildWaLink(cfg.phoneNumber, finalMessage);
  const lead = await WhatsappLead.create({
    source: value.source,
    referenceId: value.referenceId,
    customerName: value.customerName,
    phone: value.phone,
    message: finalMessage,
    link,
    userAgent: req.headers["user-agent"] || "",
  });
  return res.status(201).json(
    new ApiResponse(201, { leadId: lead._id, whatsappLink: link, message: finalMessage }, "WhatsApp inquiry logged")
  );
});

export const updateWhatsappConfigAdmin = asyncHandler(async (req, res) => {
  const { error, value } = updateConfigValidation.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);
  let cfg = await WhatsappConfig.findOne();
  if (!cfg) cfg = new WhatsappConfig({});
  if (value.phoneNumber) cfg.phoneNumber = value.phoneNumber;
  if (value.displayNumber) cfg.displayNumber = value.displayNumber;
  if (value.defaultMessage) cfg.defaultMessage = value.defaultMessage;
  if (value.isActive !== undefined) cfg.isActive = value.isActive;
  cfg.updatedBy = req.admin?.name || req.admin?.email || "Admin";
  await cfg.save();
  return res.status(200).json(new ApiResponse(200, cfg, "WhatsApp config updated"));
});

export const getWhatsappLeadsAdmin = asyncHandler(async (req, res) => {
  const { search, source } = req.query;
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 50));
  const filter = {};
  if (source && source !== "all") filter.source = source;
  if (search && String(search).trim() !== "") {
    const rx = new RegExp(String(search).trim(), "i");
    filter.$or = [{ referenceId: rx }, { customerName: rx }, { phone: rx }, { message: rx }];
  }
  const [leads, total, totalAll, bySourceAgg] = await Promise.all([
    WhatsappLead.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    WhatsappLead.countDocuments(filter),
    WhatsappLead.countDocuments({}),
    WhatsappLead.aggregate([{ $group: { _id: "$source", count: { $sum: 1 } } }]),
  ]);
  const startDay = new Date();
  startDay.setHours(0, 0, 0, 0);
  const today = await WhatsappLead.countDocuments({ createdAt: { $gte: startDay } });
  const bySource = {};
  bySourceAgg.forEach((r) => (bySource[r._id] = r.count));
  return res.status(200).json(
    new ApiResponse(
      200,
      { leads, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) || 1 }, kpis: { total: totalAll, today, bySource } },
      "WhatsApp leads retrieved"
    )
  );
});

export const deleteWhatsappLeadAdmin = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) throw new ApiError(404, "Lead not found");
  const lead = await WhatsappLead.findByIdAndDelete(id);
  if (!lead) throw new ApiError(404, "Lead not found");
  return res.status(200).json(new ApiResponse(200, { id }, "Lead deleted"));
});
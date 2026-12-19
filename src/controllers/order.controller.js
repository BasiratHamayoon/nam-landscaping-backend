// backend/controllers/Order.controller.js
import mongoose from "mongoose";
import Order from "../models/Order.model.js";
import Cart from "../models/Cart.model.js";
import { WhatsappConfig } from "../models/Whatsapp.model.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import {
  checkoutValidation,
  contractRequestValidation,
  adminCreateOrderValidation,
  updateStatusValidation,
  updatePaymentValidation,
  assignManagerValidation,
  addNoteValidation,
} from "../validators/order.validator.js";

const formatDateTime = (date = new Date()) => {
  const d = new Date(date);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  let h = d.getHours();
  const min = String(d.getMinutes()).padStart(2, "0");
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${yyyy}-${mm}-${dd} ${String(h).padStart(2, "0")}:${min} ${ampm}`;
};

const findOrderByIdOrCustomId = async (idParam) => {
  const clean = (idParam || "").toString().trim();
  if (mongoose.Types.ObjectId.isValid(clean)) {
    const byId = await Order.findById(clean);
    if (byId) return byId;
  }
  return await Order.findOne({ customId: clean.toUpperCase() });
};

const buildWaLink = (phone, message) =>
  `https://wa.me/${phone}?text=${encodeURIComponent(message)}`;

const getWhatsappPhone = async () => {
  try {
    const cfg = await WhatsappConfig.findOne();
    if (cfg?.phoneNumber) return cfg.phoneNumber.replace(/[^\d]/g, "");
  } catch {}
  return "971586453671";
};

const parseBudgetToNumber = (str = "") => {
  const matches = String(str).match(/[\d,]+/g);
  if (!matches || !matches.length) return 0;
  return Number(matches[0].replace(/,/g, "")) || 0;
};

const decrementStock = async (items = []) => {
  try {
    const mod = await import("../models/Product.model.js");
    const Product = mod.default;
    if (!Product) return;
    for (const it of items) {
      if (!it.productId) continue;
      try {
        let prod = null;
        if (mongoose.Types.ObjectId.isValid(it.productId)) {
          prod = await Product.findById(it.productId).catch(() => null);
        }
        if (!prod) {
          prod = await Product.findOne({
            $or: [{ customId: it.productId }, { slug: it.productId }],
          }).catch(() => null);
        }
        if (!prod) continue;
        if (prod.stockCount !== undefined)
          await Product.findByIdAndUpdate(prod._id, { $inc: { stockCount: -it.quantity } });
        else if (prod.stock !== undefined)
          await Product.findByIdAndUpdate(prod._id, { $inc: { stock: -it.quantity } });
        else if (prod.quantity !== undefined)
          await Product.findByIdAndUpdate(prod._id, { $inc: { quantity: -it.quantity } });
      } catch {}
    }
  } catch {}
};

const maskEmail = (email = "") => {
  const parts = String(email).split("@");
  if (parts.length !== 2) return "***";
  return `${parts[0].slice(0, 1)}***@${parts[1]}`;
};
const maskPhone = (phone = "") => {
  const p = String(phone);
  if (p.length <= 4) return "****";
  return `${p.slice(0, 3)}****${p.slice(-3)}`;
};

/* ---------- PUBLIC: E-commerce checkout ---------- */
export const checkoutEcommerceOrder = asyncHandler(async (req, res) => {
  const { error, value } = checkoutValidation.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);

  let orderItems = [];
  let cartDoc = null;

  if (value.sessionId) {
    cartDoc = await Cart.findOne({ sessionId: value.sessionId });
    if (cartDoc && cartDoc.items.length > 0) {
      orderItems = cartDoc.items.map((ci) => ({
        productId: ci.productId,
        name: ci.title || ci.name,
        category: "E-Commerce Product",
        price: ci.price,
        quantity: ci.quantity,
        total: ci.price * ci.quantity,
        image: ci.image || "",
      }));
    }
  }
  if (orderItems.length === 0 && value.items && value.items.length > 0) {
    orderItems = value.items.map((it) => ({
      productId: it.productId || "",
      name: it.name || it.title,
      category: it.category || "E-Commerce Product",
      price: it.price,
      quantity: it.quantity,
      total: it.price * it.quantity,
      image: it.image || "",
    }));
  }
  if (orderItems.length === 0)
    throw new ApiError(400, "Your cart is empty. Please add products before checkout.");

  const serviceTitle =
    value.serviceTitle ||
    (orderItems.length === 1 ? orderItems[0].name : `Specimen Plant Order (${orderItems.length} items)`);

  const order = await Order.create({
    type: "E-Commerce Purchase",
    serviceTitle,
    customerName: value.customerName,
    contactPerson: value.contactPerson || value.customerName,
    email: value.email,
    phone: value.phone,
    location: value.location || "Dubai, UAE",
    paymentMethod: value.paymentMethod || "Cash on Delivery",
    status: "Pending Approval",
    paymentStatus: "Unpaid",
    paidAmount: 0,
    source: cartDoc ? "Cart" : "Direct",
    sessionId: value.sessionId || "",
    items: orderItems,
    customerMessage: value.customerMessage || "",
    milestone: "Order Received - Awaiting Site Review",
    completionPercentage: 5,
  });

  if (cartDoc) {
    cartDoc.status = "Converted";
    cartDoc.items = [];
    await cartDoc.save();
  }

  await decrementStock(orderItems);

  const waPhone = await getWhatsappPhone();
  const waMessage = `Hello The Maple Landscaping LLC! I just placed order ${order.customId} (${serviceTitle}) worth AED ${Number(order.totalAmount).toLocaleString()}. Name: ${order.customerName}. Please confirm my order.`;
  const whatsappLink = buildWaLink(waPhone, waMessage);
  const invoiceNo = `INV-${order.customId.replace("ORD-", "")}`;

  return res.status(201).json(
    new ApiResponse(
      201,
      { order, invoiceNo, whatsappLink, referenceId: order.customId, remainingBalance: order.totalAmount },
      "Order placed successfully. The Maple Landscaping LLC team will contact you shortly for confirmation."
    )
  );
});

/* ---------- PUBLIC: Service contract request ---------- */
export const createContractRequest = asyncHandler(async (req, res) => {
  const { error, value } = contractRequestValidation.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);

  let total = value.totalAmount;
  if (total === null || total === undefined) total = parseBudgetToNumber(value.estimatedBudget);
  total = Number(total) || 0;

  const order = await Order.create({
    type: "Service Contract",
    serviceTitle: value.serviceTitle,
    customerName: value.customerName,
    contactPerson: value.customerName,
    company: value.company || "",
    email: value.email,
    phone: value.phone,
    location: value.location || "Dubai, UAE",
    paymentMethod: "Bank Transfer",
    status: "Pending Approval",
    paymentStatus: "Unpaid",
    paidAmount: 0,
    totalAmount: total,
    source: "Contract Request",
    items: [
      { productId: "", name: value.serviceTitle, category: "Landscape Service", price: total, quantity: 1, total, image: "" },
    ],
    customerMessage: value.message || "",
    milestone: "Lead Received - Awaiting Site Survey",
    completionPercentage: 0,
    notes: value.message
      ? [{ text: `Contract request: ${value.message}`.slice(0, 500), author: value.customerName, date: formatDateTime() }]
      : [],
  });

  const waPhone = await getWhatsappPhone();
  const whatsappLink = buildWaLink(
    waPhone,
    `Hello The Maple Landscaping LLC! I requested a service contract ${order.customId} for "${value.serviceTitle}" at ${order.location}. Name: ${order.customerName}.`
  );

  return res.status(201).json(
    new ApiResponse(
      201,
      { order, whatsappLink, referenceId: order.customId, invoiceNo: `INV-${order.customId.replace("ORD-", "")}` },
      "Contract request submitted successfully. Our landscape consultant will schedule a site survey."
    )
  );
});

/* ---------- PUBLIC: Track + Invoice ---------- */
export const trackOrderPublic = asyncHandler(async (req, res) => {
  const order = await findOrderByIdOrCustomId(req.params.id);
  if (!order) throw new ApiError(404, "Order not found. Please check your Order ID.");
  const remainingBalance = Math.max(0, Number(order.totalAmount) - Number(order.paidAmount || 0));
  const waPhone = await getWhatsappPhone();
  return res.status(200).json(
    new ApiResponse(
      200,
      {
        id: order.customId,
        customId: order.customId,
        type: order.type,
        serviceTitle: order.serviceTitle,
        status: order.status,
        paymentStatus: order.paymentStatus,
        totalAmount: order.totalAmount,
        paidAmount: order.paidAmount,
        remainingBalance,
        subtotal: order.subtotal,
        vatAmount: order.vatAmount,
        invoiceNo: `INV-${order.customId.replace("ORD-", "")}`,
        orderDate: order.orderDate,
        milestone: order.milestone,
        completionPercentage: order.completionPercentage,
        location: order.location,
        customerName: order.customerName,
        emailMasked: maskEmail(order.email),
        phoneMasked: maskPhone(order.phone),
        items: order.items,
        timeline: order.timeline,
        projectManager: order.projectManager,
        leadEngineer: order.leadEngineer,
        whatsappLink: buildWaLink(waPhone, `Hello The Maple Landscaping LLC! I need help with my order ${order.customId} (${order.serviceTitle}).`),
      },
      "Order tracking details retrieved"
    )
  );
});

export const getPublicInvoice = asyncHandler(async (req, res) => {
  const order = await findOrderByIdOrCustomId(req.params.id);
  if (!order) throw new ApiError(404, "Invoice not found for this Order ID.");
  const remainingBalance = Math.max(0, Number(order.totalAmount) - Number(order.paidAmount || 0));
  return res.status(200).json(
    new ApiResponse(
      200,
      {
        invoiceNo: `INV-${order.customId.replace("ORD-", "")}`,
        orderId: order.customId,
        orderDate: order.orderDate,
        type: order.type,
        serviceTitle: order.serviceTitle,
        customerName: order.customerName,
        contactPerson: order.contactPerson,
        emailMasked: maskEmail(order.email),
        phoneMasked: maskPhone(order.phone),
        location: order.location,
        paymentMethod: order.paymentMethod,
        paymentStatus: order.paymentStatus,
        items: order.items,
        subtotal: order.subtotal,
        vatAmount: order.vatAmount,
        totalAmount: order.totalAmount,
        paidAmount: order.paidAmount,
        remainingBalance,
        companyInfo: {
          name: "The Maple Landscaping LLC",
          phone: "+971 58 645 3671",
          email: "info@themaplelandscaping.com",
          address: "Al Quoz Industrial Area 3, Dubai, UAE",
        },
      },
      "Invoice retrieved successfully"
    )
  );
});

/* ---------- ADMIN ---------- */
export const getAllOrdersAdmin = asyncHandler(async (req, res) => {
  const { search, type, status, paymentStatus } = req.query;
  const filter = {};
  if (status && status !== "all") filter.status = status;
  if (type && type !== "all") {
    if (type === "contract") filter.type = "Service Contract";
    else if (type === "ecommerce") filter.type = "E-Commerce Purchase";
    else filter.type = type;
  }
  if (paymentStatus && paymentStatus !== "all") {
    const low = String(paymentStatus).toLowerCase();
    if (low.includes("partial") || low.includes("deposit")) filter.paymentStatus = { $in: ["Partial", "Deposit Paid"] };
    else filter.paymentStatus = paymentStatus;
  }
  if (search && String(search).trim() !== "") {
    const rx = new RegExp(String(search).trim(), "i");
    filter.$or = [
      { customId: rx },
      { customerName: rx },
      { serviceTitle: rx },
      { location: rx },
      { email: rx },
      { phone: rx },
      { contactPerson: rx },
    ];
  }

  const [orders, allForKpis] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1 }),
    Order.find({}, "status paymentStatus type totalAmount paidAmount"),
  ]);

  const kpis = {
    total: allForKpis.length,
    totalRev: allForKpis.reduce((s, o) => s + (Number(o.totalAmount) || 0), 0),
    totalPaid: allForKpis.reduce((s, o) => s + (Number(o.paidAmount) || 0), 0),
    activeCount: allForKpis.filter((o) => o.status === "Active Contract" || o.status === "In Progress").length,
    pendingCount: allForKpis.filter((o) => o.status === "Pending Approval").length,
    completedCount: allForKpis.filter((o) => o.status === "Completed").length,
    contractCount: allForKpis.filter((o) => o.type === "Service Contract").length,
    ecommerceCount: allForKpis.filter((o) => o.type === "E-Commerce Purchase").length,
  };

  return res.status(200).json(new ApiResponse(200, { orders, kpis }, "Orders retrieved successfully"));
});

export const getOrderByIdAdmin = asyncHandler(async (req, res) => {
  const order = await findOrderByIdOrCustomId(req.params.id);
  if (!order) throw new ApiError(404, `Order '${req.params.id}' not found`);
  return res.status(200).json(new ApiResponse(200, order, "Order details retrieved"));
});

export const createOrderAdmin = asyncHandler(async (req, res) => {
  const { error, value } = adminCreateOrderValidation.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);

  let items = value.items || [];
  if ((!items || items.length === 0) && value.type === "Service Contract") {
    const p = Number(value.totalAmount) || 0;
    items = [{ productId: "", name: value.serviceTitle, category: "Landscape Service", price: p, quantity: 1, total: p, image: "" }];
  }
  const order = await Order.create({
    type: value.type,
    serviceTitle: value.serviceTitle,
    customerName: value.customerName,
    contactPerson: value.contactPerson || value.customerName,
    company: value.company || "",
    email: value.email,
    phone: value.phone,
    location: value.location || "Dubai, UAE",
    paymentMethod: value.paymentMethod || "Bank Transfer",
    status: value.status || "Pending Approval",
    paymentStatus: value.paymentStatus || "Unpaid",
    paidAmount: value.paidAmount ?? 0,
    totalAmount: value.totalAmount ?? 0,
    milestone: value.milestone || "",
    completionPercentage: value.completionPercentage ?? 0,
    projectManager: value.projectManager || "Unassigned",
    leadEngineer: value.leadEngineer || "Unassigned",
    source: "Admin",
    items: items.map((it) => ({ ...it, total: Number(it.price) * Number(it.quantity) })),
  });

  return res.status(201).json(new ApiResponse(201, order, "Order created successfully"));
});

export const updateOrderStatusAdmin = asyncHandler(async (req, res) => {
  const { error, value } = updateStatusValidation.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);
  const order = await findOrderByIdOrCustomId(req.params.id);
  if (!order) throw new ApiError(404, `Order '${req.params.id}' not found`);

  order.status = value.status;
  if (value.milestone !== undefined) order.milestone = value.milestone;
  if (value.completionPercentage !== undefined) order.completionPercentage = value.completionPercentage;
  if (value.status === "Completed") order.completionPercentage = 100;

  order.timeline.unshift({
    status: value.status,
    date: formatDateTime(),
    note: value.note || `Updated status to ${value.status}${value.milestone ? ` - ${value.milestone}` : ""} (${order.completionPercentage}%)`,
  });
  await order.save();
  return res.status(200).json(new ApiResponse(200, order, "Order status updated"));
});

export const updatePaymentStatusAdmin = asyncHandler(async (req, res) => {
  const { error, value } = updatePaymentValidation.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);
  const order = await findOrderByIdOrCustomId(req.params.id);
  if (!order) throw new ApiError(404, `Order '${req.params.id}' not found`);

  let nextStatus = value.paymentStatus;
  if (Number(value.paidAmount) >= Number(order.totalAmount) && Number(order.totalAmount) > 0 && nextStatus !== "Refunded") {
    nextStatus = "Paid";
  }
  order.paymentStatus = nextStatus;
  order.paidAmount = value.paidAmount;
  order.timeline.unshift({
    status: order.status,
    date: formatDateTime(),
    note: `Payment updated: ${nextStatus} - Paid AED ${Number(value.paidAmount).toLocaleString()} of AED ${Number(order.totalAmount).toLocaleString()}`,
  });
  await order.save();
  return res.status(200).json(new ApiResponse(200, order, "Payment status updated"));
});

export const assignProjectManagerAdmin = asyncHandler(async (req, res) => {
  const { error, value } = assignManagerValidation.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);
  const order = await findOrderByIdOrCustomId(req.params.id);
  if (!order) throw new ApiError(404, `Order '${req.params.id}' not found`);

  if (value.projectManager) order.projectManager = value.projectManager || "Unassigned";
  if (value.leadEngineer) order.leadEngineer = value.leadEngineer || "Unassigned";
  order.timeline.unshift({
    status: order.status,
    date: formatDateTime(),
    note: `Team assigned - PM: ${order.projectManager}, Engineer: ${order.leadEngineer}`,
  });
  await order.save();
  return res.status(200).json(new ApiResponse(200, order, "Team assigned successfully"));
});

export const addOrderNoteAdmin = asyncHandler(async (req, res) => {
  const { error, value } = addNoteValidation.validate(req.body);
  if (error) throw new ApiError(400, error.details[0].message);
  const order = await findOrderByIdOrCustomId(req.params.id);
  if (!order) throw new ApiError(404, `Order '${req.params.id}' not found`);
  order.notes.unshift({
    text: value.text,
    author: req.admin?.name || value.author || "Admin",
    date: formatDateTime(),
  });
  await order.save();
  return res.status(201).json(new ApiResponse(201, order, "Log entry posted"));
});

export const updateOrderDetailsAdmin = asyncHandler(async (req, res) => {
  const order = await findOrderByIdOrCustomId(req.params.id);
  if (!order) throw new ApiError(404, `Order '${req.params.id}' not found`);
  const b = req.body || {};

  if (b.serviceTitle) order.serviceTitle = String(b.serviceTitle).trim();
  if (b.customerName) order.customerName = String(b.customerName).trim();
  if (b.contactPerson !== undefined) order.contactPerson = String(b.contactPerson).trim();
  if (b.company !== undefined) order.company = String(b.company).trim();
  if (b.email) order.email = String(b.email).trim().toLowerCase();
  if (b.phone) order.phone = String(b.phone).trim();
  if (b.location) order.location = String(b.location).trim();
  if (b.paymentMethod) order.paymentMethod = String(b.paymentMethod).trim();

  if (Array.isArray(b.items) && b.items.length > 0) {
    order.items = b.items.map((raw) => {
      const price = Number(raw.price) || 0;
      const quantity = Number(raw.quantity) || 1;
      return {
        productId: (raw.productId || raw.id || "").toString(),
        name: (raw.name || raw.title || "Item").toString(),
        category: (raw.category || "General").toString(),
        price,
        quantity,
        total: price * quantity,
        image: (raw.image || "").toString(),
      };
    });
    if (b.totalAmount === undefined || b.totalAmount === null || b.totalAmount === "") {
      const sub = order.items.reduce((s, it) => s + it.total, 0);
      order.subtotal = sub;
      order.vatAmount = Math.round(sub * 0.05);
      order.totalAmount = sub + order.vatAmount;
    }
  }
  if (b.totalAmount !== undefined && b.totalAmount !== null && b.totalAmount !== "") {
    const t = Number(b.totalAmount);
    if (!Number.isNaN(t) && t >= 0) {
      order.totalAmount = t;
      order.subtotal = Math.round(t / 1.05);
      order.vatAmount = t - order.subtotal;
    }
  }

  order.timeline.unshift({ status: order.status, date: formatDateTime(), note: "Order details / contract value updated by admin" });
  await order.save();
  return res.status(200).json(new ApiResponse(200, order, "Order details updated"));
});

export const deleteOrderAdmin = asyncHandler(async (req, res) => {
  const order = await findOrderByIdOrCustomId(req.params.id);
  if (!order) throw new ApiError(404, `Order '${req.params.id}' not found`);
  await Order.findByIdAndDelete(order._id);
  return res.status(200).json(new ApiResponse(200, { id: order.customId }, "Order deleted"));
});

export const exportOrdersCsvAdmin = asyncHandler(async (req, res) => {
  const orders = await Order.find().sort({ createdAt: -1 });
  const headers = ["Order ID","Order Date","Type","Service Title","Customer","Email","Phone","Location","Total (AED)","Paid (AED)","Remaining (AED)","Payment Status","Order Status","Milestone","Progress %","Project Manager","Lead Engineer"];
  const esc = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const rows = orders.map((o) => [
    esc(o.customId), esc(o.orderDate), esc(o.type), esc(o.serviceTitle), esc(o.customerName),
    esc(o.email), esc(o.phone), esc(o.location), o.totalAmount, o.paidAmount,
    Math.max(0, Number(o.totalAmount) - Number(o.paidAmount || 0)),
    esc(o.paymentStatus), esc(o.status), esc(o.milestone), o.completionPercentage,
    esc(o.projectManager), esc(o.leadEngineer),
  ]);
  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  res.setHeader("Content-Type", "text/csv");
  res.setHeader("Content-Disposition", `attachment; filename="orders-${Date.now()}.csv"`);
  return res.status(200).send(csv);
});

export const getInvoiceDataAdmin = asyncHandler(async (req, res) => {
  const order = await findOrderByIdOrCustomId(req.params.id);
  if (!order) throw new ApiError(404, `Order '${req.params.id}' not found`);
  const remainingBalance = Math.max(0, Number(order.totalAmount) - Number(order.paidAmount || 0));
  return res.status(200).json(
    new ApiResponse(
      200,
      {
        order,
        invoice: {
          invoiceNo: `INV-${order.customId.replace("ORD-", "")}`,
          orderId: order.customId,
          orderDate: order.orderDate,
          subtotal: order.subtotal,
          vatAmount: order.vatAmount,
          totalAmount: order.totalAmount,
          paidAmount: order.paidAmount,
          remainingBalance,
          paymentMethod: order.paymentMethod,
          paymentStatus: order.paymentStatus,
        },
      },
      "Invoice data retrieved"
    )
  );
});
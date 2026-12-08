import Notification from "../models/Notification.model.js";
import Settings from "../models/Settings.model.js";
import Order from "../models/Order.model.js";
import Inquiry from "../models/Inquiry.model.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";

// Reusable helper to trigger notifications from any controller
export const createSystemNotification = async ({
  title,
  desc,
  type = "system",
  priority = "medium",
  referenceId = "",
  link = "",
  isVipLead = false,
  isHighValueOrder = false,
  isLowStock = false,
}) => {
  try {
    const settings = await Settings.getSingleton();
    const prefs = settings.notifications || {};

    if (isVipLead && prefs.emailVipLeads === false) return null;
    if (isHighValueOrder && prefs.smsHighValueOrders === false) return null;
    if (isLowStock && prefs.lowStockAlerts === false) return null;

    if (referenceId) {
      const existing = await Notification.findOne({ referenceId, type });
      if (existing) return existing;
    }

    return await Notification.create({
      title,
      desc,
      type,
      priority,
      referenceId,
      link,
      read: false,
    });
  } catch (err) {
    console.error("Failed to create system notification:", err.message);
    return null;
  }
};

// Sync recent DB Orders & Inquiries into Notifications if none exist yet
const syncRecentOperationalFeed = async () => {
  const count = await Notification.countDocuments();
  if (count > 0) return;

  const [recentOrders, recentInquiries] = await Promise.all([
    Order.find().sort({ createdAt: -1 }).limit(5),
    Inquiry.find().sort({ createdAt: -1 }).limit(5),
  ]);

  const notificationsToInsert = [];

  for (const order of recentOrders) {
    const isHighVal = Number(order.totalAmount || 0) >= 100000;
    notificationsToInsert.push({
      title: isHighVal
        ? `High-Value Order (${order.customId})`
        : `New Order (${order.customId})`,
      desc: `${order.customerName} • ${order.location || "Dubai"} • AED ${Number(
        order.totalAmount || 0
      ).toLocaleString()}`,
      type: "order",
      priority: isHighVal ? "high" : "medium",
      referenceId: order.customId,
      link: `/dashboard/orders/${order.customId}`,
      read: false,
      createdAt: order.createdAt || new Date(),
    });
  }

  for (const inq of recentInquiries) {
    const isVip = inq.priority === "VIP High";
    notificationsToInsert.push({
      title: isVip
        ? `VIP Villa Lead (${inq.customId})`
        : `Site Inquiry (${inq.customId})`,
      desc: `${inq.clientName} • ${inq.location || "Dubai"} • ${inq.serviceCategory}`,
      type: "inquiry",
      priority: isVip ? "high" : "medium",
      referenceId: inq.customId,
      link: `/dashboard/inquiries/${inq.customId}`,
      read: false,
      createdAt: inq.createdAt || new Date(),
    });
  }

  if (notificationsToInsert.length > 0) {
    await Notification.insertMany(notificationsToInsert);
  }
};

// Format recent orders & inquiries for AdminHeader.jsx quick search & dashboard slice
const getFormattedHeaderData = async () => {
  const [orders, inquiries] = await Promise.all([
    Order.find().sort({ createdAt: -1 }).limit(15),
    Inquiry.find().sort({ createdAt: -1 }).limit(15),
  ]);

  const recentOrders = orders.map((o) => ({
    id: o.customId || o._id.toString(),
    client: o.customerName,
    area: o.location || "Dubai, UAE",
    service: o.serviceTitle,
    amount: `AED ${Number(o.totalAmount || 0).toLocaleString()}`,
    totalAmount: o.totalAmount,
    status: o.status,
    type: o.type,
  }));

  const recentInquiries = inquiries.map((l) => ({
    id: l.customId || l._id.toString(),
    name: l.clientName,
    area: l.location || "Dubai, UAE",
    service: l.serviceCategory,
    priority: l.priority,
    status: l.status,
  }));

  return { recentOrders, recentInquiries };
};

// @desc    Get Live Operations Notifications + Header Recent Orders/Inquiries
// @route   GET /api/v1/notifications
// @route   GET /api/v1/notifications/header
// @access  Private (Admin)
export const getAdminNotifications = asyncHandler(async (req, res) => {
  await syncRecentOperationalFeed();

  const limit = Math.min(Number(req.query.limit) || 30, 100);
  const filter = {};
  if (req.query.unreadOnly === "true") {
    filter.read = false;
  }

  const [notifications, unreadCount, headerData] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(limit),
    Notification.countDocuments({ read: false }),
    getFormattedHeaderData(),
  ]);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        notifications: notifications.map((n) => n.toJSON()),
        unreadCount,
        recentOrders: headerData.recentOrders,
        recentInquiries: headerData.recentInquiries,
      },
      "Notifications & live operations feed fetched successfully"
    )
  );
});

// @desc    Mark All Notifications as Read (matches markAllNotificationsRead in AdminHeader.jsx)
// @route   PATCH /api/v1/notifications/mark-all-read
// @route   PUT /api/v1/notifications/read-all
// @access  Private (Admin)
export const markAllNotificationsRead = asyncHandler(async (req, res) => {
  await Notification.updateMany({ read: false }, { $set: { read: true } });

  const notifications = await Notification.find()
    .sort({ createdAt: -1 })
    .limit(30);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        notifications: notifications.map((n) => n.toJSON()),
        unreadCount: 0,
      },
      "All notifications marked as read"
    )
  );
});

// @desc    Mark Single Notification as Read
// @route   PATCH /api/v1/notifications/:id/read
// @access  Private (Admin)
export const markNotificationRead = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const notification = await Notification.findByIdAndUpdate(
    id,
    { $set: { read: true } },
    { new: true }
  );

  if (!notification) {
    throw new ApiError(404, "Notification not found");
  }

  const unreadCount = await Notification.countDocuments({ read: false });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        notification: notification.toJSON(),
        unreadCount,
      },
      "Notification marked as read"
    )
  );
});

// @desc    Create a New Operational Notification
// @route   POST /api/v1/notifications
// @access  Private (Admin)
export const createNotification = asyncHandler(async (req, res) => {
  const { title, desc, type, priority, referenceId, link } = req.body;

  if (!title || !desc) {
    throw new ApiError(400, "Notification title and description are required");
  }

  const notification = await Notification.create({
    title: String(title).trim(),
    desc: String(desc).trim(),
    type: type || "system",
    priority: priority || "medium",
    referenceId: referenceId || "",
    link: link || "",
    read: false,
  });

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { notification: notification.toJSON() },
        "Notification created successfully"
      )
    );
});

// @desc    Delete Single Notification
// @route   DELETE /api/v1/notifications/:id
// @access  Private (Admin)
export const deleteNotification = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const notification = await Notification.findByIdAndDelete(id);

  if (!notification) {
    throw new ApiError(404, "Notification not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, { id }, "Notification deleted successfully"));
});

// @desc    Clear All Read Notifications
// @route   DELETE /api/v1/notifications/clear-read
// @access  Private (Admin)
export const clearReadNotifications = asyncHandler(async (req, res) => {
  await Notification.deleteMany({ read: true });

  const notifications = await Notification.find().sort({ createdAt: -1 });

  return res.status(200).json(
    new ApiResponse(
      200,
      { notifications: notifications.map((n) => n.toJSON()) },
      "Read notifications cleared"
    )
  );
});
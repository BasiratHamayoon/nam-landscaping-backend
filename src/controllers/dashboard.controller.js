import mongoose from "mongoose"
import asyncHandler from "../utils/asyncHandler.js"
import ApiResponse from "../utils/ApiResponse.js"

// Safe inline model registration (no external file needed)
const inquiryReadSchema = new mongoose.Schema(
  {
    inquiryId: { type: String, required: true, unique: true, index: true },
    readBy: { type: mongoose.Schema.Types.ObjectId, ref: "Admin" },
    readAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
)

const InquiryRead =
  mongoose.models.InquiryRead || mongoose.model("InquiryRead", inquiryReadSchema)

const getModel = (name) => {
  return mongoose.models[name] || null
}

const formatCurrency = (amount) => {
  const val = Number(amount) || 0
  return `AED ${val.toLocaleString("en-AE", { maximumFractionDigits: 0 })}`
}

const formatRelativeTime = (date) => {
  if (!date) return "Just now"
  const diffSec = Math.floor((Date.now() - new Date(date).getTime()) / 1000)
  if (diffSec < 60) return "Just now"
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`
  if (diffSec < 172800) return "Yesterday"
  return `${Math.floor(diffSec / 86400)}d ago`
}

export const getDashboardOverview = asyncHandler(async (req, res) => {
  const timeframe = (req.query.timeframe || "year").toLowerCase()

  const Order = getModel("Order")
  const Inquiry = getModel("Inquiry")
  const Product = getModel("Product")
  const Notification = getModel("Notification")

  const now = new Date()
  const currentYearStart = new Date(now.getFullYear(), 0, 1)
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const last7DaysStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const last14DaysStart = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
  const last60DaysStart = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000)

  // 1. Fetch Orders and Inquiries
  let orders = []
  if (Order) {
    orders = await Order.find().sort({ createdAt: -1 }).lean()
  }

  let inquiries = []
  if (Inquiry) {
    inquiries = await Inquiry.find().sort({ createdAt: -1 }).lean()
  }

  let productsCount = 0
  if (Product) {
    productsCount = await Product.countDocuments({ status: { $ne: "Draft" } })
  }

  // 2. Aggregate Metrics
  const calcMetrics = (startDate, prevStartDate) => {
    const curOrders = orders.filter((o) => new Date(o.createdAt) >= startDate)
    const prevOrders = orders.filter(
      (o) => new Date(o.createdAt) >= prevStartDate && new Date(o.createdAt) < startDate
    )

    const curRev = curOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0)
    const prevRev = prevOrders.reduce((acc, o) => acc + (Number(o.totalAmount) || 0), 0)
    const revChangePct = prevRev > 0 ? (((curRev - prevRev) / prevRev) * 100).toFixed(1) : "+0.0"

    const curActive = curOrders.filter((o) =>
      ["Active Contract", "In Progress"].includes(o.status)
    ).length

    const curStore = curOrders.filter((o) => o.orderType === "E-Commerce Purchase").length
    const prevStore = prevOrders.filter((o) => o.orderType === "E-Commerce Purchase").length
    const storeDiff = curStore - prevStore

    const curInq = inquiries.filter((i) => new Date(i.createdAt) >= startDate).length
    const prevInq = inquiries.filter(
      (i) => new Date(i.createdAt) >= prevStartDate && new Date(i.createdAt) < startDate
    ).length
    const inqDiff = curInq - prevInq

    return {
      revenue: formatCurrency(curRev),
      revenueChange: `${Number(revChangePct) >= 0 ? "+" : ""}${revChangePct}%`,
      activeProjects: `${curActive} Villas/Projects`,
      projectsChange: `+${curOrders.length} new`,
      storeOrders: `${curStore} Orders`,
      ordersChange: `${storeDiff >= 0 ? "+" : ""}${storeDiff} vs prev`,
      consultations: `${curInq} Leads`,
      consultationsChange: `${inqDiff >= 0 ? "+" : ""}${inqDiff} vs prev`,
    }
  }

  const metricsByTimeframe = {
    week: calcMetrics(last7DaysStart, last14DaysStart),
    month: calcMetrics(currentMonthStart, last60DaysStart),
    year: calcMetrics(currentYearStart, new Date(now.getFullYear() - 1, 0, 1)),
  }

  // 3. Monthly Revenue Chart (8 buckets)
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  const revenueChart = []
  for (let i = 7; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const nextD = new Date(now.getFullYear(), now.getMonth() - i + 1, 1)
    const monthOrders = orders.filter((o) => {
      const cd = new Date(o.createdAt)
      return cd >= d && cd < nextD
    })
    const monthInq = inquiries.filter((inq) => {
      const cd = new Date(inq.createdAt)
      return cd >= d && cd < nextD
    })
    const rev = monthOrders.reduce((sum, o) => sum + (Number(o.totalAmount) || 0), 0)
    revenueChart.push({
      month: monthNames[d.getMonth()],
      revenue: rev,
      target: Math.round(rev * 1.18) || 50000,
      leads: monthInq.length,
    })
  }

  // 4. Service Breakdown
  const divisionColors = ["#10b981", "#059669", "#34d399", "#6ee7b7", "#a7f3d0", "#0d9488"]
  const divisionMap = new Map()
  let totalOrderRev = 0

  orders.forEach((ord) => {
    const title =
      ord.orderType === "E-Commerce Purchase"
        ? "Plant Nursery & Store Sales"
        : ord.serviceTitle || "Custom Landscape Design"
    const amount = Number(ord.totalAmount) || 0
    totalOrderRev += amount
    divisionMap.set(title, (divisionMap.get(title) || 0) + amount)
  })

  const serviceBreakdown = Array.from(divisionMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([name, amount], index) => {
      const share = totalOrderRev > 0 ? Math.round((amount / totalOrderRev) * 100) : 0
      return {
        name,
        share: `${share}%`,
        amount: formatCurrency(amount),
        color: divisionColors[index % divisionColors.length],
        revenueValue: amount,
      }
    })

  // 5. Recent 5 Orders
  const recentOrders = orders.slice(0, 5).map((o) => {
    let uiStatus = "In Progress"
    if (o.status === "Completed") uiStatus = "Completed"
    if (o.status === "Pending Approval" || o.status === "Draft") uiStatus = "Pending"

    let priority = "Standard"
    if (o.orderType === "E-Commerce Purchase") priority = "Store Order"
    else if ((o.totalAmount || 0) >= 100000) priority = "VIP"
    else if (o.orderType === "Service Contract") priority = "High"

    return {
      id: o.customId || `ORD-${String(o._id).slice(-4).toUpperCase()}`,
      client: o.customerName || "Private Client",
      area: o.location || "Dubai, UAE",
      service: o.serviceTitle || (o.orderType === "E-Commerce Purchase" ? "Nursery Purchase" : "Landscaping"),
      amount: formatCurrency(o.totalAmount),
      status: uiStatus,
      date: new Date(o.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      priority,
      type: o.orderType || "Service Contract",
      href: `/dashboard/orders/${o._id}`,
    }
  })

  // 6. Recent 5 Inquiries + Read State
  const inquiryReads = await InquiryRead.find().lean()
  const readIds = new Set(inquiryReads.map((r) => String(r.inquiryId)))

  const recentInquiries = inquiries.slice(0, 5).map((inq) => {
    const rawId = inq.customId || String(inq._id)
    return {
      id: rawId,
      name: inq.clientName || "Prospective Client",
      phone: inq.phone || "+971 50 000 0000",
      area: inq.location || "Dubai, UAE",
      service: inq.serviceCategory || "Landscape Architecture",
      budget: inq.estimatedBudget ? `AED ${Number(inq.estimatedBudget).toLocaleString()}` : "AED 50,000+",
      time: formatRelativeTime(inq.createdAt),
      unread: (inq.status === "New Lead" || !inq.status) && !readIds.has(rawId),
      status: inq.status || "New Lead",
      priority: inq.priority || "High",
      href: `/dashboard/inquiries`,
    }
  })

  // 7. Dynamic Sidebar Badges
  const activeOrdersCount = orders.filter((o) =>
    ["Active Contract", "In Progress", "Pending Approval"].includes(o.status)
  ).length
  const newInquiriesCount = inquiries.filter(
    (inq) => (inq.status === "New Lead" || !inq.status) && !readIds.has(inq.customId || String(inq._id))
  ).length

  // 8. Notifications Feed
  let notifications = []
  if (Notification) {
    notifications = await Notification.find().sort({ createdAt: -1 }).limit(10).lean()
  }

  res.status(200).json(
    new ApiResponse(200, {
      timeframe,
      metricsByTimeframe,
      revenueChart,
      serviceBreakdown,
      recentOrders,
      recentInquiries,
      notifications,
      unreadCount: newInquiriesCount,
      sidebarBadges: {
        products: productsCount > 0 ? String(productsCount) : "",
        orders: activeOrdersCount > 0 ? String(activeOrdersCount) : "",
        newInquiries: newInquiriesCount > 0 ? String(newInquiriesCount) : "",
      },
      kpis: {
        totalOrders: orders.length,
        totalInquiries: inquiries.length,
        activeOrdersCount,
      },
    }, "Dashboard overview retrieved successfully")
  )
})

export const getSidebarBadges = asyncHandler(async (req, res) => {
  const Order = getModel("Order")
  const Inquiry = getModel("Inquiry")
  const Product = getModel("Product")

  const [productsCount, activeOrdersCount, inquiryReads] = await Promise.all([
    Product ? Product.countDocuments({ status: { $ne: "Draft" } }) : 0,
    Order ? Order.countDocuments({ status: { $in: ["Active Contract", "In Progress", "Pending Approval"] } }) : 0,
    InquiryRead.find().lean(),
  ])

  const readIds = new Set(inquiryReads.map((r) => String(r.inquiryId)))
  let newInquiriesCount = 0

  if (Inquiry) {
    const fresh = await Inquiry.find({ status: { $in: ["New Lead", null] } }, { customId: 1 }).lean()
    newInquiriesCount = fresh.filter((f) => !readIds.has(f.customId || String(f._id))).length
  }

  res.status(200).json(
    new ApiResponse(
      200,
      {
        products: productsCount > 0 ? String(productsCount) : "",
        orders: activeOrdersCount > 0 ? String(activeOrdersCount) : "",
        newInquiries: newInquiriesCount > 0 ? String(newInquiriesCount) : "",
      },
      "Sidebar badges updated"
    )
  )
})

export const markInquiryAsRead = asyncHandler(async (req, res) => {
  const { id } = req.params
  await InquiryRead.findOneAndUpdate(
    { inquiryId: id },
    { inquiryId: id, readBy: req.admin?._id, readAt: new Date() },
    { upsert: true, new: true }
  )

  res.status(200).json(new ApiResponse(200, { id, read: true }, "Inquiry marked as read"))
})
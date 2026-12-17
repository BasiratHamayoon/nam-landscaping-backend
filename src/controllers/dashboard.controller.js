import mongoose from "mongoose"
import asyncHandler from "../utils/asyncHandler.js"
import ApiResponse from "../utils/ApiResponse.js"

// Safe inline model registration for tracking read inquiries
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

// Universal Database Document Loader
const fetchAllDocuments = async (modelName, collectionName) => {
  try {
    if (mongoose.models[modelName]) {
      return await mongoose.models[modelName].find().sort({ createdAt: -1 }).lean()
    }
  } catch (e) {}

  try {
    if (mongoose.connection?.db) {
      return await mongoose.connection.db
        .collection(collectionName)
        .find()
        .sort({ createdAt: -1 })
        .toArray()
    }
  } catch (e) {}

  return []
}

// Universal Amount Extractor for Orders/Contracts
const getOrderAmount = (ord) => {
  if (!ord) return 0
  const raw =
    ord.totalAmount ??
    ord.totalPrice ??
    ord.grandTotal ??
    ord.pricing?.grandTotal ??
    ord.contractValue ??
    ord.amount ??
    0
  const num = Number(raw)
  return isNaN(num) ? 0 : num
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
  const timeframe = (req.query.timeframe || "month").toLowerCase()

  // 1. Fetch exact database arrays
  const [orders, inquiries, products, projects, notifications] = await Promise.all([
    fetchAllDocuments("Order", "orders"),
    fetchAllDocuments("Inquiry", "inquiries"),
    fetchAllDocuments("Product", "products"),
    fetchAllDocuments("Project", "projects"),
    fetchAllDocuments("Notification", "notifications"),
  ])

  // Exact Database Counts
  const totalProjectsCount = projects.length
  const totalProductsCount = products.length
  const totalOrdersCount = orders.length
  const totalInquiriesCount = inquiries.length

  // Total Gross Revenue across all database orders
  const totalGrossRevenue = orders.reduce((sum, ord) => sum + getOrderAmount(ord), 0)

  // Pending Inquiries Count
  const inquiryReads = await InquiryRead.find().lean()
  const readIds = new Set(inquiryReads.map((r) => String(r.inquiryId)))
  const pendingInquiriesCount = inquiries.filter(
    (inq) =>
      (inq.status === "New Lead" || inq.status === "New" || inq.status === "Pending" || !inq.status) &&
      !readIds.has(inq.customId || String(inq._id))
  ).length

  // Timeframe Boundaries
  const now = new Date()
  const currentYearStart = new Date(now.getFullYear(), 0, 1)
  const currentMonthStart = new Date(now.getFullYear(), now.getMonth(), 1)
  const last7DaysStart = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000)
  const last14DaysStart = new Date(Date.now() - 14 * 24 * 60 * 60 * 1000)
  const last60DaysStart = new Date(Date.now() - 60 * 24 * 60 * 60 * 1000)

  // Timeframe calculation helper
  const calcMetrics = (startDate, prevStartDate) => {
    const curOrders = orders.filter((o) => new Date(o.createdAt) >= startDate)
    const prevOrders = orders.filter(
      (o) => new Date(o.createdAt) >= prevStartDate && new Date(o.createdAt) < startDate
    )

    const curRev = curOrders.reduce((acc, o) => acc + getOrderAmount(o), 0)
    const prevRev = prevOrders.reduce((acc, o) => acc + getOrderAmount(o), 0)
    const revChangePct =
      prevRev > 0
        ? (((curRev - prevRev) / prevRev) * 100).toFixed(1)
        : curRev > 0
        ? "+100.0"
        : "+0.0"

    const curProjects = projects.filter((p) => new Date(p.createdAt) >= startDate).length
    const curInq = inquiries.filter((i) => new Date(i.createdAt) >= startDate).length

    return {
      revenueValue: curRev > 0 ? curRev : totalGrossRevenue,
      revenue: formatCurrency(curRev > 0 ? curRev : totalGrossRevenue),
      revenueChange: `${Number(revChangePct) >= 0 ? "+" : ""}${revChangePct}%`,
      totalProjects: totalProjectsCount,
      projectsChange: `+${curProjects} this ${timeframe}`,
      totalProducts: totalProductsCount,
      totalOrders: totalOrdersCount,
      totalInquiries: totalInquiriesCount,
      consultationsChange: `+${curInq} this ${timeframe}`,
    }
  }

  const metricsByTimeframe = {
    week: calcMetrics(last7DaysStart, last14DaysStart),
    month: calcMetrics(currentMonthStart, last60DaysStart),
    year: calcMetrics(currentYearStart, new Date(now.getFullYear() - 1, 0, 1)),
  }

  // Monthly Revenue Chart (Calculated from real order timestamps)
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
  const revenueChart = []
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    const nextD = new Date(now.getFullYear(), now.getMonth() - i + 1, 1)

    const monthOrders = orders.filter((o) => {
      const cd = new Date(o.createdAt)
      return cd >= d && cd < nextD
    })

    const rev = monthOrders.reduce((sum, o) => sum + getOrderAmount(o), 0)
    revenueChart.push({
      month: monthNames[d.getMonth()],
      revenue: rev,
      target: rev > 0 ? Math.round(rev * 1.15) : 0,
    })
  }

  // Service Breakdown from Real Orders / Projects
  const divisionColors = ["#10b981", "#059669", "#34d399", "#6ee7b7", "#a7f3d0", "#0d9488"]
  const divisionMap = new Map()
  let totalOrderRev = 0

  orders.forEach((ord) => {
    const title = ord.serviceTitle || ord.serviceName || ord.items?.[0]?.name || "Landscape Architecture"
    const amount = getOrderAmount(ord)
    totalOrderRev += amount
    divisionMap.set(title, (divisionMap.get(title) || 0) + amount)
  })

  if (divisionMap.size === 0 && projects.length > 0) {
    projects.forEach((proj) => {
      const cat = proj.category || proj.projectType || "Villa Landscaping"
      divisionMap.set(cat, (divisionMap.get(cat) || 0) + 1)
      totalOrderRev += 1
    })
  }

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
      }
    })

  // Recent 5 Orders
  const recentOrders = orders.slice(0, 5).map((o) => {
    const amt = getOrderAmount(o)
    return {
      id: o.orderNumber || o.customId || `ORD-${String(o._id).slice(-4).toUpperCase()}`,
      client: o.customer?.name || o.shippingAddress?.fullName || o.customerName || "Private Client",
      area: o.shippingAddress?.city || o.location || "Dubai, UAE",
      service: o.serviceTitle || o.items?.[0]?.name || "Landscaping Contract",
      amount: formatCurrency(amt),
      status: o.status || "In Progress",
      date: new Date(o.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
      href: `/dashboard/orders/${o._id}`,
    }
  })

  // Recent 5 Inquiries
  const recentInquiries = inquiries.slice(0, 5).map((inq) => {
    const rawId = inq.customId || String(inq._id)
    return {
      id: rawId,
      name: inq.fullName || inq.clientName || "Prospective Client",
      phone: inq.phone || "+971 50 000 0000",
      area: inq.community || inq.location || "Dubai, UAE",
      service: inq.serviceRequired || inq.serviceCategory || "Landscape Architecture",
      budget: inq.estimatedBudget ? formatCurrency(inq.estimatedBudget) : "Upon Request",
      time: formatRelativeTime(inq.createdAt),
      unread: !readIds.has(rawId),
      status: inq.status || "New Lead",
      priority: inq.priority || "VIP High",
      href: `/dashboard/inquiries`,
    }
  })

  res.status(200).json(
    new ApiResponse(
      200,
      {
        timeframe,
        metricsByTimeframe,
        revenueChart,
        serviceBreakdown,
        recentOrders,
        recentInquiries,
        notifications: notifications.slice(0, 10),
        unreadCount: pendingInquiriesCount,
        sidebarBadges: {
          products: totalProductsCount > 0 ? String(totalProductsCount) : "",
          orders: totalOrdersCount > 0 ? String(totalOrdersCount) : "",
          newInquiries: pendingInquiriesCount > 0 ? String(pendingInquiriesCount) : "",
          projects: totalProjectsCount > 0 ? String(totalProjectsCount) : "",
        },
        kpis: {
          grossRevenue: totalGrossRevenue,
          totalProjects: totalProjectsCount,
          totalProducts: totalProductsCount,
          totalOrders: totalOrdersCount,
          totalInquiries: totalInquiriesCount,
          pendingInquiries: pendingInquiriesCount,
        },
      },
      "Dashboard overview retrieved successfully"
    )
  )
})

export const getSidebarBadges = asyncHandler(async (req, res) => {
  const [products, orders, projects, inquiries, inquiryReads] = await Promise.all([
    fetchAllDocuments("Product", "products"),
    fetchAllDocuments("Order", "orders"),
    fetchAllDocuments("Project", "projects"),
    fetchAllDocuments("Inquiry", "inquiries"),
    InquiryRead.find().lean(),
  ])

  const readIds = new Set(inquiryReads.map((r) => String(r.inquiryId)))
  const newInquiriesCount = inquiries.filter(
    (f) => !readIds.has(f.customId || String(f._id))
  ).length

  res.status(200).json(
    new ApiResponse(
      200,
      {
        products: products.length > 0 ? String(products.length) : "",
        orders: orders.length > 0 ? String(orders.length) : "",
        newInquiries: newInquiriesCount > 0 ? String(newInquiriesCount) : "",
        projects: projects.length > 0 ? String(projects.length) : "",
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
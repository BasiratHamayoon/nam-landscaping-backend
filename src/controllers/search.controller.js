import mongoose from "mongoose";
import { ServicePillar, SubService } from "../models/Service.model.js";
import Area from "../models/Area.model.js";
import Order from "../models/Order.model.js";
import Inquiry from "../models/Inquiry.model.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiResponse from "../utils/ApiResponse.js";

const toSlug = (text = "") =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Safely get Product model if registered
const getProductModel = async () => {
  if (mongoose.models.Product) return mongoose.models.Product;
  try {
    const mod = await import("../models/Product.model.js");
    return mod.default || mod.Product || null;
  } catch {
    return null;
  }
};

// Static pages from SearchModal.jsx
const STATIC_PAGES = [
  { name: "Home", href: "/" },
  { name: "Products", href: "/products" },
  { name: "Services", href: "/services" },
  { name: "Areas We Serve", href: "/area-we-serve" },
  { name: "Contact Us", href: "/contact" },
];

// @desc    Public Global Search for SearchModal.jsx
// @route   GET /api/v1/search?q=...
// @access  Public
export const publicGlobalSearch = asyncHandler(async (req, res) => {
  const rawQuery = String(req.query.q || req.query.query || "").trim();

  if (rawQuery.length < 2) {
    return res.status(200).json(
      new ApiResponse(
        200,
        { results: [], total: 0, query: rawQuery },
        "Type at least 2 characters to search"
      )
    );
  }

  const regex = new RegExp(rawQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  const matched = [];
  const seenHrefs = new Set();

  const pushUnique = (item) => {
    if (!seenHrefs.has(item.href)) {
      seenHrefs.add(item.href);
      matched.push(item);
    }
  };

  const Product = await getProductModel();

  const [products, categoryMatches, pillars, subServices, areas] =
    await Promise.all([
      Product
        ? Product.find({
            status: { $ne: "Draft" },
            $or: [
              { name: regex },
              { title: regex },
              { category: regex },
              { subCategory: regex },
              { description: regex },
            ],
          })
            .limit(15)
            .lean()
        : [],
      Product
        ? Product.distinct("category", { category: regex })
        : [],
      ServicePillar.find({
        status: "Active",
        $or: [{ title: regex }, { tagline: regex }, { shortDescription: regex }],
      })
        .sort({ order: 1 })
        .limit(10)
        .lean(),
      SubService.find({
        status: "Active",
        $or: [{ title: regex }, { shortDescription: regex }, { pillarSlug: regex }],
      })
        .populate("pillar", "title slug")
        .sort({ order: 1 })
        .limit(10)
        .lean(),
      Area.find({
        status: { $ne: "Draft" },
        $or: [{ name: regex }, { emirate: regex }, { description: regex }],
      })
        .limit(10)
        .lean(),
    ]);

  // 1. Product Categories
  for (const catName of categoryMatches) {
    if (!catName) continue;
    const catSlug = toSlug(catName);
    pushUnique({
      type: "Product Category",
      name: catName,
      href: `/products/${catSlug}`,
    });
  }

  // 2. Products
  for (const prod of products) {
    const prodName = prod.name || prod.title || "Specimen Plant";
    const catName = prod.category || "Plants";
    const catSlug = prod.categorySlug || toSlug(catName);
    const prodSlug = prod.slug || toSlug(prodName);

    // If category itself matches query, also push category link
    if (regex.test(catName)) {
      pushUnique({
        type: "Product Category",
        name: catName,
        href: `/products/${catSlug}`,
      });
    }

    pushUnique({
      type: "Product",
      name: prodName,
      href: `/products/${catSlug}/${prodSlug}`,
      parent: catName,
      price: prod.price,
      image: prod.image || prod.images?.[0] || "",
    });
  }

  // 3. Service Pillars
  for (const pillar of pillars) {
    pushUnique({
      type: "Service",
      name: pillar.title,
      href: `/services/${pillar.slug}`,
    });
  }

  // 4. Sub-Services
  for (const sub of subServices) {
    const parentSlug = sub.pillar?.slug || sub.pillarSlug || "landscaping";
    const parentName = sub.pillar?.title || "";
    pushUnique({
      type: "Service",
      name: sub.title,
      href: `/services/${parentSlug}/${sub.slug}`,
      parent: parentName,
    });
  }

  // 5. Areas We Serve
  for (const area of areas) {
    const areaSlug = area.slug || toSlug(area.name);
    pushUnique({
      type: "Area",
      name: area.name,
      href: `/area-we-serve/${areaSlug}`,
    });
  }

  // 6. Static Pages
  for (const page of STATIC_PAGES) {
    if (regex.test(page.name)) {
      pushUnique({
        type: "Page",
        name: page.name,
        href: page.href,
      });
    }
  }

  const limit = Math.min(Number(req.query.limit) || 10, 30);
  const results = matched.slice(0, limit);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        results,
        total: results.length,
        query: rawQuery,
      },
      "Search results fetched successfully"
    )
  );
});

// @desc    Get Dynamic Navigation Menus for Navbar.jsx & SearchModal.jsx
// @route   GET /api/v1/search/nav-menus
// @access  Public
export const getPublicNavMenus = asyncHandler(async (req, res) => {
  const Product = await getProductModel();

  const [products, pillars, subServices, areas] = await Promise.all([
    Product
      ? Product.find({ status: { $nin: ["Draft", "Archived"] } })
          .select("name title slug category categorySlug subCategory")
          .lean()
      : [],
    ServicePillar.find({ status: "Active" }).sort({ order: 1 }).lean(),
    SubService.find({ status: "Active" }).sort({ order: 1 }).lean(),
    Area.find({ status: { $in: ["Active Operations", "Limited Coverage"] } })
      .sort({ name: 1 })
      .select("name slug")
      .lean(),
  ]);

  // Group products by category
  const productCatMap = new Map();
  for (const p of products) {
    const catName = p.category || "Nursery Collection";
    const catSlug = p.categorySlug || toSlug(catName);
    if (!productCatMap.has(catSlug)) {
      productCatMap.set(catSlug, {
        name: catName,
        slug: catSlug,
        subItems: [],
      });
    }
    const prodName = p.name || p.title;
    const prodSlug = p.slug || toSlug(prodName);
    const catObj = productCatMap.get(catSlug);
    if (prodName && !catObj.subItems.some((s) => s.slug === prodSlug)) {
      catObj.subItems.push({
        name: prodName,
        slug: prodSlug,
      });
    }
  }

  // Group sub-services under service pillars
  const serviceCategories = pillars.map((pillar) => {
    const pillarSubs = subServices
      .filter(
        (sub) =>
          String(sub.pillar) === String(pillar._id) ||
          sub.pillarSlug === pillar.slug
      )
      .map((sub) => ({
        name: sub.title,
        slug: sub.slug,
      }));

    return {
      name: pillar.title,
      slug: pillar.slug,
      subItems: pillarSubs,
    };
  });

  const navMenus = {
    products: {
      label: "PRODUCTS",
      href: "/products",
      categories: Array.from(productCatMap.values()),
    },
    services: {
      label: "SERVICES",
      href: "/services",
      categories: serviceCategories,
    },
    areaWeServe: {
      label: "AREAS WE SERVE",
      href: "/area-we-serve",
      items: areas.map((a) => a.name),
      areaDetails: areas.map((a) => ({
        name: a.name,
        slug: a.slug || toSlug(a.name),
      })),
    },
  };

  return res
    .status(200)
    .json(
      new ApiResponse(200, { navMenus }, "Navigation menus fetched successfully")
    );
});

// @desc    Admin Quick Search for AdminHeader.jsx (Villa Orders, VIP Leads, Products, Areas)
// @route   GET /api/v1/search/admin?q=...
// @access  Private (Admin)
export const adminGlobalSearch = asyncHandler(async (req, res) => {
  const rawQuery = String(req.query.q || req.query.query || "").trim();

  if (rawQuery.length < 2) {
    return res.status(200).json(
      new ApiResponse(
        200,
        {
          filteredOrders: [],
          filteredLeads: [],
          products: [],
          services: [],
          areas: [],
          query: rawQuery,
        },
        "Type at least 2 characters to search"
      )
    );
  }

  // Strip leading '#' if admin types e.g. "#ORD-9401"
  const cleanQuery = rawQuery.replace(/^#/, "");
  const regex = new RegExp(cleanQuery.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");

  const Product = await getProductModel();

  const [orders, inquiries, products, services, areas] = await Promise.all([
    Order.find({
      $or: [
        { customId: regex },
        { customerName: regex },
        { location: regex },
        { serviceTitle: regex },
        { email: regex },
        { phone: regex },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Inquiry.find({
      $or: [
        { customId: regex },
        { clientName: regex },
        { location: regex },
        { serviceCategory: regex },
        { email: regex },
        { phone: regex },
      ],
    })
      .sort({ createdAt: -1 })
      .limit(8)
      .lean(),
    Product
      ? Product.find({
          $or: [
            { name: regex },
            { title: regex },
            { category: regex },
            { sku: regex },
          ],
        })
          .limit(5)
          .lean()
      : [],
    SubService.find({
      $or: [{ title: regex }, { pillarSlug: regex }],
    })
      .limit(5)
      .lean(),
    Area.find({
      $or: [{ name: regex }, { customId: regex }, { sectorCode: regex }],
    })
      .limit(5)
      .lean(),
  ]);

  // Exact keys expected by AdminHeader.jsx: { id, client, area, service, amount }
  const filteredOrders = orders.map((o) => ({
    id: o.customId || o._id.toString(),
    client: o.customerName,
    area: o.location || "Dubai, UAE",
    service: o.serviceTitle,
    amount: `AED ${Number(o.totalAmount || 0).toLocaleString()}`,
    status: o.status,
    type: o.type,
    href: `/dashboard/orders/${o.customId || o._id}`,
  }));

  // Exact keys expected by AdminHeader.jsx: { id, name, area, service }
  const filteredLeads = inquiries.map((l) => ({
    id: l.customId || l._id.toString(),
    name: l.clientName,
    area: l.location || "Dubai, UAE",
    service: l.serviceCategory,
    priority: l.priority,
    status: l.status,
    href: `/dashboard/inquiries/${l.customId || l._id}`,
  }));

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        filteredOrders,
        filteredLeads,
        products: products.map((p) => ({
          id: p.customId || p._id.toString(),
          name: p.name || p.title,
          category: p.category,
          price: p.price,
          href: `/dashboard/products`,
        })),
        services: services.map((s) => ({
          id: s._id.toString(),
          title: s.title,
          slug: s.slug,
          href: `/dashboard/services`,
        })),
        areas: areas.map((a) => ({
          id: a.customId || a._id.toString(),
          name: a.name,
          sectorCode: a.sectorCode,
          href: `/dashboard/areas`,
        })),
        query: rawQuery,
      },
      "Admin search completed successfully"
    )
  );
});
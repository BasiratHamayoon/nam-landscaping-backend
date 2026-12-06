import asyncHandler from "../utils/asyncHandler.js"
import ApiError from "../utils/ApiError.js"
import ApiResponse from "../utils/ApiResponse.js"
import { Product } from "../models/Product.model.js"
import {
  uploadToCloudinary,
  deleteFromCloudinary,
} from "../utils/cloudinary.js"

// ==========================================
// ADMIN DASHBOARD CONTROLLERS
// ==========================================

/**
 * @desc    Get all products for Admin table/grid with filters and inventory statistics
 * @route   GET /api/v1/products/admin/all
 * @access  Private (Admin)
 */
export const getAdminProducts = asyncHandler(async (req, res) => {
  const { search, category, status } = req.query

  const query = {}

  if (search) {
    query.$or = [
      { title: { $regex: search, $options: "i" } },
      { sku: { $regex: search, $options: "i" } },
      { category: { $regex: search, $options: "i" } },
      { subCategory: { $regex: search, $options: "i" } },
    ]
  }

  if (category && category !== "all") {
    query.$or = [
      { category: { $regex: category, $options: "i" } },
      { categorySlug: category.toLowerCase() },
    ]
  }

  if (status && status !== "all") {
    query.status = status
  }

  const products = await Product.find(query).sort({ createdAt: -1 })

  // Calculate live analytics for the Admin Overview Cards
  const allProducts = await Product.find()
  const totalProducts = allProducts.length
  const activeProducts = allProducts.filter((p) => p.status === "Active").length
  const lowStockCount = allProducts.filter(
    (p) => p.stock > 0 && p.stock <= (p.lowStockThreshold || 5)
  ).length
  const outOfStockCount = allProducts.filter((p) => p.stock === 0).length
  const totalValuation = allProducts.reduce(
    (acc, p) => acc + (p.price || 0) * (p.stock || 0),
    0
  )

  res.status(200).json(
    new ApiResponse(
      200,
      {
        products,
        stats: {
          totalProducts,
          activeProducts,
          lowStockCount,
          outOfStockCount,
          totalValuation,
        },
      },
      "Admin products and inventory stats retrieved successfully"
    )
  )
})

/**
 * @desc    Create a new product
 * @route   POST /api/v1/products/admin
 * @access  Private (Admin)
 */
export const createProduct = asyncHandler(async (req, res) => {
  const {
    title,
    category,
    subcategory,
    subCategory,
    price,
    comparePrice,
    stock,
    sku,
    image,
    description,
    features,
    dimensions,
    sunlight,
    watering,
    isFeatured,
    status,
    lowStockThreshold,
  } = req.body

  // Generate SKU if not provided
  const generatedSku = sku || `RP-${Math.floor(1000 + Math.random() * 9000)}`

  // Check if SKU already exists
  const existingSku = await Product.findOne({ sku: generatedSku.toUpperCase() })
  if (existingSku) {
    throw new ApiError(400, "A product with this SKU already exists")
  }

  let finalImageUrl = image
  let imagePublicId = ""

  // Handle uploaded file via Multer buffer (if provided)
  if (req.file) {
    const uploaded = await uploadToCloudinary(req.file.buffer, "the-maple-products")
    finalImageUrl = uploaded.url
    imagePublicId = uploaded.publicId
  }

  if (!finalImageUrl) {
    throw new ApiError(400, "Product image or image URL is required")
  }

  // Normalize features array
  let parsedFeatures = []
  if (Array.isArray(features)) {
    parsedFeatures = features.filter((f) => typeof f === "string" && f.trim() !== "")
  } else if (typeof features === "string") {
    parsedFeatures = features.split(",").map((f) => f.trim()).filter(Boolean)
  }

  const product = await Product.create({
    title,
    category,
    subCategory: subcategory || subCategory || "",
    price: Number(price),
    comparePrice: comparePrice ? Number(comparePrice) : null,
    stock: Number(stock) || 0,
    sku: generatedSku.toUpperCase(),
    image: finalImageUrl,
    imagePublicId,
    description: description || "",
    features: parsedFeatures,
    dimensions: dimensions || "",
    sunlight: sunlight || "Bright Indirect",
    watering: watering || "Moderate",
    isFeatured: isFeatured === true || isFeatured === "true",
    status: status || "Active",
    lowStockThreshold: Number(lowStockThreshold) || 5,
  })

  res.status(201).json(new ApiResponse(201, product, "Product created successfully"))
})

/**
 * @desc    Update an existing product
 * @route   PUT /api/v1/products/admin/:id
 * @access  Private (Admin)
 */
export const updateProduct = asyncHandler(async (req, res) => {
  const { id } = req.params

  const product = await Product.findById(id)
  if (!product) {
    throw new ApiError(404, "Product not found")
  }

  const {
    title,
    category,
    subcategory,
    subCategory,
    price,
    comparePrice,
    stock,
    sku,
    image,
    description,
    features,
    dimensions,
    sunlight,
    watering,
    isFeatured,
    status,
    lowStockThreshold,
  } = req.body

  if (sku && sku.toUpperCase() !== product.sku) {
    const existingSku = await Product.findOne({ sku: sku.toUpperCase() })
    if (existingSku) {
      throw new ApiError(400, "Another product already uses this SKU")
    }
    product.sku = sku.toUpperCase()
  }

  // Handle image replacement
  if (req.file) {
    if (product.imagePublicId) {
      await deleteFromCloudinary(product.imagePublicId)
    }
    const uploaded = await uploadToCloudinary(req.file.buffer, "the-maple-products")
    product.image = uploaded.url
    product.imagePublicId = uploaded.publicId
  } else if (image && image !== product.image) {
    product.image = image
  }

  if (title !== undefined) product.title = title
  if (category !== undefined) product.category = category
  if (subcategory !== undefined || subCategory !== undefined) {
    product.subCategory = subcategory || subCategory || ""
  }
  if (price !== undefined) product.price = Number(price)
  if (comparePrice !== undefined) {
    product.comparePrice = comparePrice ? Number(comparePrice) : null
  }
  if (stock !== undefined) product.stock = Number(stock)
  if (description !== undefined) product.description = description
  if (dimensions !== undefined) product.dimensions = dimensions
  if (sunlight !== undefined) product.sunlight = sunlight
  if (watering !== undefined) product.watering = watering
  if (isFeatured !== undefined) {
    product.isFeatured = isFeatured === true || isFeatured === "true"
  }
  if (status !== undefined) product.status = status
  if (lowStockThreshold !== undefined) {
    product.lowStockThreshold = Number(lowStockThreshold)
  }

  if (features !== undefined) {
    if (Array.isArray(features)) {
      product.features = features.filter((f) => typeof f === "string" && f.trim() !== "")
    } else if (typeof features === "string") {
      product.features = features.split(",").map((f) => f.trim()).filter(Boolean)
    }
  }

  await product.save()

  res.status(200).json(new ApiResponse(200, product, "Product updated successfully"))
})

/**
 * @desc    Toggle product status (Active <-> Draft)
 * @route   PATCH /api/v1/products/admin/:id/toggle-status
 * @access  Private (Admin)
 */
export const toggleProductStatus = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id)
  if (!product) {
    throw new ApiError(404, "Product not found")
  }

  product.status = product.status === "Active" ? "Draft" : "Active"
  await product.save()

  res.status(200).json(
    new ApiResponse(
      200,
      { id: product._id, status: product.status },
      `Product status toggled to ${product.status}`
    )
  )
})

/**
 * @desc    Delete a product
 * @route   DELETE /api/v1/products/admin/:id
 * @access  Private (Admin)
 */
export const deleteProduct = asyncHandler(async (req, res) => {
  const product = await Product.findById(req.params.id)
  if (!product) {
    throw new ApiError(404, "Product not found")
  }

  if (product.imagePublicId) {
    await deleteFromCloudinary(product.imagePublicId)
  }

  await Product.findByIdAndDelete(req.params.id)

  res.status(200).json(new ApiResponse(200, { id: req.params.id }, "Product deleted successfully"))
})

// ==========================================
// USER & PUBLIC STOREFRONT CONTROLLERS
// ==========================================

/**
 * @desc    Get products for user storefront with category, subcategory, price, and stock filters
 * @route   GET /api/v1/products
 * @access  Public
 */
export const getPublicProducts = asyncHandler(async (req, res) => {
  const {
    category,
    subCategory,
    minPrice,
    maxPrice,
    stockFilter = "all",
    search,
    featured,
    sort = "newest",
    page = 1,
    limit = 40,
  } = req.query

  const query = {
    status: { $ne: "Archived" }, // Do not show archived products
  }

  // Category and Subcategory filtering by exact name or slug
  if (category && category !== "all") {
    query.$or = [
      { categorySlug: category.toLowerCase() },
      { category: { $regex: new RegExp(`^${category}$`, "i") } },
    ]
  }

  if (subCategory && subCategory !== "all") {
    query.subCategorySlug = subCategory.toLowerCase()
  }

  // Availability filter
  if (stockFilter === "in-stock") {
    query.stock = { $gt: 0 }
    query.status = "Active"
  } else if (stockFilter === "out-of-stock") {
    query.$or = [{ stock: 0 }, { status: "Out of Stock" }]
  }

  // Price range filtering
  if (minPrice !== undefined || maxPrice !== undefined) {
    query.price = {}
    if (minPrice !== undefined) query.price.$gte = Number(minPrice)
    if (maxPrice !== undefined) query.price.$lte = Number(maxPrice)
  }

  // Featured flag
  if (featured === "true") {
    query.isFeatured = true
  }

  // Keyword search
  if (search) {
    query.$or = [
      { title: { $regex: search, $options: "i" } },
      { description: { $regex: search, $options: "i" } },
      { category: { $regex: search, $options: "i" } },
      { subCategory: { $regex: search, $options: "i" } },
    ]
  }

  // Sorting
  let sortOption = { createdAt: -1 }
  if (sort === "price-low") sortOption = { price: 1 }
  if (sort === "price-high") sortOption = { price: -1 }
  if (sort === "name-asc") sortOption = { title: 1 }

  const skip = (Number(page) - 1) * Number(limit)

  const [products, total] = await Promise.all([
    Product.find(query).sort(sortOption).skip(skip).limit(Number(limit)),
    Product.countDocuments(query),
  ])

  // Get max price across all products for UI slider boundary
  const highestPriceProduct = await Product.findOne().sort({ price: -1 })
  const catalogMaxPrice = highestPriceProduct ? Math.ceil(highestPriceProduct.price / 100) * 100 : 1000

  res.status(200).json(
    new ApiResponse(
      200,
      {
        products,
        pagination: {
          total,
          page: Number(page),
          pages: Math.ceil(total / Number(limit)),
          limit: Number(limit),
        },
        maxPrice: catalogMaxPrice,
      },
      "Products retrieved successfully"
    )
  )
})

/**
 * @desc    Get single product by ID or Slug
 * @route   GET /api/v1/products/:idOrSlug
 * @access  Public
 */
export const getProductByIdOrSlug = asyncHandler(async (req, res) => {
  const { idOrSlug } = req.params

  const isObjectId = idOrSlug.match(/^[0-9a-fA-F]{24}$/)

  const product = isObjectId
    ? await Product.findById(idOrSlug)
    : await Product.findOne({ slug: idOrSlug.toLowerCase() })

  if (!product) {
    throw new ApiError(404, "Product not found")
  }

  // Fetch related products in the same category
  const relatedProducts = await Product.find({
    category: product.category,
    _id: { $ne: product._id },
    status: "Active",
  }).limit(4)

  res.status(200).json(
    new ApiResponse(
      200,
      {
        product,
        relatedProducts,
      },
      "Product details retrieved successfully"
    )
  )
})

/**
 * @desc    Search modal query for global navigation search (Products, Categories, Subcategories)
 * @route   GET /api/v1/products/search/global
 * @access  Public
 */
export const searchGlobal = asyncHandler(async (req, res) => {
  const { q } = req.query

  if (!q || q.trim().length < 2) {
    return res.status(200).json(new ApiResponse(200, [], "Empty search query"))
  }

  const regex = new RegExp(q.trim(), "i")

  const matchedProducts = await Product.find({
    status: { $ne: "Archived" },
    $or: [{ title: regex }, { category: regex }, { subCategory: regex }],
  })
    .select("title category categorySlug subCategory subCategorySlug image price slug")
    .limit(10)

  const results = matchedProducts.map((p) => ({
    id: p._id,
    type: "Product",
    name: p.title,
    parent: p.category,
    image: p.image,
    price: p.price,
    href: `/products/${p.categorySlug || "all"}/${p.slug || p._id}`,
  }))

  res.status(200).json(new ApiResponse(200, results, "Search results fetched"))
})

/**
 * @desc    Get category summary counts for storefront navigation / cards
 * @route   GET /api/v1/products/categories/summary
 * @access  Public
 */
export const getCategoriesSummary = asyncHandler(async (req, res) => {
  const summary = await Product.aggregate([
    { $match: { status: { $ne: "Archived" } } },
    {
      $group: {
        _id: "$category",
        categorySlug: { $first: "$categorySlug" },
        count: { $sum: 1 },
        sampleImage: { $first: "$image" },
        subCategories: { $addToSet: "$subCategory" },
      },
    },
    { $sort: { count: -1 } },
  ])

  res.status(200).json(
    new ApiResponse(200, summary, "Categories summary retrieved successfully")
  )
})
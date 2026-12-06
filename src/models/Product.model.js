import mongoose from "mongoose"

const productSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Product title is required"],
      trim: true,
      index: true,
    },
    slug: {
      type: String,
      unique: true,
      lowercase: true,
      index: true,
    },
    sku: {
      type: String,
      required: [true, "SKU is required"],
      unique: true,
      trim: true,
      uppercase: true,
      index: true,
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      trim: true,
      index: true,
    },
    categorySlug: {
      type: String,
      lowercase: true,
      trim: true,
      index: true,
    },
    subCategory: {
      type: String,
      trim: true,
      default: "",
      index: true,
    },
    subCategorySlug: {
      type: String,
      lowercase: true,
      trim: true,
      default: "",
    },
    price: {
      type: Number,
      required: [true, "Price is required"],
      min: [0, "Price cannot be negative"],
    },
    comparePrice: {
      type: Number,
      default: null,
      min: [0, "Compare price cannot be negative"],
    },
    stock: {
      type: Number,
      required: [true, "Stock quantity is required"],
      default: 0,
      min: [0, "Stock cannot be negative"],
    },
    lowStockThreshold: {
      type: Number,
      default: 5,
      min: [0, "Threshold cannot be negative"],
    },
    image: {
      type: String,
      required: [true, "Product image is required"],
    },
    imagePublicId: {
      type: String,
      default: "",
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    features: {
      type: [String],
      default: [],
    },
    dimensions: {
      type: String,
      default: "",
      trim: true,
    },
    sunlight: {
      type: String,
      enum: ["Full Sun", "Bright Indirect", "Partial Shade", "Low Light", ""],
      default: "Bright Indirect",
    },
    watering: {
      type: String,
      enum: [
        "High (Daily)",
        "Moderate",
        "Low (Weekly)",
        "Minimal (Drought Tolerant)",
        "",
      ],
      default: "Moderate",
    },
    isFeatured: {
      type: Boolean,
      default: false,
      index: true,
    },
    status: {
      type: String,
      enum: ["Active", "Draft", "Archived", "Out of Stock"],
      default: "Active",
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
)

// Helper to generate URL-friendly slug
const slugify = (text) =>
  text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/\s+/g, "-")
    .replace(/[^\w\-]+/g, "")
    .replace(/\-\-+/g, "-")

// Pre-save hook for auto-slug generation & stock status synchronization
productSchema.pre("save", function (next) {
  if (this.isModified("title") || !this.slug) {
    this.slug = `${slugify(this.title)}-${Math.floor(1000 + Math.random() * 9000)}`
  }

  if (this.isModified("category")) {
    this.categorySlug = slugify(this.category)
  }

  if (this.isModified("subCategory") && this.subCategory) {
    this.subCategorySlug = slugify(this.subCategory)
  }

  // Auto-set status to 'Out of Stock' if stock reaches 0 and status was 'Active'
  if (this.stock === 0 && this.status === "Active") {
    this.status = "Out of Stock"
  } else if (this.stock > 0 && this.status === "Out of Stock") {
    this.status = "Active"
  }

  next()
})

// Virtual: inStock (Used by the User Storefront & Cart)
productSchema.virtual("inStock").get(function () {
  return this.stock > 0 && this.status === "Active"
})

// Virtual: name (Alias for title for Admin UI compatibility)
productSchema.virtual("name").get(function () {
  return this.title
})

// Virtual: oldPrice (Alias for comparePrice for Storefront UI compatibility)
productSchema.virtual("oldPrice").get(function () {
  return this.comparePrice
})

export const Product = mongoose.model("Product", productSchema)
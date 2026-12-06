import { body, param, query } from "express-validator"

export const createProductValidator = [
  body("title")
    .notEmpty()
    .withMessage("Product title is required")
    .trim()
    .isLength({ min: 3, max: 200 })
    .withMessage("Title must be between 3 and 200 characters"),

  body("category")
    .notEmpty()
    .withMessage("Category is required")
    .trim(),

  body("price")
    .notEmpty()
    .withMessage("Price is required")
    .isFloat({ min: 0 })
    .withMessage("Price must be a positive number"),

  body("stock")
    .notEmpty()
    .withMessage("Stock quantity is required")
    .isInt({ min: 0 })
    .withMessage("Stock must be an integer >= 0"),

  body("sku")
    .optional()
    .trim()
    .toUpperCase(),

  body("comparePrice")
    .optional({ nullable: true, checkFalsy: true })
    .isFloat({ min: 0 })
    .withMessage("Compare price must be a positive number"),

  body("status")
    .optional()
    .isIn(["Active", "Draft", "Archived", "Out of Stock"])
    .withMessage("Invalid status value"),

  body("sunlight")
    .optional()
    .isIn(["Full Sun", "Bright Indirect", "Partial Shade", "Low Light", ""])
    .withMessage("Invalid sunlight option"),

  body("watering")
    .optional()
    .isIn([
      "High (Daily)",
      "Moderate",
      "Low (Weekly)",
      "Minimal (Drought Tolerant)",
      "",
    ])
    .withMessage("Invalid watering option"),

  body("isFeatured")
    .optional()
    .toBoolean(),
]

export const updateProductValidator = [
  param("id").notEmpty().withMessage("Product ID is required"),
  ...createProductValidator.map((v) => v.optional()),
]

export const productIdParamValidator = [
  param("id").notEmpty().withMessage("Valid Product ID or Slug is required"),
]

export const filterQueryValidator = [
  query("search").optional().trim(),
  query("category").optional().trim(),
  query("subCategory").optional().trim(),
  query("status").optional().trim(),
  query("minPrice").optional().isFloat({ min: 0 }),
  query("maxPrice").optional().isFloat({ min: 0 }),
  query("stockFilter").optional().isIn(["all", "in-stock", "out-of-stock"]),
  query("page").optional().isInt({ min: 1 }),
  query("limit").optional().isInt({ min: 1, max: 100 }),
]
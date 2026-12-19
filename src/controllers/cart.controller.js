import mongoose from "mongoose";
import Cart from "../models/Cart.model.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import {
  addToCartValidation,
  updateCartItemValidation,
  syncCartValidation,
} from "../validators/cart.validator.js";

const generateSessionId = () =>
  `cart_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

const formatCart = (cartDoc) => {
  const cart = typeof cartDoc.toJSON === "function" ? cartDoc.toJSON() : cartDoc;
  const items = (cart.items || []).map((it) => ({
    _id: it._id,
    id: it.productId || it._id?.toString(),
    productId: it.productId,
    title: it.title,
    image: it.image,
    price: it.price,
    quantity: it.quantity,
    total: it.total,
  }));
  return {
    _id: cart._id,
    id: cart._id?.toString(),
    sessionId: cart.sessionId,
    items,
    subtotal: cart.subtotal,
    subTotal: cart.subtotal,
    vatAmount: cart.vatAmount,
    totalAmount: cart.totalAmount,
    cartTotal: cart.totalAmount,
    totalCount: cart.totalCount,
    cartCount: cart.totalCount,
    status: cart.status,
    updatedAt: cart.updatedAt,
  };
};

export const getCart = asyncHandler(async (req, res) => {
  let sessionId = (
    req.query.sessionId ||
    req.headers["x-session-id"] ||
    ""
  )
    .toString()
    .trim();

  let cart;
  if (!sessionId) {
    sessionId = generateSessionId();
    cart = await Cart.create({ sessionId, items: [] });
  } else {
    cart = await Cart.findOne({ sessionId });
    if (!cart) cart = await Cart.create({ sessionId, items: [] });
  }
  return res
    .status(200)
    .json(new ApiResponse(200, formatCart(cart), "Cart retrieved successfully"));
});

export const addToCart = asyncHandler(async (req, res) => {
  let value = req.body;
  if (addToCartValidation?.validate) {
    const { error, value: validated } = addToCartValidation.validate(req.body);
    if (error) throw new ApiError(400, error.details[0].message);
    value = validated;
  }

  const sessionId =
    value.sessionId ||
    req.headers["x-session-id"] ||
    generateSessionId();

  let cart = await Cart.findOne({ sessionId });
  if (!cart) cart = await Cart.create({ sessionId, items: [] });

  const existingIdx = cart.items.findIndex(
    (i) => i.productId === value.productId
  );
  const existingQty = existingIdx >= 0 ? cart.items[existingIdx].quantity : 0;

  let finalPrice = Number(value.price) || 0;
  let finalTitle = value.title || "Specimen Plant";
  let finalImage = value.image || "";

  try {
    const prodMod = await import("../models/Product.model.js");
    const Product = prodMod.default || prodMod.Product;
    if (Product) {
      let prod = null;
      if (mongoose.Types.ObjectId.isValid(value.productId)) {
        prod = await Product.findById(value.productId).catch(() => null);
      }
      if (!prod) {
        prod = await Product.findOne({
          $or: [
            { customId: value.productId },
            { slug: value.productId },
            { sku: value.productId },
          ],
        }).catch(() => null);
      }
      if (prod) {
        finalPrice = Number(
          prod.price ?? prod.salePrice ?? prod.offerPrice ?? finalPrice
        );
        finalTitle = prod.title || prod.name || finalTitle;
        finalImage =
          prod.images?.[0] ||
          prod.image ||
          prod.coverImage ||
          prod.thumbnail ||
          finalImage;
        const stock =
          prod.stockCount ??
          prod.stock ??
          prod.quantity ??
          prod.inventory ??
          null;
        if (stock !== null && Number(stock) < existingQty + value.quantity) {
          throw new ApiError(400, `Only ${stock} units available in stock`);
        }
      }
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
  }

  if (existingIdx >= 0) {
    const newQty = Math.min(99, existingQty + (Number(value.quantity) || 1));
    cart.items[existingIdx].quantity = newQty;
    cart.items[existingIdx].price = finalPrice;
    cart.items[existingIdx].title = finalTitle;
    cart.items[existingIdx].image = finalImage;
  } else {
    cart.items.push({
      productId: value.productId,
      title: finalTitle,
      image: finalImage,
      price: finalPrice,
      quantity: Number(value.quantity) || 1,
    });
  }

  await cart.save();
  return res
    .status(200)
    .json(new ApiResponse(200, formatCart(cart), "Item added to cart"));
});

export const updateCartItem = asyncHandler(async (req, res) => {
  let value = req.body;
  if (updateCartItemValidation?.validate) {
    const { error, value: validated } = updateCartItemValidation.validate(req.body);
    if (error) throw new ApiError(400, error.details[0].message);
    value = validated;
  }

  const sessionId =
    value.sessionId ||
    req.headers["x-session-id"] ||
    req.query.sessionId;

  const cart = await Cart.findOne({ sessionId });
  if (!cart) throw new ApiError(404, "Cart not found");

  const idx = cart.items.findIndex(
    (i) => i.productId === value.productId || i._id.toString() === value.productId
  );
  if (idx < 0) throw new ApiError(404, "Item not found in cart");

  if (Number(value.quantity) === 0) {
    cart.items.splice(idx, 1);
  } else {
    cart.items[idx].quantity = Math.min(99, Math.max(1, Number(value.quantity)));
  }

  await cart.save();
  return res
    .status(200)
    .json(new ApiResponse(200, formatCart(cart), "Cart updated successfully"));
});

export const removeCartItem = asyncHandler(async (req, res) => {
  const sessionId = (
    req.query.sessionId ||
    req.body?.sessionId ||
    req.headers["x-session-id"] ||
    ""
  )
    .toString()
    .trim();

  const productId = (
    req.query.productId ||
    req.query.itemId ||
    req.query.id ||
    req.body?.productId ||
    req.body?.itemId ||
    req.body?.id ||
    ""
  )
    .toString()
    .trim();

  if (!sessionId) throw new ApiError(400, "sessionId is required");
  if (!productId) throw new ApiError(400, "productId is required");

  const cart = await Cart.findOne({ sessionId });
  if (!cart) throw new ApiError(404, "Cart not found");

  const before = cart.items.length;
  cart.items = cart.items.filter(
    (i) => i.productId !== productId && i._id.toString() !== productId
  );
  if (cart.items.length === before) {
    throw new ApiError(404, "Item not found in cart");
  }

  await cart.save();
  return res
    .status(200)
    .json(new ApiResponse(200, formatCart(cart), "Item removed from cart"));
});

export const clearCart = asyncHandler(async (req, res) => {
  const sessionId = (
    req.query.sessionId ||
    req.body?.sessionId ||
    req.headers["x-session-id"] ||
    ""
  )
    .toString()
    .trim();

  if (!sessionId) throw new ApiError(400, "sessionId is required");
  const cart = await Cart.findOne({ sessionId });
  if (!cart) throw new ApiError(404, "Cart not found");

  cart.items = [];
  await cart.save();
  return res
    .status(200)
    .json(new ApiResponse(200, formatCart(cart), "Cart cleared successfully"));
});

export const syncCart = asyncHandler(async (req, res) => {
  let value = req.body;
  if (syncCartValidation?.validate) {
    const { error, value: validated } = syncCartValidation.validate(req.body);
    if (error) throw new ApiError(400, error.details[0].message);
    value = validated;
  }

  const sessionId =
    value.sessionId ||
    req.headers["x-session-id"] ||
    generateSessionId();

  let cart = await Cart.findOne({ sessionId });
  if (!cart) cart = await Cart.create({ sessionId, items: [] });

  const merged = new Map();
  for (const it of value.items || []) {
    if (merged.has(it.productId)) {
      const prev = merged.get(it.productId);
      prev.quantity = Math.min(99, prev.quantity + (Number(it.quantity) || 1));
    } else {
      merged.set(it.productId, { ...it });
    }
  }

  cart.items = Array.from(merged.values());
  await cart.save();
  return res
    .status(200)
    .json(new ApiResponse(200, formatCart(cart), "Cart synced successfully"));
});
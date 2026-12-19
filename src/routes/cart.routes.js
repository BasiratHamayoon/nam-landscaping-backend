import { Router } from "express";
import {
  getCart,
  addToCart,
  updateCartItem,
  removeCartItem,
  clearCart,
  syncCart,
} from "../controllers/cart.controller.js";

const router = Router();

// ==========================================
// 🛒 PUBLIC STOREFRONT CART (NO AUTH REQUIRED)
// ==========================================
router.get("/", getCart);
router.post("/add", addToCart);
router.patch("/update", updateCartItem);
router.put("/update", updateCartItem);
router.delete("/remove", removeCartItem);
router.post("/remove", removeCartItem); // Alias for clients sending body with POST
router.delete("/clear", clearCart);
router.post("/clear", clearCart);
router.post("/sync", syncCart);

export default router;
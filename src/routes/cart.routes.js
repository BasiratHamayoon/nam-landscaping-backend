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

router.get("/", getCart);
router.post("/add", addToCart);
router.patch("/update", updateCartItem);
router.delete("/remove", removeCartItem);
router.delete("/clear", clearCart);
router.post("/clear", clearCart);
router.post("/sync", syncCart);

export default router;
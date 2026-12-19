import jwt from "jsonwebtoken";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import { env } from "../config/env.js";
import { Admin } from "../models/Admin.model.js";

/**
 * @desc    Strict Admin Authentication Middleware
 *          Blocks any request without a valid Admin JWT token.
 *          Used ONLY for Admin Dashboard endpoints.
 */
export const protect = asyncHandler(async (req, res, next) => {
  let token;

  if (req.cookies?.token) {
    token = req.cookies.token;
  } else if (
    req.headers?.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    throw new ApiError(401, "Not authorized to access this route");
  }

  try {
    const decoded = jwt.verify(token, env.JWT.SECRET);
    const admin = await Admin.findById(decoded.id).select("-password");

    if (!admin) {
      throw new ApiError(401, "Admin user not found");
    }

    req.admin = admin;
    next();
  } catch (error) {
    throw new ApiError(401, "Token is invalid or expired");
  }
});

/**
 * @desc    Optional Guest Middleware for Storefront
 *          NEVER throws 401. Attaches req.admin if valid, otherwise leaves as null.
 */
export const optionalAuth = asyncHandler(async (req, res, next) => {
  let token;

  if (req.cookies?.token) {
    token = req.cookies.token;
  } else if (
    req.headers?.authorization &&
    req.headers.authorization.startsWith("Bearer")
  ) {
    token = req.headers.authorization.split(" ")[1];
  }

  if (!token) {
    req.admin = null;
    return next();
  }

  try {
    const decoded = jwt.verify(token, env.JWT.SECRET);
    const admin = await Admin.findById(decoded.id).select("-password");
    req.admin = admin || null;
  } catch {
    req.admin = null;
  }

  next();
});
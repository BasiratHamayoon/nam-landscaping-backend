import jwt from "jsonwebtoken"
import { env } from "../config/env.js"

export const generateTokenAndSetCookie = (res, adminId, rememberMe = false) => {
  const secret = env?.JWT_SECRET || process.env.JWT_SECRET || "the_maple_landscaping_jwt_secret_key"
  const expiresIn = rememberMe ? "30d" : env?.JWT_EXPIRES_IN || "1d"
  const maxAge = rememberMe ? 30 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000

  const token = jwt.sign({ id: adminId }, secret, { expiresIn })

  const isProduction = (env?.NODE_ENV || process.env.NODE_ENV) === "production"

  res.cookie("token", token, {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? "none" : "lax",
    maxAge,
  })

  return token
}

export const generateAdminToken = (adminId, expiresIn = "1d") => {
  const secret = env?.JWT_SECRET || process.env.JWT_SECRET || "the_maple_landscaping_jwt_secret_key"
  return jwt.sign({ id: adminId }, secret, { expiresIn })
}
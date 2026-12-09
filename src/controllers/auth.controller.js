import crypto from "crypto"
import asyncHandler from "../utils/asyncHandler.js"
import ApiError from "../utils/ApiError.js"
import ApiResponse from "../utils/ApiResponse.js"
import { Admin } from "../models/Admin.model.js"
import { generateTokenAndSetCookie } from "../utils/generateToken.js"
import { sendEmail } from "../utils/sendEmail.js"
import { env } from "../config/env.js"

const formatAdminResponse = (admin, token) => ({
  _id: admin._id,
  id: admin._id,
  name: admin.name,
  email: admin.email,
  avatar: admin.avatar || "",
  avatarUrl: admin.avatar || "",
  role: admin.role || "Super Administrator",
  token,
})

// Strictly via Postman / First Setup
export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.body

  const adminExists = await Admin.findOne({ email: email.toLowerCase().trim() })
  if (adminExists) {
    throw new ApiError(400, "Admin already exists with this email")
  }

  const admin = await Admin.create({
    name,
    email: email.toLowerCase().trim(),
    password,
    role: "Super Administrator",
  })

  const token = generateTokenAndSetCookie(res, admin._id, false)

  res.status(201).json(
    new ApiResponse(201, formatAdminResponse(admin, token), "Admin registered successfully")
  )
})

export const login = asyncHandler(async (req, res) => {
  const { email, password, rememberMe = false } = req.body

  const admin = await Admin.findOne({ email: email.toLowerCase().trim() }).select("+password")
  if (!admin || !(await admin.matchPassword(password))) {
    throw new ApiError(401, "Invalid email or password")
  }

  const token = generateTokenAndSetCookie(res, admin._id, rememberMe)

  res.status(200).json(
    new ApiResponse(200, formatAdminResponse(admin, token), "Logged in successfully")
  )
})

export const logout = asyncHandler(async (req, res) => {
  res.cookie("token", "none", {
    expires: new Date(Date.now() + 5 * 1000),
    httpOnly: true,
  })

  res.status(200).json(new ApiResponse(200, {}, "Logged out successfully"))
})

export const getMe = asyncHandler(async (req, res) => {
  const admin = req.admin
  res.status(200).json(
    new ApiResponse(
      200,
      {
        _id: admin._id,
        id: admin._id,
        name: admin.name,
        email: admin.email,
        avatar: admin.avatar || "",
        avatarUrl: admin.avatar || "",
        role: admin.role || "Super Administrator",
      },
      "Admin profile fetched"
    )
  )
})

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, email, avatar } = req.body

  if (email && email.toLowerCase() !== req.admin.email) {
    const emailExists = await Admin.findOne({ email: email.toLowerCase() })
    if (emailExists) throw new ApiError(400, "Email already in use")
  }

  const updateFields = {}
  if (name) updateFields.name = name.trim()
  if (email) updateFields.email = email.toLowerCase().trim()
  if (avatar !== undefined) updateFields.avatar = avatar

  const updatedAdmin = await Admin.findByIdAndUpdate(
    req.admin._id,
    updateFields,
    { new: true, runValidators: true }
  )

  res.status(200).json(new ApiResponse(200, formatAdminResponse(updatedAdmin), "Profile updated successfully"))
})

export const updatePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body

  const admin = await Admin.findById(req.admin._id).select("+password")
  if (!admin || !(await admin.matchPassword(currentPassword))) {
    throw new ApiError(401, "Current password is incorrect")
  }

  admin.password = newPassword
  await admin.save()

  generateTokenAndSetCookie(res, admin._id)

  res.status(200).json(new ApiResponse(200, {}, "Password updated successfully"))
})

export const forgotPassword = asyncHandler(async (req, res) => {
  const admin = await Admin.findOne({ email: req.body.email.toLowerCase().trim() })
  if (!admin) {
    // For security, do not disclose whether user exists, or throw 404
    throw new ApiError(404, "There is no admin with that email")
  }

  const resetToken = admin.getResetPasswordToken()
  await admin.save({ validateBeforeSave: false })

  const baseUrl = env?.ADMIN_PANEL_URL || process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"
  const resetUrl = `${baseUrl}/login/reset-password?token=${resetToken}`

  const message = `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
      <h2 style="color: #064e3b; margin-top: 0;">Password Reset Request</h2>
      <p style="color: #374151; font-size: 15px; line-height: 1.5;">You requested a password reset for your The Maple Landscaping Admin account.</p>
      <p style="color: #374151; font-size: 15px; line-height: 1.5;">Click the button below to reset your password. This link is valid for 15 minutes.</p>
      <div style="margin: 30px 0;">
        <a href="${resetUrl}" style="background-color: #059669; color: #ffffff; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">Reset Password</a>
      </div>
      <p style="color: #6b7280; font-size: 13px;">If you did not request this, please ignore this email.</p>
    </div>
  `

  try {
    await sendEmail({
      to: admin.email,
      subject: "The Maple Landscaping Admin - Password Reset",
      html: message,
    })

    res.status(200).json(
      new ApiResponse(
        200,
        {
          resetToken, // Returned to allow quick simulation in development frontend
          resetUrl,
        },
        "Password reset email sent"
      )
    )
  } catch (error) {
    admin.resetPasswordToken = undefined
    admin.resetPasswordExpire = undefined
    await admin.save({ validateBeforeSave: false })
    throw new ApiError(500, "Email could not be sent")
  }
})

export const resetPassword = asyncHandler(async (req, res) => {
  const token = req.params.token || req.body.token
  if (!token) throw new ApiError(400, "Reset token is required")

  const resetPasswordToken = crypto.createHash("sha256").update(token).digest("hex")

  const admin = await Admin.findOne({
    resetPasswordToken,
    resetPasswordExpire: { $gt: Date.now() },
  })

  if (!admin) throw new ApiError(400, "Invalid or expired reset token")

  admin.password = req.body.password
  admin.resetPasswordToken = undefined
  admin.resetPasswordExpire = undefined
  await admin.save()

  generateTokenAndSetCookie(res, admin._id)

  res.status(200).json(new ApiResponse(200, {}, "Password reset successfully"))
})
import mongoose from "mongoose"
import bcrypt from "bcryptjs"
import crypto from "crypto"
import { env } from "../config/env.js"

const adminSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    avatar: {
      type: String,
      default: "",
    },
    role: {
      type: String,
      default: "Super Administrator",
    },
    resetPasswordToken: String,
    resetPasswordExpire: Date,
  },
  { timestamps: true }
)

adminSchema.pre("save", async function (next) {
  if (!this.isModified("password")) return next()
  const saltRounds = Number(env?.BCRYPT_SALT_ROUNDS) || 10
  this.password = await bcrypt.hash(this.password, saltRounds)
  next()
})

adminSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password)
}

adminSchema.methods.getResetPasswordToken = function () {
  const resetToken = crypto.randomBytes(20).toString("hex")
  this.resetPasswordToken = crypto.createHash("sha256").update(resetToken).digest("hex")
  this.resetPasswordExpire = Date.now() + 15 * 60 * 1000 // 15 minutes
  return resetToken
}

export const Admin = mongoose.models.Admin || mongoose.model("Admin", adminSchema)
export default Admin
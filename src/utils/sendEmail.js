import nodemailer from "nodemailer"
import { env } from "../config/env.js"

export const sendEmail = async ({ to, subject, html, text }) => {
  const host = env?.SMTP_HOST || process.env.SMTP_HOST
  const port = Number(env?.SMTP_PORT || process.env.SMTP_PORT || 587)
  const user = env?.SMTP_USER || process.env.SMTP_USER
  const pass = env?.SMTP_PASS || process.env.SMTP_PASS
  const from = env?.EMAIL_FROM || process.env.EMAIL_FROM || '"The Maple Landscaping" <info@themaplelandscaping.com>'

  // If SMTP is not yet configured, log to console for development so requests never fail
  if (!host || !user) {
    console.warn(`[sendEmail: Dev Mode] Email to ${to} | Subject: ${subject}`)
    return { devMode: true, message: "Logged to console" }
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
  })

  return await transporter.sendMail({
    from,
    to,
    subject,
    text: text || html?.replace(/<[^>]*>/g, ""),
    html,
  })
}

export default sendEmail
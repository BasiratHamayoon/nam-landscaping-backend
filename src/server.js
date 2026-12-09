import app from "./app.js"
import { connectDB } from "./config/db.js"
import { env } from "./config/env.js"
import { verifyMailer } from "./config/mailer.js"

process.on("uncaughtException", (err) => {
  console.error("❌ UNCAUGHT EXCEPTION:", err)
  process.exit(1)
})

const startServer = async () => {
  try {
    // 1. Connect Database
    await connectDB()

    // 2. Verify Mailer safely without crashing if credentials are off
    try {
      if (typeof verifyMailer === "function") {
        await verifyMailer()
      }
    } catch (mailError) {
      console.warn("⚠️ Mailer initialization notice:", mailError.message)
    }

    const PORT = Number(env?.PORT || process.env.PORT || 5000)

    // 3. Listen on 0.0.0.0 to support both IPv4 (127.0.0.1) & IPv6 (::1) on Windows
    const server = app.listen(PORT, "0.0.0.0", () => {
      console.log(`
    ╔══════════════════════════════════════════════════════════╗
    ║  🍁  The Maple Landscaping LLC - Executive Backend       ║
    ║  🚀  Server running on port ${String(PORT).padEnd(28)}║
    ║  🌍  Environment: ${String(env?.NODE_ENV || "development").padEnd(35)}║
    ║  🔗  http://127.0.0.1:${String(PORT).padEnd(5)}/api/v1/health             ║
    ╚══════════════════════════════════════════════════════════╝
      `)
    })

    process.on("unhandledRejection", (err) => {
      console.error("❌ UNHANDLED REJECTION:", err)
      server.close(() => process.exit(1))
    })

    process.on("SIGTERM", () => {
      console.log("👋 SIGTERM received. Shutting down gracefully...")
      server.close(() => process.exit(0))
    })
  } catch (err) {
    console.error("❌ FATAL: Server failed to start:", err)
    process.exit(1)
  }
}

startServer()
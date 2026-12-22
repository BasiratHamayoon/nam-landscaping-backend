import app from "./app.js";
import { connectDB } from "./config/db.js";
import { env } from "./config/env.js";
import { verifyMailer } from "./config/mailer.js";

// Catch early synchronous errors
process.on("uncaughtException", (err) => {
  console.error("❌ UNCAUGHT EXCEPTION:", err);
  process.exit(1);
});

const startServer = async () => {
  try {
    // 1. Connect MongoDB
    await connectDB();

    // 2. Safely verify Mailer (does not crash if SMTP is unreachable)
    try {
      if (typeof verifyMailer === "function") {
        await verifyMailer();
      }
    } catch (mailError) {
      console.warn("⚠️ Mailer initialization notice:", mailError.message);
    }

    // 3. Fallback strictly to Port 5001 for The Maple Landscaping backend
    const PORT = Number(env?.PORT || process.env.PORT || 5001);

    // 4. Bind to 0.0.0.0 for seamless IPv4/IPv6 support on Windows
    const server = app.listen(PORT, "0.0.0.0", () => {
      console.log(`
    ╔══════════════════════════════════════════════════════════╗
    ║   🍁  The Maple Landscaping LLC - Executive Backend      ║
    ║   🚀  Server running on port ${String(PORT).padEnd(28)}║
    ║   🌍  Environment: ${String(env?.NODE_ENV || process.env.NODE_ENV || "development").padEnd(35)}║
    ║   🔗  http://127.0.0.1:${String(PORT).padEnd(5)}/api/v1/health              ║
    ╚══════════════════════════════════════════════════════════╝
      `);
    });

    // Handle Promise rejections
    process.on("unhandledRejection", (err) => {
      console.error("❌ UNHANDLED REJECTION:", err);
      server.close(() => process.exit(1));
    });

    // Graceful shutdown on Ctrl+C (SIGINT) or PM2/Docker termination (SIGTERM)
    const handleShutdown = (signal) => {
      console.log(`\n👋 ${signal} received. Shutting down gracefully...`);
      server.close(() => {
        console.log("🔒 HTTP server closed.");
        process.exit(0);
      });
    };

    process.on("SIGINT", () => handleShutdown("SIGINT"));
    process.on("SIGTERM", () => handleShutdown("SIGTERM"));
  } catch (err) {
    console.error("❌ FATAL: Server failed to start:", err);
    process.exit(1);
  }
};

startServer();
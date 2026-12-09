// Lightweight rate limiter fallback (does not crash if external packages are not installed)
const hits = new Map()

export const authLimiter = (req, res, next) => {
  const ip = req.ip || req.headers["x-forwarded-for"] || "global"
  const now = Date.now()
  const windowMs = 15 * 60 * 1000 // 15 mins
  const maxHits = 60

  const userHits = hits.get(ip) || []
  const validHits = userHits.filter((timestamp) => now - timestamp < windowMs)

  if (validHits.length >= maxHits) {
    return res.status(429).json({
      success: false,
      message: "Too many login attempts. Please try again in 15 minutes.",
    })
  }

  validHits.push(now)
  hits.set(ip, validHits)
  next()
}

export default authLimiter
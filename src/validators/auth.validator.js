export const registerValidator = (req, res, next) => {
  const { name, email, password } = req.body || {}
  if (!name || name.trim().length < 2) {
    return res.status(400).json({ success: false, message: "Name must be at least 2 characters long" })
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: "A valid email address is required" })
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ success: false, message: "Password must be at least 6 characters long" })
  }
  next()
}

export const loginValidator = (req, res, next) => {
  const { email, password } = req.body || {}
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: "A valid email address is required" })
  }
  if (!password) {
    return res.status(400).json({ success: false, message: "Password is required" })
  }
  next()
}

export const forgotPasswordValidator = (req, res, next) => {
  const { email } = req.body || {}
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: "Please provide a valid email address" })
  }
  next()
}

export const resetPasswordValidator = (req, res, next) => {
  const token = req.params?.token || req.body?.token
  const { password, confirmPassword } = req.body || {}
  if (!token) {
    return res.status(400).json({ success: false, message: "Reset token is required" })
  }
  if (!password || password.length < 6) {
    return res.status(400).json({ success: false, message: "Password must be at least 6 characters long" })
  }
  if (confirmPassword && password !== confirmPassword) {
    return res.status(400).json({ success: false, message: "Passwords do not match" })
  }
  next()
}

export const updateProfileValidator = (req, res, next) => {
  const { name, email } = req.body || {}
  if (name && name.trim().length < 2) {
    return res.status(400).json({ success: false, message: "Name must be at least 2 characters long" })
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: "Please enter a valid email address" })
  }
  next()
}

export const updatePasswordValidator = (req, res, next) => {
  const { currentPassword, newPassword } = req.body || {}
  if (!currentPassword) {
    return res.status(400).json({ success: false, message: "Current password is required" })
  }
  if (!newPassword || newPassword.length < 6) {
    return res.status(400).json({ success: false, message: "New password must be at least 6 characters long" })
  }
  if (currentPassword === newPassword) {
    return res.status(400).json({ success: false, message: "New password must differ from current password" })
  }
  next()
}
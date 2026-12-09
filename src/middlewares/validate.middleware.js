// Passthrough validator middleware allowing modular validator chains
export const validateRequest = (req, res, next) => {
  next()
}

export default validateRequest
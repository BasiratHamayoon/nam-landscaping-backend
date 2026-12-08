export const addToCartValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    value.sessionId = (value.sessionId || "").toString().trim();
    const productId = (value.productId || value.id || value.product_id || "").toString().trim();
    if (!productId) errors.push({ message: "productId is required" });
    else value.productId = productId;

    const title = (value.title || value.name || "").toString().trim();
    if (!title || title.length < 2) errors.push({ message: "Product title is required" });
    else value.title = title;

    const price = Number(value.price);
    if (Number.isNaN(price) || price < 0) errors.push({ message: "Valid product price is required" });
    else value.price = price;

    const qty = value.quantity === undefined ? 1 : Number(value.quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99)
      errors.push({ message: "Quantity must be between 1 and 99" });
    else value.quantity = qty;

    value.image = (value.image || "").toString().trim();
    return { error: errors.length ? { details: errors } : null, value };
  },
};

export const updateCartItemValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    value.sessionId = (value.sessionId || "").toString().trim();
    if (!value.sessionId) errors.push({ message: "sessionId is required" });
    const productId = (value.productId || value.itemId || value.id || "").toString().trim();
    if (!productId) errors.push({ message: "productId / itemId is required" });
    else value.productId = productId;

    const qty = Number(value.quantity);
    if (!Number.isInteger(qty) || qty < 0 || qty > 99)
      errors.push({ message: "Quantity must be between 0 and 99 (0 removes item)" });
    else value.quantity = qty;

    return { error: errors.length ? { details: errors } : null, value };
  },
};

export const syncCartValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    value.sessionId = (value.sessionId || "").toString().trim();
    if (!Array.isArray(value.items)) errors.push({ message: "items must be an array" });
    else {
      const normalized = [];
      value.items.forEach((raw, idx) => {
        const productId = (raw?.productId || raw?.id || "").toString().trim();
        const title = (raw?.title || raw?.name || "").toString().trim();
        const price = Number(raw?.price);
        const quantity = Number(raw?.quantity ?? 1);
        const image = (raw?.image || "").toString().trim();
        if (!productId || !title || Number.isNaN(price) || price < 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
          errors.push({ message: `Invalid cart item at index ${idx}` });
        } else {
          normalized.push({ productId, title, price, quantity, image });
        }
      });
      value.items = normalized;
    }
    return { error: errors.length ? { details: errors } : null, value };
  },
};
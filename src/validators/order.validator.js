const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ORDER_STATUSES = ["Active Contract", "In Progress", "Pending Approval", "Completed", "Cancelled"];
const PAYMENT_STATUSES = ["Unpaid", "Pending", "Paid", "Partial", "Deposit Paid", "Refunded"];
const ORDER_TYPES = ["Service Contract", "E-Commerce Purchase"];

const validateCustomer = (value, errors) => {
  const customerName = (value.customerName || value.name || "").toString().trim();
  if (!customerName || customerName.length < 2) errors.push({ message: "Customer name is required (min 2 chars)" });
  else value.customerName = customerName;

  const email = (value.email || "").toString().trim().toLowerCase();
  if (!email || !emailRegex.test(email)) errors.push({ message: "A valid email address is required" });
  else value.email = email;

  const phone = (value.phone || "").toString().trim();
  if (!phone || phone.length < 6) errors.push({ message: "Phone number is required (min 6 digits)" });
  else value.phone = phone;

  value.location = (value.location || "Dubai, UAE").toString().trim();
  value.contactPerson = (value.contactPerson || value.customerName || "").toString().trim();
  value.paymentMethod = (value.paymentMethod || "Cash on Delivery").toString().trim();
};

const normalizeItems = (items, errors) => {
  if (!Array.isArray(items)) return [];
  return items.map((raw, idx) => {
    const name = (raw?.name || raw?.title || "").toString().trim();
    const price = Number(raw?.price);
    const quantity = Number(raw?.quantity ?? 1);
    if (!name || Number.isNaN(price) || price < 0 || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
      errors.push({ message: `Invalid order item at index ${idx}` });
    }
    return {
      productId: (raw?.productId || raw?.id || "").toString().trim(),
      name: name || `Item ${idx + 1}`,
      category: (raw?.category || "E-Commerce Product").toString().trim(),
      price: Number.isNaN(price) ? 0 : price,
      quantity: Number.isInteger(quantity) ? quantity : 1,
      image: (raw?.image || "").toString().trim(),
    };
  });
};

export const checkoutValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    validateCustomer(value, errors);
    value.sessionId = (value.sessionId || "").toString().trim();
    value.serviceTitle = (value.serviceTitle || "").toString().trim();
    value.customerMessage = (value.customerMessage || value.message || value.note || "").toString().trim().slice(0, 2000);

    const hasSession = !!value.sessionId;
    const hasItems = Array.isArray(value.items) && value.items.length > 0;
    if (!hasSession && !hasItems) {
      errors.push({ message: "Cart sessionId or items array is required for checkout" });
    }
    if (hasItems) value.items = normalizeItems(value.items, errors);
    return { error: errors.length ? { details: errors } : null, value };
  },
};

export const contractRequestValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    validateCustomer(value, errors);
    const serviceTitle = (value.serviceTitle || value.serviceCategory || value.service || "").toString().trim();
    if (!serviceTitle || serviceTitle.length < 3) errors.push({ message: "Service title is required" });
    else value.serviceTitle = serviceTitle;

    if (value.totalAmount !== undefined && value.totalAmount !== null && value.totalAmount !== "") {
      const n = Number(value.totalAmount);
      if (Number.isNaN(n) || n < 0) errors.push({ message: "totalAmount must be a positive number" });
      else value.totalAmount = n;
    } else value.totalAmount = null;

    value.estimatedBudget = (value.estimatedBudget || "").toString().trim();
    value.message = (value.message || value.customerMessage || value.notes || "").toString().trim().slice(0, 2000);
    value.company = (value.company || "").toString().trim();
    value.propertyType = (value.propertyType || "").toString().trim();
    return { error: errors.length ? { details: errors } : null, value };
  },
};

export const adminCreateOrderValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    if (!value.type) value.type = "E-Commerce Purchase";
    if (!ORDER_TYPES.includes(value.type)) errors.push({ message: `type must be one of: ${ORDER_TYPES.join(", ")}` });

    const serviceTitle = (value.serviceTitle || "").toString().trim();
    if (!serviceTitle || serviceTitle.length < 3) errors.push({ message: "serviceTitle is required" });
    else value.serviceTitle = serviceTitle;

    validateCustomer(value, errors);
    value.company = (value.company || "").toString().trim();
    value.milestone = (value.milestone || "").toString().trim();
    value.projectManager = (value.projectManager || "Unassigned").toString().trim();
    value.leadEngineer = (value.leadEngineer || "Unassigned").toString().trim();

    if (value.status && !ORDER_STATUSES.includes(value.status))
      errors.push({ message: `status must be one of: ${ORDER_STATUSES.join(", ")}` });
    if (value.paymentStatus && !PAYMENT_STATUSES.includes(value.paymentStatus))
      errors.push({ message: `paymentStatus must be one of: ${PAYMENT_STATUSES.join(", ")}` });
    if (value.totalAmount !== undefined) {
      const n = Number(value.totalAmount);
      if (Number.isNaN(n) || n < 0) errors.push({ message: "totalAmount must be a positive number" });
      else value.totalAmount = n;
    }
    if (value.paidAmount !== undefined) {
      const n = Number(value.paidAmount);
      if (Number.isNaN(n) || n < 0) errors.push({ message: "paidAmount must be a positive number" });
      else value.paidAmount = n;
    }
    if (value.completionPercentage !== undefined) {
      const n = Number(value.completionPercentage);
      if (Number.isNaN(n) || n < 0 || n > 100) errors.push({ message: "completionPercentage must be 0-100" });
      else value.completionPercentage = n;
    }
    if (value.items !== undefined) {
      if (!Array.isArray(value.items) || value.items.length === 0) {
        if (value.type === "E-Commerce Purchase") errors.push({ message: "items array is required for E-Commerce orders" });
        else value.items = [];
      } else value.items = normalizeItems(value.items, errors);
    }
    return { error: errors.length ? { details: errors } : null, value };
  },
};

export const updateStatusValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    if (!value.status || !ORDER_STATUSES.includes(value.status))
      errors.push({ message: `status must be one of: ${ORDER_STATUSES.join(", ")}` });
    if (value.milestone !== undefined) value.milestone = (value.milestone || "").toString().trim().slice(0, 200);
    if (value.completionPercentage !== undefined) {
      const n = Number(value.completionPercentage);
      if (Number.isNaN(n) || n < 0 || n > 100) errors.push({ message: "completionPercentage must be 0-100" });
      else value.completionPercentage = n;
    }
    if (value.note !== undefined) value.note = (value.note || "").toString().trim().slice(0, 1000);
    return { error: errors.length ? { details: errors } : null, value };
  },
};

export const updatePaymentValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    if (!value.paymentStatus || !PAYMENT_STATUSES.includes(value.paymentStatus))
      errors.push({ message: `paymentStatus must be one of: ${PAYMENT_STATUSES.join(", ")}` });
    if (value.paidAmount === undefined || value.paidAmount === null || value.paidAmount === "") {
      errors.push({ message: "paidAmount is required" });
    } else {
      const n = Number(value.paidAmount);
      if (Number.isNaN(n) || n < 0) errors.push({ message: "paidAmount must be a positive number" });
      else value.paidAmount = n;
    }
    return { error: errors.length ? { details: errors } : null, value };
  },
};

export const assignManagerValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    value.projectManager = (value.projectManager ?? "").toString().trim();
    value.leadEngineer = (value.leadEngineer ?? "").toString().trim();
    if (!value.projectManager && !value.leadEngineer)
      errors.push({ message: "At least one of projectManager or leadEngineer is required" });
    return { error: errors.length ? { details: errors } : null, value };
  },
};

export const addNoteValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    const text = (value.text || "").toString().trim();
    if (!text || text.length < 2) errors.push({ message: "Note text cannot be empty" });
    else value.text = text.slice(0, 2000);
    value.author = (value.author || "Admin").toString().trim() || "Admin";
    return { error: errors.length ? { details: errors } : null, value };
  },
};
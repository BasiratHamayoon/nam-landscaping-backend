const SOURCES = ["General", "Product", "Order", "Contract", "Cart", "Service", "Contact"];

export const logClickValidation = {
  validate: (data = {}) => {
    const value = { ...data };
    let source = (value.source || "General").toString().trim();
    if (!SOURCES.includes(source)) source = "General";
    value.source = source;
    value.referenceId = (value.referenceId || value.orderId || value.productId || "").toString().trim().slice(0, 100);
    value.customerName = (value.customerName || value.name || "").toString().trim().slice(0, 120);
    value.phone = (value.phone || "").toString().trim().slice(0, 30);
    value.message = (value.message || "").toString().trim().slice(0, 1000);
    return { error: null, value };
  },
};

export const updateConfigValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };
    if (Object.keys(data || {}).length === 0) {
      errors.push({ message: "At least one field (phoneNumber, displayNumber, defaultMessage, isActive) is required" });
    }
    if (value.phoneNumber !== undefined) {
      let digits = value.phoneNumber.toString().trim().replace(/\D/g, "");
      if (digits.startsWith("0")) digits = "971" + digits.slice(1);
      else if (digits.length === 9 && digits.startsWith("5")) digits = "971" + digits;
      if (digits.length < 7 || digits.length > 15)
        errors.push({ message: "phoneNumber must contain 7-15 digits (e.g. 971501234567)" });
      else value.phoneNumber = digits;
    }
    if (value.displayNumber !== undefined) {
      const dn = value.displayNumber.toString().trim();
      if (dn.length < 5) errors.push({ message: "displayNumber is too short" });
      else value.displayNumber = dn;
    }
    if (value.defaultMessage !== undefined) {
      const dm = value.defaultMessage.toString().trim();
      if (dm.length < 5) errors.push({ message: "defaultMessage must be at least 5 characters" });
      else if (dm.length > 500) errors.push({ message: "defaultMessage must be under 500 characters" });
      else value.defaultMessage = dm;
    }
    if (value.isActive !== undefined) {
      if (typeof value.isActive === "string") {
        const low = value.isActive.toLowerCase();
        value.isActive = !(low === "false" || low === "0" || low === "no");
      } else value.isActive = Boolean(value.isActive);
    }
    return { error: errors.length ? { details: errors } : null, value };
  },
};
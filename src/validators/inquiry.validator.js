const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const publicInquiryValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };

    const clientName = (value.clientName || value.name || "").trim();
    if (!clientName || clientName.length < 2) {
      errors.push({ message: "Client name is required (minimum 2 characters)" });
    } else {
      value.clientName = clientName;
    }

    const email = (value.email || "").trim().toLowerCase();
    if (!email || !emailRegex.test(email)) {
      errors.push({ message: "A valid email address is required" });
    } else {
      value.email = email;
    }

    const phone = (value.phone || "").trim();
    if (!phone || phone.length < 6) {
      errors.push({ message: "Phone number is required (minimum 6 digits)" });
    } else {
      value.phone = phone;
    }

    const message = (value.message || "").trim();
    if (!message || message.length < 5) {
      errors.push({ message: "Message or project scope is required (minimum 5 characters)" });
    } else {
      value.message = message;
    }

    const allowedPriorities = ["VIP High", "Medium", "Standard"];
    if (value.priority && !allowedPriorities.includes(value.priority)) {
      value.priority = "Standard";
    }

    return {
      error: errors.length > 0 ? { details: errors } : null,
      value,
    };
  },
};

export const updateStatusValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };

    const validStatuses = [
      "New Lead",
      "Contacted",
      "Consultation Scheduled",
      "Proposal Sent",
      "Contract Closed",
      "Archived / Lost",
    ];

    if (!value.status || !validStatuses.includes(value.status)) {
      errors.push({ message: `Status must be one of: ${validStatuses.join(", ")}` });
    }

    if (value.note && typeof value.note === "string") {
      value.note = value.note.trim();
    }

    if (value.consultant && typeof value.consultant === "string") {
      value.consultant = value.consultant.trim();
    }

    if (value.consultationDate && typeof value.consultationDate === "string") {
      value.consultationDate = value.consultationDate.trim();
    }

    return {
      error: errors.length > 0 ? { details: errors } : null,
      value,
    };
  },
};

export const assignConsultantValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };

    const consultant = (value.consultant || "").trim();
    if (!consultant) {
      errors.push({ message: "Consultant name is required" });
    } else {
      value.consultant = consultant;
    }

    return {
      error: errors.length > 0 ? { details: errors } : null,
      value,
    };
  },
};

export const addNoteValidation = {
  validate: (data = {}) => {
    const errors = [];
    const value = { ...data };

    const text = (value.text || "").trim();
    if (!text || text.length < 2) {
      errors.push({ message: "Note text cannot be empty" });
    } else {
      value.text = text;
    }

    value.author = (value.author || "Admin").trim();

    return {
      error: errors.length > 0 ? { details: errors } : null,
      value,
    };
  },
};
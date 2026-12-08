const buildValidationResult = (errors, value) => {
  if (errors.length > 0) {
    return {
      error: {
        details: errors.map((msg) => ({ message: msg })),
      },
      value,
    };
  }
  return { error: null, value };
};

export const companyProfileValidation = {
  validate(data = {}) {
    const errors = [];
    const value = {};

    if (data.companyName !== undefined) {
      if (!String(data.companyName).trim()) {
        errors.push("Registered Company Name cannot be empty");
      } else {
        value.companyName = String(data.companyName).trim();
      }
    }

    if (data.licenseNumber !== undefined) {
      if (!String(data.licenseNumber).trim()) {
        errors.push("Commercial License Number cannot be empty");
      } else {
        value.licenseNumber = String(data.licenseNumber).trim();
      }
    }

    if (data.trnNumber !== undefined) {
      if (!String(data.trnNumber).trim()) {
        errors.push("UAE Tax Registration Number (TRN) cannot be empty");
      } else {
        value.trnNumber = String(data.trnNumber).trim();
      }
    }

    if (data.vatRate !== undefined) {
      const rate = Number(data.vatRate);
      if (Number.isNaN(rate) || rate < 0 || rate > 100) {
        errors.push("VAT Rate must be a valid percentage between 0 and 100");
      } else {
        value.vatRate = rate;
      }
    }

    if (data.email !== undefined) {
      const email = String(data.email).trim().toLowerCase();
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push("Valid Corporate Email Address is required");
      } else {
        value.email = email;
      }
    }

    if (data.supportHotline !== undefined) {
      if (!String(data.supportHotline).trim()) {
        errors.push("Support & Emergency Hotline cannot be empty");
      } else {
        value.supportHotline = String(data.supportHotline).trim();
      }
    }

    if (data.headquarters !== undefined) {
      if (!String(data.headquarters).trim()) {
        errors.push("Dubai Headquarters Address cannot be empty");
      } else {
        value.headquarters = String(data.headquarters).trim();
      }
    }

    if (data.freeDeliveryThreshold !== undefined) {
      value.freeDeliveryThreshold = Math.max(0, Number(data.freeDeliveryThreshold) || 0);
    }

    if (data.topBannerText !== undefined) {
      value.topBannerText = String(data.topBannerText).trim();
    }

    return buildValidationResult(errors, value);
  },
};

export const notificationSettingsValidation = {
  validate(data = {}) {
    const value = {};

    if (data.emailVipLeads !== undefined) {
      value.emailVipLeads = Boolean(data.emailVipLeads);
    }
    if (data.smsHighValueOrders !== undefined) {
      value.smsHighValueOrders = Boolean(data.smsHighValueOrders);
    }
    if (data.weeklyExecutiveDigest !== undefined) {
      value.weeklyExecutiveDigest = Boolean(data.weeklyExecutiveDigest);
    }
    if (data.lowStockAlerts !== undefined) {
      value.lowStockAlerts = Boolean(data.lowStockAlerts);
    }

    return buildValidationResult([], value);
  },
};

export const pricingRulesValidation = {
  validate(data = {}) {
    const errors = [];
    const value = {};

    if (data.minContractValue !== undefined) {
      const minVal = Number(data.minContractValue);
      if (Number.isNaN(minVal) || minVal < 0) {
        errors.push("Minimum Service Contract Threshold must be 0 or greater");
      } else {
        value.minContractValue = minVal;
      }
    }

    if (data.defaultPaymentTerms !== undefined) {
      if (!String(data.defaultPaymentTerms).trim()) {
        errors.push("Default Contract Payment Milestone Schedule cannot be empty");
      } else {
        value.defaultPaymentTerms = String(data.defaultPaymentTerms).trim();
      }
    }

    return buildValidationResult(errors, value);
  },
};

export const securitySettingsValidation = {
  validate(data = {}) {
    const errors = [];
    const value = {};

    if (data.require2FA !== undefined) {
      value.require2FA = Boolean(data.require2FA);
    }

    if (data.sessionTimeoutMinutes !== undefined) {
      const allowed = [15, 30, 60, 120];
      const timeout = Number(data.sessionTimeoutMinutes);
      if (!allowed.includes(timeout)) {
        errors.push("Session timeout must be 15, 30, 60, or 120 minutes");
      } else {
        value.sessionTimeoutMinutes = timeout;
      }
    }

    return buildValidationResult(errors, value);
  },
};
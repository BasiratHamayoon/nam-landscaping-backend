import mongoose from "mongoose";

const settingsSchema = new mongoose.Schema(
  {
    singletonKey: {
      type: String,
      default: "SYSTEM_SETTINGS",
      unique: true,
      immutable: true,
    },
    companyProfile: {
      companyName: {
        type: String,
        default: "The Maple Landscaping LLC",
        trim: true,
      },
      licenseNumber: {
        type: String,
        default: "CN-4829104-DXB",
        trim: true,
      },
      trnNumber: {
        type: String,
        default: "100492817400003",
        trim: true,
      },
      vatRate: {
        type: Number,
        default: 5,
        min: 0,
        max: 100,
      },
      email: {
        type: String,
        default: "info@themaplelandscaping.com",
        trim: true,
        lowercase: true,
      },
      supportHotline: {
        type: String,
        default: "+971 58 645 3671",
        trim: true,
      },
      headquarters: {
        type: String,
        default: "Al Quoz Industrial Area 3, Dubai, UAE",
        trim: true,
      },
      freeDeliveryThreshold: {
        type: Number,
        default: 200,
      },
      topBannerText: {
        type: String,
        default: "Free Delivery & Consultation on Orders Above AED 200",
        trim: true,
      },
    },
    notifications: {
      emailVipLeads: {
        type: Boolean,
        default: true,
      },
      smsHighValueOrders: {
        type: Boolean,
        default: true,
      },
      weeklyExecutiveDigest: {
        type: Boolean,
        default: true,
      },
      lowStockAlerts: {
        type: Boolean,
        default: true,
      },
    },
    pricingRules: {
      minContractValue: {
        type: Number,
        default: 25000,
        min: 0,
      },
      defaultPaymentTerms: {
        type: String,
        default: "50% Advance Deposit, 30% Civil Works, 20% Handover",
        trim: true,
      },
    },
    security: {
      require2FA: {
        type: Boolean,
        default: false,
      },
      sessionTimeoutMinutes: {
        type: Number,
        enum: [15, 30, 60, 120],
        default: 60,
      },
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Helper static to always return the single settings document
settingsSchema.statics.getSingleton = async function () {
  let settings = await this.findOne({ singletonKey: "SYSTEM_SETTINGS" });
  if (!settings) {
    settings = await this.create({ singletonKey: "SYSTEM_SETTINGS" });
  }
  return settings;
};

const Settings =
  mongoose.models.Settings || mongoose.model("Settings", settingsSchema);

export default Settings;
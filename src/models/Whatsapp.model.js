import mongoose from "mongoose";

const configSchema = new mongoose.Schema(
  {
    phoneNumber: { type: String, required: true, default: "971501234567", trim: true },
    displayNumber: { type: String, default: "+971 50 123 4567", trim: true },
    defaultMessage: {
      type: String,
      default: "Hello Royal Plantscape! I would like a free consultation for my landscape project.",
      trim: true,
    },
    isActive: { type: Boolean, default: true },
    updatedBy: { type: String, default: "Admin", trim: true },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

const leadSchema = new mongoose.Schema(
  {
    source: {
      type: String,
      enum: ["General", "Product", "Order", "Contract", "Cart", "Service", "Contact"],
      default: "General",
      index: true,
    },
    referenceId: { type: String, default: "", trim: true },
    customerName: { type: String, default: "", trim: true },
    phone: { type: String, default: "", trim: true },
    message: { type: String, default: "", trim: true },
    link: { type: String, default: "" },
    userAgent: { type: String, default: "" },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

leadSchema.virtual("id").get(function () {
  return this._id?.toString();
});

export const WhatsappConfig =
  mongoose.models.WhatsappConfig || mongoose.model("WhatsappConfig", configSchema);
export const WhatsappLead =
  mongoose.models.WhatsappLead || mongoose.model("WhatsappLead", leadSchema);
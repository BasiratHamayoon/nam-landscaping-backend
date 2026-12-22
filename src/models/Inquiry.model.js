import mongoose from "mongoose";

const inquirySchema = new mongoose.Schema(
  {
    customId: {
      type: String,
      unique: true,
      index: true,
    },
    clientName: {
      type: String,
      required: [true, "Client name is required"],
      trim: true,
    },
    email: {
      type: String,
      required: [true, "Email address is required"],
      lowercase: true,
      trim: true,
    },
    phone: {
      type: String,
      required: [true, "Phone number is required"],
      trim: true,
    },
    company: {
      type: String,
      default: "Private Owner",
      trim: true,
    },
    serviceCategory: {
      type: String,
      default: "Villa Landscape Design",
      trim: true,
    },
    propertyType: {
      type: String,
      default: "Residential Villa",
      trim: true,
    },
    location: {
      type: String,
      default: "Dubai, UAE",
      trim: true,
    },
    estimatedBudget: {
      type: String,
      default: "AED 50,000 - 150,000",
      trim: true,
    },
    priority: {
      type: String,
      enum: ["VIP High", "Medium", "Standard"],
      default: "Standard",
    },
    message: {
      type: String,
      required: [true, "Project scope or message is required"],
      trim: true,
    },
    status: {
      type: String,
      enum: [
        "New Lead",
        "Contacted",
        "Consultation Scheduled",
        "Proposal Sent",
        "Contract Closed",
        "Archived / Lost",
      ],
      default: "New Lead",
    },
    assignedConsultant: {
      type: String,
      default: null,
    },
    consultationDate: {
      type: String,
      default: null,
    },
    submittedAt: {
      type: String,
      default: () => new Date().toISOString(),
    },
    timeline: [
      {
        status: { type: String, required: true },
        date: { type: String, required: true },
        note: { type: String, required: true },
      },
    ],
    notes: [
      {
        text: { type: String, required: true },
        author: { type: String, default: "Admin" },
        date: { type: String, required: true },
      },
    ],
  },
  { timestamps: true }
);

// Auto-generate customId if not already present
inquirySchema.pre("save", function (next) {
  if (!this.customId) {
    const randomDigits = Math.floor(1000 + Math.random() * 9000);
    this.customId = `INQ-${randomDigits}`;
  }
  if (!this.submittedAt) {
    this.submittedAt = new Date().toISOString();
  }
  next();
});

// Safe post-save hook for InquiryRead
inquirySchema.post("save", async function (doc) {
  try {
    const InquiryRead = mongoose.models.InquiryRead || mongoose.model("InquiryRead");
    if (InquiryRead) {
      // Use the valid customId or MongoDB ObjectId string
      const idToStore = String(doc.customId || doc._id);
      await InquiryRead.findOneAndUpdate(
        { inquiryId: idToStore },
        { inquiryId: idToStore },
        { upsert: true, new: true }
      );
    }
  } catch (err) {
    console.warn("InquiryRead post-save notice (non-fatal):", err.message);
  }
});

export const Inquiry =
  mongoose.models.Inquiry || mongoose.model("Inquiry", inquirySchema);
export default Inquiry;
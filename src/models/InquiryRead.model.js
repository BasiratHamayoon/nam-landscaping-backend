import mongoose from "mongoose";

const inquiryReadSchema = new mongoose.Schema(
  {
    inquiryId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    readBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      default: null,
    },
    isRead: {
      type: Boolean,
      default: false,
    },
    readAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export const InquiryRead =
  mongoose.models.InquiryRead || mongoose.model("InquiryRead", inquiryReadSchema);
export default InquiryRead;
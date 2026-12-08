import mongoose from "mongoose";

const formatRelativeTime = (date) => {
  if (!date) return "Just now";
  const diffMs = Date.now() - new Date(date).getTime();
  const diffMins = Math.floor(diffMs / 60000);

  if (diffMins < 1) return "Just now";
  if (diffMins < 60) return `${diffMins}m ago`;

  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays === 1) return "Yesterday";
  if (diffDays < 7) return `${diffDays}d ago`;

  return new Date(date).toISOString().split("T")[0];
};

const notificationSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, "Notification title is required"],
      trim: true,
    },
    desc: {
      type: String,
      required: [true, "Notification description is required"],
      trim: true,
    },
    type: {
      type: String,
      enum: ["order", "inquiry", "stock", "system", "whatsapp"],
      default: "system",
    },
    priority: {
      type: String,
      enum: ["high", "medium", "low"],
      default: "medium",
    },
    read: {
      type: Boolean,
      default: false,
      index: true,
    },
    referenceId: {
      type: String,
      default: "",
      trim: true,
      index: true,
    },
    link: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform(doc, ret) {
        ret.id = ret._id.toString();
        ret.time = formatRelativeTime(ret.createdAt);
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

const Notification =
  mongoose.models.Notification ||
  mongoose.model("Notification", notificationSchema);

export default Notification;
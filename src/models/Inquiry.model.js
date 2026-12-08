import mongoose from "mongoose";

const timelineEntrySchema = new mongoose.Schema(
  {
    status: {
      type: String,
      required: true,
      trim: true,
    },
    date: {
      type: String,
      required: true,
      trim: true,
    },
    note: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: true, timestamps: true }
);

const inquiryNoteSchema = new mongoose.Schema(
  {
    text: {
      type: String,
      required: true,
      trim: true,
    },
    author: {
      type: String,
      default: "Admin",
      trim: true,
    },
    date: {
      type: String,
      required: true,
      trim: true,
    },
  },
  { _id: true, timestamps: true }
);

const inquirySchema = new mongoose.Schema(
  {
    customId: {
      type: String,
      unique: true,
      uppercase: true,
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
      trim: true,
      lowercase: true,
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
      index: true,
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
      index: true,
    },
    assignedConsultant: {
      type: String,
      default: "Unassigned",
      trim: true,
    },
    consultationDate: {
      type: String,
      default: "",
      trim: true,
    },
    message: {
      type: String,
      required: [true, "Inquiry or project scope statement is required"],
      trim: true,
    },
    submittedAt: {
      type: String,
    },
    timeline: [timelineEntrySchema],
    notes: [inquiryNoteSchema],
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (doc, ret) => {
        ret.id = ret.customId || ret._id.toString();
        return ret;
      },
    },
    toObject: {
      virtuals: true,
      transform: (doc, ret) => {
        ret.id = ret.customId || ret._id.toString();
        return ret;
      },
    },
  }
);

// Format helper: YYYY-MM-DD HH:mm AM/PM
const formatDateTime = (date = new Date()) => {
  const d = new Date(date);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  const strTime = `${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
  return `${yyyy}-${mm}-${dd} ${strTime}`;
};

// Auto-generate human-readable inquiry code (e.g. INQ-8491) & initial log
inquirySchema.pre("save", function (next) {
  const nowFormatted = formatDateTime();

  if (!this.submittedAt) {
    this.submittedAt = nowFormatted;
  }

  if (!this.customId) {
    const randomSuffix = Math.floor(1000 + Math.random() * 9000);
    this.customId = `INQ-${randomSuffix}`;
  }

  if (this.isNew && (!this.timeline || this.timeline.length === 0)) {
    this.timeline = [
      {
        status: "New Lead",
        date: nowFormatted,
        note: "Consultation inquiry submitted and logged in pipeline.",
      },
    ];
  }

  next();
});

const Inquiry = mongoose.model("Inquiry", inquirySchema);
export default Inquiry;
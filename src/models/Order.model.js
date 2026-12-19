// backend/models/Order.model.js
import mongoose from "mongoose";

const formatDateTime = (date = new Date()) => {
  const d = new Date(date);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  let hours = d.getHours();
  const minutes = String(d.getMinutes()).padStart(2, "0");
  const ampm = hours >= 12 ? "PM" : "AM";
  hours = hours % 12 || 12;
  return `${yyyy}-${mm}-${dd} ${String(hours).padStart(2, "0")}:${minutes} ${ampm}`;
};

const formatDate = (date = new Date()) => {
  const d = new Date(date);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
};

const timelineEntrySchema = new mongoose.Schema(
  {
    status: { type: String, required: true, trim: true },
    date: { type: String, required: true, trim: true },
    note: { type: String, required: true, trim: true },
  },
  { _id: true, timestamps: true }
);

const orderNoteSchema = new mongoose.Schema(
  {
    text: { type: String, required: true, trim: true },
    author: { type: String, default: "Admin", trim: true },
    date: { type: String, required: true, trim: true },
  },
  { _id: true, timestamps: true }
);

const orderItemSchema = new mongoose.Schema(
  {
    productId: { type: String, default: "", trim: true },
    name: { type: String, required: true, trim: true },
    category: { type: String, default: "General", trim: true },
    price: { type: Number, required: true, min: 0, default: 0 },
    quantity: { type: Number, required: true, min: 1, default: 1 },
    total: { type: Number, default: 0 },
    image: { type: String, default: "" },
  },
  { _id: true }
);

const transformOrder = (doc, ret) => {
  ret.id = ret.customId || ret._id.toString();
  if (Array.isArray(ret.items)) {
    ret.items = ret.items.map((it) => ({
      ...it,
      id: it._id?.toString() || it.id || it.productId,
    }));
  }
  if (Array.isArray(ret.notes)) {
    ret.notes = ret.notes.map((n) => ({
      ...n,
      id: n._id?.toString() || n.id,
    }));
  }
  if (Array.isArray(ret.timeline)) {
    ret.timeline = ret.timeline.map((t, idx) => ({
      ...t,
      id: t._id?.toString() || `${idx}`,
    }));
  }
  return ret;
};

const orderSchema = new mongoose.Schema(
  {
    customId: { type: String, unique: true, uppercase: true, index: true, trim: true },
    type: {
      type: String,
      enum: ["Service Contract", "E-Commerce Purchase"],
      default: "E-Commerce Purchase",
      index: true,
    },
    serviceTitle: { type: String, required: [true, "Service title is required"], trim: true },
    customerName: { type: String, required: [true, "Customer name is required"], trim: true },
    contactPerson: { type: String, default: "", trim: true },
    company: { type: String, default: "", trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    location: { type: String, default: "Dubai, UAE", trim: true },
    items: { type: [orderItemSchema], default: [] },
    subtotal: { type: Number, default: 0, min: 0 },
    vatAmount: { type: Number, default: 0, min: 0 },
    totalAmount: { type: Number, default: 0, min: 0 },
    paidAmount: { type: Number, default: 0, min: 0 },
    paymentStatus: {
      type: String,
      enum: ["Unpaid", "Pending", "Paid", "Partial", "Deposit Paid", "Refunded"],
      default: "Unpaid",
      index: true,
    },
    paymentMethod: { type: String, default: "Cash on Delivery", trim: true },
    status: {
      type: String,
      enum: ["Active Contract", "In Progress", "Pending Approval", "Completed", "Cancelled"],
      default: "Pending Approval",
      index: true,
    },
    milestone: { type: String, default: "", trim: true },
    completionPercentage: { type: Number, default: 0, min: 0, max: 100 },
    orderDate: { type: String, trim: true },
    projectManager: { type: String, default: "Unassigned", trim: true },
    leadEngineer: { type: String, default: "Unassigned", trim: true },
    customerMessage: { type: String, default: "", trim: true },
    source: { type: String, default: "Direct", trim: true },
    sessionId: { type: String, default: "", trim: true },
    timeline: [timelineEntrySchema],
    notes: [orderNoteSchema],
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, transform: transformOrder },
    toObject: { virtuals: true, transform: transformOrder },
  }
);

orderSchema.virtual("id").get(function () {
  return this.customId || this._id?.toString();
});

orderSchema.index({ status: 1, paymentStatus: 1, type: 1 });

orderSchema.pre("save", async function (next) {
  try {
    if (!this.customId) {
      let candidate = "";
      let attempts = 0;
      let unique = false;
      while (!unique && attempts < 12) {
        attempts += 1;
        candidate = `ORD-${Math.floor(1000 + Math.random() * 9000)}`;
        const exists = await this.constructor.findOne({ customId: candidate });
        if (!exists) unique = true;
      }
      this.customId = candidate;
    }

    if (!this.orderDate) this.orderDate = formatDate(new Date());
    if (!this.contactPerson) this.contactPerson = this.customerName;

    if (this.completionPercentage == null) this.completionPercentage = 0;
    this.completionPercentage = Math.min(100, Math.max(0, Number(this.completionPercentage) || 0));
    if (this.paidAmount == null) this.paidAmount = 0;

    if (this.items && this.items.length > 0) {
      this.items.forEach((it) => {
        const p = Number(it.price) || 0;
        const q = Number(it.quantity) || 1;
        it.price = p;
        it.quantity = q;
        it.total = p * q;
      });
      const computedSubtotal = this.items.reduce((s, it) => s + (Number(it.total) || 0), 0);
      if (!this.totalAmount || this.totalAmount === 0) {
        this.subtotal = computedSubtotal;
        this.vatAmount = Math.round(computedSubtotal * 0.05);
        this.totalAmount = this.subtotal + this.vatAmount;
      } else {
        this.subtotal = Math.round(Number(this.totalAmount) / 1.05);
        this.vatAmount = Number(this.totalAmount) - this.subtotal;
      }
    } else {
      if (this.totalAmount && this.totalAmount > 0) {
        this.subtotal = Math.round(Number(this.totalAmount) / 1.05);
        this.vatAmount = Number(this.totalAmount) - this.subtotal;
      } else {
        this.subtotal = 0;
        this.vatAmount = 0;
        this.totalAmount = 0;
      }
    }

    if (this.isNew && (!this.timeline || this.timeline.length === 0)) {
      this.timeline = [
        {
          status: this.status,
          date: formatDateTime(),
          note: `${this.type} created via ${this.source || "System"}. Total AED ${Number(this.totalAmount || 0).toLocaleString()}.`,
        },
      ];
    }
    next();
  } catch (err) {
    next(err);
  }
});

const Order = mongoose.models.Order || mongoose.model("Order", orderSchema);
export default Order;
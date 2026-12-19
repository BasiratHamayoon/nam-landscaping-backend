import mongoose from "mongoose";

const cartItemSchema = new mongoose.Schema(
  {
    productId: { type: String, required: true, trim: true },
    title: { type: String, required: true, trim: true },
    image: { type: String, default: "" },
    price: { type: Number, required: true, min: 0 },
    quantity: { type: Number, required: true, min: 1, max: 99, default: 1 },
    total: { type: Number, default: 0 },
  },
  { _id: true }
);

const transformCart = (doc, ret) => {
  ret.id = ret._id.toString();
  if (Array.isArray(ret.items)) {
    ret.items = ret.items.map((it) => ({
      ...it,
      id: it.productId || it._id?.toString(),
    }));
  }
  return ret;
};

const cartSchema = new mongoose.Schema(
  {
    sessionId: {
      type: String,
      required: true,
      unique: true,
      index: true,
      trim: true,
    },
    items: { type: [cartItemSchema], default: [] },
    subtotal: { type: Number, default: 0 },
    vatAmount: { type: Number, default: 0 },
    totalAmount: { type: Number, default: 0 },
    totalCount: { type: Number, default: 0 },
    status: {
      type: String,
      enum: ["Active", "Converted", "Abandoned"],
      default: "Active",
      index: true,
    },
    lastActiveAt: { type: Date, default: Date.now },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true, transform: transformCart },
    toObject: { virtuals: true, transform: transformCart },
  }
);

cartSchema.virtual("id").get(function () {
  return this._id?.toString();
});

cartSchema.pre("save", function (next) {
  try {
    if (this.items && this.items.length > 0) {
      this.items.forEach((it) => {
        const p = Number(it.price) || 0;
        const q = Math.min(99, Math.max(1, Number(it.quantity) || 1));
        it.price = p;
        it.quantity = q;
        it.total = p * q;
      });
      const sub = this.items.reduce((s, it) => s + (Number(it.total) || 0), 0);
      this.subtotal = sub;
      this.vatAmount = Math.round(sub * 0.05 * 100) / 100;
      this.totalAmount = Math.round((this.subtotal + this.vatAmount) * 100) / 100;
      this.totalCount = this.items.reduce(
        (s, it) => s + (Number(it.quantity) || 0),
        0
      );
    } else {
      this.subtotal = 0;
      this.vatAmount = 0;
      this.totalAmount = 0;
      this.totalCount = 0;
    }
    this.lastActiveAt = new Date();
    next();
  } catch (err) {
    next(err);
  }
});

const Cart = mongoose.models.Cart || mongoose.model("Cart", cartSchema);

export { Cart };
export default Cart;
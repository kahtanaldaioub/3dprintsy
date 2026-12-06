import mongoose from "mongoose";

const orderSchema = new mongoose.Schema(
  {
    owner: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    type: {
      type: String,
      enum: ["custom_print", "custom_design", "store"],
      default: "custom_print",
      index: true
    },
    model: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "ModelFile",
      required: function () { return this.type === "custom_print"; }
    },
    items: [{
      product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
      nameEn: { type: String, required: true },
      nameAr: { type: String, required: true },
      quantity: { type: Number, min: 1, max: 2000, required: true },
      unitPriceSyp: { type: Number, min: 1, required: true },
      lineTotalSyp: { type: Number, min: 1, required: true }
    }],
    material: {
      type: String,
      enum: ["PLA", "PETG", "ABS", "TPU", "Resin"],
      required: function () { return this.type !== "store"; }
    },
    designBrief: { type: String, trim: true, maxlength: 1200 },
    color: { type: String, trim: true, maxlength: 40, default: "Natural" },
    quantity: { type: Number, min: 1, max: 2000, required: true },
    postProcessing: { type: Boolean, default: false },
    notes: { type: String, trim: true, maxlength: 1000, default: "" },
    shipping: {
      recipientName: { type: String, trim: true, maxlength: 100 },
      phone: { type: String, trim: true, maxlength: 40 },
      governorate: { type: String, trim: true, maxlength: 60 },
      city: { type: String, trim: true, maxlength: 100 },
      address: { type: String, trim: true, maxlength: 300 },
      deliveryMethod: { type: String, enum: ["delivery", "pickup"] },
      feeSyp: { type: Number, min: 0 },
      estimatedDays: { type: String, maxlength: 60 }
    },
    paymentMethod: { type: String, trim: true, maxlength: 60 },
    paymentStatus: {
      type: String,
      enum: ["unpaid", "pending_confirmation", "paid"],
      default: "unpaid"
    },
    subtotalSyp: { type: Number, min: 0 },
    totalSyp: { type: Number, min: 0 },
    status: {
      type: String,
      enum: ["pending", "in_review", "printing", "ready", "completed", "cancelled"],
      default: "pending"
    }
  },
  { timestamps: true }
);

export const Order = mongoose.model("Order", orderSchema);

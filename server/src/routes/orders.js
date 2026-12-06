import { Router } from "express";
import mongoose from "mongoose";
import { authenticate } from "../middleware/authenticate.js";
import { ModelFile } from "../models/ModelFile.js";
import { Order } from "../models/Order.js";
import { Product } from "../models/Product.js";
import { getShippingEstimate } from "../services/shipping.js";
import {
  isTransactionUnavailable,
  restoreOrderInventory,
  withInventoryTransaction
} from "../services/inventory.js";
import { isPaymentMethod } from "../services/payments.js";

export const orderRouter = Router();
const materials = new Set(["PLA", "PETG", "ABS", "TPU", "Resin"]);

orderRouter.use(authenticate);

orderRouter.get("/", async (request, response) => {
  const orders = await Order.find({ owner: request.userId })
    .populate("model", "originalName format")
    .populate("items.product", "nameEn nameAr")
    .sort({ createdAt: -1 });
  response.json({ orders });
});

orderRouter.post("/", async (request, response) => {
  const { modelId, material, color, quantity, postProcessing, notes } = request.body;
  const parsedQuantity = Number(quantity);
  if (
    typeof modelId !== "string" ||
    !mongoose.isValidObjectId(modelId) ||
    !materials.has(material) ||
    !Number.isInteger(parsedQuantity) ||
    parsedQuantity < 1 ||
    parsedQuantity > 100 ||
    (color !== undefined && (typeof color !== "string" || color.trim().length > 40)) ||
    (notes !== undefined && (typeof notes !== "string" || notes.length > 1000)) ||
    (postProcessing !== undefined && typeof postProcessing !== "boolean")
  ) {
    response.status(400).json({ message: "Review the order details and try again." });
    return;
  }

  const model = await ModelFile.findOne({ _id: modelId, owner: request.userId });
  if (!model) {
    response.status(404).json({ message: "Upload a model before placing an order." });
    return;
  }

  const order = await Order.create({
    owner: request.userId,
    type: "custom_print",
    model: model.id,
    material,
    color: color?.trim() || "Natural",
    quantity: parsedQuantity,
    postProcessing: postProcessing ?? false,
    notes: notes?.trim() ?? ""
  });
  await order.populate("model", "originalName format");
  response.status(201).json({ order });
});

orderRouter.post("/custom-design", async (request, response) => {
  const { designBrief, material, color, quantity, notes } = request.body;
  const parsedQuantity = Number(quantity);
  if (
    typeof designBrief !== "string" ||
    designBrief.trim().length < 20 ||
    designBrief.trim().length > 1200 ||
    !materials.has(material) ||
    !Number.isInteger(parsedQuantity) ||
    parsedQuantity < 1 ||
    parsedQuantity > 100 ||
    (color !== undefined && (typeof color !== "string" || color.trim().length > 40)) ||
    (notes !== undefined && (typeof notes !== "string" || notes.length > 1000))
  ) {
    response.status(400).json({ message: "Describe your design in at least 20 characters and review the order details." });
    return;
  }
  const order = await Order.create({
    owner: request.userId,
    type: "custom_design",
    designBrief: designBrief.trim(),
    material,
    color: color?.trim() || "Natural",
    quantity: parsedQuantity,
    notes: notes?.trim() ?? ""
  });
  response.status(201).json({ order });
});

orderRouter.post("/checkout", async (request, response) => {
  const { items, shipping, paymentMethod, notes } = request.body;
  const deliveryMethods = new Set(["delivery", "pickup"]);
  if (
    !Array.isArray(items) ||
    items.length < 1 ||
    items.length > 20 ||
    items.some((item) =>
      !item ||
      typeof item.productId !== "string" ||
      !mongoose.isValidObjectId(item.productId) ||
      !Number.isInteger(item.quantity) ||
      item.quantity < 1 ||
      item.quantity > 100
    ) ||
    !shipping ||
    !deliveryMethods.has(shipping.deliveryMethod) ||
    !isPaymentMethod(paymentMethod) ||
    (notes !== undefined && (typeof notes !== "string" || notes.length > 1000)) ||
    typeof shipping.governorate !== "string" ||
    typeof shipping.city !== "string" ||
    typeof shipping.recipientName !== "string" ||
    typeof shipping.phone !== "string" ||
    shipping.recipientName.trim().length < 2 ||
    shipping.recipientName.trim().length > 100 ||
    shipping.phone.trim().length < 6 ||
    shipping.phone.trim().length > 40 ||
    shipping.city.trim().length < 2 ||
    shipping.city.trim().length > 100 ||
    (shipping.deliveryMethod === "delivery" &&
      (typeof shipping.address !== "string" ||
        shipping.address.trim().length < 5 ||
        shipping.address.trim().length > 300))
  ) {
    response.status(400).json({ message: "Review your delivery and payment details and try again." });
    return;
  }

  const estimate = getShippingEstimate(shipping.governorate, shipping.deliveryMethod);
  if (!estimate) {
    response.status(400).json({ message: "Choose a supported Syrian governorate and delivery method." });
    return;
  }

  const quantities = new Map();
  for (const item of items) {
    quantities.set(item.productId, (quantities.get(item.productId) ?? 0) + item.quantity);
  }
  if ([...quantities.values()].some((quantity) => quantity > 100)) {
    response.status(400).json({ message: "A product quantity cannot exceed 100." });
    return;
  }

  try {
    const order = await withInventoryTransaction(async (session) => {
      const orderItems = [];
      for (const [productId, quantity] of quantities) {
        const product = await Product.findOneAndUpdate(
          { _id: productId, active: true, inventory: { $gte: quantity } },
          { $inc: { inventory: -quantity } },
          { new: true, session }
        );
        if (!product) {
          const stockError = new Error("A product is unavailable or has insufficient stock. Refresh your cart.");
          stockError.status = 409;
          throw stockError;
        }
        orderItems.push({
          product: product._id,
          nameEn: product.nameEn,
          nameAr: product.nameAr,
          quantity,
          unitPriceSyp: product.priceSyp,
          lineTotalSyp: product.priceSyp * quantity
        });
      }

      const subtotalSyp = orderItems.reduce((sum, item) => sum + item.lineTotalSyp, 0);
      const totalSyp = subtotalSyp + estimate.feeSyp;
      if (!Number.isSafeInteger(subtotalSyp) || !Number.isSafeInteger(totalSyp)) {
        throw new Error("Order total exceeds the supported range.");
      }
      const [createdOrder] = await Order.create([{
        owner: request.userId,
        type: "store",
        items: orderItems,
        quantity: orderItems.reduce((sum, item) => sum + item.quantity, 0),
        shipping: {
          recipientName: shipping.recipientName.trim(),
          phone: shipping.phone.trim(),
          governorate: shipping.governorate,
          city: shipping.city.trim(),
          address: shipping.deliveryMethod === "delivery" ? shipping.address.trim() : "",
          deliveryMethod: shipping.deliveryMethod,
          feeSyp: estimate.feeSyp,
          estimatedDays: estimate.estimatedDays
        },
        paymentMethod,
        paymentStatus: paymentMethod === "cod" ? "unpaid" : "pending_confirmation",
        notes: notes?.trim() ?? "",
        subtotalSyp,
        totalSyp
      }], { session });
      return createdOrder;
    });
    response.status(201).json({ order });
  } catch (error) {
    if (error.status === 409) {
      response.status(409).json({ message: error.message });
      return;
    }
    if (isTransactionUnavailable(error)) {
      response.status(503).json({
        message: "Checkout requires MongoDB to run as a replica set. Inventory was not changed."
      });
      return;
    }
    throw error;
  }
});

orderRouter.patch("/:id/cancel", async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    response.status(404).json({ message: "Order not found." });
    return;
  }
  try {
    const order = await withInventoryTransaction(async (session) => {
      const cancelledOrder = await Order.findOneAndUpdate(
        { _id: request.params.id, owner: request.userId, status: "pending" },
        { status: "cancelled" },
        { new: true, session }
      );
      if (!cancelledOrder) {
        const cancelError = new Error("Only pending orders can be cancelled.");
        cancelError.status = 409;
        throw cancelError;
      }
      await restoreOrderInventory(cancelledOrder, session);
      return cancelledOrder;
    });
    await order.populate("model", "originalName format");
    response.json({ order });
  } catch (error) {
    if (error.status === 409) {
      response.status(409).json({ message: error.message });
      return;
    }
    if (isTransactionUnavailable(error)) {
      response.status(503).json({
        message: "Order cancellation requires MongoDB to run as a replica set. Inventory was not changed."
      });
      return;
    }
    throw error;
  }
});

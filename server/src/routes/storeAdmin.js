import { Router } from "express";
import mongoose from "mongoose";
import { Product } from "../models/Product.js";
import { Order } from "../models/Order.js";
import { User } from "../models/User.js";
import {
  isTransactionUnavailable,
  restoreOrderInventory,
  withInventoryTransaction
} from "../services/inventory.js";
import { authenticate } from "../middleware/authenticate.js";
import { requireAdmin } from "../middleware/requireAdmin.js";

export const storeAdminRouter = Router();
const categories = new Set(["toys", "accessories", "decor", "home", "replacement", "gifts", "custom", "collectibles"]);
const imageStyles = new Set([
  "vase", "lamp", "organizer", "hook", "gift", "custom",
  "dragon", "octopus", "phoneStand", "headphoneStand", "moonLamp",
  "keychain", "planter", "cableOrganizer", "chessSet", "bookHolder",
  "architecture", "nameplate", "miniCar"
]);
const orderStatuses = new Set(["pending", "in_review", "printing", "ready", "completed", "cancelled"]);

function validateProduct(body) {
  return (
    typeof body.slug === "string" &&
    /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(body.slug) &&
    typeof body.nameEn === "string" && body.nameEn.trim().length > 0 && body.nameEn.length <= 100 &&
    typeof body.nameAr === "string" && body.nameAr.trim().length > 0 && body.nameAr.length <= 100 &&
    typeof body.descriptionEn === "string" && body.descriptionEn.trim().length > 0 && body.descriptionEn.length <= 600 &&
    typeof body.descriptionAr === "string" && body.descriptionAr.trim().length > 0 && body.descriptionAr.length <= 600 &&
    categories.has(body.category) &&
    Number.isSafeInteger(body.priceSyp) && body.priceSyp > 0 &&
    Number.isSafeInteger(body.inventory) && body.inventory >= 0 &&
    imageStyles.has(body.imageStyle) &&
    typeof body.featured === "boolean" &&
    typeof body.active === "boolean"
  );
}

storeAdminRouter.use(authenticate, requireAdmin);

storeAdminRouter.get("/products", async (_request, response) => {
  const products = await Product.find().sort({ createdAt: -1 });
  response.json({ products });
});

storeAdminRouter.post("/products", async (request, response) => {
  if (!validateProduct(request.body)) {
    response.status(400).json({ message: "Review the product details and try again." });
    return;
  }
  try {
    const product = await Product.create(request.body);
    response.status(201).json({ product });
  } catch (error) {
    if (error.code === 11000) {
      response.status(409).json({ message: "A product with that slug already exists." });
      return;
    }
    throw error;
  }
});

storeAdminRouter.patch("/products/:id", async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id)) {
    response.status(404).json({ message: "Product not found." });
    return;
  }
  if (!validateProduct(request.body)) {
    response.status(400).json({ message: "Review the product details and try again." });
    return;
  }
  try {
    const product = await Product.findByIdAndUpdate(request.params.id, request.body, {
      new: true,
      runValidators: true
    });
    if (!product) {
      response.status(404).json({ message: "Product not found." });
      return;
    }
    response.json({ product });
  } catch (error) {
    if (error.code === 11000) {
      response.status(409).json({ message: "A product with that slug already exists." });
      return;
    }
    throw error;
  }
});

storeAdminRouter.get("/orders", async (_request, response) => {
  const orders = await Order.find()
    .populate("owner", "name email")
    .populate("model", "originalName format")
    .populate("items.product", "nameEn nameAr")
    .sort({ createdAt: -1 })
    .limit(250);
  response.json({ orders });
});

storeAdminRouter.patch("/orders/:id/status", async (request, response) => {
  if (!mongoose.isValidObjectId(request.params.id) || !orderStatuses.has(request.body.status)) {
    response.status(400).json({ message: "Choose a valid order and status." });
    return;
  }
  const currentOrder = await Order.findById(request.params.id);
  if (!currentOrder) {
    response.status(404).json({ message: "Order not found." });
    return;
  }
  if (currentOrder.status === "cancelled" && request.body.status !== "cancelled") {
    response.status(409).json({ message: "Cancelled orders cannot be reopened." });
    return;
  }
  if (request.body.status === "cancelled") {
    try {
      const order = await withInventoryTransaction(async (session) => {
        const cancelledOrder = await Order.findOneAndUpdate(
          { _id: request.params.id, status: { $ne: "cancelled" } },
          { status: "cancelled" },
          { new: true, runValidators: true, session }
        );
        if (!cancelledOrder) {
          const cancelError = new Error("The order has already been cancelled.");
          cancelError.status = 409;
          throw cancelError;
        }
        await restoreOrderInventory(cancelledOrder, session);
        return cancelledOrder;
      });
      await order.populate("owner", "name email");
      await order.populate("model", "originalName format");
      await order.populate("items.product", "nameEn nameAr");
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
    return;
  }

  const order = await Order.findOneAndUpdate(
    { _id: request.params.id, status: { $ne: "cancelled" } },
    { status: request.body.status },
    { new: true, runValidators: true }
  )
    .populate("owner", "name email")
    .populate("model", "originalName format")
    .populate("items.product", "nameEn nameAr");
  if (!order) {
    response.status(409).json({ message: "Cancelled orders cannot be reopened." });
    return;
  }
  response.json({ order });
});

storeAdminRouter.patch("/orders/:id/payment", async (request, response) => {
  const paymentStatuses = new Set(["unpaid", "pending_confirmation", "paid"]);
  if (!mongoose.isValidObjectId(request.params.id) || !paymentStatuses.has(request.body.paymentStatus)) {
    response.status(400).json({ message: "Choose a valid order and payment status." });
    return;
  }
  const order = await Order.findByIdAndUpdate(
    request.params.id,
    { paymentStatus: request.body.paymentStatus },
    { new: true, runValidators: true }
  ).populate("owner", "name email");
  if (!order) {
    response.status(404).json({ message: "Order not found." });
    return;
  }
  response.json({ order });
});

storeAdminRouter.get("/customers", async (_request, response) => {
  const customers = await User.find().select("name email createdAt").sort({ createdAt: -1 }).limit(500);
  response.json({ customers });
});

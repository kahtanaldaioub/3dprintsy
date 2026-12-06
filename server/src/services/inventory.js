import { Product } from "../models/Product.js";

export async function restoreOrderInventory(order) {
  if (order.type !== "store") {
    return;
  }
  await Promise.all(
    order.items.map((item) =>
      Product.updateOne(
        { _id: item.product?._id ?? item.product },
        { $inc: { inventory: item.quantity } }
      )
    )
  );
}

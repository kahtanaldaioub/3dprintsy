import mongoose from "mongoose";
import { Product } from "../models/Product.js";

export async function withInventoryTransaction(operation) {
  const session = await mongoose.startSession();
  try {
    let result;
    await session.withTransaction(
      async () => {
        result = await operation(session);
      },
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
        readPreference: "primary"
      }
    );
    return result;
  } finally {
    await session.endSession();
  }
}

export function isTransactionUnavailable(error) {
  return (
    error?.code === 20 &&
    /transaction numbers are only allowed|transactions are not supported|does not support transactions/i.test(
      error.message ?? ""
    )
  );
}

export async function restoreOrderInventory(order, session) {
  if (order.type !== "store") {
    return;
  }
  for (const item of order.items) {
    await Product.updateOne(
      { _id: item.product?._id ?? item.product },
      { $inc: { inventory: item.quantity } },
      { session }
    );
  }
}

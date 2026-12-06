import assert from "node:assert/strict";
import test from "node:test";
import mongoose from "mongoose";
import {
  isTransactionUnavailable,
  withInventoryTransaction
} from "../src/services/inventory.js";

test("runs inventory operations in a transaction and releases the session", async () => {
  const originalDescriptor = Object.getOwnPropertyDescriptor(mongoose, "startSession");
  let transactionOptions;
  let sessionEnded = false;
  const session = {
    withTransaction: async (operation, options) => {
      transactionOptions = options;
      return operation();
    },
    endSession: async () => {
      sessionEnded = true;
    }
  };
  Object.defineProperty(mongoose, "startSession", {
    configurable: true,
    value: async () => session
  });

  try {
    const result = await withInventoryTransaction(async (activeSession) => {
      assert.equal(activeSession, session);
      return "committed";
    });

    assert.equal(result, "committed");
    assert.deepEqual(transactionOptions, {
      readConcern: { level: "snapshot" },
      writeConcern: { w: "majority" },
      readPreference: "primary"
    });
    assert.equal(sessionEnded, true);
  } finally {
    if (originalDescriptor) {
      Object.defineProperty(mongoose, "startSession", originalDescriptor);
    } else {
      delete mongoose.startSession;
    }
  }
});

test("identifies unsupported MongoDB transactions without masking other errors", () => {
  assert.equal(
    isTransactionUnavailable({
      code: 20,
      message: "Transaction numbers are only allowed on a replica set member"
    }),
    true
  );
  assert.equal(isTransactionUnavailable({ code: 20, message: "Other error" }), false);
  assert.equal(isTransactionUnavailable({ code: 11000, message: "Duplicate key" }), false);
});

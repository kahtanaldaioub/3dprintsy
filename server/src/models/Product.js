import mongoose from "mongoose";

const productSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, trim: true, lowercase: true },
    nameEn: { type: String, required: true, trim: true, maxlength: 100 },
    nameAr: { type: String, required: true, trim: true, maxlength: 100 },
    descriptionEn: { type: String, required: true, trim: true, maxlength: 600 },
    descriptionAr: { type: String, required: true, trim: true, maxlength: 600 },
    category: {
      type: String,
      enum: ["toys", "accessories", "decor", "home", "replacement", "gifts", "custom", "collectibles"],
      required: true,
      index: true
    },
    priceSyp: { type: Number, required: true, min: 1 },
    inventory: { type: Number, required: true, min: 0, default: 0 },
    imageStyle: {
      type: String,
      enum: [
        "vase", "lamp", "organizer", "hook", "gift", "custom",
        "dragon", "octopus", "phoneStand", "headphoneStand", "moonLamp",
        "keychain", "planter", "cableOrganizer", "chessSet", "bookHolder",
        "architecture", "nameplate", "miniCar"
      ],
      default: "custom"
    },
    active: { type: Boolean, default: true, index: true },
    featured: { type: Boolean, default: false }
  },
  { timestamps: true }
);

export const Product = mongoose.model("Product", productSchema);

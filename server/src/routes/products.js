import { Router } from "express";
import { Product } from "../models/Product.js";

export const productRouter = Router();

productRouter.get("/", async (request, response) => {
  const filter = { active: true };
  const category = typeof request.query.category === "string" ? request.query.category : "";
  const search = typeof request.query.search === "string" ? request.query.search.trim() : "";
  if (category && ["decor", "home", "replacement", "gifts", "custom"].includes(category)) {
    filter.category = category;
  }
  if (search) {
    const escaped = search.slice(0, 80).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { nameEn: { $regex: escaped, $options: "i" } },
      { nameAr: { $regex: escaped, $options: "i" } },
      { descriptionEn: { $regex: escaped, $options: "i" } },
      { descriptionAr: { $regex: escaped, $options: "i" } }
    ];
  }
  const products = await Product.find(filter).sort({ featured: -1, createdAt: -1 }).limit(100);
  response.json({ products });
});

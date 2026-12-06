import { Router } from "express";
import { getShippingEstimate, syrianGovernorates } from "../services/shipping.js";
import { paymentMethods } from "../services/payments.js";

export const storeRouter = Router();

storeRouter.get("/options", (_request, response) => {
  response.json({
    paymentMethods,
    governorates: syrianGovernorates,
    shipping: {
      local: getShippingEstimate("Latakia", "delivery"),
      interGovernorate: getShippingEstimate("Damascus", "delivery"),
      pickup: getShippingEstimate("Latakia", "pickup")
    }
  });
});

import jwt from "jsonwebtoken";
import { readAuthCookie } from "../services/authCookie.js";

export function authenticate(request, response, next) {
  const token = readAuthCookie(request);
  if (!token) {
    response.status(401).json({ message: "Sign in to continue." });
    return;
  }

  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET);
    request.userId = payload.sub;
    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError || error instanceof jwt.TokenExpiredError) {
      response.status(401).json({ message: "Your session has expired. Sign in again." });
      return;
    }
    next(error);
  }
}

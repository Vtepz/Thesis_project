import jwt from "jsonwebtoken";
import { query } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";

export const protect = async (req, _res, next) => {
  try {
    const token = req.headers.authorization?.startsWith("Bearer ")
      ? req.headers.authorization.split(" ")[1]
      : null;
    if (!token) throw new HttpError(401, "Authentication required");

    const payload = jwt.verify(token, process.env.JWT_SECRET);
    const { rows } = await query(
      "SELECT id, full_name, email, role, status FROM users WHERE id = $1",
      [payload.id],
    );
    if (!rows[0] || rows[0].status !== "active") {
      throw new HttpError(401, "Account is unavailable");
    }
    req.user = rows[0];
    next();
  } catch (error) {
    next(error.name === "JsonWebTokenError" ? new HttpError(401, "Invalid token") : error);
  }
};

export const allow = (...roles) => (req, _res, next) => {
  if (!roles.includes(req.user.role)) return next(new HttpError(403, "Access denied"));
  next();
};

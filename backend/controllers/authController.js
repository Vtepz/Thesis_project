import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { query } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";

const tokenFor = (user) =>
  jwt.sign({ id: user.id, role: user.role }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "7d",
  });

export const login = async (req, res) => {
  const { email, password } = req.body;
  const { rows } = await query("SELECT * FROM users WHERE LOWER(email) = LOWER($1)", [email]);
  const user = rows[0];
  if (!user || !(await bcrypt.compare(password, user.password_hash))) {
    throw new HttpError(401, "Invalid email or password");
  }
  if (user.status !== "active") throw new HttpError(403, "Account is inactive");
  res.json({
    token: tokenFor(user),
    user: { id: user.id, full_name: user.full_name, email: user.email, role: user.role },
  });
};

export const register = async (req, res) => {
  const { full_name, email, password } = req.body;
  const hash = await bcrypt.hash(password, 12);
  const { rows } = await query(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES ($1, LOWER($2), $3, 'doctor')
     RETURNING id, full_name, email, role, status`,
    [full_name, email, hash],
  );
  res.status(201).json({ token: tokenFor(rows[0]), user: rows[0] });
};

export const me = async (req, res) => {
  const { rows } = await query(
    `SELECT u.id, u.full_name, u.email, u.role, u.status, d.id doctor_id,
      d.doctor_code, d.specialization, d.phone, d.gender, d.address, d.date_of_birth,
      dep.id department_id, dep.department_name
     FROM users u
     LEFT JOIN doctors d ON d.user_id = u.id
     LEFT JOIN departments dep ON dep.id = d.department_id
     WHERE u.id = $1`,
    [req.user.id],
  );
  res.json(rows[0]);
};

export const updateProfile = async (req, res) => {
  const { full_name, phone, address, specialization } = req.body;
  await query("UPDATE users SET full_name = COALESCE($1, full_name), updated_at = NOW() WHERE id = $2", [
    full_name,
    req.user.id,
  ]);
  if (req.user.role === "doctor") {
    await query(
      `UPDATE doctors SET phone = COALESCE($1, phone), address = COALESCE($2, address),
       specialization = COALESCE($3, specialization), updated_at = NOW() WHERE user_id = $4`,
      [phone, address, specialization, req.user.id],
    );
  }
  res.json({ message: "Profile updated" });
};

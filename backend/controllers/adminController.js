import bcrypt from "bcryptjs";
import { pool, query } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";

export const listUsers = async (req, res) => {
  const { search = "", role = "" } = req.query;
  const { rows } = await query(
    `SELECT id, full_name, email, role, status, created_at FROM users
     WHERE ($1 = '' OR full_name ILIKE '%' || $1 || '%' OR email ILIKE '%' || $1 || '%')
     AND ($2 = '' OR role::text = $2) ORDER BY created_at DESC`,
    [search, role],
  );
  res.json(rows);
};

export const getUser = async (req, res) => {
  const { rows } = await query(
    "SELECT id, full_name, email, role, status, created_at FROM users WHERE id = $1",
    [req.params.id],
  );
  if (!rows[0]) throw new HttpError(404, "User not found");
  res.json(rows[0]);
};

export const createUser = async (req, res) => {
  const { full_name, email, password, role = "admin", status = "active" } = req.body;
  if (role === "doctor") {
    throw new HttpError(400, "Create doctor accounts from Doctor management so the login and doctor profile are linked");
  }
  const hash = await bcrypt.hash(password || "doctor123", 12);
  const { rows } = await query(
    `INSERT INTO users (full_name, email, password_hash, role, status)
     VALUES ($1, LOWER($2), $3, $4::user_role, $5::user_status)
     RETURNING id, full_name, email, role, status`,
    [full_name, email, hash, role, status],
  );
  res.status(201).json(rows[0]);
};

export const updateUser = async (req, res) => {
  const { full_name, email, role, status, password } = req.body;
  const hash = password ? await bcrypt.hash(password, 12) : null;
  const { rows } = await query(
    `UPDATE users SET full_name = COALESCE($1, full_name), email = COALESCE(LOWER($2), email),
     role = COALESCE(NULLIF($3, '')::user_role, role),
     status = COALESCE(NULLIF($4, '')::user_status, status),
     password_hash = COALESCE($5, password_hash), updated_at = NOW()
     WHERE id = $6 RETURNING id, full_name, email, role, status`,
    [full_name, email, role, status, hash, req.params.id],
  );
  if (!rows[0]) throw new HttpError(404, "User not found");
  res.json(rows[0]);
};

export const deleteUser = async (req, res) => {
  if (Number(req.params.id) === req.user.id) throw new HttpError(400, "You cannot delete yourself");
  await query("DELETE FROM users WHERE id = $1", [req.params.id]);
  res.json({ message: "User deleted" });
};

export const listDoctors = async (req, res) => {
  const { search = "", department_id = "" } = req.query;
  const { rows } = await query(
    `SELECT d.*, u.full_name, u.email, u.status, dep.department_name
     FROM doctors d JOIN users u ON u.id = d.user_id
     LEFT JOIN departments dep ON dep.id = d.department_id
     WHERE ($1 = '' OR u.full_name ILIKE '%' || $1 || '%' OR d.doctor_code ILIKE '%' || $1 || '%')
     AND ($2 = '' OR d.department_id = $2::int) ORDER BY u.full_name`,
    [search, department_id],
  );
  res.json(rows);
};

export const getDoctor = async (req, res) => {
  const [doctor, schedules, attendance] = await Promise.all([
    query(
    `SELECT d.*, u.full_name, u.email, u.status, dep.department_name FROM doctors d
     JOIN users u ON u.id = d.user_id LEFT JOIN departments dep ON dep.id = d.department_id
     WHERE d.id = $1`,
    [req.params.id],
    ),
    query(
      `SELECT ss.id,ss.schedule_date,ss.status::text,st.shift_name,st.start_time,st.end_time
       FROM shift_schedules ss JOIN shift_types st ON st.id=ss.shift_type_id
       WHERE ss.doctor_id=$1 ORDER BY ss.schedule_date DESC,st.start_time DESC LIMIT 8`,
      [req.params.id],
    ),
    query(
      `SELECT a.id,a.attendance_date,a.check_in_time,a.check_out_time,a.status::text,
       a.punctuality_status,a.work_status,a.minutes_late,a.remarks,st.shift_name
       FROM attendance a JOIN shift_schedules ss ON ss.id=a.shift_schedule_id
       JOIN shift_types st ON st.id=ss.shift_type_id
       WHERE a.doctor_id=$1 ORDER BY a.attendance_date DESC,a.check_in_time DESC LIMIT 8`,
      [req.params.id],
    ),
  ]);
  if (!doctor.rows[0]) throw new HttpError(404, "Doctor not found");
  res.json({ ...doctor.rows[0], schedules: schedules.rows, attendance: attendance.rows });
};

export const createDoctor = async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const { full_name, email, password, department_id, doctor_code, specialization, phone, gender, address, date_of_birth } = req.body;
    const normalizedEmail = email.trim().toLowerCase();
    const normalizedCode = doctor_code.trim().toUpperCase();
    const codeMatch = await client.query("SELECT id FROM doctors WHERE UPPER(doctor_code) = $1", [normalizedCode]);
    if (codeMatch.rows[0]) throw new HttpError(409, `Doctor code ${normalizedCode} is already in use`);

    const existing = await client.query(
      `SELECT u.id, u.role::text, d.id doctor_id FROM users u
       LEFT JOIN doctors d ON d.user_id = u.id WHERE LOWER(u.email) = $1 FOR UPDATE OF u`,
      [normalizedEmail],
    );
    let userId;
    if (existing.rows[0]) {
      if (existing.rows[0].role !== "doctor") throw new HttpError(409, "That email belongs to an admin account");
      if (existing.rows[0].doctor_id) throw new HttpError(409, "A doctor profile already exists for that email");
      const hash = password ? await bcrypt.hash(password, 12) : null;
      await client.query(
        `UPDATE users SET full_name=$1, password_hash=COALESCE($2,password_hash), updated_at=NOW() WHERE id=$3`,
        [full_name, hash, existing.rows[0].id],
      );
      userId = existing.rows[0].id;
    } else {
      const hash = await bcrypt.hash(password || "doctor123", 12);
      const user = await client.query(
        `INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, 'doctor') RETURNING id`,
        [full_name, normalizedEmail, hash],
      );
      userId = user.rows[0].id;
    }
    const doctor = await client.query(
      `INSERT INTO doctors (user_id, department_id, doctor_code, specialization, phone, gender, address, date_of_birth)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *`,
      [userId, department_id, normalizedCode, specialization, phone, gender, address, date_of_birth || null],
    );
    await client.query("COMMIT");
    res.status(201).json(doctor.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
};

export const updateDoctor = async (req, res) => {
  const { full_name, email, department_id, doctor_code, specialization, phone, gender, address, date_of_birth } = req.body;
  const { rows } = await query(
    `UPDATE doctors SET department_id=COALESCE($1,department_id), doctor_code=COALESCE($2,doctor_code),
     specialization=COALESCE($3,specialization), phone=COALESCE($4,phone), gender=COALESCE($5,gender),
     address=COALESCE($6,address), date_of_birth=COALESCE($7,date_of_birth), updated_at=NOW()
     WHERE id=$8 RETURNING *`,
    [department_id, doctor_code, specialization, phone, gender, address, date_of_birth || null, req.params.id],
  );
  if (!rows[0]) throw new HttpError(404, "Doctor not found");
  await query("UPDATE users SET full_name=COALESCE($1,full_name), email=COALESCE(LOWER($2),email), updated_at=NOW() WHERE id=$3", [full_name, email, rows[0].user_id]);
  res.json(rows[0]);
};

export const deleteDoctor = async (req, res) => {
  const { rows } = await query("DELETE FROM doctors WHERE id=$1 RETURNING user_id", [req.params.id]);
  if (rows[0]) await query("DELETE FROM users WHERE id=$1", [rows[0].user_id]);
  res.json({ message: "Doctor deleted" });
};

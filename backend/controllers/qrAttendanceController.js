import crypto from "crypto";
import fs from "fs";
import { query } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { audit } from "../utils/audit.js";

const cleanBaseUrl = (url) => url?.trim().replace(/\/+$/, "");
const runtimePublicUrlFile = new URL("../../.public-url", import.meta.url);

const runtimePublicUrl = () => {
  try {
    const value = cleanBaseUrl(fs.readFileSync(runtimePublicUrlFile, "utf8"));
    return value?.startsWith("https://") ? value : "";
  } catch {
    return "";
  }
};

const publicAppUrl = (req) => {
  const configured = cleanBaseUrl(process.env.PUBLIC_APP_URL);
  if (configured) return configured;

  const runtime = runtimePublicUrl();
  if (runtime) return runtime;

  const origin = cleanBaseUrl(req.get("origin"));
  if (origin) return origin;

  const forwardedHost = req.get("x-forwarded-host");
  if (forwardedHost) {
    const protocol = req.get("x-forwarded-proto") || "https";
    return `${protocol}://${forwardedHost}`;
  }

  return cleanBaseUrl(process.env.CLIENT_URL) || "http://localhost:5173";
};

const tokenDetails = async (token) => {
  const { rows } = await query(
    `SELECT qt.*,qt.schedule_date::text schedule_date_text,st.shift_name,st.start_time,st.end_time,u.full_name created_by_name
     FROM qr_attendance_tokens qt JOIN shift_types st ON st.id=qt.shift_type_id
     LEFT JOIN users u ON u.id=qt.created_by WHERE qt.token=$1`,
    [token],
  );
  return rows[0];
};

const writeLog = (tokenId, doctorId, actionType, status, message) =>
  query(
    `INSERT INTO qr_attendance_logs(token_id,doctor_id,action_type,status,message)
     VALUES($1,$2,$3,$4,$5)`,
    [tokenId || null, doctorId || null, actionType || null, status, message],
  );

const failScan = async (tokenRow, doctorId, message, status = 400) => {
  await writeLog(tokenRow?.id, doctorId, tokenRow?.action_type, "failed", message);
  throw new HttpError(status, message);
};

export const generate = async (req, res) => {
  const { action_type, shift_type_id, schedule_date, expiry_minutes = 5 } = req.body;
  if (!["check_in", "check_out"].includes(action_type)) throw new HttpError(400, "Action type must be check_in or check_out");
  if (!shift_type_id || !schedule_date) throw new HttpError(400, "Shift type and schedule date are required");
  const expiry = Math.min(120, Math.max(1, Number(expiry_minutes) || 5));
  const shift = await query("SELECT id,shift_name FROM shift_types WHERE id=$1", [shift_type_id]);
  if (!shift.rows[0]) throw new HttpError(404, "Shift type not found");

  await query(
    `UPDATE qr_attendance_tokens SET is_active=false
     WHERE action_type=$1 AND shift_type_id=$2 AND schedule_date=$3 AND is_active=true`,
    [action_type, shift_type_id, schedule_date],
  );
  const token = crypto.randomBytes(32).toString("hex");
  const { rows } = await query(
    `INSERT INTO qr_attendance_tokens(token,action_type,shift_type_id,schedule_date,expires_at,created_by)
     VALUES($1,$2,$3,$4,NOW()+make_interval(mins=>$5),$6) RETURNING *`,
    [token, action_type, shift_type_id, schedule_date, expiry, req.user.id],
  );
  const qrUrl = `${publicAppUrl(req)}/qr-attendance?token=${token}`;
  await audit(req.user.id, "qr.generated", "qr_attendance_token", rows[0].id, { action_type, shift_type_id, schedule_date, expiry_minutes: expiry });
  res.status(201).json({ ...rows[0], shift_name: shift.rows[0].shift_name, qr_url: qrUrl });
};

export const active = async (req, res) => {
  const { rows } = await query(
    `SELECT qt.*,st.shift_name,st.start_time,st.end_time,
      $1 || '/qr-attendance?token=' || qt.token qr_url
     FROM qr_attendance_tokens qt JOIN shift_types st ON st.id=qt.shift_type_id
     WHERE qt.schedule_date=CURRENT_DATE AND qt.is_active=true AND qt.expires_at>NOW()
     ORDER BY qt.created_at DESC`,
    [publicAppUrl(req)],
  );
  res.json(rows);
};

export const logs = async (req, res) => {
  const { date = "" } = req.query;
  const { rows } = await query(
    `SELECT ql.*,u.full_name doctor_name,d.doctor_code,st.shift_name,qt.schedule_date
     FROM qr_attendance_logs ql LEFT JOIN qr_attendance_tokens qt ON qt.id=ql.token_id
     LEFT JOIN shift_types st ON st.id=qt.shift_type_id LEFT JOIN doctors d ON d.id=ql.doctor_id
     LEFT JOIN users u ON u.id=d.user_id WHERE ($1='' OR ql.scan_time::date=$1::date)
     ORDER BY ql.scan_time DESC LIMIT 300`,
    [date],
  );
  res.json(rows);
};

export const verify = async (req, res) => {
  const token = await tokenDetails(req.params.token);
  if (!token) throw new HttpError(404, "QR code is invalid");
  if (!token.is_active) throw new HttpError(400, "QR code is no longer active");
  if (new Date(token.expires_at) <= new Date()) throw new HttpError(400, "QR code expired");
  res.json({
    action_type: token.action_type,
    shift_name: token.shift_name,
    schedule_date: token.schedule_date,
    expires_at: token.expires_at,
  });
};

export const scan = async (req, res) => {
  const doctorResult = await query(
    "SELECT d.id,u.full_name FROM doctors d JOIN users u ON u.id=d.user_id WHERE d.user_id=$1",
    [req.user.id],
  );
  const doctor = doctorResult.rows[0];
  if (!doctor) throw new HttpError(400, "Doctor profile is not configured");

  const token = await tokenDetails(req.body.token);
  if (!token) return failScan(null, doctor.id, "QR code is invalid");
  if (!token.is_active) return failScan(token, doctor.id, "QR code is no longer active");
  if (new Date(token.expires_at) <= new Date()) return failScan(token, doctor.id, "QR code expired");
  const today = await query("SELECT CURRENT_DATE::text today");
  if (token.schedule_date_text !== today.rows[0].today) return failScan(token, doctor.id, "This QR code is not for today's attendance");

  const scheduleResult = await query(
    `SELECT ss.id,ss.schedule_date,ss.status::text,st.shift_name,
      ss.schedule_date+st.start_time start_at,
      ss.schedule_date+st.end_time+CASE WHEN st.end_time<=st.start_time THEN INTERVAL '1 day' ELSE INTERVAL '0' END end_at,
      s.grace_period_minutes
     FROM shift_schedules ss JOIN shift_types st ON st.id=ss.shift_type_id CROSS JOIN system_settings s
     WHERE ss.doctor_id=$1 AND ss.shift_type_id=$2 AND ss.schedule_date=$3 AND ss.status<>'cancelled' LIMIT 1`,
    [doctor.id, token.shift_type_id, token.schedule_date],
  );
  const schedule = scheduleResult.rows[0];
  if (!schedule) return failScan(token, doctor.id, "This QR code is not valid for your assigned shift");

  let attendance;
  if (token.action_type === "check_in") {
    const existing = await query("SELECT id FROM attendance WHERE shift_schedule_id=$1", [schedule.id]);
    if (existing.rows[0]) return failScan(token, doctor.id, "Already checked in for this shift");
    const created = await query(
      `INSERT INTO attendance(doctor_id,shift_schedule_id,check_in_time,attendance_date,status,punctuality_status,work_status,minutes_late)
       VALUES($1,$2,NOW(),$3,
        CASE WHEN NOW()>$4::timestamp+make_interval(mins=>$5) THEN 'late'::attendance_status ELSE 'present'::attendance_status END,
        CASE WHEN NOW()>$4::timestamp+make_interval(mins=>$5) THEN 'late' ELSE 'on_time' END,
        'checked_in',GREATEST(0,FLOOR(EXTRACT(EPOCH FROM(NOW()-$4::timestamp))/60)::int)) RETURNING *`,
      [doctor.id, schedule.id, token.schedule_date, schedule.start_at, schedule.grace_period_minutes],
    );
    attendance = created.rows[0];
  } else {
    const updated = await query(
      `UPDATE attendance SET check_out_time=NOW(),work_status='completed',updated_at=NOW()
       WHERE shift_schedule_id=$1 AND check_in_time IS NOT NULL AND check_out_time IS NULL RETURNING *`,
      [schedule.id],
    );
    if (!updated.rows[0]) {
      const previous = await query("SELECT check_out_time FROM attendance WHERE shift_schedule_id=$1", [schedule.id]);
      return failScan(token, doctor.id, previous.rows[0]?.check_out_time ? "Already checked out for this shift" : "Please check in before checking out");
    }
    attendance = updated.rows[0];
    await query("UPDATE shift_schedules SET status='completed',updated_at=NOW() WHERE id=$1", [schedule.id]);
  }

  const actionLabel = token.action_type === "check_in" ? "Check-in" : "Check-out";
  const message = `${actionLabel} successful`;
  await writeLog(token.id, doctor.id, token.action_type, "success", message);
  await audit(req.user.id, `qr.${token.action_type}`, "attendance", attendance.id, { token_id: token.id, shift_schedule_id: schedule.id });
  res.json({
    message,
    action_type: token.action_type,
    doctor_name: doctor.full_name,
    shift_name: schedule.shift_name,
    event_time: token.action_type === "check_in" ? attendance.check_in_time : attendance.check_out_time,
    attendance_status: attendance.status,
    punctuality_status: attendance.punctuality_status,
    work_status: attendance.work_status,
  });
};

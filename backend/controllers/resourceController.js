import { query } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { notify } from "../utils/notify.js";
import { audit } from "../utils/audit.js";

const resources = {
  departments: {
    fields: ["department_name", "description"],
    list: `SELECT d.*, COUNT(doc.id)::int doctor_count FROM departments d
      LEFT JOIN doctors doc ON doc.department_id=d.id GROUP BY d.id ORDER BY d.department_name`,
  },
  shift_types: {
    fields: ["shift_name", "start_time", "end_time", "description"],
    list: "SELECT * FROM shift_types ORDER BY start_time",
  },
};

export const listResource = (name) => async (_req, res) => {
  const { rows } = await query(resources[name].list);
  res.json(rows);
};

export const createResource = (name) => async (req, res) => {
  const fields = resources[name].fields;
  const values = fields.map((field) => req.body[field] ?? null);
  const placeholders = fields.map((_, index) => `$${index + 1}`).join(",");
  const { rows } = await query(
    `INSERT INTO ${name} (${fields.join(",")}) VALUES (${placeholders}) RETURNING *`,
    values,
  );
  res.status(201).json(rows[0]);
};

export const updateResource = (name) => async (req, res) => {
  const fields = resources[name].fields;
  const values = fields.map((field) => req.body[field] ?? null);
  const updates = fields.map((field, index) => `${field}=COALESCE($${index + 1},${field})`).join(",");
  const { rows } = await query(
    `UPDATE ${name} SET ${updates}, updated_at=NOW() WHERE id=$${fields.length + 1} RETURNING *`,
    [...values, req.params.id],
  );
  if (!rows[0]) throw new HttpError(404, "Record not found");
  res.json(rows[0]);
};

export const deleteResource = (name) => async (req, res) => {
  try {
    await query(`DELETE FROM ${name} WHERE id=$1`, [req.params.id]);
    res.json({ message: "Record deleted" });
  } catch (error) {
    if (error.code === "23503") throw new HttpError(409, "This record is currently in use");
    throw error;
  }
};

export const listSchedules = async (req, res) => {
  const { date = "", doctor_id = "", department_id = "" } = req.query;
  let userClause = "";
  const params = [date, doctor_id, department_id];
  if (req.user.role === "doctor") {
    params.push(req.user.id);
    userClause = "AND d.user_id=$4";
  }
  const { rows } = await query(
    `SELECT ss.*, ss.schedule_date::text schedule_date, st.shift_name, st.start_time, st.end_time, u.full_name doctor_name,
      d.doctor_code, dep.department_name,
      CASE WHEN a.id IS NULL AND ss.schedule_date < CURRENT_DATE AND ss.status='scheduled' THEN 'absent'
           ELSE ss.status::text END display_status
     FROM shift_schedules ss JOIN shift_types st ON st.id=ss.shift_type_id
     JOIN doctors d ON d.id=ss.doctor_id JOIN users u ON u.id=d.user_id
     LEFT JOIN departments dep ON dep.id=d.department_id LEFT JOIN attendance a ON a.shift_schedule_id=ss.id
     WHERE ($1='' OR ss.schedule_date=$1::date) AND ($2='' OR d.id=$2::int)
     AND ($3='' OR d.department_id=$3::int) ${userClause}
     ORDER BY ss.schedule_date DESC, st.start_time`,
    params,
  );
  res.json(rows);
};

export const createSchedule = async (req, res) => {
  const { doctor_id, shift_type_id, schedule_date } = req.body;
  const status = req.body.status || "scheduled";
  await validateSchedule(doctor_id, shift_type_id, schedule_date);
  const { rows } = await query(
    `INSERT INTO shift_schedules (doctor_id,shift_type_id,schedule_date,status)
     VALUES ($1,$2,$3,$4) RETURNING *`,
    [doctor_id, shift_type_id, schedule_date, status],
  );
  const doctor = await query("SELECT user_id FROM doctors WHERE id=$1", [doctor_id]);
  if (doctor.rows[0]) await notify(doctor.rows[0].user_id, "New shift assigned", `A shift was assigned for ${schedule_date}.`, "schedule", `schedule-created-${rows[0].id}`);
  await audit(req.user.id, "schedule.created", "shift_schedule", rows[0].id, { doctor_id, shift_type_id, schedule_date });
  res.status(201).json(rows[0]);
};

export const updateSchedule = async (req, res) => {
  const { doctor_id, shift_type_id, schedule_date } = req.body;
  const status = req.body.status || null;
  const existing = await query("SELECT * FROM shift_schedules WHERE id=$1", [req.params.id]);
  if (!existing.rows[0]) throw new HttpError(404, "Schedule not found");
  const target = {
    doctor_id: doctor_id || existing.rows[0].doctor_id,
    shift_type_id: shift_type_id || existing.rows[0].shift_type_id,
    schedule_date: schedule_date || existing.rows[0].schedule_date,
  };
  if (status !== "cancelled") await validateSchedule(target.doctor_id, target.shift_type_id, target.schedule_date, req.params.id);
  const { rows } = await query(
    `UPDATE shift_schedules SET doctor_id=COALESCE($1,doctor_id),shift_type_id=COALESCE($2,shift_type_id),
     schedule_date=COALESCE($3,schedule_date),status=COALESCE($4::schedule_status,status),updated_at=NOW()
     WHERE id=$5 RETURNING *`,
    [doctor_id, shift_type_id, schedule_date || null, status, req.params.id],
  );
  const doctor = await query("SELECT user_id FROM doctors WHERE id=$1", [rows[0].doctor_id]);
  if (doctor.rows[0]) await notify(doctor.rows[0].user_id, status === "cancelled" ? "Shift cancelled" : "Shift updated", `Your shift for ${String(rows[0].schedule_date).slice(0,10)} was ${status === "cancelled" ? "cancelled" : "updated"}.`, "schedule", `schedule-updated-${rows[0].id}-${rows[0].updated_at.toISOString()}`);
  await audit(req.user.id, status === "cancelled" ? "schedule.cancelled" : "schedule.updated", "shift_schedule", rows[0].id, req.body);
  res.json(rows[0]);
};

export const deleteSchedule = async (req, res) => {
  await query("DELETE FROM shift_schedules WHERE id=$1", [req.params.id]);
  await audit(req.user.id, "schedule.deleted", "shift_schedule", req.params.id);
  res.json({ message: "Schedule deleted" });
};

const validateSchedule = async (doctorId, shiftTypeId, scheduleDate, excludeId = 0) => {
  const leave = await query(
    `SELECT id,start_date,end_date FROM leave_requests
     WHERE doctor_id=$1 AND status='approved' AND $2::date BETWEEN start_date AND end_date LIMIT 1`,
    [doctorId, scheduleDate],
  );
  if (leave.rows[0]) throw new HttpError(409, `Doctor has approved leave from ${leave.rows[0].start_date.toISOString().slice(0,10)} to ${leave.rows[0].end_date.toISOString().slice(0,10)}`);

  const conflict = await query(
    `WITH proposed AS (
       SELECT $1::int doctor_id,$2::date + start_time start_at,
         $2::date + end_time + CASE WHEN end_time<=start_time THEN INTERVAL '1 day' ELSE INTERVAL '0' END end_at
       FROM shift_types WHERE id=$3
     ), existing AS (
       SELECT ss.id,ss.schedule_date::text schedule_date_text,st.shift_name,ss.schedule_date + st.start_time start_at,
         ss.schedule_date + st.end_time + CASE WHEN st.end_time<=st.start_time THEN INTERVAL '1 day' ELSE INTERVAL '0' END end_at
       FROM shift_schedules ss JOIN shift_types st ON st.id=ss.shift_type_id
       WHERE ss.doctor_id=$1 AND ss.status<>'cancelled' AND ss.id<>$4
     )
     SELECT e.*,s.minimum_rest_hours,TO_CHAR(e.start_at,'Mon DD, YYYY HH24:MI') start_text,
       TO_CHAR(e.end_at,'Mon DD, YYYY HH24:MI') end_text FROM existing e CROSS JOIN proposed p CROSS JOIN system_settings s
     WHERE e.start_at < p.end_at + make_interval(hours=>s.minimum_rest_hours)
       AND e.end_at > p.start_at - make_interval(hours=>s.minimum_rest_hours) LIMIT 1`,
    [doctorId, scheduleDate, shiftTypeId, excludeId],
  );
  if (conflict.rows[0]) throw new HttpError(409, `Cannot assign this shift: it overlaps or leaves less than ${conflict.rows[0].minimum_rest_hours} hours of rest around ${conflict.rows[0].shift_name} (${conflict.rows[0].start_text} - ${conflict.rows[0].end_text}). Change the date/shift, or adjust Minimum Rest Hours in Operations.`);
};

export const listNotifications = async (req, res) => {
  if (req.user.role === "doctor") {
    await query(
      `WITH settings AS (SELECT * FROM system_settings WHERE id=1), upcoming AS (
         SELECT ss.id,d.user_id,ss.schedule_date,st.shift_name,
           ss.schedule_date + st.start_time start_at
         FROM shift_schedules ss JOIN doctors d ON d.id=ss.doctor_id JOIN shift_types st ON st.id=ss.shift_type_id
         CROSS JOIN settings s WHERE d.user_id=$1 AND ss.status='scheduled'
         AND ss.schedule_date + st.start_time BETWEEN NOW() AND NOW() + make_interval(hours=>s.reminder_hours)
       )
       INSERT INTO notifications(user_id,title,message,notification_type,dedupe_key)
       SELECT user_id,'Upcoming shift reminder','Your '||shift_name||' starts at '||TO_CHAR(start_at,'Mon DD, HH24:MI')||'.','reminder','shift-reminder-'||id
       FROM upcoming ON CONFLICT DO NOTHING`,
      [req.user.id],
    );
    await query(
      `WITH missed AS (
         SELECT ss.id,d.user_id,st.shift_name,ss.schedule_date + st.start_time start_at
         FROM shift_schedules ss JOIN doctors d ON d.id=ss.doctor_id JOIN shift_types st ON st.id=ss.shift_type_id
         CROSS JOIN system_settings s
         WHERE d.user_id=$1 AND ss.status='scheduled'
         AND NOW() > ss.schedule_date + st.start_time + make_interval(mins=>s.grace_period_minutes)
         AND NOW() < ss.schedule_date + st.end_time + CASE WHEN st.end_time<=st.start_time THEN INTERVAL '1 day' ELSE INTERVAL '0' END
         AND NOT EXISTS(SELECT 1 FROM attendance a WHERE a.shift_schedule_id=ss.id)
       )
       INSERT INTO notifications(user_id,title,message,notification_type,dedupe_key)
       SELECT user_id,'Missed check-in warning','Your '||shift_name||' has started. Please check in or contact an administrator.','warning','missed-checkin-'||id
       FROM missed ON CONFLICT DO NOTHING`,
      [req.user.id],
    );
  }
  const { rows } = await query("SELECT * FROM notifications WHERE user_id=$1 ORDER BY created_at DESC", [req.user.id]);
  res.json(rows);
};

export const readNotification = async (req, res) => {
  await query("UPDATE notifications SET is_read=true WHERE id=$1 AND user_id=$2", [req.params.id, req.user.id]);
  res.json({ message: "Notification read" });
};

export const readAllNotifications = async (req, res) => {
  await query("UPDATE notifications SET is_read=true WHERE user_id=$1", [req.user.id]);
  res.json({ message: "All notifications read" });
};

export const announce = async (req, res) => {
  const { title, message, audience = "doctors" } = req.body;
  if (!title?.trim() || !message?.trim()) throw new HttpError(400, "Announcement title and message are required");
  const roleClause = audience === "all" ? "" : audience === "admins" ? "AND role='admin'" : "AND role='doctor'";
  const { rowCount } = await query(
    `INSERT INTO notifications(user_id,title,message,notification_type)
     SELECT id,$1,$2,'announcement' FROM users WHERE status='active' ${roleClause}`,
    [title.trim(), message.trim()],
  );
  await audit(req.user.id, "announcement.sent", "notification", audience, { title: title.trim(), audience, recipients: rowCount });
  res.status(201).json({ message: `Announcement sent to ${rowCount} users`, recipients: rowCount });
};

export const listLeaves = async (req, res) => {
  const params = [];
  const clause = req.user.role === "doctor" ? "WHERE d.user_id=$1" : "";
  if (clause) params.push(req.user.id);
  const { rows } = await query(
    `SELECT lr.*, u.full_name doctor_name, d.doctor_code, dep.department_name
     FROM leave_requests lr JOIN doctors d ON d.id=lr.doctor_id JOIN users u ON u.id=d.user_id
     LEFT JOIN departments dep ON dep.id=d.department_id ${clause} ORDER BY lr.created_at DESC`,
    params,
  );
  res.json(rows);
};

export const createLeave = async (req, res) => {
  const doctor = await query("SELECT id FROM doctors WHERE user_id=$1", [req.user.id]);
  if (!doctor.rows[0]) throw new HttpError(400, "Doctor profile is not configured");
  const { leave_type, start_date, end_date, reason } = req.body;
  if (new Date(end_date) < new Date(start_date)) throw new HttpError(400, "End date must be after start date");
  const { rows } = await query(
    `INSERT INTO leave_requests (doctor_id,leave_type,start_date,end_date,reason)
     VALUES ($1,$2,$3,$4,$5) RETURNING *`,
    [doctor.rows[0].id, leave_type, start_date, end_date, reason],
  );
  await query(
    `INSERT INTO notifications(user_id,title,message,notification_type,dedupe_key)
     SELECT id,'New leave request',$1,'leave',$2 FROM users WHERE role='admin' AND status='active'
     ON CONFLICT DO NOTHING`,
    [`A doctor submitted ${leave_type} from ${start_date} to ${end_date}.`, `leave-request-${rows[0].id}`],
  );
  await audit(req.user.id, "leave.requested", "leave_request", rows[0].id, { leave_type, start_date, end_date });
  res.status(201).json(rows[0]);
};

export const decideLeave = (status) => async (req, res) => {
  if (status === "approved") {
    const conflict = await query(
      `SELECT ss.schedule_date,st.shift_name FROM leave_requests lr
       JOIN shift_schedules ss ON ss.doctor_id=lr.doctor_id AND ss.schedule_date BETWEEN lr.start_date AND lr.end_date
       JOIN shift_types st ON st.id=ss.shift_type_id
       WHERE lr.id=$1 AND ss.status='scheduled' LIMIT 1`,
      [req.params.id],
    );
    if (conflict.rows[0]) throw new HttpError(409, `Cannot approve leave while ${conflict.rows[0].shift_name} is scheduled on ${conflict.rows[0].schedule_date.toISOString().slice(0,10)}. Cancel or reassign the shift first.`);
  }
  const { rows } = await query(
    `UPDATE leave_requests SET status=$1,admin_comment=$2,updated_at=NOW() WHERE id=$3
     RETURNING *, (SELECT user_id FROM doctors WHERE id=doctor_id) user_id`,
    [status, req.body.admin_comment || "", req.params.id],
  );
  if (!rows[0]) throw new HttpError(404, "Leave request not found");
  await notify(rows[0].user_id, `Leave request ${status}`, `Your leave request has been ${status}.`, "leave", `leave-${rows[0].id}-${status}`);
  await audit(req.user.id, `leave.${status}`, "leave_request", rows[0].id, { admin_comment: req.body.admin_comment || "" });
  res.json(rows[0]);
};

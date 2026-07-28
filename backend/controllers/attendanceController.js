import { query } from "../config/db.js";
import { HttpError } from "../utils/httpError.js";
import { audit } from "../utils/audit.js";
import { notify } from "../utils/notify.js";

export const listAttendance = async (req, res) => {
  const { date = "", doctor_id = "", department_id = "", status = "" } = req.query;
  const params = [date, doctor_id, department_id, status];
  let clause = "";
  if (req.user.role === "doctor") {
    params.push(req.user.id);
    clause = "AND user_id=$5";
  }
  const { rows } = await query(
    `WITH records AS (
       SELECT a.id,a.doctor_id,a.shift_schedule_id,a.check_in_time,a.check_out_time,a.attendance_date,
         a.status::text,a.punctuality_status,a.work_status,a.minutes_late,a.remarks,a.created_at,u.id user_id,u.full_name doctor_name,d.doctor_code,
         d.department_id,dep.department_name,st.shift_name,st.start_time,st.end_time
       FROM attendance a JOIN doctors d ON d.id=a.doctor_id JOIN users u ON u.id=d.user_id
       LEFT JOIN departments dep ON dep.id=d.department_id JOIN shift_schedules ss ON ss.id=a.shift_schedule_id
       JOIN shift_types st ON st.id=ss.shift_type_id
       UNION ALL
       SELECT -ss.id,ss.doctor_id,ss.id,NULL,NULL,ss.schedule_date,'absent','absent','missed',0,'No attendance record',
         ss.created_at,u.id,u.full_name,d.doctor_code,d.department_id,dep.department_name,
         st.shift_name,st.start_time,st.end_time
       FROM shift_schedules ss JOIN doctors d ON d.id=ss.doctor_id JOIN users u ON u.id=d.user_id
       LEFT JOIN departments dep ON dep.id=d.department_id JOIN shift_types st ON st.id=ss.shift_type_id
       WHERE ss.schedule_date<CURRENT_DATE AND ss.status<>'cancelled'
       AND NOT EXISTS(SELECT 1 FROM attendance a WHERE a.shift_schedule_id=ss.id)
     )
     SELECT * FROM records WHERE ($1='' OR attendance_date=$1::date) AND ($2='' OR doctor_id=$2::int)
     AND ($3='' OR department_id=$3::int) AND ($4='' OR status=$4) ${clause}
     ORDER BY attendance_date DESC,check_in_time DESC NULLS LAST`,
    params,
  );
  res.json(rows);
};

const doctorIdFor = async (userId) => {
  const { rows } = await query("SELECT id FROM doctors WHERE user_id=$1", [userId]);
  if (!rows[0]) throw new HttpError(400, "Doctor profile is not configured");
  return rows[0].id;
};

export const checkIn = async (req, res) => {
  const doctorId = await doctorIdFor(req.user.id);
  const { rows } = await query(
    `WITH windows AS (
       SELECT ss.id,ss.schedule_date + st.start_time start_at,
         ss.schedule_date + st.end_time + CASE WHEN st.end_time<=st.start_time THEN INTERVAL '1 day' ELSE INTERVAL '0' END end_at
       FROM shift_schedules ss JOIN shift_types st ON st.id=ss.shift_type_id
       WHERE ss.doctor_id=$1 AND ss.status='scheduled'
     )
     SELECT w.*,s.grace_period_minutes FROM windows w CROSS JOIN system_settings s
     WHERE NOW() BETWEEN w.start_at - INTERVAL '4 hours' AND w.end_at
     AND NOT EXISTS (SELECT 1 FROM attendance WHERE shift_schedule_id=w.id)
     ORDER BY w.start_at LIMIT 1`,
    [doctorId],
  );
  if (!rows[0]) throw new HttpError(400, "No available shift is currently open for check-in");
  const { rows: created } = await query(
    `INSERT INTO attendance (doctor_id,shift_schedule_id,check_in_time,attendance_date,status,punctuality_status,work_status,minutes_late)
     VALUES ($1,$2,NOW(),$3::date,
       CASE WHEN NOW() > $4::timestamp + make_interval(mins=>$5) THEN 'late'::attendance_status ELSE 'present'::attendance_status END,
       CASE WHEN NOW() > $4::timestamp + make_interval(mins=>$5) THEN 'late' ELSE 'on_time' END,
       'checked_in',GREATEST(0,FLOOR(EXTRACT(EPOCH FROM (NOW()-$4::timestamp))/60)::int))
     RETURNING *`,
    [doctorId, rows[0].id, rows[0].start_at, rows[0].start_at, rows[0].grace_period_minutes],
  );
  await audit(req.user.id, "attendance.checked_in", "attendance", created[0].id, { shift_schedule_id: rows[0].id, punctuality_status: created[0].punctuality_status });
  res.status(201).json(created[0]);
};

export const checkOut = async (req, res) => {
  const doctorId = await doctorIdFor(req.user.id);
  const { rows } = await query(
    `UPDATE attendance SET check_out_time=NOW(),work_status='completed',updated_at=NOW()
     WHERE id=(SELECT id FROM attendance WHERE doctor_id=$1
       AND check_in_time IS NOT NULL AND check_out_time IS NULL ORDER BY check_in_time DESC LIMIT 1)
     RETURNING *`,
    [doctorId],
  );
  if (!rows[0]) throw new HttpError(400, "No active check-in found");
  await query("UPDATE shift_schedules SET status='completed',updated_at=NOW() WHERE id=$1", [rows[0].shift_schedule_id]);
  await audit(req.user.id, "attendance.checked_out", "attendance", rows[0].id, { punctuality_status: rows[0].punctuality_status });
  res.json(rows[0]);
};

export const updateAttendance = async (req, res) => {
  const { status, punctuality_status, work_status, remarks, check_in_time, check_out_time } = req.body;
  const { rows } = await query(
    `UPDATE attendance SET status=COALESCE($1::attendance_status,status),
     punctuality_status=COALESCE($2,punctuality_status),work_status=COALESCE($3,work_status),remarks=COALESCE($4,remarks),
     check_in_time=COALESCE($5,check_in_time),check_out_time=COALESCE($6,check_out_time),updated_at=NOW()
     WHERE id=$7 RETURNING *`,
    [status, punctuality_status, work_status, remarks, check_in_time || null, check_out_time || null, req.params.id],
  );
  if (!rows[0]) throw new HttpError(404, "Attendance not found");
  await audit(req.user.id, "attendance.updated", "attendance", rows[0].id, req.body);
  res.json(rows[0]);
};

export const attendanceReport = async (_req, res) => {
  const { rows } = await query(
    `SELECT ss.schedule_date attendance_date,u.full_name doctor_name,dep.department_name,st.shift_name,
      COALESCE(a.status::text,CASE WHEN ss.schedule_date<CURRENT_DATE THEN 'absent' ELSE 'scheduled' END) status,
      a.punctuality_status,a.work_status,a.minutes_late,a.check_in_time,a.check_out_time,a.remarks
     FROM shift_schedules ss JOIN doctors d ON d.id=ss.doctor_id JOIN users u ON u.id=d.user_id
     LEFT JOIN departments dep ON dep.id=d.department_id JOIN shift_types st ON st.id=ss.shift_type_id
     LEFT JOIN attendance a ON a.shift_schedule_id=ss.id ORDER BY ss.schedule_date DESC`,
  );
  res.json(rows);
};

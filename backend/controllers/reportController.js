import { query } from "../config/db.js";

export const dashboard = async (req, res) => {
  if (req.user.role === "doctor") {
    const { rows } = await query(
      `SELECT
       (SELECT COUNT(*)::int FROM attendance a JOIN doctors d ON d.id=a.doctor_id WHERE d.user_id=$1 AND date_trunc('month',a.attendance_date)=date_trunc('month',CURRENT_DATE)) month_attendance,
       (SELECT COUNT(*)::int FROM attendance a JOIN doctors d ON d.id=a.doctor_id WHERE d.user_id=$1 AND a.punctuality_status='late') late_count,
       (SELECT COUNT(*)::int FROM leave_requests lr JOIN doctors d ON d.id=lr.doctor_id WHERE d.user_id=$1 AND lr.status='pending') pending_leaves`,
      [req.user.id],
    );
    return res.json(rows[0]);
  }
  const { rows } = await query(
    `SELECT (SELECT COUNT(*)::int FROM doctors) total_doctors,
     (SELECT COUNT(*)::int FROM departments) total_departments,
     (SELECT COUNT(*)::int FROM attendance WHERE attendance_date=CURRENT_DATE) today_attendance,
     (SELECT COUNT(*)::int FROM attendance WHERE attendance_date=CURRENT_DATE AND punctuality_status='late') late_doctors,
     (SELECT COUNT(*)::int FROM leave_requests WHERE status='pending') pending_leaves,
     (SELECT COUNT(*)::int FROM shift_schedules WHERE schedule_date=CURRENT_DATE AND status='scheduled') today_shifts`,
  );
  res.json(rows[0]);
};

export const attendanceSummary = async (_req, res) => {
  const { rows } = await query(
    `SELECT TO_CHAR(month,'Mon YYYY') label, COALESCE(present,0)::int present, COALESCE(late,0)::int late,
      COALESCE(completed,0)::int completed
     FROM generate_series(date_trunc('month',CURRENT_DATE)-INTERVAL '5 months',date_trunc('month',CURRENT_DATE),INTERVAL '1 month') month
     LEFT JOIN (SELECT date_trunc('month',attendance_date) m,
       COUNT(*) FILTER(WHERE punctuality_status='on_time') present,COUNT(*) FILTER(WHERE punctuality_status='late') late,
       COUNT(*) FILTER(WHERE work_status='completed') completed FROM attendance GROUP BY m) a ON a.m=month ORDER BY month`,
  );
  res.json(rows);
};

export const doctorPerformance = async (_req, res) => {
  const { rows } = await query(
    `SELECT d.id,u.full_name doctor_name,dep.department_name,COUNT(a.id)::int total,
     COUNT(a.id) FILTER(WHERE a.punctuality_status='late')::int late,
     COUNT(a.id) FILTER(WHERE a.work_status='completed')::int successful
     FROM doctors d JOIN users u ON u.id=d.user_id LEFT JOIN departments dep ON dep.id=d.department_id
     LEFT JOIN attendance a ON a.doctor_id=d.id GROUP BY d.id,u.full_name,dep.department_name ORDER BY successful DESC`,
  );
  res.json(rows);
};

export const departmentSummary = async (_req, res) => {
  const { rows } = await query(
    `SELECT dep.department_name,COUNT(DISTINCT d.id)::int doctors,COUNT(a.id)::int attendance,
     COUNT(a.id) FILTER(WHERE a.punctuality_status='late')::int late
     FROM departments dep LEFT JOIN doctors d ON d.department_id=dep.id LEFT JOIN attendance a ON a.doctor_id=d.id
     GROUP BY dep.id ORDER BY dep.department_name`,
  );
  res.json(rows);
};

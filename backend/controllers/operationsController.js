import { query } from "../config/db.js";
import { audit } from "../utils/audit.js";

export const getSettings = async (_req, res) => {
  const { rows } = await query("SELECT * FROM system_settings WHERE id=1");
  res.json(rows[0]);
};

export const updateSettings = async (req, res) => {
  const { grace_period_minutes, minimum_rest_hours, reminder_hours } = req.body;
  const { rows } = await query(
    `UPDATE system_settings SET grace_period_minutes=COALESCE($1,grace_period_minutes),
     minimum_rest_hours=COALESCE($2,minimum_rest_hours),reminder_hours=COALESCE($3,reminder_hours),
     updated_at=NOW() WHERE id=1 RETURNING *`,
    [grace_period_minutes, minimum_rest_hours, reminder_hours],
  );
  await audit(req.user.id, "settings.updated", "system_settings", 1, req.body);
  res.json(rows[0]);
};

export const listAudits = async (req, res) => {
  const { action = "", search = "" } = req.query;
  const { rows } = await query(
    `SELECT al.*,u.full_name actor_name,u.role actor_role
     FROM audit_logs al LEFT JOIN users u ON u.id=al.actor_user_id
     WHERE ($1='' OR al.action=$1) AND ($2='' OR al.action ILIKE '%'||$2||'%' OR u.full_name ILIKE '%'||$2||'%')
     ORDER BY al.created_at DESC LIMIT 300`,
    [action, search],
  );
  res.json(rows);
};

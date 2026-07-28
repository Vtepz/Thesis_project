import { query } from "../config/db.js";

export const audit = (actorUserId, action, entityType, entityId, details = {}) =>
  query(
    `INSERT INTO audit_logs (actor_user_id,action,entity_type,entity_id,details)
     VALUES ($1,$2,$3,$4,$5::jsonb)`,
    [actorUserId || null, action, entityType, String(entityId || ""), JSON.stringify(details)],
  );

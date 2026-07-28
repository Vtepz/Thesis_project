import { query } from "../config/db.js";

export const notify = (userId, title, message, notificationType = "general", dedupeKey = null) =>
  query(
    `INSERT INTO notifications (user_id,title,message,notification_type,dedupe_key)
     VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,
    [userId, title, message, notificationType, dedupeKey],
  );

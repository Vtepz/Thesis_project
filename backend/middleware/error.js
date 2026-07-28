export const notFound = (req, res) =>
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });

export const errorHandler = (error, _req, res, _next) => {
  console.error(error);
  const status = error.status || (error.code === "23505" ? 409 : 500);
  const duplicateMessages = {
    users_email_key: "That email address already has a login account",
    doctors_doctor_code_key: "That doctor code is already in use",
    doctors_user_id_key: "That user already has a doctor profile",
  };
  const message = error.code === "23505"
    ? duplicateMessages[error.constraint] || "A record with that value already exists"
    : error.message;
  res.status(status).json({ message: message || "Server error" });
};

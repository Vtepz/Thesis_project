import { Router } from "express";
import { body } from "express-validator";
import { allow, protect } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import * as auth from "../controllers/authController.js";
import * as admin from "../controllers/adminController.js";
import * as resource from "../controllers/resourceController.js";
import * as attendance from "../controllers/attendanceController.js";
import * as reports from "../controllers/reportController.js";
import * as operations from "../controllers/operationsController.js";
import * as qrAttendance from "../controllers/qrAttendanceController.js";

const router = Router();
const wrap = (fn) => asyncHandler(fn);
const adminOnly = [protect, allow("admin")];

router.post("/auth/login", body("email").isEmail(), body("password").notEmpty(), validate, wrap(auth.login));
router.post("/auth/register", body("full_name").notEmpty(), body("email").isEmail(), body("password").isLength({ min: 6 }), validate, wrap(auth.register));
router.get("/auth/me", protect, wrap(auth.me));
router.put("/auth/profile", protect, wrap(auth.updateProfile));
router.post("/auth/logout", protect, (_req, res) => res.json({ message: "Logged out" }));

router.get("/users", ...adminOnly, wrap(admin.listUsers));
router.get("/users/:id", ...adminOnly, wrap(admin.getUser));
router.post("/users", ...adminOnly, wrap(admin.createUser));
router.put("/users/:id", ...adminOnly, wrap(admin.updateUser));
router.delete("/users/:id", ...adminOnly, wrap(admin.deleteUser));

router.get("/doctors", ...adminOnly, wrap(admin.listDoctors));
router.get("/doctors/:id", ...adminOnly, wrap(admin.getDoctor));
router.post("/doctors", ...adminOnly, wrap(admin.createDoctor));
router.put("/doctors/:id", ...adminOnly, wrap(admin.updateDoctor));
router.delete("/doctors/:id", ...adminOnly, wrap(admin.deleteDoctor));

for (const [path, name] of [["departments", "departments"], ["shift-types", "shift_types"]]) {
  router.get(`/${path}`, protect, wrap(resource.listResource(name)));
  router.post(`/${path}`, ...adminOnly, wrap(resource.createResource(name)));
  router.put(`/${path}/:id`, ...adminOnly, wrap(resource.updateResource(name)));
  router.delete(`/${path}/:id`, ...adminOnly, wrap(resource.deleteResource(name)));
}

router.get("/shift-schedules/my", protect, allow("doctor"), wrap(resource.listSchedules));
router.get("/shift-schedules", protect, wrap(resource.listSchedules));
router.post("/shift-schedules", ...adminOnly, wrap(resource.createSchedule));
router.put("/shift-schedules/:id", ...adminOnly, wrap(resource.updateSchedule));
router.delete("/shift-schedules/:id", ...adminOnly, wrap(resource.deleteSchedule));

router.get("/attendance/my", protect, allow("doctor"), wrap(attendance.listAttendance));
router.get("/attendance/report", ...adminOnly, wrap(attendance.attendanceReport));
router.get("/attendance", ...adminOnly, wrap(attendance.listAttendance));
router.post("/attendance/check-in", protect, allow("doctor"), wrap(attendance.checkIn));
router.post("/attendance/check-out", protect, allow("doctor"), wrap(attendance.checkOut));
router.put("/attendance/:id", ...adminOnly, wrap(attendance.updateAttendance));

router.get("/leave-requests/my", protect, allow("doctor"), wrap(resource.listLeaves));
router.get("/leave-requests", ...adminOnly, wrap(resource.listLeaves));
router.post("/leave-requests", protect, allow("doctor"), wrap(resource.createLeave));
router.put("/leave-requests/:id/approve", ...adminOnly, wrap(resource.decideLeave("approved")));
router.put("/leave-requests/:id/reject", ...adminOnly, wrap(resource.decideLeave("rejected")));

router.get("/notifications", protect, wrap(resource.listNotifications));
router.put("/notifications/:id/read", protect, wrap(resource.readNotification));
router.put("/notifications/read-all", protect, wrap(resource.readAllNotifications));
router.post("/notifications/announce", ...adminOnly, wrap(resource.announce));

router.get("/settings", ...adminOnly, wrap(operations.getSettings));
router.put("/settings", ...adminOnly, wrap(operations.updateSettings));
router.get("/audit-logs", ...adminOnly, wrap(operations.listAudits));

router.post("/qr-attendance/generate", ...adminOnly, wrap(qrAttendance.generate));
router.get("/qr-attendance/active", ...adminOnly, wrap(qrAttendance.active));
router.get("/qr-attendance/logs", ...adminOnly, wrap(qrAttendance.logs));
router.get("/qr-attendance/verify/:token", wrap(qrAttendance.verify));
router.post("/qr-attendance/scan", protect, allow("doctor"), wrap(qrAttendance.scan));

router.get("/reports/dashboard", protect, wrap(reports.dashboard));
router.get("/reports/attendance-summary", ...adminOnly, wrap(reports.attendanceSummary));
router.get("/reports/doctor-performance", ...adminOnly, wrap(reports.doctorPerformance));
router.get("/reports/department-summary", ...adminOnly, wrap(reports.departmentSummary));

export default router;

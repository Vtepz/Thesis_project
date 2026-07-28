# MedShift Hospital Attendance and Shift Management System

MedShift is a full-stack thesis project for managing hospital doctors, departments, shifts,
attendance, leave requests, notifications, user accounts, and operational reports.

## Technology

- Frontend: React, Vite, React Router, Axios, Recharts, Lucide icons
- Backend: Node.js, Express, PostgreSQL, JWT, bcrypt
- Database: PostgreSQL with relational constraints and seed data

## Main Features

- Separate admin and doctor workspaces with protected role-based routes
- Complete doctor, department, shift type, schedule, and user management
- Enforced attendance rules: scheduled shifts only, one check-in per shift, checkout after check-in
- Separate punctuality and work-completion statuses so checkout never erases late arrival
- Configurable grace periods, minimum rest time, and upcoming-shift reminder timing
- Overnight shift support and schedule/approved-leave conflict prevention
- Leave request submission, approval/rejection, comments, and notifications
- Doctor and hospital-wide admin schedule calendars
- Audit logs for schedule, attendance, leave, and settings actions
- Admin announcements, upcoming-shift reminders, missed check-in warnings, and schedule-change notifications
- Shared-session web QR attendance using a phone's normal camera and browser
- Dashboard summaries, attendance reports, department analytics, and CSV export
- Profile updates and notification inboxes
- Responsive professional hospital dashboard

## Project Structure

```text
backend/
  config/ controllers/ middleware/ routes/ utils/
  server.js
frontend/
  src/components/ src/context/ src/services/
  src/App.jsx
database/
  schema.sql
  seed.sql
```

## Prerequisites

- Node.js 20 or newer
- PostgreSQL 14 or newer
- npm

## 1. Install Dependencies

From the project root:

```bash
npm run install:all
```

Or install each application separately:

```bash
cd backend
npm install
cd ../frontend
npm install
```

## 2. Create the PostgreSQL Database

Using PostgreSQL CLI:

```bash
createdb hospital_attendance
```

Or create a database named `hospital_attendance` in pgAdmin.

## 3. Run the Database Schema

From the project root:

```bash
psql -d hospital_attendance -f database/schema.sql
```

The schema enables the `pgcrypto` extension so the SQL seed can securely hash passwords.

## 4. Seed Sample Data

```bash
psql -d hospital_attendance -f database/seed.sql
```

The seed includes one admin, ten doctors, five departments, three shift types, schedules,
attendance records, leave requests, and notifications.

### Upgrading an Existing Database

If the original schema and seed were already installed before the operational upgrade, run:

```bash
npm run migrate --prefix backend
```

This keeps existing records and adds attendance detail fields, hospital rule settings,
enhanced notifications, and audit logs.

## 5. Configure Environment Files

Copy `backend/.env.example` to `backend/.env` and update the PostgreSQL connection and JWT secret:

```env
PORT=5000
DATABASE_URL=postgresql://postgres:password@localhost:5432/hospital_attendance
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
PUBLIC_APP_URL=
```

Optionally copy `frontend/.env.example` to `frontend/.env`. The default `/api` address uses the
Vite development proxy and works through localhost, LAN addresses, and public tunnels.

## Using QR Attendance From a Phone

Private addresses such as `localhost`, `192.168.x.x`, and `10.x.x.x` work only on the computer or
the same Wi-Fi network. Doctors scanning from another location or mobile data need a public HTTPS
address.

For temporary testing from anywhere, install Cloudflare Tunnel once:

```powershell
winget install --id Cloudflare.cloudflared
```

The easiest way to start the backend, frontend, and a fresh public tunnel together is:

```powershell
npm run dev:public
```

Alternatively, start the backend and frontend separately, then open a third terminal:

```powershell
npm run public:tunnel
```

The command prints a public URL similar to `https://example-name.trycloudflare.com` and
automatically configures new QR codes to use it. Refresh **QR Attendance**, then generate or
regenerate the QR. No IP address needs to be edited, and the admin dashboard may remain on
`localhost`.

Keep the backend and frontend running while doctors scan. The tunnel runs in the background.
A quick-tunnel URL changes whenever `npm run public:tunnel` is run again, so regenerate existing
QR codes afterward.
For permanent hospital use, deploy the system or configure a named Cloudflare Tunnel with a domain,
then set that stable HTTPS address as `PUBLIC_APP_URL` in `backend/.env`.

For same-Wi-Fi testing only, open the frontend using the computer's current LAN address, such as
`http://192.168.1.20:5173`. Leave `PUBLIC_APP_URL` blank so generated QR links follow the address
used to open the admin dashboard.

### QR Attendance Workflow

1. Admin opens **QR Attendance** and generates one shared QR for a shift and action.
2. Doctors assigned to that shift scan the same QR using their normal phone camera.
3. Logged-out doctors sign in and automatically resume the pending QR scan.
4. The backend identifies the doctor from JWT, validates the shift and expiring token, then records attendance.
5. Successful and failed attempts appear in the admin QR scan log.

## 6. Start the Backend

```bash
npm run dev:backend
```

The API runs at `http://localhost:5000/api`. Check database connectivity at:
`http://localhost:5000/api/health`.

## 7. Start the Frontend

In a second terminal:

```bash
npm run dev:frontend
```

Open `http://localhost:5173`.

## Default Login Accounts

| Role | Email | Password |
|---|---|---|
| Admin | admin@hospital.com | admin123 |
| Doctor | doctor@hospital.com | doctor123 |

All other seeded doctor accounts use the password `doctor123`.

## API Overview

All protected requests use `Authorization: Bearer <token>`.

- `/api/auth`: login, registration, current user, profile, logout
- `/api/users`, `/api/doctors`, `/api/departments`, `/api/shift-types`
- `/api/shift-schedules`, `/api/attendance`, `/api/leave-requests`
- `/api/notifications`, `/api/reports`
- `/api/qr-attendance`: shared QR generation, verification, scans, and logs

Admin endpoints enforce the `admin` role. Doctor self-service endpoints derive the doctor identity
from the authenticated JWT rather than accepting a doctor ID from the browser.

## Important Attendance Behavior

- A doctor can check in only for an available shift scheduled today.
- Overnight shifts remain available for check-in and checkout after midnight.
- A shift cannot be checked into twice.
- Check-in after the configured grace period is marked late; otherwise it is on time.
- Checkout requires an active check-in and completes work without erasing punctuality.
- The attendance report derives absent status for past schedules without attendance.
- Admin scheduling prevents overlaps, approved-leave clashes, and insufficient rest time.





cd C:\Users\User\Desktop\Thesis_project
npm run dev:backend



cd C:\Users\User\Desktop\Thesis_project
npm run dev:frontend




no need to cd  run this one line and both back and frontend is all run plus the public tunnel for the qr too
npm run dev:public


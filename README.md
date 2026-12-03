# CareCircle – Family Health Management Platform

A major project submitted for the award of the degree of **B. Tech. (Computer Science & Engineering)**  
**Department of Computer Engineering & Applications, GLA University, Mathura (2026-27)**

### Project Team:
- **Siddharth Singh** (Univ. Roll No. 2415001571)
- **Adarsh Singh** (Univ. Roll No. 2415000075)
- **Akarshit Kaushik** (Univ. Roll No. 2415000143)
- **Krishna Sharma** (Univ. Roll No. 2415000847)
- **Vishnu Sharma** (Univ. Roll No. 2415001801)

**Under the supervision of:**  
**Mr. Divyanshu Khandelwal**

---

## 📌 Project Overview
CareCircle is a centralized, role-based, privacy-first family health management platform. Unlike individual-oriented fitness apps or single-hospital portals, CareCircle organizes healthcare records around a unified **Family Unit**. A **Family Owner** (primary caregiver) can manage profiles for all members (children, elderly grandparents, spouses), track recurring medications with daily dosage checklists, organize prescriptions and lab reports in a secure vault, grant time-bound category-specific access to doctors, and provide instantaneous access to vital health parameters during medical emergencies.

---

## 🚀 Key Modules & Innovations

1. **Family Health Hub & Multi-Profile Management**:
   - Manage multiple members under one household account.
   - Profile badges with blood groups, dates of birth, emergency contact details, primary physicians, and health insurance policy numbers.

2. **Medication Schedule & Adherence Tracker**:
   - Daily timetable categorizing doses into Morning, Afternoon, Evening, and Night.
   - Food relations (Before meal, After meal, Empty stomach).
   - One-click dose logging ("Taken", "Missed") with automatic stock deduction and refill warnings.

3. **Medical Document Vault**:
   - Organized archive for prescriptions, diagnostic lab reports, scans, and discharge summaries.
   - Instant file preview and categorization.

4. **Category-Level Doctor Access Grants**:
   - Granular authorization: Family Owner selects which specific categories a doctor can inspect (`medications`, `allergies`, `chronic_conditions`, `vitals`, `prescriptions`, `lab_reports`).
   - Time-limited validity (24 hours, 48 hours, 7 days, etc.) and instant revocation capability.
   - Clean, dedicated Doctor Portal view.

5. **Emergency Mode (SOS & Scannable QR)**:
   - Frictionless public emergency page (`/emergency/:code`) accessible without authentication.
   - Displays life-saving information: Blood group, emergency phone call button, critical allergies, ongoing medications, and chronic conditions.
   - Generates a scannable QR code suitable for medical ID cards and lock screens.

---

## 🛠️ Technology Stack
- **Frontend**: React.js (Vite), Tailwind CSS, Lucide React, QRCode.react, React Router v7, Axios
- **Backend**: Node.js, Express.js REST API
- **Database**: MongoDB with Mongoose ODM
- **Authentication & Security**: JSON Web Tokens (JWT) + bcryptjs password hashing
- **File Uploads**: Multer local storage middleware

---

## ⚡ Quick Start Guide

### 1. Prerequisites
- **Node.js** (v18+ recommended)
- **MongoDB** (Local instance on port `27017` or MongoDB Atlas URI)

### 2. Setup Server
```bash
cd server
npm install
# Configure your .env (default: MONGODB_URI=mongodb://127.0.0.1:27017/carecircle)
npm run seed     # Populates rich demo family records
npm run dev      # Starts API server on port 5000
```

### 3. Setup Client
```bash
cd client
npm install
npm run dev      # Starts Vite development server on http://localhost:5173
```

### 4. Demo Accounts (after `npm run seed`)
- **Family owner**: `siddharth@carecircle.com` / `password123`
- **Doctor**: `dr.mehta@apollo.com` / `password123`
- In development (`npm run dev`) the login page has a quick-fill button for these accounts. Production builds do not include it.
- **Demo doctor share link**: `http://localhost:5173/doctor-access/demo-doctor-grant-ramesh`
- **Demo emergency page**: `http://localhost:5173/emergency/EMG-RAMESH74`

> `npm run seed` deletes **all** data before inserting the demo family. It refuses to run when `NODE_ENV=production`.

---

## ✅ Tests

```bash
cd server
npm test
```

Runs the API end to end (auth, family data isolation, medicines and doses, documents, doctor sharing, emergency page, member deletion) against a local MongoDB database named `carecircle_test`, which is wiped before and after. Use `TEST_MONGODB_URI` to point elsewhere; the name must end in `_test`.

---

## 🚢 Running in Production

The API serves the built React app, so one Node process on one port runs everything.

```bash
# from the repository root
npm run install:all     # installs server and client dependencies (npm ci)
npm run build           # builds the client into client/dist
npm start               # starts the server (serves the API and client/dist)
```

Set these in `server/.env` (see `server/.env.example`):

| Variable | Notes |
|---|---|
| `NODE_ENV` | `production` |
| `PORT` | Port to listen on (default 5000) |
| `MONGODB_URI` | MongoDB connection string. The server exits if it cannot connect. |
| `JWT_SECRET` | **Required.** Long random value. The server will not start without it. |
| `CLIENT_URL` | Only if the client is hosted on a different origin (comma-separated). |
| `TRUST_PROXY` | `1` when behind a reverse proxy, so rate limiting sees real client IPs. |
| `APP_URL` | Public address of the app, used in password reset links. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | Mail server for password reset emails. Without it, production refuses reset requests. |
| `UPLOAD_DIR` | Folder for uploaded documents (default `server/uploads`). Put it on a persistent disk. |

Notes:
- Serve over **HTTPS** (put Nginx, Caddy or your host's proxy in front). Health data must not travel over plain HTTP.
- Uploaded files are stored in `UPLOAD_DIR` (default `server/uploads/`) and are never served publicly; they are only available to the family that owns them and to doctors with an active share.
- **Password reset email.** Fill in the `SMTP_*`, `MAIL_FROM` and `APP_URL` settings (`server/.env.example` has a Gmail example), then run `npm run mail:test -- you@example.com` in `server/` to log in to the mail server and send a test email. The server also checks the mail login at startup and prints what is wrong. Without email, the live site refuses reset requests.
- **Backups.** Health records cannot be recreated, so back up both halves on a schedule and test a restore:
  - the database, with MongoDB Atlas backups or a nightly `mongodump --uri "$MONGODB_URI" --gzip --archive=carecircle-$(date +%F).gz`;
  - the upload folder, copied to separate storage (for example `rclone sync "$UPLOAD_DIR" remote:carecircle-uploads`).
  Hosts with ephemeral disks (Render free tier, Heroku, most containers) lose files on every deploy: mount a persistent volume and point `UPLOAD_DIR` at it. Cloud object storage (S3) is not built in yet.
- Users can download all their data and delete their account from **Settings**. The privacy page (`/privacy`) is written in plain words; have it reviewed before real families sign up.
- Health check: `GET /api/health`.

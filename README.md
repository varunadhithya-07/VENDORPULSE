# VendorPulse — Intelligent Vendor Risk Management Platform

VendorPulse is a full-stack enterprise procurement, vendor workflow, contract compliance, payment ledger, and rule-based vendor risk assessment platform with independent **Company** and **Vendor** portals.

## Architecture & Runtime Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Lucide Icons
- **Backend**: Node.js + Express (`server.ts`) on port `3000`
- **Database**: Local **SQLite** (`data/vendorpulse.db`) via `better-sqlite3` and Drizzle ORM (`src/db/schema.ts`) — auto-initializes tables and demo seed records on first startup with zero external setup
- **Authentication & Email OTP**:
  - Independent Company & Vendor registration with **6-digit Email OTP verification** (via Nodemailer SMTP when configured, or built-in hackathon sandbox preview out-of-the-box)
  - Email/password login (`scrypt` salted password hashing + HMAC-SHA256 signed session tokens)
  - Strict server-side role & tenant isolation (`requireCompany`, `requireVendor`)

## Quick Start (Local / Hackathon Laptop)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. The SQLite database (`data/vendorpulse.db`) and demo records are created automatically on first API request.

### Optional Live Email OTP Delivery (Gmail / SMTP)
To send 6-digit registration OTPs to real email inboxes, copy `.env.example` to `.env` and set:
```env
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your-email@gmail.com
SMTP_PASS=your-16-char-gmail-app-password
SMTP_FROM=VendorPulse <your-email@gmail.com>
```
If `SMTP_*` variables are left blank, VendorPulse displays a simulated inbox OTP card right inside the registration flow so offline hackathon demos work smoothly.

## Demo Credentials (Pre-Seeded in SQLite)

All demo accounts use password: **`Demo@1234`** (1-click sign-in buttons are available on the Portal Access screen).

### Companies
- `apex@company.demo` — **Apex Industrial Systems** (Industrial Manufacturing)
- `meridian@company.demo` — **Meridian Logistics Corp** (Supply Chain & Warehousing)

### Vendors
- `volt@vendor.demo` — **VoltEdge Electrical & Controls** (Electrical Services · Low Risk)
- `stratos@vendor.demo` — **Stratos Cloud & Security** (IT & Cybersecurity · Low Risk, has submission awaiting review)
- `ironclad@vendor.demo` — **Ironclad HVAC & Mechanical** (HVAC & Mechanical · 7-day contract expiry reminder active)
- `vanguard@vendor.demo` — **Vanguard Civil & Structural** (Civil & Construction · High Risk with expired permit & open incidents)
- `precision@vendor.demo` — **Precision Fleet & Logistics** (Logistics & Transport · 7-day contract expiry reminder active)

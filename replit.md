# Stepwise ERP - Employee Management System

## Overview
Employee management application with username/password authentication. Supports two roles: Admin and Employee. Features include attendance management (leave tracking), payslips (admin uploads, employees view/download), salary revisions (admin uploads, employees view/download), and account settings (users can update name and password).

## Architecture
- **Frontend**: React + Vite, Wouter routing, TanStack Query, custom UI components
- **Backend**: Express.js, PostgreSQL, Drizzle ORM, session-based auth (express-session + connect-pg-simple)
- **Auth**: Custom username/password login (scrypt hashing). Default admin: `admin` / `Welcome@001`
- **File Storage**: Payslips and salary revision documents stored as base64 in PostgreSQL (up to 10MB per file)

## Key Files
- `shared/models/auth.ts` - User & session table schemas (includes employeeId field)
- `shared/schema.ts` - Leaves, payslips, salary revisions, settings schemas + types
- `shared/routes.ts` - API route contracts
- `server/auth.ts` - Session setup, password hashing, isAuthenticated middleware
- `server/routes.ts` - All API routes + admin seeding
- `server/storage.ts` - Database operations (IStorage interface)
- `client/src/pages/Landing.tsx` - Login page (shows Dashboard when authenticated)
- `client/src/pages/Dashboard.tsx` - Main dashboard with sidebar navigation
- `client/src/pages/AttendancePage.tsx` - Leave balances + history + apply/cancel
- `client/src/pages/PayslipsPage.tsx` - Employee view of payslips
- `client/src/pages/SalaryRevisionsPage.tsx` - Employee view of salary revisions
- `client/src/pages/AccountPage.tsx` - User can update name and password
- `client/src/pages/Admin.tsx` - Admin panel (employees, leaves, payslips upload, salary revisions upload, settings)
- `client/src/hooks/use-auth.ts` - Auth hook (login, logout, user state)

## API Routes
- `POST /api/auth/login` - Login with username/password
- `POST /api/auth/logout` - Logout
- `GET /api/auth/user` - Get current user
- `PATCH /api/account` - Update own name/password
- `GET /api/users` - List all users (admin)
- `POST /api/users` - Create employee with employeeId (admin)
- `PATCH /api/users/:id` - Update user (admin)
- `DELETE /api/users/:id` - Delete user (admin)
- `GET /api/leaves` - List leaves (admin sees all, employee sees own)
- `POST /api/leaves` - Apply for leave
- `DELETE /api/leaves/:id` - Cancel leave
- `GET /api/payslips` - List payslips (admin sees all, employee sees own)
- `POST /api/payslips` - Upload payslip (admin, multipart/form-data)
- `GET /api/payslips/:id/download` - Download payslip file
- `DELETE /api/payslips/:id` - Delete payslip (admin)
- `GET /api/salary-revisions` - List salary revisions
- `POST /api/salary-revisions` - Upload salary revision (admin, multipart/form-data)
- `GET /api/salary-revisions/:id/download` - Download salary revision file
- `DELETE /api/salary-revisions/:id` - Delete salary revision (admin)
- `GET /api/settings` - Get system settings
- `PUT /api/settings` - Update settings (admin)

## Database Tables
- `users` - id, username, password, employeeId (unique), firstName, lastName, email, isAdmin, paidLeaveBalance (real), floatingLeaveBalance (real)
- `leaves` - id, userId, date, type (PAID/FLOATING), reason
- `payslips` - id, userId, title, month, year, fileName, fileData (base64), mimeType
- `salary_revisions` - id, userId, title, effectiveDate, fileName, fileData (base64), mimeType
- `system_settings` - monthlyPaidLeaveAccrual (real), yearlyFloatingLeaveAllowance (real)
- `sessions` - Session storage for express-session

## Dashboard Navigation (Sidebar)
- Attendance Management - Leave balances, history, apply/cancel
- Payslips - View and download payslips
- Salary Revisions - View and download salary revision documents
- Account - Update name and password
- Admin Panel (admin only) - Link to admin dashboard

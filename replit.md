# WorkFlow - Employee Attendance Tracker

## Overview
Employee attendance management application with username/password authentication. Supports two roles: Admin and Employee. Admin can manage employees, view all leaves, configure leave policies. Employees can view their own leave balances and apply for leaves.

## Architecture
- **Frontend**: React + Vite, Wouter routing, TanStack Query, custom UI components
- **Backend**: Express.js, PostgreSQL, Drizzle ORM, session-based auth (express-session + connect-pg-simple)
- **Auth**: Custom username/password login (scrypt hashing). Default admin: `admin` / `Welcome@001`

## Key Files
- `shared/models/auth.ts` - User & session table schemas
- `shared/schema.ts` - Leaves, settings schemas + types
- `shared/routes.ts` - API route contracts
- `server/auth.ts` - Session setup, password hashing, isAuthenticated middleware
- `server/routes.ts` - All API routes + admin seeding
- `server/storage.ts` - Database operations (IStorage interface)
- `client/src/pages/Landing.tsx` - Login page (shows Dashboard when authenticated)
- `client/src/pages/Dashboard.tsx` - Employee dashboard with leave balances + history
- `client/src/pages/Admin.tsx` - Admin panel (employees, all leaves, settings tabs)
- `client/src/hooks/use-auth.ts` - Auth hook (login, logout, user state)

## API Routes
- `POST /api/auth/login` - Login with username/password
- `POST /api/auth/logout` - Logout
- `GET /api/auth/user` - Get current user
- `GET /api/users` - List all users (admin)
- `POST /api/users` - Create employee (admin)
- `PATCH /api/users/:id` - Update user (admin)
- `DELETE /api/users/:id` - Delete user (admin)
- `GET /api/leaves` - List leaves (admin sees all, employee sees own)
- `POST /api/leaves` - Apply for leave
- `DELETE /api/leaves/:id` - Cancel leave
- `GET /api/settings` - Get system settings
- `PUT /api/settings` - Update settings (admin)

## Database Tables
- `users` - id, username, password, firstName, lastName, email, isAdmin, paidLeaveBalance, floatingLeaveBalance
- `leaves` - id, userId, date, type (PAID/FLOATING), reason
- `system_settings` - monthlyPaidLeaveAccrual, yearlyFloatingLeaveAllowance
- `sessions` - Session storage for express-session

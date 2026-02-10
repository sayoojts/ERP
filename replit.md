# Stepwise ERP - Employee Management System

## Overview
Employee management application with username/password authentication. Supports two roles: Admin and Employee. Features include attendance management (leave tracking), payslips (admin uploads, employees view/download), salary revisions (admin uploads, employees view/download), policies (admin uploads shared documents, all users view/download), invoices (admin-only: generate invoices with line items, HSN/SAC codes, payment terms, configurable company header), payroll (admin-only: CTC component setup per employee, monthly payroll processing with LOP calculations, PDF payslip generation and publish to employee payslips), and account settings (users can update name and password).

## Architecture
- **Frontend**: React + Vite, Wouter routing, TanStack Query, custom UI components
- **Backend**: Express.js, PostgreSQL, Drizzle ORM, session-based auth (express-session + connect-pg-simple)
- **Auth**: Custom username/password login (scrypt hashing). Default admin: `admin` / `Welcome@001`
- **File Storage**: Payslips, salary revisions, and policies stored as base64 in PostgreSQL (up to 10MB per file)

## Key Files
- `shared/models/auth.ts` - User & session table schemas (includes employeeId, dateOfJoining, designation, uan fields)
- `shared/schema.ts` - Leaves, payslips, salary revisions, policies, invoices, invoice_items, invoice_settings, payroll_components, payroll_records, settings schemas + types
- `shared/routes.ts` - API route contracts
- `server/auth.ts` - Session setup, password hashing, isAuthenticated middleware
- `server/routes.ts` - All API routes + admin seeding
- `server/storage.ts` - Database operations (IStorage interface)
- `client/src/pages/Landing.tsx` - Login page (shows Dashboard when authenticated)
- `client/src/pages/Dashboard.tsx` - Main dashboard with sidebar navigation
- `client/src/pages/AttendancePage.tsx` - Leave balances + history + apply/cancel
- `client/src/pages/PayslipsPage.tsx` - Employee view of payslips
- `client/src/pages/SalaryRevisionsPage.tsx` - Employee view of salary revisions
- `client/src/pages/PoliciesPage.tsx` - View and download shared policy documents
- `client/src/pages/InvoicesPage.tsx` - Admin invoice management (list, create with line items, HSN/SAC, payment terms, company header settings)
- `client/src/pages/PayrollPage.tsx` - Admin payroll management (CTC setup, monthly payroll run, PDF generation, publish)
- `client/src/pages/AccountPage.tsx` - User can update name and password
- `client/src/pages/Admin.tsx` - Employees module (employees, leaves, payslips upload, salary revisions upload, settings) - rendered inline in Dashboard sidebar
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
- `GET /api/policies` - List policies (all authenticated users)
- `POST /api/policies` - Upload policy (admin, multipart/form-data)
- `GET /api/policies/:id/download` - Download policy file
- `DELETE /api/policies/:id` - Delete policy (admin)
- `GET /api/invoices` - List invoices (admin)
- `POST /api/invoices` - Create invoice with line items (admin)
- `GET /api/invoices/:id` - Get single invoice (admin)
- `PATCH /api/invoices/:id` - Update invoice (admin)
- `DELETE /api/invoices/:id` - Delete invoice (admin)
- `GET /api/invoice-settings` - Get invoice header settings (admin)
- `PUT /api/invoice-settings` - Update invoice header settings (admin)
- `GET /api/invoices/last-notes-terms` - Get notes/terms from most recent invoice (admin)
- `GET /api/settings` - Get system settings
- `PUT /api/settings` - Update settings (admin)
- `GET /api/payroll/components/:userId` - Get CTC components for employee (admin)
- `PUT /api/payroll/components/:userId` - Save CTC components for employee (admin)
- `GET /api/payroll/records` - List payroll records for month/year (admin)
- `GET /api/payroll/record/:userId` - Get payroll record for employee/month/year (admin)
- `POST /api/payroll/record` - Save/upsert payroll record (admin)
- `POST /api/payroll/publish` - Publish payslip (generates PDF, upserts to payslips table, marks record published)

## Database Tables
- `users` - id, username, password, employeeId (unique), firstName, lastName, email, isAdmin, paidLeaveBalance (real), floatingLeaveBalance (real), dateOfJoining, designation, department, uan
- `leaves` - id, userId, date, type (PAID/FLOATING), reason
- `payslips` - id, userId, title, month, year, fileName, fileData (base64), mimeType
- `salary_revisions` - id, userId, title, effectiveDate, fileName, fileData (base64), mimeType
- `policies` - id, title, description, fileName, fileData (base64), mimeType, uploadedAt
- `invoices` - id, invoiceNumber (auto: INV-YYYY-NNNN), date, dueDate, customerName, customerEmail, customerAddress, orderNumber, paymentTerms, status (DRAFT/SENT/PAID/CANCELLED), currency (default INR), subtotal, taxRate, taxAmount, discount, total, notes, terms, signatureRequired (boolean)
- `invoice_items` - id, invoiceId, description, hsnSac, quantity, rate, amount
- `invoice_settings` - id (single row), companyName, gstin, email, phone, state, country, address, bankName, accountNumber, ifscCode, sealImage (base64), signatureImage (base64)
- `payroll_components` - id, userId, name, category (LOP_CREDIT/FIXED_CREDIT/FIXED_DEDUCTION), monthlyAmount, sortOrder
- `payroll_records` - id, userId, month, year, lopDays, daysInMonth, paidDays, payDate, components (JSON string), grossEarnings, totalDeductions, netPay, published, createdAt (unique on userId+month+year)
- `system_settings` - monthlyPaidLeaveAccrual (real), yearlyFloatingLeaveAllowance (real)
- `sessions` - Session storage for express-session

## Dashboard Navigation (Sidebar)
- Attendance Management - Leave balances, history, apply/cancel
- Payslips - View and download payslips
- Salary Revisions - View and download salary revision documents
- Policies - View and download shared policy documents
- Employees (admin only) - Employee directory, leaves, payslip uploads, salary revision uploads, settings (inline tabs)
- Payroll (admin only) - CTC setup (annual amounts), monthly payroll run (auto-calculates monthly from annual/12), PDF generation, publish
- Invoices (admin only) - Create and manage invoices
- Account - Update name and password

## Invoice Features
- Auto-generated invoice numbers (INV-YYYY-NNNN format)
- Payment terms dropdown: Due on Receipt, Net 15, Net 30, Net 45, Net 60, Due end of month, Due end of next month
- Due date auto-calculated based on payment terms selection
- HSN/SAC field for Indian tax classification on line items
- Currency selection (INR default, USD, EUR, GBP, AED)
- Configurable company header (company name, GSTIN, email, phone, address, bank details)
- Notes and Terms & Conditions persist from the most recent invoice
- Date format: dd/MM/yyyy
- PDF download with jsPDF (uses Rs. for INR in PDF since jsPDF can't render ₹ Unicode)
- Save and Send: saves invoice then navigates to email form with pre-filled subject/body/from
- Email sending via Nodemailer (requires SMTP_HOST, SMTP_USER, SMTP_PASS, SMTP_PORT, SMTP_FROM env vars)
- Invoice list status column shows "Due in X days" / "Due today" / "Overdue by X days" based on due date
- Status not shown in PDF output

## API Routes (Email)
- `POST /api/invoices/:id/send-email` - Send invoice email with PDF attachment (admin)

import { pgTable, text, serial, real, timestamp, date, varchar, boolean } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users, type User } from "./models/auth";
import { relations } from "drizzle-orm";

export * from "./models/auth";

// === LEAVES ===
export const leaveTypes = ["PAID", "FLOATING"] as const;
export const leaveTypeEnum = z.enum(leaveTypes);

export const leaves = pgTable("leaves", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  date: date("date").notNull(),
  type: text("type", { enum: leaveTypes }).notNull(),
  reason: text("reason"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const leavesRelations = relations(leaves, ({ one }) => ({
  user: one(users, {
    fields: [leaves.userId],
    references: [users.id],
  }),
}));

export const usersRelations = relations(users, ({ many }) => ({
  leaves: many(leaves),
  payslips: many(payslips),
  salaryRevisions: many(salaryRevisions),
}));

export const insertLeaveSchema = createInsertSchema(leaves).omit({ 
  id: true, 
  createdAt: true 
}).extend({
  type: leaveTypeEnum,
  date: z.coerce.date().transform(d => d.toISOString().split('T')[0]),
});

// === PAYSLIPS ===
export const payslips = pgTable("payslips", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: varchar("title").notNull(),
  month: varchar("month").notNull(),
  year: varchar("year").notNull(),
  fileName: varchar("file_name").notNull(),
  fileData: text("file_data").notNull(),
  mimeType: varchar("mime_type").notNull(),
  uploadedAt: timestamp("uploaded_at").defaultNow(),
});

export const payslipsRelations = relations(payslips, ({ one }) => ({
  user: one(users, {
    fields: [payslips.userId],
    references: [users.id],
  }),
}));

// === SALARY REVISIONS ===
export const salaryRevisions = pgTable("salary_revisions", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  title: varchar("title").notNull(),
  effectiveDate: date("effective_date").notNull(),
  fileName: varchar("file_name").notNull(),
  fileData: text("file_data").notNull(),
  mimeType: varchar("mime_type").notNull(),
  uploadedAt: timestamp("uploaded_at").defaultNow(),
});

export const salaryRevisionsRelations = relations(salaryRevisions, ({ one }) => ({
  user: one(users, {
    fields: [salaryRevisions.userId],
    references: [users.id],
  }),
}));

// === POLICIES ===
export const policies = pgTable("policies", {
  id: serial("id").primaryKey(),
  title: varchar("title").notNull(),
  fileName: varchar("file_name").notNull(),
  fileData: text("file_data").notNull(),
  mimeType: varchar("mime_type").notNull(),
  uploadedAt: timestamp("uploaded_at").defaultNow(),
});

// === INVOICES ===
export const invoiceStatuses = ["DRAFT", "SENT", "PAID", "OVERDUE", "CANCELLED"] as const;
export const invoiceStatusEnum = z.enum(invoiceStatuses);

export const paymentTermsOptions = [
  "Due on Receipt",
  "Due end of the month",
  "Due end of next month",
  "Net 15",
  "Net 30",
  "Net 45",
  "Net 60",
] as const;

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  invoiceNumber: varchar("invoice_number").notNull().unique(),
  date: date("date").notNull(),
  dueDate: date("due_date").notNull(),
  customerName: varchar("customer_name").notNull(),
  customerEmail: varchar("customer_email"),
  customerAddress: text("customer_address"),
  orderNumber: varchar("order_number"),
  paymentTerms: varchar("payment_terms").default("Due on Receipt"),
  status: text("status", { enum: invoiceStatuses }).notNull().default("DRAFT"),
  currency: varchar("currency").notNull().default("INR"),
  subtotal: real("subtotal").notNull().default(0),
  taxRate: real("tax_rate").notNull().default(0),
  taxAmount: real("tax_amount").notNull().default(0),
  discount: real("discount").notNull().default(0),
  total: real("total").notNull().default(0),
  notes: text("notes"),
  terms: text("terms"),
  signatureRequired: boolean("signature_required").default(false),
  createdAt: timestamp("created_at").defaultNow(),
});

export const invoiceItems = pgTable("invoice_items", {
  id: serial("id").primaryKey(),
  invoiceId: serial("invoice_id").references(() => invoices.id, { onDelete: 'cascade' }),
  description: varchar("description").notNull(),
  hsnSac: varchar("hsn_sac"),
  quantity: real("quantity").notNull().default(1),
  rate: real("rate").notNull().default(0),
  amount: real("amount").notNull().default(0),
});

// === INVOICE SETTINGS (Company Header) ===
export const invoiceSettings = pgTable("invoice_settings", {
  id: serial("id").primaryKey(),
  companyName: varchar("company_name"),
  gstin: varchar("gstin"),
  email: varchar("email"),
  phone: varchar("phone"),
  state: varchar("state"),
  country: varchar("country"),
  address: text("address"),
  bankName: varchar("bank_name"),
  accountNumber: varchar("account_number"),
  ifscCode: varchar("ifsc_code"),
  sealImage: text("seal_image"),
  signatureImage: text("signature_image"),
});

export const invoiceItemsRelations = relations(invoiceItems, ({ one }) => ({
  invoice: one(invoices, {
    fields: [invoiceItems.invoiceId],
    references: [invoices.id],
  }),
}));

export const invoicesRelations = relations(invoices, ({ many }) => ({
  items: many(invoiceItems),
}));

export const insertInvoiceSchema = createInsertSchema(invoices).omit({
  id: true,
  createdAt: true,
  invoiceNumber: true,
  subtotal: true,
  taxAmount: true,
  total: true,
}).extend({
  invoiceNumber: z.string().optional(),
  status: invoiceStatusEnum.optional(),
  currency: z.string().default("INR"),
  paymentTerms: z.string().optional(),
  signatureRequired: z.boolean().optional(),
  taxRate: z.number().min(0).optional(),
  discount: z.number().min(0).optional(),
  items: z.array(z.object({
    description: z.string().min(1),
    hsnSac: z.string().optional(),
    quantity: z.number().min(0),
    rate: z.number().min(0),
  })).min(1),
});

export const insertInvoiceSettingsSchema = createInsertSchema(invoiceSettings).omit({
  id: true,
});

// === PAYROLL ===
export const payrollComponentCategories = ["LOP_CREDIT", "FIXED_CREDIT", "FIXED_DEDUCTION"] as const;
export const payrollComponentCategoryEnum = z.enum(payrollComponentCategories);

export const payrollComponents = pgTable("payroll_components", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  name: varchar("name").notNull(),
  category: text("category", { enum: payrollComponentCategories }).notNull(),
  monthlyAmount: real("monthly_amount").notNull().default(0),
  sortOrder: serial("sort_order"),
});

export const insertPayrollComponentSchema = createInsertSchema(payrollComponents).omit({
  id: true,
  sortOrder: true,
});
export type InsertPayrollComponent = z.infer<typeof insertPayrollComponentSchema>;

export const payrollRecords = pgTable("payroll_records", {
  id: serial("id").primaryKey(),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: 'cascade' }),
  month: varchar("month").notNull(),
  year: varchar("year").notNull(),
  lopDays: real("lop_days").notNull().default(0),
  daysInMonth: real("days_in_month").notNull(),
  paidDays: real("paid_days").notNull(),
  payDate: varchar("pay_date"),
  components: text("components").notNull(),
  grossEarnings: real("gross_earnings").notNull().default(0),
  totalDeductions: real("total_deductions").notNull().default(0),
  netPay: real("net_pay").notNull().default(0),
  published: boolean("published").default(false).notNull(),
  createdAt: timestamp("created_at").defaultNow(),
});

export const insertPayrollRecordSchema = createInsertSchema(payrollRecords).omit({
  id: true,
  createdAt: true,
});
export type InsertPayrollRecord = z.infer<typeof insertPayrollRecordSchema>;

// === SYSTEM SETTINGS ===
export const systemSettings = pgTable("system_settings", {
  id: serial("id").primaryKey(),
  monthlyPaidLeaveAccrual: real("monthly_paid_leave_accrual").default(1).notNull(),
  yearlyFloatingLeaveAllowance: real("yearly_floating_leave_allowance").default(2).notNull(),
  lastAccrualRun: timestamp("last_accrual_run"),
});

export const insertSystemSettingsSchema = createInsertSchema(systemSettings).omit({ 
  id: true,
  lastAccrualRun: true
});

// === TYPES ===
export type Leave = typeof leaves.$inferSelect;
export type InsertLeave = z.infer<typeof insertLeaveSchema>;
export type SystemSettings = typeof systemSettings.$inferSelect;
export type InsertSystemSettings = z.infer<typeof insertSystemSettingsSchema>;
export type Payslip = typeof payslips.$inferSelect;
export type SalaryRevision = typeof salaryRevisions.$inferSelect;
export type Policy = typeof policies.$inferSelect;
export type Invoice = typeof invoices.$inferSelect;
export type InvoiceItem = typeof invoiceItems.$inferSelect;
export type InvoiceSettings = typeof invoiceSettings.$inferSelect;
export type InsertInvoice = z.infer<typeof insertInvoiceSchema>;
export type InsertInvoiceSettings = z.infer<typeof insertInvoiceSettingsSchema>;

export type PayrollComponent = typeof payrollComponents.$inferSelect;
export type PayrollRecord = typeof payrollRecords.$inferSelect;

export type CreateLeaveRequest = InsertLeave;
export type UpdateUserRequest = Partial<Pick<User, "isAdmin" | "paidLeaveBalance" | "floatingLeaveBalance" | "employeeId" | "firstName" | "lastName" | "email" | "dateOfJoining" | "designation" | "department" | "uan">>;

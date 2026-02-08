import { pgTable, text, serial, real, timestamp, date, varchar } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";
import { users } from "./models/auth";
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

export const invoices = pgTable("invoices", {
  id: serial("id").primaryKey(),
  invoiceNumber: varchar("invoice_number").notNull().unique(),
  date: date("date").notNull(),
  dueDate: date("due_date").notNull(),
  customerName: varchar("customer_name").notNull(),
  customerEmail: varchar("customer_email"),
  customerAddress: text("customer_address"),
  orderNumber: varchar("order_number"),
  status: text("status", { enum: invoiceStatuses }).notNull().default("DRAFT"),
  currency: varchar("currency").notNull().default("INR"),
  subtotal: real("subtotal").notNull().default(0),
  taxRate: real("tax_rate").notNull().default(0),
  taxAmount: real("tax_amount").notNull().default(0),
  discount: real("discount").notNull().default(0),
  total: real("total").notNull().default(0),
  notes: text("notes"),
  terms: text("terms"),
  createdAt: timestamp("created_at").defaultNow(),
});

export const invoiceItems = pgTable("invoice_items", {
  id: serial("id").primaryKey(),
  invoiceId: serial("invoice_id").references(() => invoices.id, { onDelete: 'cascade' }),
  description: varchar("description").notNull(),
  quantity: real("quantity").notNull().default(1),
  rate: real("rate").notNull().default(0),
  amount: real("amount").notNull().default(0),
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
  status: invoiceStatusEnum.optional(),
  currency: z.string().default("INR"),
  taxRate: z.number().min(0).optional(),
  discount: z.number().min(0).optional(),
  items: z.array(z.object({
    description: z.string().min(1),
    quantity: z.number().min(0),
    rate: z.number().min(0),
  })).min(1),
});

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
export type InsertInvoice = z.infer<typeof insertInvoiceSchema>;

export type CreateLeaveRequest = InsertLeave;
export type UpdateUserRequest = Partial<Pick<User, "isAdmin" | "paidLeaveBalance" | "floatingLeaveBalance" | "employeeId" | "firstName" | "lastName" | "email">>;

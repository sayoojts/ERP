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

export type CreateLeaveRequest = InsertLeave;
export type UpdateUserRequest = Partial<Pick<User, "isAdmin" | "paidLeaveBalance" | "floatingLeaveBalance" | "employeeId" | "firstName" | "lastName" | "email">>;

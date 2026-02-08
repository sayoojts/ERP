import { pgTable, text, serial, integer, timestamp, date, varchar } from "drizzle-orm/pg-core";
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
  date: date("date").notNull(), // Using date type for leave dates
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
}));

export const insertLeaveSchema = createInsertSchema(leaves).omit({ 
  id: true, 
  createdAt: true 
}).extend({
  type: leaveTypeEnum,
  date: z.coerce.date().transform(d => d.toISOString().split('T')[0]), // Normalize to YYYY-MM-DD
});

// === SYSTEM SETTINGS ===
export const systemSettings = pgTable("system_settings", {
  id: serial("id").primaryKey(),
  monthlyPaidLeaveAccrual: integer("monthly_paid_leave_accrual").default(1).notNull(),
  yearlyFloatingLeaveAllowance: integer("yearly_floating_leave_allowance").default(2).notNull(),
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

export type CreateLeaveRequest = InsertLeave;
export type UpdateUserRequest = Partial<Pick<User, "isAdmin" | "paidLeaveBalance" | "floatingLeaveBalance">>;

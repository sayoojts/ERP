import { db } from "./db";
import { eq, desc, sql, and } from "drizzle-orm";
import {
  users, leaves, systemSettings, payslips, salaryRevisions,
  type User, type Leave, type SystemSettings, type Payslip, type SalaryRevision,
  type InsertLeave, type UpdateUserRequest, type InsertSystemSettings,
  type CreateLeaveRequest
} from "@shared/schema";

export interface IStorage {
  getUsers(): Promise<User[]>;
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  getUserByEmployeeId(employeeId: string): Promise<User | undefined>;
  createUser(data: { username: string; password: string; employeeId?: string; firstName?: string; lastName?: string; email?: string; isAdmin?: boolean }): Promise<User>;
  updateUser(id: string, updates: UpdateUserRequest): Promise<User>;
  updateUserPassword(id: string, hashedPassword: string): Promise<void>;
  deleteUser(id: string): Promise<void>;

  getLeaves(userId?: string): Promise<(Leave & { user?: User })[]>;
  createLeave(leave: CreateLeaveRequest): Promise<Leave>;
  deleteLeave(id: number): Promise<void>;

  getSettings(): Promise<SystemSettings>;
  updateSettings(settings: InsertSystemSettings): Promise<SystemSettings>;

  processMonthlyAccrual(): Promise<void>;
  resetYearlyFloatingLeave(): Promise<void>;

  getPayslips(userId?: string): Promise<(Payslip & { user?: Omit<User, 'password'> })[]>;
  createPayslip(data: { userId: string; title: string; month: string; year: string; fileName: string; fileData: string; mimeType: string }): Promise<Payslip>;
  getPayslip(id: number): Promise<Payslip | undefined>;
  deletePayslip(id: number): Promise<void>;

  getSalaryRevisions(userId?: string): Promise<(SalaryRevision & { user?: Omit<User, 'password'> })[]>;
  createSalaryRevision(data: { userId: string; title: string; effectiveDate: string; fileName: string; fileData: string; mimeType: string }): Promise<SalaryRevision>;
  getSalaryRevision(id: number): Promise<SalaryRevision | undefined>;
  deleteSalaryRevision(id: number): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getUsers(): Promise<User[]> {
    return await db.select().from(users).orderBy(desc(users.createdAt));
  }

  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.username, username));
    return user;
  }

  async getUserByEmployeeId(employeeId: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.employeeId, employeeId));
    return user;
  }

  async createUser(data: { username: string; password: string; employeeId?: string; firstName?: string; lastName?: string; email?: string; isAdmin?: boolean }): Promise<User> {
    const [user] = await db.insert(users).values({
      username: data.username,
      password: data.password,
      employeeId: data.employeeId || null,
      firstName: data.firstName || null,
      lastName: data.lastName || null,
      email: data.email || null,
      isAdmin: data.isAdmin || false,
    }).returning();
    return user;
  }

  async updateUser(id: string, updates: UpdateUserRequest): Promise<User> {
    const [updated] = await db
      .update(users)
      .set({ ...updates, updatedAt: new Date() })
      .where(eq(users.id, id))
      .returning();

    if (!updated) throw new Error("User not found");
    return updated;
  }

  async updateUserPassword(id: string, hashedPassword: string): Promise<void> {
    await db
      .update(users)
      .set({ password: hashedPassword, updatedAt: new Date() })
      .where(eq(users.id, id));
  }

  async deleteUser(id: string): Promise<void> {
    await db.delete(users).where(eq(users.id, id));
  }

  async getLeaves(userId?: string): Promise<(Leave & { user?: User })[]> {
    if (userId) {
      return await db.select().from(leaves).where(eq(leaves.userId, userId)).orderBy(desc(leaves.date));
    }

    const result = await db.select({
      leave: leaves,
      user: users,
    })
      .from(leaves)
      .leftJoin(users, eq(leaves.userId, users.id))
      .orderBy(desc(leaves.date));

    return result.map(({ leave, user }) => ({ ...leave, user: user || undefined }));
  }

  async createLeave(leave: CreateLeaveRequest): Promise<Leave> {
    return await db.transaction(async (tx) => {
      const [user] = await tx.select().from(users).where(eq(users.id, leave.userId));
      if (!user) throw new Error("User not found");

      if (leave.type === "PAID") {
        if (user.paidLeaveBalance < 1) {
          throw new Error("Insufficient Paid Leave Balance");
        }
        await tx.update(users)
          .set({ paidLeaveBalance: user.paidLeaveBalance - 1 })
          .where(eq(users.id, user.id));
      } else if (leave.type === "FLOATING") {
        if (user.floatingLeaveBalance < 1) {
          throw new Error("Insufficient Floating Leave Balance");
        }
        await tx.update(users)
          .set({ floatingLeaveBalance: user.floatingLeaveBalance - 1 })
          .where(eq(users.id, user.id));
      }

      const [createdLeave] = await tx.insert(leaves).values(leave).returning();
      return createdLeave;
    });
  }

  async deleteLeave(id: number): Promise<void> {
    await db.transaction(async (tx) => {
      const [leave] = await tx.select().from(leaves).where(eq(leaves.id, id));
      if (!leave) return;

      const [user] = await tx.select().from(users).where(eq(users.id, leave.userId));
      if (user) {
        if (leave.type === "PAID") {
          await tx.update(users)
            .set({ paidLeaveBalance: user.paidLeaveBalance + 1 })
            .where(eq(users.id, user.id));
        } else if (leave.type === "FLOATING") {
          await tx.update(users)
            .set({ floatingLeaveBalance: user.floatingLeaveBalance + 1 })
            .where(eq(users.id, user.id));
        }
      }

      await tx.delete(leaves).where(eq(leaves.id, id));
    });
  }

  async getSettings(): Promise<SystemSettings> {
    const [settings] = await db.select().from(systemSettings).limit(1);
    if (settings) return settings;

    const [newSettings] = await db.insert(systemSettings).values({}).returning();
    return newSettings;
  }

  async updateSettings(updates: InsertSystemSettings): Promise<SystemSettings> {
    const current = await this.getSettings();

    const [updated] = await db
      .update(systemSettings)
      .set(updates)
      .where(eq(systemSettings.id, current.id))
      .returning();
    return updated;
  }

  async processMonthlyAccrual(): Promise<void> {
    const settings = await this.getSettings();
    const accrualAmount = settings.monthlyPaidLeaveAccrual;
    await db.update(users).set({
      paidLeaveBalance: sql`${users.paidLeaveBalance} + ${accrualAmount}`
    });
  }

  async resetYearlyFloatingLeave(): Promise<void> {
    const settings = await this.getSettings();
    const allowance = settings.yearlyFloatingLeaveAllowance;
    await db.update(users).set({
      floatingLeaveBalance: allowance
    });
  }

  // === PAYSLIPS ===
  async getPayslips(userId?: string): Promise<(Payslip & { user?: Omit<User, 'password'> })[]> {
    if (userId) {
      return await db.select().from(payslips).where(eq(payslips.userId, userId)).orderBy(desc(payslips.uploadedAt));
    }

    const result = await db.select({
      payslip: payslips,
      user: users,
    })
      .from(payslips)
      .leftJoin(users, eq(payslips.userId, users.id))
      .orderBy(desc(payslips.uploadedAt));

    return result.map(({ payslip, user }) => {
      if (user) {
        const { password: _, ...safeUser } = user;
        return { ...payslip, user: safeUser };
      }
      return payslip;
    });
  }

  async createPayslip(data: { userId: string; title: string; month: string; year: string; fileName: string; fileData: string; mimeType: string }): Promise<Payslip> {
    const [payslip] = await db.insert(payslips).values(data).returning();
    return payslip;
  }

  async getPayslip(id: number): Promise<Payslip | undefined> {
    const [payslip] = await db.select().from(payslips).where(eq(payslips.id, id));
    return payslip;
  }

  async deletePayslip(id: number): Promise<void> {
    await db.delete(payslips).where(eq(payslips.id, id));
  }

  // === SALARY REVISIONS ===
  async getSalaryRevisions(userId?: string): Promise<(SalaryRevision & { user?: Omit<User, 'password'> })[]> {
    if (userId) {
      return await db.select().from(salaryRevisions).where(eq(salaryRevisions.userId, userId)).orderBy(desc(salaryRevisions.uploadedAt));
    }

    const result = await db.select({
      revision: salaryRevisions,
      user: users,
    })
      .from(salaryRevisions)
      .leftJoin(users, eq(salaryRevisions.userId, users.id))
      .orderBy(desc(salaryRevisions.uploadedAt));

    return result.map(({ revision, user }) => {
      if (user) {
        const { password: _, ...safeUser } = user;
        return { ...revision, user: safeUser };
      }
      return revision;
    });
  }

  async createSalaryRevision(data: { userId: string; title: string; effectiveDate: string; fileName: string; fileData: string; mimeType: string }): Promise<SalaryRevision> {
    const [revision] = await db.insert(salaryRevisions).values(data).returning();
    return revision;
  }

  async getSalaryRevision(id: number): Promise<SalaryRevision | undefined> {
    const [revision] = await db.select().from(salaryRevisions).where(eq(salaryRevisions.id, id));
    return revision;
  }

  async deleteSalaryRevision(id: number): Promise<void> {
    await db.delete(salaryRevisions).where(eq(salaryRevisions.id, id));
  }
}

export const storage = new DatabaseStorage();

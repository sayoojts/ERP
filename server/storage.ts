import { db } from "./db";
import { eq, desc, and } from "drizzle-orm";
import { 
  users, leaves, systemSettings,
  type User, type Leave, type SystemSettings,
  type InsertLeave, type UpdateUserRequest, type InsertSystemSettings,
  type CreateLeaveRequest
} from "@shared/schema";

export interface IStorage {
  // User Operations (Admin)
  getUsers(): Promise<User[]>;
  getUser(id: string): Promise<User | undefined>;
  updateUser(id: string, updates: UpdateUserRequest): Promise<User>;
  deleteUser(id: string): Promise<void>;

  // Leave Operations
  getLeaves(userId?: string): Promise<(Leave & { user?: User })[]>;
  createLeave(leave: CreateLeaveRequest): Promise<Leave>;
  deleteLeave(id: number): Promise<void>;

  // Settings Operations
  getSettings(): Promise<SystemSettings>;
  updateSettings(settings: InsertSystemSettings): Promise<SystemSettings>;
  
  // Accrual Operations
  processMonthlyAccrual(): Promise<void>;
  resetYearlyFloatingLeave(): Promise<void>;
}

export class DatabaseStorage implements IStorage {
  async getUsers(): Promise<User[]> {
    return await db.select().from(users).orderBy(desc(users.createdAt));
  }

  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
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

  async deleteUser(id: string): Promise<void> {
    await db.delete(users).where(eq(users.id, id));
  }

  async getLeaves(userId?: string): Promise<(Leave & { user?: User })[]> {
    if (userId) {
      return await db.select().from(leaves).where(eq(leaves.userId, userId)).orderBy(desc(leaves.date));
    }
    
    // For admin view, join with users to get names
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
      // 1. Get user to check balance
      const [user] = await tx.select().from(users).where(eq(users.id, leave.userId));
      if (!user) throw new Error("User not found");

      // 2. Check and deduct balance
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

      // 3. Create leave record
      const [createdLeave] = await tx.insert(leaves).values(leave).returning();
      return createdLeave;
    });
  }

  async deleteLeave(id: number): Promise<void> {
    await db.transaction(async (tx) => {
      // 1. Get leave to refund balance
      const [leave] = await tx.select().from(leaves).where(eq(leaves.id, id));
      if (!leave) return; // Already deleted or not found

      // 2. Refund balance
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

      // 3. Delete record
      await tx.delete(leaves).where(eq(leaves.id, id));
    });
  }

  async getSettings(): Promise<SystemSettings> {
    const [settings] = await db.select().from(systemSettings).limit(1);
    if (settings) return settings;

    // Create default settings if not exist
    const [newSettings] = await db.insert(systemSettings).values({}).returning();
    return newSettings;
  }

  async updateSettings(updates: InsertSystemSettings): Promise<SystemSettings> {
    // Ensure settings exist first
    await this.getSettings();
    
    // Update the singleton row (id: 1 assuming sequence starts at 1, or just update all)
    // Safest is to get the ID from getSettings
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

    await db.execute(
      // Increment paid leave balance for ALL users
      // Simple SQL update
      // "UPDATE users SET paid_leave_balance = paid_leave_balance + $1"
       // Drizzle equivalent:
       // db.update(users).set({ paidLeaveBalance: sql`${users.paidLeaveBalance} + ${accrualAmount}` })
       // But let's verify syntax
       undefined
    );
    // Note: Drizzle raw sql needed for column increment
    const { sql } = await import("drizzle-orm");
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
}

export const storage = new DatabaseStorage();

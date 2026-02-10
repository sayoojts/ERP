import { db } from "./db";
import { eq, desc, sql, and } from "drizzle-orm";
import {
  users, leaves, systemSettings, payslips, salaryRevisions, policies, invoices, invoiceItems, invoiceSettings,
  payrollComponents, payrollRecords,
  type User, type Leave, type SystemSettings, type Payslip, type SalaryRevision,
  type Policy, type Invoice, type InvoiceItem, type InvoiceSettings,
  type InsertLeave, type UpdateUserRequest, type InsertSystemSettings, type InsertInvoiceSettings,
  type CreateLeaveRequest, type PayrollComponent, type PayrollRecord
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

  getPolicies(): Promise<Policy[]>;
  createPolicy(data: { title: string; fileName: string; fileData: string; mimeType: string }): Promise<Policy>;
  getPolicy(id: number): Promise<Policy | undefined>;
  deletePolicy(id: number): Promise<void>;

  getInvoices(): Promise<Invoice[]>;
  getInvoice(id: number): Promise<(Invoice & { items: InvoiceItem[] }) | undefined>;
  createInvoice(data: {
    date: string; dueDate: string; customerName: string; customerEmail?: string;
    customerAddress?: string; invoiceNumber?: string; paymentTerms?: string; status?: string; currency?: string;
    taxRate?: number; discount?: number; notes?: string; terms?: string; signatureRequired?: boolean;
    items: { description: string; hsnSac?: string; quantity: number; rate: number }[];
  }): Promise<Invoice & { items: InvoiceItem[] }>;
  updateInvoice(id: number, data: {
    date?: string; dueDate?: string; customerName?: string; customerEmail?: string;
    customerAddress?: string; invoiceNumber?: string; paymentTerms?: string; status?: string; currency?: string;
    taxRate?: number; discount?: number; notes?: string; terms?: string; signatureRequired?: boolean;
    items?: { description: string; hsnSac?: string; quantity: number; rate: number }[];
  }): Promise<Invoice & { items: InvoiceItem[] }>;
  deleteInvoice(id: number): Promise<void>;
  getLastInvoiceNotesTerms(): Promise<{ notes: string | null; terms: string | null }>;

  getInvoiceSettings(): Promise<InvoiceSettings>;
  updateInvoiceSettings(data: InsertInvoiceSettings): Promise<InvoiceSettings>;

  getPayrollComponents(userId: string): Promise<PayrollComponent[]>;
  setPayrollComponents(userId: string, components: { name: string; category: string; monthlyAmount: number }[]): Promise<PayrollComponent[]>;

  getPayrollRecord(userId: string, month: string, year: string): Promise<PayrollRecord | undefined>;
  getPayrollRecords(month: string, year: string): Promise<(PayrollRecord & { user?: Omit<User, 'password'> })[]>;
  upsertPayrollRecord(data: { userId: string; month: string; year: string; lopDays: number; daysInMonth: number; paidDays: number; payDate?: string; components: string; grossEarnings: number; totalDeductions: number; netPay: number; published?: boolean }): Promise<PayrollRecord>;

  upsertPayslip(data: { userId: string; title: string; month: string; year: string; fileName: string; fileData: string; mimeType: string }): Promise<Payslip>;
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

  // === POLICIES ===
  async getPolicies(): Promise<Policy[]> {
    return await db.select().from(policies).orderBy(desc(policies.uploadedAt));
  }

  async createPolicy(data: { title: string; fileName: string; fileData: string; mimeType: string }): Promise<Policy> {
    const [policy] = await db.insert(policies).values(data).returning();
    return policy;
  }

  async getPolicy(id: number): Promise<Policy | undefined> {
    const [policy] = await db.select().from(policies).where(eq(policies.id, id));
    return policy;
  }

  async deletePolicy(id: number): Promise<void> {
    await db.delete(policies).where(eq(policies.id, id));
  }

  // === INVOICES ===
  async getInvoices(): Promise<Invoice[]> {
    return await db.select().from(invoices).orderBy(desc(invoices.createdAt));
  }

  async getInvoice(id: number): Promise<(Invoice & { items: InvoiceItem[] }) | undefined> {
    const [invoice] = await db.select().from(invoices).where(eq(invoices.id, id));
    if (!invoice) return undefined;
    const items = await db.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, id));
    return { ...invoice, items };
  }

  private async generateInvoiceNumber(): Promise<string> {
    const year = new Date().getFullYear();
    const result = await db.select({ count: sql<number>`count(*)` })
      .from(invoices)
      .where(sql`EXTRACT(YEAR FROM ${invoices.createdAt}) = ${year}`);
    const count = Number(result[0]?.count || 0) + 1;
    return `INV-${year}-${String(count).padStart(4, '0')}`;
  }

  async createInvoice(data: {
    date: string; dueDate: string; customerName: string; customerEmail?: string;
    customerAddress?: string; invoiceNumber?: string; paymentTerms?: string; status?: string; currency?: string;
    taxRate?: number; discount?: number; notes?: string; terms?: string; signatureRequired?: boolean;
    items: { description: string; hsnSac?: string; quantity: number; rate: number }[];
  }): Promise<Invoice & { items: InvoiceItem[] }> {
    return await db.transaction(async (tx) => {
      const invoiceNumber = data.invoiceNumber?.trim() || await this.generateInvoiceNumber();

      const subtotal = data.items.reduce((sum, item) => sum + (item.quantity * item.rate), 0);
      const taxRate = data.taxRate || 0;
      const taxAmount = subtotal * (taxRate / 100);
      const discount = data.discount || 0;
      const total = subtotal + taxAmount - discount;

      const [invoice] = await tx.insert(invoices).values({
        invoiceNumber,
        date: data.date,
        dueDate: data.dueDate,
        customerName: data.customerName,
        customerEmail: data.customerEmail || null,
        customerAddress: data.customerAddress || null,
        paymentTerms: data.paymentTerms || "Due on Receipt",
        status: (data.status as any) || "DRAFT",
        currency: data.currency || "INR",
        subtotal,
        taxRate,
        taxAmount,
        discount,
        total,
        notes: data.notes || null,
        terms: data.terms || null,
        signatureRequired: data.signatureRequired || false,
      }).returning();

      const createdItems: InvoiceItem[] = [];
      for (const item of data.items) {
        const amount = item.quantity * item.rate;
        const [created] = await tx.insert(invoiceItems).values({
          invoiceId: invoice.id,
          description: item.description,
          hsnSac: item.hsnSac || null,
          quantity: item.quantity,
          rate: item.rate,
          amount,
        }).returning();
        createdItems.push(created);
      }

      return { ...invoice, items: createdItems };
    });
  }

  async updateInvoice(id: number, data: {
    date?: string; dueDate?: string; customerName?: string; customerEmail?: string;
    customerAddress?: string; invoiceNumber?: string; paymentTerms?: string; status?: string; currency?: string;
    taxRate?: number; discount?: number; notes?: string; terms?: string; signatureRequired?: boolean;
    items?: { description: string; hsnSac?: string; quantity: number; rate: number }[];
  }): Promise<Invoice & { items: InvoiceItem[] }> {
    return await db.transaction(async (tx) => {
      const updateFields: any = {};
      if (data.date !== undefined) updateFields.date = data.date;
      if (data.dueDate !== undefined) updateFields.dueDate = data.dueDate;
      if (data.customerName !== undefined) updateFields.customerName = data.customerName;
      if (data.customerEmail !== undefined) updateFields.customerEmail = data.customerEmail;
      if (data.customerAddress !== undefined) updateFields.customerAddress = data.customerAddress;
      if (data.invoiceNumber !== undefined && data.invoiceNumber.trim()) updateFields.invoiceNumber = data.invoiceNumber.trim();
      if (data.paymentTerms !== undefined) updateFields.paymentTerms = data.paymentTerms;
      if (data.status !== undefined) updateFields.status = data.status;
      if (data.currency !== undefined) updateFields.currency = data.currency;
      if (data.notes !== undefined) updateFields.notes = data.notes;
      if (data.terms !== undefined) updateFields.terms = data.terms;
      if (data.signatureRequired !== undefined) updateFields.signatureRequired = data.signatureRequired;

      if (data.items) {
        await tx.delete(invoiceItems).where(eq(invoiceItems.invoiceId, id));

        const subtotal = data.items.reduce((sum, item) => sum + (item.quantity * item.rate), 0);
        const taxRate = data.taxRate ?? 0;
        const taxAmount = subtotal * (taxRate / 100);
        const discount = data.discount ?? 0;
        const total = subtotal + taxAmount - discount;

        updateFields.subtotal = subtotal;
        updateFields.taxRate = taxRate;
        updateFields.taxAmount = taxAmount;
        updateFields.discount = discount;
        updateFields.total = total;

        for (const item of data.items) {
          const amount = item.quantity * item.rate;
          await tx.insert(invoiceItems).values({
            invoiceId: id,
            description: item.description,
            hsnSac: item.hsnSac || null,
            quantity: item.quantity,
            rate: item.rate,
            amount,
          });
        }
      } else if (data.taxRate !== undefined || data.discount !== undefined) {
        const existingItems = await tx.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, id));
        const subtotal = existingItems.reduce((sum, item) => sum + item.amount, 0);
        const taxRate = data.taxRate ?? 0;
        const taxAmount = subtotal * (taxRate / 100);
        const discount = data.discount ?? 0;
        updateFields.subtotal = subtotal;
        updateFields.taxRate = taxRate;
        updateFields.taxAmount = taxAmount;
        updateFields.discount = discount;
        updateFields.total = subtotal + taxAmount - discount;
      }

      if (Object.keys(updateFields).length > 0) {
        await tx.update(invoices).set(updateFields).where(eq(invoices.id, id));
      }

      const [invoice] = await tx.select().from(invoices).where(eq(invoices.id, id));
      const items = await tx.select().from(invoiceItems).where(eq(invoiceItems.invoiceId, id));

      if (!invoice) throw new Error("Invoice not found");
      return { ...invoice, items };
    });
  }

  async deleteInvoice(id: number): Promise<void> {
    await db.delete(invoices).where(eq(invoices.id, id));
  }

  async getLastInvoiceNotesTerms(): Promise<{ notes: string | null; terms: string | null }> {
    const [last] = await db.select({ notes: invoices.notes, terms: invoices.terms })
      .from(invoices)
      .orderBy(desc(invoices.createdAt))
      .limit(1);
    return last || { notes: null, terms: null };
  }

  async getInvoiceSettings(): Promise<InvoiceSettings> {
    const [settings] = await db.select().from(invoiceSettings).limit(1);
    if (settings) return settings;
    const [newSettings] = await db.insert(invoiceSettings).values({}).returning();
    return newSettings;
  }

  async updateInvoiceSettings(data: InsertInvoiceSettings): Promise<InvoiceSettings> {
    const current = await this.getInvoiceSettings();
    const [updated] = await db.update(invoiceSettings)
      .set(data)
      .where(eq(invoiceSettings.id, current.id))
      .returning();
    return updated;
  }

  // === PAYROLL COMPONENTS ===
  async getPayrollComponents(userId: string): Promise<PayrollComponent[]> {
    return await db.select().from(payrollComponents).where(eq(payrollComponents.userId, userId)).orderBy(payrollComponents.sortOrder);
  }

  async setPayrollComponents(userId: string, components: { name: string; category: string; monthlyAmount: number }[]): Promise<PayrollComponent[]> {
    await db.delete(payrollComponents).where(eq(payrollComponents.userId, userId));
    if (components.length === 0) return [];
    const values = components.map((c, i) => ({
      userId,
      name: c.name,
      category: c.category as any,
      monthlyAmount: c.monthlyAmount,
      sortOrder: i + 1,
    }));
    return await db.insert(payrollComponents).values(values).returning();
  }

  // === PAYROLL RECORDS ===
  async getPayrollRecord(userId: string, month: string, year: string): Promise<PayrollRecord | undefined> {
    const [record] = await db.select().from(payrollRecords).where(and(eq(payrollRecords.userId, userId), eq(payrollRecords.month, month), eq(payrollRecords.year, year)));
    return record;
  }

  async getPayrollRecords(month: string, year: string): Promise<(PayrollRecord & { user?: Omit<User, 'password'> })[]> {
    const result = await db.select({
      record: payrollRecords,
      user: users,
    })
      .from(payrollRecords)
      .leftJoin(users, eq(payrollRecords.userId, users.id))
      .where(and(eq(payrollRecords.month, month), eq(payrollRecords.year, year)));

    return result.map(({ record, user }) => {
      if (user) {
        const { password: _, ...safeUser } = user;
        return { ...record, user: safeUser };
      }
      return record;
    });
  }

  async upsertPayrollRecord(data: { userId: string; month: string; year: string; lopDays: number; daysInMonth: number; paidDays: number; payDate?: string; components: string; grossEarnings: number; totalDeductions: number; netPay: number; published?: boolean }): Promise<PayrollRecord> {
    const existing = await this.getPayrollRecord(data.userId, data.month, data.year);
    if (existing) {
      const [updated] = await db.update(payrollRecords).set({
        lopDays: data.lopDays,
        daysInMonth: data.daysInMonth,
        paidDays: data.paidDays,
        payDate: data.payDate,
        components: data.components,
        grossEarnings: data.grossEarnings,
        totalDeductions: data.totalDeductions,
        netPay: data.netPay,
        published: data.published ?? existing.published,
      }).where(eq(payrollRecords.id, existing.id)).returning();
      return updated;
    }
    const [created] = await db.insert(payrollRecords).values({
      ...data,
      published: data.published ?? false,
    }).returning();
    return created;
  }

  // === UPSERT PAYSLIP ===
  async upsertPayslip(data: { userId: string; title: string; month: string; year: string; fileName: string; fileData: string; mimeType: string }): Promise<Payslip> {
    const existing = await db.select().from(payslips).where(and(eq(payslips.userId, data.userId), eq(payslips.month, data.month), eq(payslips.year, data.year)));
    if (existing.length > 0) {
      const [updated] = await db.update(payslips).set({ title: data.title, fileName: data.fileName, fileData: data.fileData, mimeType: data.mimeType, uploadedAt: new Date() }).where(eq(payslips.id, existing[0].id)).returning();
      return updated;
    } else {
      const [created] = await db.insert(payslips).values(data).returning();
      return created;
    }
  }
}

export const storage = new DatabaseStorage();

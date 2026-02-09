import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { setupSession, isAuthenticated, hashPassword, comparePasswords } from "./auth";
import { api } from "@shared/routes";
import { z } from "zod";
import multer from "multer";
import nodemailer from "nodemailer";

const upload = multer({ 
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
});

async function seedAdmin() {
  const existing = await storage.getUserByUsername("admin");
  if (!existing) {
    const hashedPassword = await hashPassword("Welcome@001");
    await storage.createUser({
      username: "admin",
      password: hashedPassword,
      firstName: "Admin",
      lastName: "User",
      isAdmin: true,
    });
    console.log("Default admin user created (admin / Welcome@001)");
  }
}

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  setupSession(app);

  await seedAdmin();

  // === AUTH ROUTES ===

  app.post(api.auth.login.path, async (req, res) => {
    try {
      const { username, password } = api.auth.login.input.parse(req.body);
      const user = await storage.getUserByUsername(username);

      if (!user) {
        return res.status(401).json({ message: "Invalid username or password" });
      }

      const isValid = await comparePasswords(password, user.password);
      if (!isValid) {
        return res.status(401).json({ message: "Invalid username or password" });
      }

      req.session.userId = user.id;
      const { password: _, ...safeUser } = user;
      res.json(safeUser);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(500).json({ message: "Login failed" });
    }
  });

  app.post(api.auth.logout.path, (req, res) => {
    req.session.destroy((err) => {
      if (err) return res.status(500).json({ message: "Logout failed" });
      res.clearCookie("connect.sid");
      res.json({ message: "Logged out" });
    });
  });

  app.get(api.auth.user.path, isAuthenticated, async (req, res) => {
    const user = await storage.getUser(req.session.userId!);
    if (!user) return res.status(401).json({ message: "User not found" });
    const { password: _, ...safeUser } = user;
    res.json(safeUser);
  });

  const isAdmin = async (req: any, res: any, next: any) => {
    if (!req.session?.userId) return res.sendStatus(401);
    const user = await storage.getUser(req.session.userId);
    if (user?.isAdmin) {
      next();
    } else {
      res.status(403).json({ message: "Admin access required" });
    }
  };

  // === ACCOUNT (Self-update) ===

  app.patch(api.account.update.path, isAuthenticated, async (req, res) => {
    try {
      const input = api.account.update.input.parse(req.body);
      const userId = req.session.userId!;
      const user = await storage.getUser(userId);
      if (!user) return res.status(404).json({ message: "User not found" });

      if (input.newPassword) {
        if (!input.currentPassword) {
          return res.status(400).json({ message: "Current password is required to set a new password" });
        }
        const isValid = await comparePasswords(input.currentPassword, user.password);
        if (!isValid) {
          return res.status(400).json({ message: "Current password is incorrect" });
        }
        const hashed = await hashPassword(input.newPassword);
        await storage.updateUserPassword(userId, hashed);
      }

      const updates: any = {};
      if (input.firstName !== undefined) updates.firstName = input.firstName;
      if (input.lastName !== undefined) updates.lastName = input.lastName;

      if (Object.keys(updates).length > 0) {
        const updated = await storage.updateUser(userId, updates);
        const { password: _, ...safeUser } = updated;
        return res.json(safeUser);
      }

      const { password: _, ...safeUser } = (await storage.getUser(userId))!;
      res.json(safeUser);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(400).json({ message: "Update failed" });
    }
  });

  // === USERS API (Admin only) ===

  app.get(api.users.list.path, isAdmin, async (req, res) => {
    const allUsers = await storage.getUsers();
    const safeUsers = allUsers.map(({ password: _, ...u }) => u);
    res.json(safeUsers);
  });

  app.post(api.users.create.path, isAdmin, async (req, res) => {
    try {
      const input = api.users.create.input.parse(req.body);
      const existing = await storage.getUserByUsername(input.username);
      if (existing) {
        return res.status(400).json({ message: "Username already exists" });
      }

      if (input.employeeId) {
        const existingEmp = await storage.getUserByEmployeeId(input.employeeId);
        if (existingEmp) {
          return res.status(400).json({ message: "Employee ID already exists" });
        }
      }

      const hashedPassword = await hashPassword(input.password);
      const user = await storage.createUser({
        username: input.username,
        password: hashedPassword,
        employeeId: input.employeeId,
        firstName: input.firstName,
        lastName: input.lastName,
        email: input.email || undefined,
      });

      const { password: _, ...safeUser } = user;
      res.status(201).json(safeUser);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message, field: err.errors[0].path.join('.') });
      }
      res.status(400).json({ message: "Failed to create employee" });
    }
  });

  app.patch(api.users.update.path, isAdmin, async (req, res) => {
    const id = req.params.id;
    try {
      const input = api.users.update.input.parse(req.body);

      if (input.employeeId !== undefined) {
        const existingEmp = await storage.getUserByEmployeeId(input.employeeId);
        if (existingEmp && existingEmp.id !== id) {
          return res.status(400).json({ message: "Employee ID already exists" });
        }
      }

      const user = await storage.updateUser(id, input);
      const { password: _, ...safeUser } = user;
      res.json(safeUser);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(400).json({ message: "Invalid update data" });
    }
  });

  app.delete(api.users.delete.path, isAdmin, async (req, res) => {
    const id = req.params.id;
    await storage.deleteUser(id);
    res.status(204).send();
  });

  // === LEAVES API ===

  app.get(api.leaves.list.path, isAuthenticated, async (req, res) => {
    const user = await storage.getUser(req.session.userId!);

    if (user?.isAdmin) {
      const targetUserId = req.query.userId as string | undefined;
      const allLeaves = await storage.getLeaves(targetUserId);
      res.json(allLeaves);
    } else {
      const userLeaves = await storage.getLeaves(user?.id);
      res.json(userLeaves);
    }
  });

  app.post(api.leaves.create.path, isAuthenticated, async (req, res) => {
    try {
      const input = api.leaves.create.input.parse({
        ...req.body,
        userId: req.session.userId
      });

      const leave = await storage.createLeave(input);
      res.status(201).json(leave);
    } catch (err) {
      if (err instanceof Error) {
        res.status(400).json({ message: err.message });
      } else {
        res.status(400).json({ message: "Validation error" });
      }
    }
  });

  app.delete(api.leaves.delete.path, isAuthenticated, async (req, res) => {
    const leaveId = parseInt(req.params.id);
    const allLeaves = await storage.getLeaves();
    const leave = allLeaves.find(l => l.id === leaveId);

    if (!leave) return res.status(404).json({ message: "Leave not found" });

    const currentUserId = req.session.userId!;
    const user = await storage.getUser(currentUserId);

    if (user?.isAdmin || leave.userId === currentUserId) {
      await storage.deleteLeave(leaveId);
      res.status(204).send();
    } else {
      res.status(403).json({ message: "Unauthorized" });
    }
  });

  // === PAYSLIPS API ===

  app.get(api.payslips.list.path, isAuthenticated, async (req, res) => {
    const user = await storage.getUser(req.session.userId!);
    if (user?.isAdmin) {
      const targetUserId = req.query.userId as string | undefined;
      const all = await storage.getPayslips(targetUserId);
      const safe = all.map(({ fileData, ...rest }) => rest);
      res.json(safe);
    } else {
      const userPayslips = await storage.getPayslips(user?.id);
      const safe = userPayslips.map(({ fileData, ...rest }) => rest);
      res.json(safe);
    }
  });

  app.post(api.payslips.upload.path, isAdmin, upload.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ message: "File is required" });
      const { userId, title, month, year } = req.body;
      if (!userId || !title || !month || !year) {
        return res.status(400).json({ message: "userId, title, month, and year are required" });
      }

      const fileData = req.file.buffer.toString('base64');
      const payslip = await storage.createPayslip({
        userId,
        title,
        month,
        year,
        fileName: req.file.originalname,
        fileData,
        mimeType: req.file.mimetype,
      });

      const { fileData: _, ...safe } = payslip;
      res.status(201).json(safe);
    } catch (err) {
      res.status(400).json({ message: "Upload failed" });
    }
  });

  app.get(api.payslips.download.path, isAuthenticated, async (req, res) => {
    const id = parseInt(req.params.id);
    const payslip = await storage.getPayslip(id);
    if (!payslip) return res.status(404).json({ message: "Payslip not found" });

    const user = await storage.getUser(req.session.userId!);
    if (!user?.isAdmin && payslip.userId !== req.session.userId) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    const buffer = Buffer.from(payslip.fileData, 'base64');
    res.setHeader('Content-Disposition', `attachment; filename="${payslip.fileName}"`);
    res.setHeader('Content-Type', payslip.mimeType);
    res.send(buffer);
  });

  app.delete(api.payslips.delete.path, isAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    await storage.deletePayslip(id);
    res.status(204).send();
  });

  // === SALARY REVISIONS API ===

  app.get(api.salaryRevisions.list.path, isAuthenticated, async (req, res) => {
    const user = await storage.getUser(req.session.userId!);
    if (user?.isAdmin) {
      const targetUserId = req.query.userId as string | undefined;
      const all = await storage.getSalaryRevisions(targetUserId);
      const safe = all.map(({ fileData, ...rest }) => rest);
      res.json(safe);
    } else {
      const userRevisions = await storage.getSalaryRevisions(user?.id);
      const safe = userRevisions.map(({ fileData, ...rest }) => rest);
      res.json(safe);
    }
  });

  app.post(api.salaryRevisions.upload.path, isAdmin, upload.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ message: "File is required" });
      const { userId, title, effectiveDate } = req.body;
      if (!userId || !title || !effectiveDate) {
        return res.status(400).json({ message: "userId, title, and effectiveDate are required" });
      }

      const fileData = req.file.buffer.toString('base64');
      const revision = await storage.createSalaryRevision({
        userId,
        title,
        effectiveDate,
        fileName: req.file.originalname,
        fileData,
        mimeType: req.file.mimetype,
      });

      const { fileData: _, ...safe } = revision;
      res.status(201).json(safe);
    } catch (err) {
      res.status(400).json({ message: "Upload failed" });
    }
  });

  app.get(api.salaryRevisions.download.path, isAuthenticated, async (req, res) => {
    const id = parseInt(req.params.id);
    const revision = await storage.getSalaryRevision(id);
    if (!revision) return res.status(404).json({ message: "Salary revision not found" });

    const user = await storage.getUser(req.session.userId!);
    if (!user?.isAdmin && revision.userId !== req.session.userId) {
      return res.status(403).json({ message: "Unauthorized" });
    }

    const buffer = Buffer.from(revision.fileData, 'base64');
    res.setHeader('Content-Disposition', `attachment; filename="${revision.fileName}"`);
    res.setHeader('Content-Type', revision.mimeType);
    res.send(buffer);
  });

  app.delete(api.salaryRevisions.delete.path, isAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    await storage.deleteSalaryRevision(id);
    res.status(204).send();
  });

  // === POLICIES API ===

  app.get(api.policies.list.path, isAuthenticated, async (req, res) => {
    const all = await storage.getPolicies();
    const safe = all.map(({ fileData, ...rest }) => rest);
    res.json(safe);
  });

  app.post(api.policies.upload.path, isAdmin, upload.single('file'), async (req, res) => {
    try {
      if (!req.file) return res.status(400).json({ message: "File is required" });
      const { title } = req.body;
      if (!title) return res.status(400).json({ message: "Title is required" });

      const fileData = req.file.buffer.toString('base64');
      const policy = await storage.createPolicy({
        title,
        fileName: req.file.originalname,
        fileData,
        mimeType: req.file.mimetype,
      });

      const { fileData: _, ...safe } = policy;
      res.status(201).json(safe);
    } catch (err) {
      res.status(400).json({ message: "Upload failed" });
    }
  });

  app.get(api.policies.download.path, isAuthenticated, async (req, res) => {
    const id = parseInt(req.params.id);
    const policy = await storage.getPolicy(id);
    if (!policy) return res.status(404).json({ message: "Policy not found" });

    const buffer = Buffer.from(policy.fileData, 'base64');
    res.setHeader('Content-Disposition', `attachment; filename="${policy.fileName}"`);
    res.setHeader('Content-Type', policy.mimeType);
    res.send(buffer);
  });

  app.delete(api.policies.delete.path, isAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    await storage.deletePolicy(id);
    res.status(204).send();
  });

  // === INVOICES API (Admin only) ===

  app.get(api.invoices.list.path, isAdmin, async (req, res) => {
    const all = await storage.getInvoices();
    res.json(all);
  });

  app.get(api.invoiceLastNotes.get.path, isAdmin, async (req, res) => {
    const result = await storage.getLastInvoiceNotesTerms();
    res.json(result);
  });

  app.get(api.invoices.get.path, isAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    const invoice = await storage.getInvoice(id);
    if (!invoice) return res.status(404).json({ message: "Invoice not found" });
    res.json(invoice);
  });

  app.post(api.invoices.create.path, isAdmin, async (req, res) => {
    try {
      const input = api.invoices.create.input.parse(req.body);
      const invoice = await storage.createInvoice(input);
      res.status(201).json(invoice);
    } catch (err) {
      if (err instanceof z.ZodError) {
        return res.status(400).json({ message: err.errors[0].message });
      }
      res.status(400).json({ message: "Failed to create invoice" });
    }
  });

  app.patch(api.invoices.update.path, isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const invoice = await storage.updateInvoice(id, req.body);
      res.json(invoice);
    } catch (err) {
      if (err instanceof Error && err.message === "Invoice not found") {
        return res.status(404).json({ message: "Invoice not found" });
      }
      res.status(400).json({ message: "Failed to update invoice" });
    }
  });

  app.delete(api.invoices.delete.path, isAdmin, async (req, res) => {
    const id = parseInt(req.params.id);
    await storage.deleteInvoice(id);
    res.status(204).send();
  });

  // === INVOICE SETTINGS API ===

  app.get(api.invoiceSettings.get.path, isAdmin, async (req, res) => {
    const settings = await storage.getInvoiceSettings();
    res.json(settings);
  });

  app.put(api.invoiceSettings.update.path, isAdmin, async (req, res) => {
    try {
      const settings = await storage.updateInvoiceSettings(req.body);
      res.json(settings);
    } catch (err) {
      res.status(400).json({ message: "Failed to update invoice settings" });
    }
  });

  // === SEND INVOICE EMAIL ===

  app.post("/api/invoices/:id/send-email", isAdmin, async (req, res) => {
    try {
      const id = parseInt(req.params.id);
      const invoice = await storage.getInvoice(id);
      if (!invoice) return res.status(404).json({ message: "Invoice not found" });

      const { to, subject, body, pdfBase64 } = req.body;
      if (!to || !subject) {
        return res.status(400).json({ message: "To and Subject are required" });
      }

      const smtpHost = process.env.SMTP_HOST;
      const smtpPort = parseInt(process.env.SMTP_PORT || "587");
      const smtpUser = process.env.SMTP_USER;
      const smtpPass = process.env.SMTP_PASS;
      const fromEmail = process.env.SMTP_FROM || smtpUser;

      if (!smtpHost || !smtpUser || !smtpPass) {
        return res.status(500).json({ message: "SMTP settings not configured. Please set SMTP_HOST, SMTP_USER, and SMTP_PASS environment variables." });
      }

      const transporter = nodemailer.createTransport({
        host: smtpHost,
        port: smtpPort,
        secure: smtpPort === 465,
        auth: { user: smtpUser, pass: smtpPass },
      });

      const mailOptions: any = {
        from: fromEmail,
        to,
        subject,
        html: body,
      };

      if (pdfBase64) {
        mailOptions.attachments = [{
          filename: `${invoice.invoiceNumber}.pdf`,
          content: Buffer.from(pdfBase64, "base64"),
          contentType: "application/pdf",
        }];
      }

      await transporter.sendMail(mailOptions);

      await storage.updateInvoice(id, { status: "SENT" });

      res.json({ message: "Email sent successfully" });
    } catch (err: any) {
      console.error("Email send error:", err);
      res.status(500).json({ message: err.message || "Failed to send email" });
    }
  });

  // === SETTINGS API ===

  app.get(api.settings.get.path, isAuthenticated, async (req, res) => {
    const settings = await storage.getSettings();
    res.json(settings);
  });

  app.put(api.settings.update.path, isAdmin, async (req, res) => {
    try {
      const input = api.settings.update.input.parse(req.body);
      const settings = await storage.updateSettings(input);
      res.json(settings);
    } catch (err) {
      res.status(400).json({ message: "Validation error" });
    }
  });

  // === PAYROLL API ===

  app.get("/api/payroll/components/:userId", isAdmin, async (req, res) => {
    const components = await storage.getPayrollComponents(req.params.userId);
    res.json(components);
  });

  app.put("/api/payroll/components/:userId", isAdmin, async (req, res) => {
    try {
      const schema = z.array(z.object({
        name: z.string().min(1),
        category: z.enum(["LOP_CREDIT", "FIXED_CREDIT", "FIXED_DEDUCTION"]),
        monthlyAmount: z.number().min(0),
      }));
      const components = schema.parse(req.body);
      const result = await storage.setPayrollComponents(req.params.userId, components);
      res.json(result);
    } catch (err) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(400).json({ message: "Failed to save components" });
    }
  });

  app.get("/api/payroll/records", isAdmin, async (req, res) => {
    const { month, year } = req.query as { month: string; year: string };
    if (!month || !year) return res.status(400).json({ message: "Month and year required" });
    const records = await storage.getPayrollRecords(month, year);
    res.json(records);
  });

  app.get("/api/payroll/record/:userId", isAdmin, async (req, res) => {
    const { month, year } = req.query as { month: string; year: string };
    if (!month || !year) return res.status(400).json({ message: "Month and year required" });
    const record = await storage.getPayrollRecord(req.params.userId, month, year);
    res.json(record || null);
  });

  app.post("/api/payroll/record", isAdmin, async (req, res) => {
    try {
      const schema = z.object({
        userId: z.string(),
        month: z.string(),
        year: z.string(),
        lopDays: z.number().min(0),
        daysInMonth: z.number().min(1),
        paidDays: z.number().min(0),
        payDate: z.string().optional(),
        components: z.string(),
        grossEarnings: z.number(),
        totalDeductions: z.number(),
        netPay: z.number(),
        published: z.boolean().optional(),
      });
      const data = schema.parse(req.body);
      const record = await storage.upsertPayrollRecord(data);
      res.json(record);
    } catch (err) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(400).json({ message: "Failed to save payroll record" });
    }
  });

  app.post("/api/payroll/publish", isAdmin, async (req, res) => {
    try {
      const schema = z.object({
        userId: z.string(),
        month: z.string(),
        year: z.string(),
        title: z.string(),
        fileName: z.string(),
        fileData: z.string(),
        mimeType: z.string(),
      });
      const data = schema.parse(req.body);
      const payslip = await storage.upsertPayslip(data);

      const existingRecord = await storage.getPayrollRecord(data.userId, data.month, data.year);
      if (existingRecord) {
        await storage.upsertPayrollRecord({
          userId: data.userId,
          month: data.month,
          year: data.year,
          lopDays: existingRecord.lopDays,
          daysInMonth: existingRecord.daysInMonth,
          paidDays: existingRecord.paidDays,
          payDate: existingRecord.payDate ?? undefined,
          components: existingRecord.components,
          grossEarnings: existingRecord.grossEarnings,
          totalDeductions: existingRecord.totalDeductions,
          netPay: existingRecord.netPay,
          published: true,
        });
      }

      res.json(payslip);
    } catch (err) {
      if (err instanceof z.ZodError) return res.status(400).json({ message: err.errors[0].message });
      res.status(400).json({ message: "Failed to publish payslip" });
    }
  });

  // === ACCRUAL TRIGGERS (Admin Only) ===
  app.post("/api/admin/run-accrual", isAdmin, async (req, res) => {
    await storage.processMonthlyAccrual();
    res.json({ message: "Accrual processed" });
  });

  app.post("/api/admin/reset-floating", isAdmin, async (req, res) => {
    await storage.resetYearlyFloatingLeave();
    res.json({ message: "Floating leave reset" });
  });

  return httpServer;
}

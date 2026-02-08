import type { Express } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { setupSession, isAuthenticated, hashPassword, comparePasswords } from "./auth";
import { api } from "@shared/routes";
import { z } from "zod";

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

  // Middleware to check for Admin
  const isAdmin = async (req: any, res: any, next: any) => {
    if (!req.session?.userId) return res.sendStatus(401);
    const user = await storage.getUser(req.session.userId);
    if (user?.isAdmin) {
      next();
    } else {
      res.status(403).json({ message: "Admin access required" });
    }
  };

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

      const hashedPassword = await hashPassword(input.password);
      const user = await storage.createUser({
        username: input.username,
        password: hashedPassword,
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
      const user = await storage.updateUser(id, input);
      const { password: _, ...safeUser } = user;
      res.json(safeUser);
    } catch (err) {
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

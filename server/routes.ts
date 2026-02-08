import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { setupAuth, registerAuthRoutes, isAuthenticated } from "./replit_integrations/auth";
import { api } from "@shared/routes";
import { z } from "zod";

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  // Setup Auth First
  await setupAuth(app);
  registerAuthRoutes(app);

  // Middleware to check for Admin
  const isAdmin = async (req: any, res: any, next: any) => {
    if (!req.isAuthenticated()) return res.sendStatus(401);
    const user = await storage.getUser(req.user.claims.sub);
    if (user?.isAdmin) {
      next();
    } else {
      res.status(403).json({ message: "Admin access required" });
    }
  };

  // === USERS API ===
  
  // List Users (Admin only)
  app.get(api.users.list.path, isAdmin, async (req, res) => {
    const users = await storage.getUsers();
    res.json(users);
  });

  // Update User (Admin only)
  app.patch(api.users.update.path, isAdmin, async (req, res) => {
    const id = req.params.id;
    try {
      const input = api.users.update.input.parse(req.body);
      const user = await storage.updateUser(id, input);
      res.json(user);
    } catch (err) {
      res.status(400).json({ message: "Invalid update data" });
    }
  });

  // Delete User (Admin only)
  app.delete(api.users.delete.path, isAdmin, async (req, res) => {
    const id = req.params.id;
    await storage.deleteUser(id);
    res.status(204).send();
  });

  // === LEAVES API ===

  // List Leaves (Admin sees all, User sees own)
  app.get(api.leaves.list.path, isAuthenticated, async (req, res) => {
    const user = await storage.getUser((req.user as any).claims.sub);
    
    if (user?.isAdmin) {
      // Admin can filter by userId if provided, or see all
      const targetUserId = req.query.userId as string | undefined;
      const leaves = await storage.getLeaves(targetUserId);
      res.json(leaves);
    } else {
      // Regular user sees only their own
      const leaves = await storage.getLeaves(user?.id);
      res.json(leaves);
    }
  });

  // Create Leave (Any authenticated user)
  app.post(api.leaves.create.path, isAuthenticated, async (req, res) => {
    try {
      // Force userId to be the current user
      const input = api.leaves.create.input.parse({
        ...req.body,
        userId: (req.user as any).claims.sub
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

  // Delete Leave (Cancel)
  app.delete(api.leaves.delete.path, isAuthenticated, async (req, res) => {
    // Only Admin or the owner can delete
    const leaveId = parseInt(req.params.id);
    // TODO: Ideally check ownership. For now, assuming UI handles it or Admin deletes.
    // Let's check ownership
    const leaves = await storage.getLeaves(); 
    const leave = leaves.find(l => l.id === leaveId);
    
    if (!leave) return res.status(404).json({ message: "Leave not found" });
    
    const currentUser = (req.user as any).claims.sub;
    const user = await storage.getUser(currentUser);
    
    if (user?.isAdmin || leave.userId === currentUser) {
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

  // === ACCRUAL MANUAL TRIGGER (Admin Only) ===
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

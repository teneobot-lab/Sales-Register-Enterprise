import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { db } from "@workspace/db";
import { usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export interface AuthRequest extends Request {
  user?: { id: number; name: string; email: string; role: string; branchId: number | null };
}

const JWT_SECRET = process.env.SESSION_SECRET ?? "kasirpro-dev-secret-change-in-prod";

export function signToken(userId: number): string {
  return jwt.sign({ sub: userId }, JWT_SECRET, { expiresIn: "7d" });
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith("Bearer ")) {
    res.status(401).json({ error: "Unauthorized" });
    return;
  }
  const token = authHeader.slice(7);

  let userId: number;
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub: number | string };
    userId = Number(payload.sub);
    if (!userId || isNaN(userId)) {
      res.status(401).json({ error: "Invalid token" });
      return;
    }
  } catch {
    res.status(401).json({ error: "Invalid or expired token" });
    return;
  }

  db.select().from(usersTable).where(eq(usersTable.id, userId)).limit(1).then(([user]) => {
    if (!user || !user.isActive) {
      res.status(401).json({ error: "User not found or inactive" });
      return;
    }
    req.user = { id: user.id, name: user.name, email: user.email, role: user.role, branchId: user.branchId };
    next();
  }).catch(() => {
    res.status(500).json({ error: "Auth error" });
  });
}

export function requireRole(...roles: string[]) {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) { res.status(401).json({ error: "Unauthorized" }); return; }
    if (!roles.includes(req.user.role)) {
      res.status(403).json({ error: "Forbidden: insufficient role" });
      return;
    }
    next();
  };
}

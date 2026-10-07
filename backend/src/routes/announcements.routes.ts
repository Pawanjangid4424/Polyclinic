/**
 * routes/announcements.routes.ts - NOTICES API (mounted at /api/announcements).
 *
 *   GET    /     every logged-in user reads the notices (newest first)
 *   POST   /     admin posts a notice
 *   DELETE /:id  admin deletes a notice
 * After a change, every connected user is told to refresh (publish to all).
 * Middleware used in routes: authenticate (logged in), authorize(role) (allowed role),
 * validateBody (input rules), asyncHandler (error forwarding), publish (live updates).
 */

import { Router } from "express";
import { Announcement } from "../models/Announcement";
import { asyncHandler } from "../utils/asyncHandler";
import { publish } from "../utils/realtime";
import { ApiError } from "../utils/ApiError";
import { authenticate, authorize } from "../middleware/auth";
import { validateBody } from "../middleware/validate";
import { announcementSchema } from "../validation/schemas";

const router = Router();

// GET /api/announcements -> any authenticated user sees notices
router.get(
  "/",
  authenticate,
  asyncHandler(async (_req, res) => {
    const items = await Announcement.find()
      .populate("postedBy", "name role")
      .sort({ createdAt: -1 });
    res.json(items);
  })
);

// POST /api/announcements -> admin posts a notice
router.post(
  "/",
  authenticate,
  authorize("admin"),
  validateBody(announcementSchema),
  asyncHandler(async (req, res) => {
    const item = await Announcement.create({
      ...req.body,
      postedBy: req.user!.id,
    });
    const populated = await item.populate("postedBy", "name role");
    publish(["announcements"], { all: true });
    res.status(201).json(populated);
  })
);

// DELETE /api/announcements/:id -> admin removes a notice
router.delete(
  "/:id",
  authenticate,
  authorize("admin"),
  asyncHandler(async (req, res) => {
    const item = await Announcement.findByIdAndDelete(req.params.id);
    if (!item) throw new ApiError(404, "Announcement not found");
    publish(["announcements"], { all: true });
    res.json({ message: "Announcement removed" });
  })
);

export default router;

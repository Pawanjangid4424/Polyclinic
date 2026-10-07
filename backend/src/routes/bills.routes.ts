/**
 * routes/bills.routes.ts - BILLS API (mounted at /api/bills).
 *
 *   GET   /mine     the patient's bills (with appointment, doctor and slot)
 *   GET   /         all bills (admin)
 *   PATCH /:id/pay  mark a bill as paid (simulated payment - no real payment gateway)
 * Bills themselves are created automatically in appointments.routes.ts when a visit is
 * completed.
 * Middleware used in routes: authenticate (logged in), authorize(role) (allowed role),
 * validateBody (input rules), asyncHandler (error forwarding), publish (live updates).
 */

import { Router } from "express";
import { Bill } from "../models/Bill";
import { Appointment } from "../models/Appointment";
import { asyncHandler } from "../utils/asyncHandler";
import { publish } from "../utils/realtime";
import { ApiError } from "../utils/ApiError";
import { authenticate, authorize } from "../middleware/auth";
import { resolveDoctorByUser } from "../utils/resolveDoctor";

const router = Router();

/**
 * Bills do not store the patient directly, so first find the patient's appointment ids, then
 * the bills of those appointments ($in = "any of these ids"). Nested populate loads appointment
 * -> doctor -> user.
 */
// GET /api/bills/mine -> patient's bills (with appointment + doctor info)
router.get(
  "/mine",
  authenticate,
  authorize("patient"),
  asyncHandler(async (req, res) => {
    const appts = await Appointment.find({ patient: req.user!.id }).select("_id");
    const ids = appts.map((a) => a._id);
    const bills = await Bill.find({ appointment: { $in: ids } })
      .populate({
        path: "appointment",
        populate: [
          { path: "doctor", populate: { path: "user", select: "name" } },
          { path: "slot" },
        ],
      })
      .sort({ createdAt: -1 });
    res.json(bills);
  })
);

// GET /api/bills -> admin: all bills
router.get(
  "/",
  authenticate,
  authorize("admin"),
  asyncHandler(async (_req, res) => {
    const bills = await Bill.find()
      .populate({
        path: "appointment",
        populate: [
          { path: "patient", select: "name email" },
          { path: "doctor", populate: { path: "user", select: "name" } },
        ],
      })
      .sort({ createdAt: -1 });
    res.json(bills);
  })
);

/**
 * Checks: a patient may only pay their own bill, doctors may not mark bills as paid, and a bill
 * cannot be paid twice. Then status = paid with the payment time; the patient and admins
 * refresh live.
 */
// PATCH /api/bills/:id/pay -> patient pays their bill (mock payment)
router.patch(
  "/:id/pay",
  authenticate,
  asyncHandler(async (req, res) => {
    const bill = await Bill.findById(req.params.id).populate("appointment");
    if (!bill) throw new ApiError(404, "Bill not found");

    const appt = bill.appointment as unknown as { patient: { toString(): string } };
    const user = req.user!;
    if (user.role === "patient" && appt.patient.toString() !== user.id) {
      throw new ApiError(403, "Not your bill");
    }
    if (user.role === "doctor") {
      // doctors don't settle patient bills
      throw new ApiError(403, "Doctors cannot mark bills as paid");
    }
    if (bill.status === "paid") throw new ApiError(400, "Bill already paid");

    bill.status = "paid";
    bill.paidAt = new Date();
    await bill.save();
    publish(["bills", "patients"], { users: [appt.patient], roles: ["admin"] });
    res.json(bill);
  })
);

export default router;

/**
 * routes/events.routes.ts - LIVE UPDATES STREAM (mounted at /api/events).
 *
 * Server-Sent Events (SSE): the browser opens one long-lived HTTP connection and the server
 * writes small text messages into it whenever data changes. Format of one message:
 *     event: change
 *     data: {"topics":["appointments"],"at":1759...}
 *     (blank line)
 * The connection is registered in utils/realtime.ts together with the user's id and role, so
 * publish() can send each change only to the users who should see it.
 */

import { Router } from "express";
import { verifyToken, JwtPayload } from "../utils/jwt";
import { addClient } from "../utils/realtime";

const router = Router();

// GET /api/events?token=<jwt> -> Server-Sent Events stream of data changes.
// The token is passed as a query parameter because the browser's EventSource
// API cannot send an Authorization header.
router.get("/", (req, res) => {
  let payload: JwtPayload;
  try {
    payload = verifyToken(String(req.query.token ?? ""));
  } catch {
    res.status(401).json({ message: "Invalid or expired token" });
    return;
  }

  res.set({
    "Content-Type": "text/event-stream",
    "Cache-Control": "no-cache, no-transform",
    Connection: "keep-alive",
    "X-Accel-Buffering": "no", // disable proxy buffering (nginx/Render)
  });
  res.flushHeaders();
  // Ask the browser to reconnect after 3s if the connection drops.
  res.write("retry: 3000\n\n");
  res.write("event: ready\ndata: {}\n\n");

  const remove = addClient({ res, userId: payload.sub, role: payload.role });
  // Comment lines keep idle connections from being closed by proxies.
  const ping = setInterval(() => res.write(": ping\n\n"), 25000);

  req.on("close", () => {
    clearInterval(ping);
    remove();
  });
});

export default router;

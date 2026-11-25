import type { ApiRequest, ApiResponse } from "../lib/http.js";
import { createGameRoom, normalizeName, sendError, toPublicRoom } from "../lib/server.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method not allowed." });
  }

  try {
    const name = normalizeName(req.body?.name);
    const { room, token } = await createGameRoom(name);
    return res.status(201).json({ room: toPublicRoom(room, 0), token });
  } catch (error) {
    return sendError(res, error);
  }
}

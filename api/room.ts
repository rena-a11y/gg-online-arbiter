import type { ApiRequest, ApiResponse } from "../lib/http.js";
import {
  getBearerToken,
  joinGameRoom,
  normalizeCode,
  normalizeName,
  playPiece,
  readGameRoom,
  sendError,
} from "../lib/server.js";

export default async function handler(req: ApiRequest, res: ApiResponse) {
  try {
    if (req.method === "GET") {
      const code = normalizeCode(req.query.code);
      const token = getBearerToken(req.headers.authorization);
      const room = await readGameRoom(code, token);
      return res.status(200).json({ room });
    }

    if (req.method === "POST") {
      const code = normalizeCode(req.body?.code);
      if (req.body?.action === "join") {
        const name = normalizeName(req.body?.name);
        const result = await joinGameRoom(code, name);
        return res.status(200).json(result);
      }
      if (req.body?.action === "submit") {
        const token = getBearerToken(req.headers.authorization);
        const room = await playPiece(code, token, req.body?.piece);
        return res.status(200).json({ room });
      }
      return res.status(400).json({ error: "Choose a valid lobby action." });
    }

    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ error: "Method not allowed." });
  } catch (error) {
    return sendError(res, error);
  }
}

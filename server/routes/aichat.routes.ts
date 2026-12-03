import { Router } from "express";
import { getMessages, sendChatMessage } from "@/controllers/aichat.controller.js";
import { authMiddleware } from "@/middleware/authMiddleware.js";

const router = Router();

router.get("/", authMiddleware, getMessages);
router.post("/", authMiddleware, sendChatMessage);

export default router;
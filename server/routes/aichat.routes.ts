import { Router } from "express";
import { sendChatMessage } from "@/controllers/aichat.controller.js";
import { authMiddleware } from "@/middleware/authMiddleware.js";

const router = Router();

router.post("/", authMiddleware, sendChatMessage);

export default router;
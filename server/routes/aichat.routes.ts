import { Router } from "express";
import { getMessages, sendChatMessage } from "@/controllers/aiChat/customerAichat.controller.js";
import { authMiddleware } from "@/middleware/authMiddleware.js";
import {
	getSellerMessages,
	resetSellerChat,
	sendSellerChatMessage
} from "@/controllers/aiChat/sellerAiChat.controller.js";

const router = Router();

router.get("/customer", authMiddleware, getMessages);
router.post("/customer", authMiddleware, sendChatMessage);

router.get("/seller", authMiddleware, getSellerMessages);
router.post("/seller", authMiddleware, sendSellerChatMessage);
router.delete("/seller", authMiddleware, resetSellerChat);

export default router;
import { Router } from "express";
import { authMiddleware } from "@/middleware/authMiddleware.js";
import { getCustomerMessages, sendCustomerChatMessage } from "@/controllers/aiChat/customerAichat.controller.js";
import { getSellerMessages,	resetSellerChat, sendSellerChatMessage } from "@/controllers/aiChat/sellerAiChat.controller.js";

const router = Router();

router.get("/customer", authMiddleware, getCustomerMessages);
router.post("/customer", authMiddleware, sendCustomerChatMessage);

router.get("/seller", authMiddleware, getSellerMessages);
router.post("/seller", authMiddleware, sendSellerChatMessage);
router.delete("/seller", authMiddleware, resetSellerChat);

export default router;
import { Router } from "express";
import { authMiddleware } from "@/middleware/authMiddleware.js";
import { getBalance, getSellerAccountStatus } from "@/controllers/seller.controller.js";
import { getOnboardingLink } from "@/controllers/stripe.controller.js";

const router = Router();

router.get("/balance", authMiddleware, getBalance);
router.get("/status", authMiddleware, getSellerAccountStatus);
router.post("/onboarding-link", authMiddleware, getOnboardingLink);

export default router;
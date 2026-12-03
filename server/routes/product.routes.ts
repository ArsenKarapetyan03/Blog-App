import { Router } from "express";
import { authMiddleware } from "@/middleware/authMiddleware.js";
import {
	getAllProducts,
	getMyProducts,
	getProductById,
	createProduct,
	updateProduct,
	archiveProduct,
} from "@/controllers/product.controller.js";
import {
	createCheckoutSession,
	handleWebhook,
	cancelCheckoutSession,
} from "@/controllers/stripe.controller.js";

const router = Router();

router.get("/", getAllProducts);
router.get("/my", authMiddleware, getMyProducts);
router.get("/:id", getProductById);
router.post("/", authMiddleware, createProduct);
router.post("/checkout", authMiddleware, createCheckoutSession);
router.post("/webhook", handleWebhook);
router.post("/cancel", authMiddleware, cancelCheckoutSession);
router.patch("/:id", authMiddleware, updateProduct);
router.patch("/:id/archive", authMiddleware, archiveProduct);

export default router;
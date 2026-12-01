import { Router } from "express";
import postRoutes from "./post.routes.js";
import authRoutes from "./auth.routes.js";
import userRoutes from "./user.routes.js";
import commentRoutes from "./comment.routes.js";
import friendshipRoutes from "./friendship.routes.js";
import messageRoutes from "@/routes/message.routes.js";
import chatRoutes from "@/routes/chat.routes.js";
import productRoutes from "@/routes/product.routes.js";
import orderRoutes from "@/routes/order.routes.js";
import sellerRoutes from "@/routes/seller.routes.js";
import subscriptionRoutes from "@/routes/subscription.routes.js";
import aiChatRoutes from "@/routes/aichat.routes.js";

const router = Router();

router.use("/blog", postRoutes);
router.use("/auth", authRoutes);
router.use("/user", userRoutes);
router.use("/comment", commentRoutes);
router.use("/friend", friendshipRoutes);
router.use("/message", messageRoutes);
router.use("/chat", chatRoutes);
router.use("/product", productRoutes);
router.use("/order", orderRoutes);
router.use("/seller", sellerRoutes);
router.use("/subscription", subscriptionRoutes);
router.use("/ai-chat", aiChatRoutes);

export default router;
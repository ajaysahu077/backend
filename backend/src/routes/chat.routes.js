import { Router } from "express";
import { listChatMessages } from "../controllers/chat.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorizeRoles } from "../middleware/role.middleware.js";

const router = Router();

router.use(protect);
router.get("/messages", authorizeRoles("user", "admin", "superadmin"), listChatMessages);

export default router;

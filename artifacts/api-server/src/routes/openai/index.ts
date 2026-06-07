import { Router } from "express";
import conversationsRouter from "./conversations";
import messagesRouter from "./messages";
import voiceRouter from "./voice";

const router = Router();

router.use(conversationsRouter);
router.use(messagesRouter);
router.use(voiceRouter);

export default router;

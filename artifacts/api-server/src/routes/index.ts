import { Router, type IRouter } from "express";
import healthRouter from "./health";
import openaiRouter from "./openai";
import anthropicRouter from "./anthropic";
import geminiRouter from "./gemini";
import searchRouter from "./search";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/openai", openaiRouter);
router.use("/anthropic", anthropicRouter);
router.use("/gemini", geminiRouter);
router.use("/search", searchRouter);

export default router;

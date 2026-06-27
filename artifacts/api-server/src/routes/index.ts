import { Router, type IRouter } from "express";
import healthRouter from "./health";
import openaiRouter from "./openai";
import anthropicRouter from "./anthropic";
import geminiRouter from "./gemini";
import ariaRouter from "./aria";
import searchRouter from "./search";
import autoRouter from "./auto";
import ttsRouter from "./tts";
import memoriesRouter from "./memories";
import tasksRouter from "./tasks";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/openai", openaiRouter);
router.use("/anthropic", anthropicRouter);
router.use("/gemini", geminiRouter);
router.use("/aria", ariaRouter);
router.use("/search", searchRouter);
router.use("/auto", autoRouter);
router.use("/tts", ttsRouter);
router.use("/memories", memoriesRouter);
router.use("/tasks", tasksRouter);

export default router;

import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import dashboardRouter from "./dashboard";
import categoriesRouter from "./categories";
import productsRouter from "./products";
import ordersRouter from "./orders";
import customersRouter from "./customers";
import inventoryRouter from "./inventory";
import reportsRouter from "./reports";
import branchesRouter from "./branches";
import tablesRouter from "./tables";
import usersRouter from "./users";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/dashboard", dashboardRouter);
router.use("/categories", categoriesRouter);
router.use("/products", productsRouter);
router.use("/orders", ordersRouter);
router.use("/customers", customersRouter);
router.use("/inventory", inventoryRouter);
router.use("/reports", reportsRouter);
router.use("/branches", branchesRouter);
router.use("/tables", tablesRouter);
router.use("/users", usersRouter);

export default router;

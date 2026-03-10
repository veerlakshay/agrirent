import { Router } from "express";

import { adminRouter } from "./admin";
import { bookingsRouter } from "./bookings";
import { equipmentRouter } from "./equipment";
import { publicRouter } from "./public";

export const apiRouter = Router();

apiRouter.use("/equipment", equipmentRouter);
apiRouter.use("/bookings", bookingsRouter);
apiRouter.use("/public", publicRouter);
apiRouter.use("/admin", adminRouter);

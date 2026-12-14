import { Router } from "express"
import { createBooking, cancelBooking } from "../controllers/booking.controller.js"
import { verify } from "../middleware/auth.middleware.js"

const router = Router()

router.post("/", verify, createBooking)
router.delete("/:runId", verify, cancelBooking)

export default router
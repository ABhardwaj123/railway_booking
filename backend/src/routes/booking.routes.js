import { Router } from "express"
import { createBooking, cancelBooking , getMyBookings} from "../controllers/booking.controller.js"
import { verify } from "../middleware/auth.js"

const router = Router()

router.post("/", verify, createBooking)
router.delete("/:runId", verify, cancelBooking)
router.get("/", verify , getMyBookings)

export default router
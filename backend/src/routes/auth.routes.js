import { verify } from "../middleware/auth.js"
import { registerUser , loginUser , getMe } from "../controllers/auth.controller.js"
import {Router} from "express"

const router = Router()

router.post("/register" , registerUser)
router.post("/login"  , loginUser)
router.get("/me" , verify , getMe)

export default router
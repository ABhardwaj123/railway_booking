import { Router } from "express"
import { searchTrain, getRunDetails } from "../controllers/train.controller.js"

const router = Router()

router.get("/search", searchTrain)
router.get("/runs/:id", getRunDetails)

export default router
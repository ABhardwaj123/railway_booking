import express from "express"
import dotenv from 'dotenv'
import authRouter from "./src/routes/auth.routes.js"
import trainRouter from "./src/routes/train.routes.js"
import bookingRouter from "./src/routes/booking.routes.js"


dotenv.config()

const app = express()

const PORT = process.env.PORT || 3000


app.use(express.json())

app.use("/api/auth", authRouter)
app.use("/api/trains" , trainRouter)
app.use("/api/bookings" ,bookingRouter)

app.get("/" , (req , res) => {
    res.status(200).json({
        message: "hello world"
    })
})


app.listen(PORT , () => {
    console.log(`server is listening on PORT ${PORT}`)
})
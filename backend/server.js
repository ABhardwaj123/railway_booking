import express from "express"
import dotenv from 'dotenv'

dotenv.config()

const app = express()

const PORT = process.env.PORT || 3000


app.use(express.json())

app.get("/" , (req , res) => {
    res.status(200).json({
        message: "hello world"
    })
})


app.listen(PORT , () => {
    console.log(`server is listening on PORT ${PORT}`)
})
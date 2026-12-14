import dotenv from "dotenv"
//Pool is the class
import { Pool } from "pg"

dotenv.config()

export const pool = new Pool({
    connectionString: process.env.DATABASE_URL
})

pool.on("error" , (err) => console.log("unexpected error"))
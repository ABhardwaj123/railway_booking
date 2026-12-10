import { pool } from "../src/db.js";
import { readFile } from "fs/promises"

async function main() {
    
    try{
        const schema = await readFile(new URL("../sql/schema.sql" , import.meta.url) , "utf8")
        await pool.query(schema)
        console.log("schema applied")

        const seed = await readFile(new URL("../sql/seed.sql" , import.meta.url), "utf8")
        await pool.query(seed)
        console.log("seed applied")

    }catch(err){
        console.error("setup failed: ", err.message)
        process.exitCode = 1
    }finally {
        await pool.end()
    }
}

main()

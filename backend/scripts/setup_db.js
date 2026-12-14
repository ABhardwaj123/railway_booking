import { pool } from "../src/db.js";
import { readFile } from "fs/promises"

async function main() {
    
    try{
        //we use await because of readFile as it returns a promise
        //import.meta.url gives the absolute URL of current JS file
        //utf-8 is encoding as readFile returns a Buffer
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

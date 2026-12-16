import { pool } from "../src/db.js";

const BASE = `http://localhost:${process.env.PORT || 3000}/api`
const NUM_USERS = 30

async function registerAndLogin(label) {
    const email = `${label}${Date.now()}${Math.floor(Math.random() * 1000)}@example.com`
    const password = "secret123"

    await call("/auth/register", "POST", { name: label, email, password })
    const r = await call("/auth/login", "POST", { email, password })

    //if no token is sent we give error
    //JSON.stringify() converts the returned js object into string
    if (!r.data.token) throw new Error("login failed for " + label + ": " + JSON.stringify(r.data))

    return r.data.token
}

async function call(path , method , body , token) {
    const headers = {"Content-Type": "application/json"}
    if(token) headers.Authorization = "Bearer " + token
    const res = await fetch(BASE + path , {
        method ,
        headers ,
        body : body ? JSON.stringify(body) : undefined
    })

    //res.text reads everything as a plain string
    const text = await res.text()
    let data

    //turning string into object 
    try { data = JSON.parse(text) } catch { data = { raw: text } }
    return { status: res.status, data }
}

function daysFromNow(n) {
    const d = new Date()
    d.setDate(d.getDate() + n)

    //+1 because js months are 0 indexed
    //padStart as to make them of length 2
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const dd = String(d.getDate()).padStart(2, "0")
    return `${d.getFullYear()}-${mm}-${dd}`
}


async function main() {
    
    try{

        const date = daysFromNow(2)
        //encodeURIComponent is used to safely pass it to be part of URL(handle special characters like space , & etc) -> New%20Delhi
        const r = await call(
            `/trains/search?from=${encodeURIComponent("New Delhi")}&to=Bhopal&date=${date}`,
            "GET"
        )

        //getting the first run
        const run = r.data.runs?.[0]
        if (!run) {
            console.log("3-seat run not found. Is the server running? Re-run setup_db.js.")
            return
        }

        const runId = run.run_id
        const totalSeats = run.total_seats

        //getting 30 users to registers and storing their tokens
        const tokens = []
        for (let i = 1; i <= NUM_USERS; i++) {
            tokens.push(await registerAndLogin(`conc${i}_`))
        }

        console.log(`runId: ${runId}, total seats: ${totalSeats}, users ready: ${tokens.length}`)

        const start = Date.now()

        //this array will store promises returned. async functions generally returns a promise
        const pending = []

        for(let i = 0 ; i < tokens.length ; i++){
            //concurrent requests
            pending.push(call("/bookings" , "POST" , {runId} , tokens[i]))
        }

        const results = []
        for(let i = 0 ; i < tokens.length ; i++){
            //waiting for each request to finish and collecting results
            results.push(await pending[i])
        }

        const elapsedTime = Date.now() - start

        const statusCounts = {}
        for(const res of results){
            statusCounts[res.status] = (statusCounts[res.status] || 0) + 1
        }

        const db = await pool.query(
            `
            SELECT COUNT(*) FILTER (WHERE status = 'CONFIRMED')::int AS confirmed,
                COUNT(*) FILTER (WHERE status = 'WAITLISTED')::int as waitlisted
            FROM bookings
            WHERE run_id = $1
            `, [runId]
        )

        const { confirmed, waitlisted } = db.rows[0]

        console.log("--- result ---")
        console.log(`users fired: ${tokens.length}, total seats: ${totalSeats}`)
        console.log(`confirmed: ${confirmed}, waitlisted: ${waitlisted} (from the database)`)
        console.log("response statuses:", statusCounts)
        console.log(`elapsed: ${elapsedTime} ms`)

        // Nothing should be lost or doubled: every 201 is exactly one row.
        if (confirmed + waitlisted !== (statusCounts[201] || 0)) {
            console.log("WARNING: rows in the database do not match the number of 201 responses")
        }

        console.log(confirmed > totalSeats
            ? `OVERBOOKED by ${confirmed - totalSeats}`
            : "OK: no overbooking")
        
    }catch (err) {
        console.error("Test crashed:", err.message)
        process.exitCode = 1
    } finally {
        await pool.end()   // without this the script hangs after finishing
    }
}

main()
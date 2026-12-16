import "dotenv/config"

const BASE = `http://localhost:${process.env.PORT || 3000}/api`

async function call(path , method , body , token) {
    const headers = {"Content-Type": "application/json"}
    if(token) headers.Authorization = "Bearer " + token
    const res = await fetch(BASE + path , {
        method ,
        headers ,
        body : body ? JSON.stringify(body) : undefined
    })

    const text = await res.text()
    let data
    try { data = JSON.parse(text) } catch { data = { raw: text } }
    return { status: res.status, data }
}

let failures = 0
function check(label , actual , expected){
    const ok = (actual === expected)
    if(!ok) failures++;
    console.log(`${ok ? "PASS" : "FAIL"}  ${label}  (got ${actual}, expected ${expected})`)
}

//this fxn returns tomorrows date in YYYY-MM-DD format
function tomorrow() {
    const d = new Date()
    d.setDate(d.getDate() + 1)

    //+1 because js months are 0 indexed
    //padStart as to make them of length 2
    const mm = String(d.getMonth() + 1).padStart(2, "0")
    const dd = String(d.getDate()).padStart(2, "0")
    return `${d.getFullYear()}-${mm}-${dd}`
}


async function authTests() {
    console.log("auth tests\n")
    const email = `test${Date.now()}@example.com`
    const password = "secret123"

    let r = await call("/auth/register" , "POST" , {name: "Test User", email, password })
    check("register new user" , r.status , 201)

    r = await call("/auth/register", "POST", { name: "Test User", email, password })
    check("register same email again", r.status, 409)

    r = await call("/auth/register", "POST", { name: "No Password", email: "x@example.com" })
    check("register with missing field", r.status, 400)

    r = await call("/auth/login", "POST", { email, password: "wrong-password" })
    check("login with wrong password", r.status, 401)

    r = await call("/auth/login", "POST", { email, password })
    check("login with correct password", r.status, 200)

    const token = r.data.token
    r = await call("/auth/me", "GET")
    check("/me without token", r.status, 401)

    r = await call("/auth/me", "GET", undefined, "abc")
    check("/me with garbage token", r.status, 401)

    r = await call("/auth/me", "GET", undefined, token)
    check("/me with valid token", r.status, 200)
    check("/me returns the right email", r.data.user?.email, email)
}



async function trainTests() {
    console.log("train tests\n")
    const date = tomorrow()

    //encodeURIComponent wrapper turns Mumbai Central to Mumbai%20Central
    //fetch with spaces can fail 
    const q = (from , to , date) => 
        `/trains/search?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&date=${date}`

    let r = await call(q("Mumbai Central" , "New Delhi" , date) , "GET")
    check("search seeded route", r.status, 200)
    check("search returns 2 runs", r.data.runs?.length, 2)

    r = await call(q("mumbai central" , "NEW DELHI" , date) , "GET")
    check("search is case-insensitive", r.data.runs?.length, 2)

    //saving only one run id for the tests
    const runId = r.data.runs?.[0]?.run_id

    r = await call(`/trains/search?from=Mumbai Central&to=New Delhi`, "GET")
    check("search with missing date", r.status, 400)

    r = await call(q("Mumbai Central", "New Delhi", "hello"), "GET")
    check("search with bad date text", r.status, 400)

    r = await call(q("Mumbai Central", "New Delhi", "2026-02-31"), "GET")
    check("search with impossible date", r.status, 400)

    r = await call(q("Bhopal", "Mumbai Central", date), "GET")
    check("search with no matching trains", r.status, 200)
    check("no match returns empty array", r.data.runs?.length, 0)

    r = await call(`/trains/runs/${runId}`, "GET")
    check("run details exist", r.status, 200)
    check("no bookings yet: available equals total", r.data.run?.available_seats, r.data.run?.total_seats)
    check("no bookings yet: waitlist is 0", r.data.run?.waitlist_count, 0)

    r = await call("/trains/runs/999999", "GET")
    check("run that doesn't exist", r.status, 404)

    r = await call("/trains/runs/abc", "GET")
    check("run id that isn't a number", r.status, 400)
}




async function registerAndLogin(label) {
    const email = `${label}${Date.now()}${Math.floor(Math.random() * 1000)}@example.com`
    const password = "secret123"

    await call("/auth/register", "POST", { name: label, email, password })
    const r = await call("/auth/login", "POST", { email, password })
    return r.data.token
}

async function bookingTests() {
    console.log("booking tests\n")
    const date = tomorrow()
    
    let r = await call(`/trains/search?from=${encodeURIComponent("New Delhi")}&to=Bhopal&date=${date}`,
        "GET")

    check("find the 3-seat run", r.data.runs?.[0]?.total_seats, 3)
    const runId = r.data.runs?.[0]?.run_id
    if (!runId) {
        console.log("Cannot continue: 3-seat run not found. Re-run setup_db.js")
        return
    }

    const tokens = []
    for (let i = 1; i <= 5; i++) tokens.push(await registerAndLogin(`user${i}_`))

    // Users 1-3 fill the 3 seats.
    for (let i = 0; i < 3; i++) {
        r = await call("/bookings", "POST", { runId }, tokens[i])
        check(`user ${i + 1} books: request ok`, r.status, 201)
        check(`user ${i + 1} books: CONFIRMED`, r.data.booking?.status, "CONFIRMED")
    }

    for(let i = 3 ; i < 5; i++){
        r = await call("/bookings" , "POST" , {runId} , tokens[i])
        check(`user ${i+1} books: request ok`, r.status , 201)
        check(`user ${i + 1} books: WAITLISTED`, r.data.booking?.status, "WAITLISTED")
        check(`user ${i + 1} waitlist position`, r.data.booking?.waitlistPosition, i - 2)
    }

    r = await call("/bookings" , "POST" , {runId} , tokens[0])
    check("duplicate booking of confirmed user" , r.status , 409)

    r = await call("/bookings" , "POST" , {runId} , tokens[3])
    check("duplicate bookings of waitlisted user" , r.status , 409)

    r = await call("/bookings", "POST", { runId: 999999 }, tokens[0])
    check("book a run that doesn't exist", r.status, 404)

    r = await call("/bookings", "POST", { runId })
    check("book without a token", r.status, 401)

    r = await call("/bookings", "POST", { runId: "abc" }, tokens[0])
    check("book with a bad run id", r.status, 400)

    r = await call(`/trains/runs/${runId}` , "GET")
    r = await call(`/trains/runs/${runId}`, "GET")
    check("available seats after booking", r.data.run?.available_seats, 0)
    check("waitlist count after booking", r.data.run?.waitlist_count, 2)



    //cancel booking tests
    r = await call(`/bookings/${runId}` , "DELETE" , undefined , tokens[4])
    check("waitlisted user cancels: ok", r.status, 200)
    check("waitlisted cancel promotes nobody", r.data.promoted, false)

    r = await call(`/trains/runs/${runId}`, "GET")
    check("waitlist count after that cancel", r.data.run?.waitlist_count, 1)

    // User 1 is confirmed. Cancelling frees a seat, and user 4 (oldest waiting) takes it.
    r = await call(`/bookings/${runId}`, "DELETE", undefined, tokens[0])
    check("confirmed user cancels: ok", r.status, 200)
    check("confirmed cancel promotes someone", r.data.promoted, true)

    r = await call(`/trains/runs/${runId}`, "GET")
    check("seats still full after promotion", r.data.run?.available_seats, 0)
    check("waitlist empty after promotion", r.data.run?.waitlist_count, 0)

    // User 1 has no active booking left.
    r = await call(`/bookings/${runId}`, "DELETE", undefined, tokens[0])
    check("cancel again", r.status, 404)

    const stranger = await registerAndLogin("user6_")
    r = await call(`/bookings/${runId}`, "DELETE", undefined, stranger)
    check("cancel without a booking", r.status, 404)

    r = await call("/bookings/999999", "DELETE", undefined, tokens[0])
    check("cancel on a run that doesn't exist", r.status, 404)

    r = await call(`/bookings/${runId}`, "DELETE")
    check("cancel without a token", r.status, 401)

    r = await call("/bookings/abc", "DELETE", undefined, tokens[0])
    check("cancel with a bad run id", r.status, 400)

    r = await call("/bookings" , "POST" , {runId} , tokens[0])
    check("rebook after cancel: ok", r.status, 201)
    check("rebook after cancel: WAITLISTED", r.data.booking?.status, "WAITLISTED")

    //history checks
    r = await call("/bookings" , "GET" , undefined , tokens[0])
    check("history: ok", r.status, 200)
    check("history: user 1 has 2 rows", r.data.bookings?.length, 2)
    check("history: newest first (WAITLISTED)", r.data.bookings?.[0]?.status, "WAITLISTED")
    check("history: older row is CANCELLED", r.data.bookings?.[1]?.status, "CANCELLED")
    check("history: train number is a string", typeof r.data.bookings?.[0]?.train_number, "string")
    check("history: run_date has no timezone shift", r.data.bookings?.[0]?.run_date, date)
    check("history: not past", r.data.bookings?.[0]?.is_past, false)

    r = await call("/bookings", "GET", undefined, stranger)
    check("history: empty for a user who never booked", r.status, 200)
    check("history: empty array", r.data.bookings?.length, 0)

    r = await call("/bookings", "GET")
    check("history without a token", r.status, 401)
}



async function main() {
    await authTests()
    await trainTests()
    await bookingTests()
    console.log(failures === 0 ? "\nAll checks passed" : `\n${failures} check(s) FAILED`)
}


main().catch((err) => {
    console.error("Script crashed (is the server running?):", err.message)
    process.exitCode = 1
})
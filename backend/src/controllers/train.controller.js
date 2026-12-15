import { pool } from "../db.js"

const isValidDate = (s) => {
    //format should be YYYY-MM-DD
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false

    //say s = "2026-12-12" then it makes it new Date("2026-12-12T00:00:00Z")
    const d = new Date(s + "T00:00:00Z")

    //d.getTime() returns timestamp in miliseconds
    //if date cannot be parsed , NaN is returned
    //converts date object to ISO format and getting YYYY-MM-DD and comparing with s
    //because js sometimes normalizes invalid dates instead of rejecting them
    return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

const searchTrain = async (req , res) => {

    try{
        const {from , to , date} = req.query

        if (typeof from !== "string" || typeof to !== "string" || typeof date !== "string" || !from.trim() || !to.trim() || !date) {
            return res.status(400).json({ message: "from, to and date are required" })
        }
        if (!isValidDate(date)) {
            return res.status(400).json({ message: "date must be a real date in YYYY-MM-DD format" })
        }

        //::int is used to type-cast result of COUNT(*) which returns BIGINT(64-bit int) to normal 32bit int
        const result = await pool.query(
            `SELECT r.id as run_id , t.train_number , t.name , t.source_station , t.destination_station ,
                r.run_date::text AS run_date , r.total_seats , r.total_seats - (SELECT COUNT(*) from bookings b where b.run_id = r.id and b.status = 'CONFIRMED')::int AS available_seats
                FROM runs r , trains t 
                WHERE t.id = r.train_id 
                AND LOWER(t.source_station) = LOWER($1)
                AND LOWER(t.destination_station) = LOWER($2)
                AND r.run_date = $3
                ORDER BY t.train_number`,
                [from.trim() , to.trim() , date]
        )

        return res.status(200).json({ runs: result.rows })

    }catch(err){
        console.error(err)
        return res.status(500).json({ message: "Internal server error" })
    }

}


const getRunDetails = async(req , res) => {
    
    try{
        //req.params.id is in string
        const id = Number(req.params.id)
    
        //(no decimal values , Nan || zero or negative Id || values outside postgreSQL int limit)
        if(!Number.isInteger(id) || id < 1 || id > 2147483647) {
            return res.status(400).json({ message: "invalid run id" })
        }

        const result = await pool.query(
            `SELECT r.id AS run_id,
                    t.train_number,
                    t.name,
                    t.source_station,
                    t.destination_station,
                    r.run_date::text AS run_date,
                    r.total_seats,
                    (SELECT COUNT(*) FROM bookings b
                     WHERE b.run_id = r.id AND b.status = 'CONFIRMED')::int AS confirmed_count,
                    (SELECT COUNT(*) FROM bookings b
                     WHERE b.run_id = r.id AND b.status = 'WAITLISTED')::int AS waitlist_count
             FROM runs r, trains t
             WHERE t.id = r.train_id
               AND r.id = $1`,
            [id]
        )

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "Run not found" })
        }

        const run = result.rows[0]
        //we explicitly create a parameter of available_seats
        run.available_seats = run.total_seats - run.confirmed_count   // derived in JS from the row we just fetched

        return res.status(200).json({ run })
    }catch(err){
        console.log(err)
        return res.status(500).json({
            message: "internal server error"
        })
    }
}


export {searchTrain , getRunDetails}
import { bookSeat , cancelSeat , BookingError } from "../services/bookingService.js";
import { pool } from "../db.js";



const createBooking = async(req , res) => {

    const rawRunId = req.body?.runId
    //client may sometimes send runid as string also
    if(typeof rawRunId !== "number" && typeof rawRunId !== "string"){
        return res.status(400).json({ message: "invalid run id" })
    }

    const runId = Number(rawRunId)
    //(no decimal values , Nan || zero or negative Id || values outside postgreSQL int limit)
    if(!Number.isInteger(runId) || runId < 1 || runId > 2147483647) {
        return res.status(400).json({ message: "invalid run id" })
    }

    try{
        const booking = await bookSeat(req.user.id , runId)

        return res.status(201).json({
            message: booking.status === "CONFIRMED" ? "Seat confirmed" : "Run is full, added to waitlist",
            booking
        })
    }catch(err){
        if(err instanceof BookingError){
            if(err.code === "RUN_NOT_FOUND"){
                return res.status(404).json({
                    message: err.message
                })
            }

            if(err.code === "RUN_IN_PAST"){
                return res.status(400).json({
                    message: err.message
                })
            }
            
        }

        if(err.code === "23505"){
            return res.status(409).json({
                message: "You already have an active booking for this run"
            })
        }

        console.error(err)
        return res.status(500).json({ message: "Internal server error" })
    }
}



const cancelBooking = async(req , res) =>{

    const runId = Number(req.params.runId)

    // Rejects decimals, NaN, zero or negative ids, and values past the Postgres INT limit.
    if (!Number.isInteger(runId) || runId < 1 || runId > 2147483647) {
        return res.status(400).json({ message: "invalid run id" })
    }

    try{

        const result = await cancelSeat(req.user.id , runId)

        return res.status(200).json({
            message: result.promoted
                ? "Booking cancelled, a waitlisted passenger was confirmed"
                : "Booking cancelled",
            promoted: result.promoted
        })

    }catch(err){
        if(err instanceof BookingError){
            if(err.code === "RUN_NOT_FOUND"){
                return res.status(404).json({
                    message: err.message
                })
            }

            if(err.code === "RUN_IN_PAST"){
                return res.status(400).json({
                    message: err.message
                })
            }

            if(err.code === "BOOKING_NOT_FOUND"){
                return res.status(404).json({
                    message: err.message
                })
            }
        }

        console.error(err)
        return res.status(500).json({ message: "Internal server error" })
    }
}



const getMyBookings = async(req , res) =>{
    const userId = req.user.id

    try{
        const result = await pool.query(
            `
            SELECT b.id as booking_id , b.status , b.created_at , r.id as run_id , r.run_date::text as run_date , t.train_number , t.name , t.source_station , t.destination_station , r.run_date < CURRENT_DATE AS is_past
            from bookings b , runs r , trains t
            where r.id = b.run_id 
            and t.id = r.train_id
            and b.user_id = $1
            ORDER BY b.id DESC
            `, [userId]
        )

        return res.status(200).json({
            bookings: result.rows
        })
    
    }catch(err){
        console.log(err)
        return res.status(500).json({
            message: "Internal server error"
        })
    }
}


export {
    createBooking , cancelBooking , getMyBookings
}
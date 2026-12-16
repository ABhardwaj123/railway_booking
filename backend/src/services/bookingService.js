import { pool } from "../db.js";
import dotenv from "dotenv"
dotenv.config()

const USE_LOCK = process.env.USE_LOCK !== "false"
const DELAY_MS = Number(process.env.DELAY_MS) || 0

console.log("Booking mode: USE_LOCK =", USE_LOCK, "| DELAY_MS =", DELAY_MS)

class BookingError extends Error {
    constructor(code, message) {
        super(message)
        this.code = code
    }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve ,ms))


const bookSeat = async (userId , runId) => {

    const client = await pool.connect()

    try{
        await client.query("BEGIN")

        const runResult = await client.query(
            `SELECT id , total_seats , run_date < CURRENT_DATE as is_past 
            FROM runs WHERE id = $1${USE_LOCK ? " FOR UPDATE" : ""}`,
            [runId]
        )

        if (runResult.rows.length === 0) {
            throw new BookingError("RUN_NOT_FOUND", "Run not found")
        }

        const run = runResult.rows[0]

        if (run.is_past) {
            throw new BookingError("RUN_IN_PAST", "Cannot book a run in the past")
        }

        const countResult = await client.query(
            `SELECT COUNT(*)::int as confirmed
            from bookings
            where run_id = $1 and status = 'CONFIRMED'
            `,
            [runId]
        )

        const confirmed = countResult.rows[0].confirmed

        if (DELAY_MS > 0) await sleep(DELAY_MS)
            
        const status = confirmed < run.total_seats ? "CONFIRMED" : "WAITLISTED"

        const insertResult = await client.query(
            `INSERT into bookings (user_id , run_id , status)
            VALUES ($1 , $2 , $3)
            RETURNING id , status , created_at
            `, [userId , runId , status]
        )

        const booking = insertResult.rows[0]

        let waitlistPosition = null

        if(status === "WAITLISTED"){
            const posResult = await client.query(
                `SELECT COUNT(*)::int as position 
                from bookings
                where run_id = $1 and status = 'WAITLISTED' and id < $2
                `,
                [runId , booking.id]
            )

            waitlistPosition = posResult.rows[0].position + 1
        }

        await client.query("COMMIT")

        return {
            id: booking.id,
            runId,
            status: booking.status,
            waitlistPosition,
            createdAt: booking.created_at
        }

    }catch(err){

        await client.query("ROLLBACK");
        throw err;

    }finally{

        client.release()

    }
}


const cancelSeat = async(userId , runId) => {
    const client = await pool.connect()

    try{
        await client.query("BEGIN")

        const runResult = await client.query(
            `SELECT id, run_date < CURRENT_DATE AS is_past
             FROM runs
             WHERE id = $1${USE_LOCK ? " FOR UPDATE" : ""}`,
            [runId]
        )
        
        if (runResult.rows.length === 0) {
            throw new BookingError("RUN_NOT_FOUND", "Run not found")
        }
        if (runResult.rows[0].is_past) {
            throw new BookingError("RUN_IN_PAST", "Cannot cancel a booking for a run that already happened")
        }

        const seat = await client.query(
            `SELECT id , status from bookings
            where user_id = $1 and run_id = $2 and status <> 'CANCELLED'
            `
            , [userId , runId]
        )

        if (seat.rows.length === 0) {
            throw new BookingError("BOOKING_NOT_FOUND", "No active booking found for this run")
        }

        const booking = seat.rows[0]

        await client.query(
            `UPDATE bookings SET status = 'CANCELLED' WHERE id = $1`,
            [booking.id]
        )

        let promoted = false
        if(booking.status === 'CONFIRMED'){

            const promo = await client.query(
                `
                UPDATE bookings set status = 'CONFIRMED'
                where id = (select id from bookings where run_id = $1 and status = 'WAITLISTED'
                    ORDER BY id LIMIT 1
                )
                RETURNING id
                `, [runId]
            )

            promoted = promo.rows.length > 0
        }

        await client.query("COMMIT")

        return { runId, cancelledStatus: booking.status, promoted }

    }catch(err){
        await client.query("ROLLBACK")
        throw err
    }finally{
        client.release()
    }
}

export { bookSeat, cancelSeat , BookingError }
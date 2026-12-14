import {pool} from "../db.js"
import bcrypt from "bcrypt"
import jwt from "jsonwebtoken"

const registerUser = async(req , res) => {

    try{
        const {name , email , password} = req.body

        if(!name || !email || !password || typeof name !== "string" || typeof email !== "string" || typeof password !== "string"){
            return res.status(400).json({
                message: "all credentials are needed"
            })
        }
        if (password.length < 6) {
            return res.status(400).json({ message: "password must be at least 6 characters" })
        }

        const finalEmail = email.trim().toLowerCase();
        const passwordHash = await bcrypt.hash(password , 10)

        const user = await pool.query(
            `INSERT into users (name , email , password_hash)
            VALUES ($1 , $2 , $3)
            RETURNING id , name , email
            `,
            [name , finalEmail , passwordHash]
        );

        return res.status(201).json({
            message: "Registration successful",
            user: user.rows[0]
        });

    }catch(err){
        
        //error thrown by Postgres for violation of unique constraint
        if(err.code === "23505"){
            return res.status(409).json({
                message: "Email already registered"
            })
        }

        console.log(err)
        return res.status(500).json({
            message: "Internal server error"
        });
    }
}

const loginUser = async(req , res) => {

    try{

        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required"
            });
        }

        const normalizedEmail = email.trim().toLowerCase();

        const result = await pool.query(
            `SELECT * from users where email = $1`,
            [normalizedEmail]
        )

        if (result.rows.length === 0) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }

        //result is an object
        //result.rows gives us all the returned rows

        const user = result.rows[0];

        const isMatch = await bcrypt.compare(password , user.password_hash)
        if (!isMatch) {
            return res.status(401).json({
                message: "Invalid credentials"
            });
        }

        const token = jwt.sign(
            {id: user.id},
            process.env.JWT_SECRET,
            {expiresIn: "1d"}
        );

        
        return res.status(200).json({
            message: "Login successful",
            token, 
            user: {
                id: user.id,
                name: user.name,
                email: user.email
            }
        });

    }catch(err){
        return res.status(500).json({
            message: "Internal server error"
        });
    }
}

const getMe = async(req , res) => {
    try{

        const result = await pool.query(
            `SELECT id , name , email from users where id = $1`,
            [req.user.id]
        )

        if (result.rows.length === 0) {
            return res.status(404).json({ message: "User not found" })
        }

        return res.status(200).json({ user: result.rows[0] })

    }catch(err){
        console.log(err)
        return res.status(500).json({
            message: "Internal server error"
        })
    }
}

export {loginUser , registerUser, getMe}
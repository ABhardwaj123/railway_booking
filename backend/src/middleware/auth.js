import jwt from "jsonwebtoken"

const verify = (req , res , next) => {

    /*
    not using the cookie system here.
    sending the token in the header of the request
    request format:
    
    GET /api/profile HTTP/1.1
    Host: localhost:3000
    Authorization: Bearer eyJhbGciOiJIUzI1NiIs...
     
    */
    const authHeader = req.headers.authorization

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return res.status(401).json({
            message: 'No token provided'
        })
    }

    const token = authHeader.split(' ')[1]

    try{
        //getting the decoded payload 
        const decoded = jwt.verify(token , process.env.JWT_SECRET)

        //attaches decoded payload to request object
        req.user = decoded

        next()
    }catch(err){
        return res.status(401).json({
            message: 'invalid or expired token'
        })
    }
}

export {verify}
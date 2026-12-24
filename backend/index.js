// third party modules
const express = require('express')
const cors = require('cors')
const cookieParser = require('cookie-parser')
const dotenv = require('dotenv')
const mongoose = require("mongoose")
const jwt = require('jsonwebtoken')
const bcrypt = require('bcryptjs')
const { randomInt } = require('crypto')
const authMiddleware = require("./middleware/auth.js")
const { sanitizeUser } = require("./utils/cartHelpers.js")
const { sendMail } = require("./utils/sendMail.js")

// local modules
const Product = require("./models/products.model.js")
const User = require("./models/UserModel.js")
const OTP = require("./models/otpmodel.js")
const UserRoutes = require("./Routes/UserRoutes.js")
const OrderRoutes = require("./Routes/OrderRoutes.js")

mongoose.set('strictPopulate', false)
dotenv.config()

const app = express() 
const port = process.env.PORT || 3000
const MONGODB_URI = process.env.MONGODB_URI
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:5173'

app.use(cors({ origin: CLIENT_URL, credentials: true }))
app.use(express.json())
app.use(cookieParser())

const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === 'production',
  sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  maxAge: 30 * 24 * 60 * 60 * 1000,
}

// Prevent crashes from unhandled async errors
process.on('unhandledRejection', (err) => {
  console.error('Unhandled Rejection:', err?.message || err)
})

process.on('uncaughtException', (err) => {
  console.error('Uncaught Exception:', err?.message || err)
})

const connectToMongo = async (retries = 3) => {
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI is missing in .env')
  }

  const options = {
    serverSelectionTimeoutMS: 20000,
    socketTimeoutMS: 45000,
    maxPoolSize: 10,
  }

  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      await mongoose.connect(MONGODB_URI, options)
      console.log('MongoDB Connected...')
      return
    } catch (err) {
      console.error(`MongoDB connect attempt ${attempt}/${retries} failed:`, err.message)
      if (attempt === retries) throw err
      await new Promise((resolve) => setTimeout(resolve, 2000 * attempt))
    }
  }
}

mongoose.connection.on('disconnected', () => {
  console.warn('MongoDB disconnected — check Atlas network access and internet connection')
})

mongoose.connection.on('error', (err) => {
  console.error('MongoDB connection error:', err.message)
})

// Block DB routes until MongoDB is ready
const ensureDb = (req, res, next) => {
  if (mongoose.connection.readyState !== 1) {
    return res.status(503).json({
      message: 'Database not connected. Please try again in a few seconds.',
    })
  }
  next()
}

app.use('/user/orders', ensureDb, OrderRoutes)
app.use('/user', ensureDb, UserRoutes)

const OTP_VALID_MS = 10 * 60 * 1000
const OTP_RESEND_MS = 30 * 1000
const OTP_MAX_ATTEMPTS = 5
const MIN_PASSWORD = 8
const MAX_PASSWORD = 64

const generateOtp = () => String(randomInt(0, 1000000)).padStart(6, '0')

// Only plain strings reach the database, so query operators can't be injected
const text = (value) => (typeof value === 'string' ? value.trim() : '')
const normalizeEmail = (value) => text(value).toLowerCase()

const isHashed = (password) => /^\$2[aby]\$/.test(password || '')

const startSession = (res, user) => {
  const token = jwt.sign({ id: user._id }, process.env.JWT_KEY, {
    expiresIn: process.env.JWT_EXPIRES_IN || '30d',
  })
  res.cookie('token', token, cookieOptions)
}

app.get('/', (req, res) => {
  res.send('Hello World! you are at /')
})

app.get("/products", ensureDb, async (req, res) => {
  try {
    const allProducts = await Product.find({}).lean()
    res.status(200).json(allProducts)
  } catch (error) {
    console.error("Error in /products route:", error.message)
    res.status(500).json({ message: "Failed to fetch products.", error: error.message })
  }
})

app.post('/send-otp', ensureDb, async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email)
    if (!/^\S+@\S+\.\S+$/.test(email)) {
      return res.status(400).json({ message: 'Please enter a valid email' })
    }
    if (await User.exists({ email })) {
      return res.status(409).json({ message: 'This email is already registered. Please log in.' })
    }

    const previous = await OTP.findOne({ email })
    if (previous?.sentAt && Date.now() - previous.sentAt.getTime() < OTP_RESEND_MS) {
      return res.status(429).json({ message: 'Please wait 30 seconds before asking for a new code' })
    }

    const otp = generateOtp()
    await OTP.findOneAndUpdate(
      { email },
      { email, otp, attempts: 0, sentAt: new Date(), expiresAt: new Date(Date.now() + OTP_VALID_MS) },
      { upsert: true }
    )

    try {
      await sendMail({
        to: email,
        subject: process.env.EMAIL_SUBJECT || 'Your OTP',
        text: `Your ShopFlick verification code is ${otp}. It is valid for 10 minutes.`,
      })
    } catch (error) {
      await OTP.deleteOne({ email })
      throw error
    }

    res.json({ message: 'Verification code sent to your email' })
  } catch (error) {
    console.error('send-otp error:', error.message)
    res.status(500).json({ message: 'Could not send the code. Please try again.' })
  }
})

app.post('/signup', ensureDb, async (req, res) => {
  try {
    const fullName = text(req.body.fullName)
    const email = normalizeEmail(req.body.email)
    const otp = text(req.body.otp)
    const { password } = req.body

    if (fullName.length < 3) {
      return res.status(400).json({ message: 'Full name must be at least 3 characters' })
    }
    if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > MAX_PASSWORD) {
      return res.status(400).json({
        message: `Password must be ${MIN_PASSWORD} to ${MAX_PASSWORD} characters`,
      })
    }
    if (await User.exists({ email })) {
      return res.status(409).json({ message: 'This email is already registered. Please log in.' })
    }

    // Count the attempt first so parallel guesses can't get past the limit
    const record = await OTP.findOneAndUpdate(
      { email, expiresAt: { $gt: new Date() }, attempts: { $lt: OTP_MAX_ATTEMPTS } },
      { $inc: { attempts: 1 } }
    )
    if (!record) {
      return res.status(400).json({ message: 'This code has expired. Please request a new one.' })
    }
    if (record.otp !== otp) {
      return res.status(400).json({ message: 'Incorrect verification code' })
    }

    const user = await User.create({
      fullName,
      email,
      password: await bcrypt.hash(password, 10),
    })
    await OTP.deleteOne({ email })

    startSession(res, user)
    res.status(201).json({ message: 'Account created', user: sanitizeUser(user) })
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({ message: 'This email is already registered. Please log in.' })
    }
    console.error('signup error:', error.message)
    res.status(500).json({ message: 'Could not create the account. Please try again.' })
  }
})

app.post('/login', ensureDb, async (req, res) => {
  try {
    const email = normalizeEmail(req.body.email)
    const { password } = req.body
    if (!email || typeof password !== 'string' || !password) {
      return res.status(400).json({ message: 'Email and password are required' })
    }

    const user = await User.findOne({ email }).populate('cart.producttId')
    const hashed = isHashed(user?.password)
    const matches =
      user && (hashed ? await bcrypt.compare(password, user.password) : user.password === password)
    if (!matches) {
      return res.status(401).json({ message: 'Incorrect email or password' })
    }

    // Accounts created before hashing was added are upgraded on their next login
    if (!hashed) {
      await User.updateOne({ _id: user._id }, { password: await bcrypt.hash(password, 10) })
    }

    startSession(res, user)
    res.status(200).json({ message: 'Logged in', user: sanitizeUser(user) })
  } catch (error) {
    console.error('login error:', error.message)
    res.status(500).json({ message: 'Could not log in. Please try again.' })
  }
})

app.post('/logout', (req, res) => {
  res.clearCookie('token', {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: process.env.NODE_ENV === 'production' ? 'none' : 'lax',
  })
  res.status(200).json({ message: 'Logged out successfully' })
})

app.get('/user/me', ensureDb, authMiddleware, async (req, res) => {
  try {
    const user = await User.findById(req.userId).select('-password')
    if (!user) {
      return res.status(404).json({ message: 'User not found' })
    }
    res.status(200).json({ user: sanitizeUser(user) })
  } catch (error) {
    console.error('GET /user/me error:', error.message)
    res.status(500).json({ message: 'Failed to fetch user' })
  }
})

app.get("*", (req, res) => {
  res.status(404).send('this route cannot be accesable')
})

const startServer = async () => {
  try {
    await connectToMongo()
    app.listen(port, () => {
      console.log(`Server running on port ${port} (${process.env.NODE_ENV || 'development'})`)
    })
  } catch (err) {
    console.error('Failed to start server:', err.message)
    console.error('Check MONGODB_URI, Atlas IP whitelist (0.0.0.0/0 for dev), and cluster status.')
    process.exit(1)
  }
}

startServer()

# Full-Stack E-Commerce Application (MERN)

Welcome to the Full-Stack E-Commerce Application built using the MERN stack: **MongoDB, Express.js, React.js, and Node.js**. This project provides a comprehensive platform for online shopping, featuring user authentication, a shopping cart, a wishlist, and orders.

## Table of Contents

- [Features](#features)
- [Technologies Used](#technologies-used)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Deployment](#deployment)
- [API Endpoints](#api-endpoints)

## Features

- **User Authentication**: Sign up with a 6-digit code sent by email, then log in with email and password.
- **Wishlist**: Users can save products for later.
- **Shopping Cart**: Users can add products to their cart and manage quantities.
- **Order Management**: Users can place cash-on-delivery orders and see their order history.
- **Responsive Design**: Optimized for both desktop and mobile devices.

## Technologies Used

- **Frontend**: React, Vite, Redux Toolkit, React Router, Axios
- **Backend**: Node.js, Express.js
- **Database**: MongoDB
- **Authentication**: JSON Web Tokens (JWT) in an httpOnly cookie
- **Email**: Brevo, with Gmail as a fallback
- **Styling**: Tailwind CSS

## Getting Started

You need Node.js 22 or newer, a MongoDB database (Atlas or local), and a free [Brevo](https://www.brevo.com) account for the signup emails.

1. **Clone the repository**

   ```bash
   git clone https://github.com/shubhampsquare/full-stack-ecommerce-MERN.git
   cd full-stack-ecommerce-MERN
   ```

2. **Start the backend.** Copy `backend/.env.example` to `backend/.env` and fill in your values first. It runs on `http://localhost:3001`.

   ```bash
   cd backend
   npm install
   npm start
   ```

3. **Add sample products (optional).** This adds 12 grocery products, or updates them if they already exist.

   ```bash
   node scripts/seedGroceryProducts.js
   ```

4. **Start the frontend** in a second terminal, from the project root. It runs on `http://localhost:5174`.

   ```bash
   cd frontend
   npm install
   npm run dev
   ```

Restart the backend after every change to `backend/.env`.

## Environment Variables

### Backend (`backend/.env`)

| Name | Purpose |
| --- | --- |
| `PORT` | Backend port, `3001` locally |
| `MONGODB_URI` | MongoDB connection string |
| `JWT_KEY` | Long random string that signs login sessions |
| `JWT_EXPIRES_IN` | How long a login token is valid, for example `30d` |
| `CLIENT_URL` | Exact address of the frontend, without a trailing `/`. Any other address is blocked by CORS |
| `BREVO_API_KEY` | Brevo API key. It starts with `xkeysib-`; an SMTP key (`xsmtpsib-`) does not work |
| `EMAIL_FROM` | Sender address. It must be a verified sender in Brevo |
| `EMAIL_SUBJECT` | Subject of the signup email |
| `EMAIL_USER`, `EMAIL_PASS` | Gmail address and app password, used only when `BREVO_API_KEY` is empty |
| `NODE_ENV` | Set to `production` on the live server only. Login cookies need it there |

Never commit `backend/.env`. It is listed in `.gitignore`.

### Frontend

| File | Used by | `VITE_API_URL` points to |
| --- | --- | --- |
| `frontend/.env` | `npm run dev` | The local backend |
| `frontend/.env.production` | `npm run build` | The live backend |

## Deployment

**Backend on Render**

- Root directory: `backend`
- Build command: `npm install`
- Start command: `npm start`
- Add the backend variables above in the Environment tab. Leave out `PORT`, set `CLIENT_URL` to the live frontend address, and set `NODE_ENV` to `production`.

**Frontend on Netlify**

- Base directory: `frontend`
- Build command: `npm run build`
- Publish directory: `frontend/dist`
- A `VITE_API_URL` set in Netlify overrides `frontend/.env.production`.

### If signup emails do not arrive

The backend log shows the reason after `send-otp error:`.

- **`unrecognised IP address`**: Brevo is blocking the server. Add its IP under [Authorized IPs](https://app.brevo.com/security/authorised_ips) in Brevo. For Render, copy the ranges from **Connect > Outbound** on the service page.
- **`Key not found`**: `BREVO_API_KEY` is wrong, or it is an SMTP key.
- **No error in the log**: check the spam folder, then check that `EMAIL_FROM` exactly matches a verified sender. Brevo accepts the request first and rejects a wrong sender afterwards.
- **Gmail on Render's free plan**: this cannot work, because Render [blocks the SMTP ports](https://render.com/docs/free) there. Use Brevo.

## API Endpoints

| Method | Path | Login needed | Purpose |
| --- | --- | --- | --- |
| GET | `/products` | No | List products |
| POST | `/send-otp` | No | Email a signup code |
| POST | `/signup` | No | Create an account with the code |
| POST | `/login`, `/logout` | No | Start or end a session |
| GET | `/user/me` | Yes | Current user |
| GET | `/user/cart` | Yes | Cart |
| POST | `/user/cart/add` | Yes | Add to cart |
| PATCH, DELETE | `/user/cart/:productId` | Yes | Change quantity or remove |
| GET | `/user/wishlist` | Yes | Wishlist |
| PUT, DELETE | `/user/wishlist/:productId` | Yes | Add to or remove from wishlist |
| GET, POST | `/user/orders` | Yes | List orders, place an order (cash on delivery) |

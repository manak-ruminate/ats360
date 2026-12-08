# Candidate360 Backend API

Express.js + Sequelize ORM (MySQL) backend structured with a layered MVC + Service + Validator pattern.

## Project Structure

```text
├── app.js                 # Express app, middleware, static files, routes, error handlers
├── server.js              # Startup, database check, graceful shutdown
├── .sequelizerc           # Sequelize CLI path configuration
├── config/
│   ├── env.js             # Centralized environment configuration & validation
│   ├── database.js        # Sequelize CLI environment config
│   ├── db.js              # Sequelize instance & connection pool
│   └── uploads.js         # Multer disk storage (public/uploads) & upload field presets
├── models/                # Sequelize models & associations (index.js)
├── migrations/            # Ordered Sequelize schema migrations
├── seeders/               # Master options & default admin seeders
├── validators/            # Request validation rules
├── middleware/            # Auth (JWT), validation runner, 404 & centralized error handler
├── errors/                # AppError operational HTTP error class
├── services/              # Business logic, transactions, PDF/file handling
├── controllers/           # Thin HTTP adapters wrapped with asyncHandler
├── routes/                # Per-resource Express routers mounted under /api
├── utils/                 # Shared helpers (asyncHandler, pagination, response, sanitize, scanPdf)
└── public/uploads/        # Uploaded media & generated PDFs served at /uploads/*
```

## Setup

1. Copy `.env.example` to `.env` and fill in database and JWT settings:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Run migrations and seeders:
   ```bash
   npm run db:migrate
   npm run db:seed
   ```
4. Start the server:
   ```bash
   npm run dev   # development (nodemon)
   npm start     # production
   ```

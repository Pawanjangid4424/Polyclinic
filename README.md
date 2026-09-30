# Polyclinic

A full-stack multi-speciality clinic platform for patients, doctors, and administrators. It combines appointment booking, doctor availability, an AI-assisted symptom checker, digital prescriptions, billing, notifications, reviews, and role-based dashboards in one responsive application.

## Features

### Public website

- Responsive healthcare landing page
- Specialities and doctor discovery
- Doctor profiles with qualifications, experience, fees, and languages
- AI-assisted symptom analysis and relevant doctor suggestions
- Appointment entry points and patient FAQs
- Responsive layouts for desktop, tablet, and mobile

### Patient portal

- Secure registration and login
- Search doctors and book available slots
- View and manage appointments
- AI symptom checker with speciality recommendations
- View and download digital prescriptions
- View and pay generated bills
- Submit doctor reviews
- Receive appointment and clinic notifications

### Doctor portal

- View appointment requests
- Confirm, complete, or manage appointments
- Create and manage availability slots
- Add digital prescriptions for completed consultations
- Review a patient's available prescription history
- Receive booking and cancellation notifications

### Admin portal

- Dashboard with operational statistics and charts
- Add, view, edit, and remove doctors
- Upload doctor photographs and verification documents
- Manage patients and appointments
- Publish clinic notices
- Responsive administration interface

## Technology stack

### Frontend

- React 19
- TypeScript
- Vite
- Tailwind CSS 4
- React Router
- Axios
- Recharts
- Lucide React

### Backend

- Node.js
- Express
- TypeScript
- MongoDB and Mongoose
- JSON Web Tokens
- Zod validation
- bcrypt password hashing
- Google Gemini API
- Helmet, CORS, and API rate limiting

## Project structure

```text
polyclinic-main/
├── frontend/
│   ├── public/images/
│   ├── src/
│   │   ├── api/
│   │   ├── components/
│   │   ├── context/
│   │   ├── hooks/
│   │   ├── lib/
│   │   └── pages/
│   └── package.json
├── backend/
│   ├── scripts/
│   ├── src/
│   │   ├── config/
│   │   ├── middleware/
│   │   ├── models/
│   │   ├── routes/
│   │   ├── utils/
│   │   └── validation/
│   └── package.json
└── README.md
```

## Requirements

- Node.js 20 or newer
- npm
- MongoDB connection string for persistent data
- Google Gemini API key for live AI responses (optional)

If `MONGODB_URI` is empty during local development, the backend starts an in-memory MongoDB instance. Data stored there resets whenever the backend restarts.

## Local setup

### 1. Clone the repository

```bash
git clone https://github.com/Pawanjangid4424/Polyclinic.git
cd Polyclinic
```

### 2. Configure and start the backend

```bash
cd backend
npm install
```

Copy `backend/.env.example` to `backend/.env`, then configure the values:

```env
PORT=4000
NODE_ENV=development
MONGODB_URI=
CLIENT_ORIGIN=http://localhost:5173
JWT_SECRET=replace-with-a-long-random-secret
JWT_EXPIRES_IN=7d
GEMINI_API_KEY=
GEMINI_MODEL=gemini-3.1-flash-lite
SEED_ADMIN_EMAIL=admin@clinic.com
SEED_ADMIN_PASSWORD=replace-with-a-strong-password
```

Start the backend:

```bash
npm run dev
```

The API runs at `http://localhost:4000/api`. Its health endpoint is available at `http://localhost:4000/api/health`.

### 3. Configure and start the frontend

Open another terminal:

```bash
cd frontend
npm install
```

Copy `frontend/.env.example` to `frontend/.env`:

```env
VITE_API_URL=http://localhost:4000/api
```

Start the frontend:

```bash
npm run dev
```

Open `http://localhost:5173` in a browser.

## Demo accounts

Demo data is automatically created when the configured database is empty.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@clinic.com` | Value of `SEED_ADMIN_PASSWORD` (`Admin@123` with the development default) |
| Doctor | `arjun@clinic.com` | `Doctor@123` |
| Doctor | `sneha@clinic.com` | `Doctor@123` |
| Patient | `anjali@example.com` | `Patient@123` |

The seed contains additional doctors and patients that use the same role-specific demo passwords.

## Available commands

### Frontend

| Command | Purpose |
|---|---|
| `npm run dev` | Start the Vite development server |
| `npm run build` | Type-check and create a production build |
| `npm run preview` | Preview the production build locally |

### Backend

| Command | Purpose |
|---|---|
| `npm run dev` | Start the API with automatic restart |
| `npm run build` | Compile TypeScript into `dist` |
| `npm start` | Run the compiled API |
| `npm run seed` | Seed the configured database |
| `npm run test:e2e` | Run the main API integration checks against a running server |
| `npm run test:notifications` | Run notification workflow checks against a running server |

To test a server running on a different URL, set `API_URL` before running an API test. It must include the `/api` suffix.

## Main API areas

```text
/api/auth
/api/public
/api/doctors
/api/slots
/api/appointments
/api/prescriptions
/api/bills
/api/reviews
/api/notifications
/api/announcements
/api/patient
/api/admin
/api/dashboard
/api/ai
```

Protected endpoints use a bearer token:

```http
Authorization: Bearer <token>
```

## Security notes

- Passwords are hashed with bcrypt.
- Authentication uses signed JWT access tokens.
- Public self-registration creates patient accounts only.
- Doctor accounts are created and managed by an administrator.
- Role checks protect patient, doctor, and admin endpoints.
- Request payloads are validated with Zod.
- Helmet, CORS restrictions, and rate limits protect the API.
- Local `.env` files are excluded from Git. Never commit real API keys, database credentials, or production secrets.

## Verification

The current project has been verified with:

- Frontend TypeScript and Vite production build
- Backend TypeScript production build
- 21 core API integration checks
- 9 notification workflow checks

## Author

Developed by [Pawan Jangid](https://github.com/Pawanjangid4424).

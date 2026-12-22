# SkillBuild

An AI-powered study platform for **Computer Science and related students (primarily B.Tech)** — bringing together structured study notes, practice quizzes, timed mock tests, guided tutoring, progress tracking, and career preparation in one place.

**[Live App](https://skillbuild-web.vercel.app)** · **[Backend API](https://skillbuild-api.onrender.com)** · **[API Repository](https://github.com/AnilMokhara/skillbuild-api)**

---

## Overview

**SkillBuild** is the frontend web application for a unified CS and B.Tech learning companion. It is designed to support students across Computer Science and allied fields with core academic subjects, lab preparation, coding practice, aptitude, communication skills, and career readiness — built to expand smoothly as more subjects, curricula, and resources are added.

The frontend runs on **Next.js App Router** (deployed on Vercel), integrates **Supabase Auth** for authentication, and connects to the Python-based [`skillbuild-api`](https://github.com/AnilMokhara/skillbuild-api) backend hosted on Render.

### Architecture

```text
Browser (Next.js App Router UI on Vercel)
   ├── Authentication ──► Supabase Auth (Email/Password, Google OAuth, OTP Reset)
   └── API Requests   ──► skillbuild-api (Python API on Render)
```

---

## Key Features

### Authentication & Account Recovery
- Email and password sign-in with clear inline validation.
- Google OAuth sign-in configured with account selection (`prompt: "select_account"`).
- **Forgot Password** flow using a 6-digit email OTP verification step.
- Post-Google **Finish Creating Your Account** step with a **Back** control that clears accidental or stale Supabase sessions cleanly.

### Student Dashboard & Progress Tracking
- Summary overview cards for **My Subjects**, **Topics**, and **Completed** progress.
- Subject list with per-subject completion tracking across theory subjects and lab courses.
- Quick access to **Manage Subjects**, language selector (`EN`), profile controls, and bottom navigation (**Home**, **Learn**, **Exams**, **Career**, **Library**).

### Learning Hub
- Dedicated tracks for **B.Tech Academics**, **Coding & DSA**, **Aptitude & Reasoning**, and **Communication Skills**.

### Timed Mock Tests
- Timed exam practice interface to simulate real test conditions.
- Subject-wise past attempt history to track preparation and readiness over time.

### Career Preparation
- Focused modules for **Project Mentor & Lab Viva**, **ATS Resume Builder**, **Interview Simulator**, and **Career Roadmaps**.

### Study Resources & Administration
- Separate views for **PDFs** and uploaded **Files**.
- **Settings** page displaying account profile and academic configuration details.
- **Admin** panel for approving syllabus content, reviewing flagged tutor answers, and managing the semantic cache.

### UX & Reliability
- Global `ServerWakeupBanner` component to display backend startup status when the Render API wakes from idle.
- Custom vector branding (`app/icon.svg`) and `Geist` / `Geist Mono` typography loaded via `next/font/google`.

---

## Application Routes

| Route | Description |
| :--- | :--- |
| `/` | Sign in, Google OAuth, Forgot Password OTP flow, and signup completion |
| `/auth` | Authentication support routes |
| `/dashboard` | Student dashboard with subject cards, topic counts, and completion progress |
| `/learn` | Learning hub (Academics, Coding & DSA, Aptitude & Reasoning, Communication Skills) |
| `/mock-test` | Timed mock tests and subject-wise attempt history |
| `/career` | Project Mentor & Lab Viva, ATS Resume Builder, Interview Simulator, and Roadmaps |
| `/pdfs` | Study PDF resources |
| `/files` | Uploaded study files |
| `/settings` | Account profile and academic settings |
| `/admin` | Syllabus approvals, flagged tutor answers, and semantic cache management |

---

## Tech Stack

| Layer | Technology |
| :--- | :--- |
| **Framework** | Next.js `16.5.3` (App Router) |
| **UI Library** | React `19.3.1`, React DOM `19.3.1` |
| **Language** | TypeScript `^5` |
| **Styling** | Tailwind CSS `4.3.3` (`@tailwindcss/turbopack`) |
| **Typography** | Geist & Geist Mono (`next/font/google`) |
| **Icons** | Lucide React `^1.94.0` |
| **Auth Client** | Supabase JS (`@supabase/supabase-js` `^2.120.1`) |
| **Linting** | ESLint `^10` (`eslint-config-next` `16.5.3`) |
| **Hosting** | Vercel (Frontend) · Render (Backend API) |

---

## Project Structure

```text
skillbuild-web/
├── app/
│   ├── admin/              # Syllabus approval, flagged answers & cache review
│   ├── auth/               # Authentication routes
│   ├── career/             # Career preparation modules
│   ├── dashboard/          # Main student dashboard
│   ├── files/              # Uploaded study files
│   ├── learn/              # Structured learning tracks
│   ├── mock-test/          # Timed mock tests & attempt history
│   ├── pdfs/               # Study PDF library
│   ├── settings/           # Profile & academic settings
│   ├── globals.css         # Global styles
│   ├── icon.svg            # Custom SkillBuild graduation cap favicon
│   ├── layout.tsx          # Root layout, fonts, metadata & wakeup banner
│   └── page.tsx            # Auth entry & signup completion flow
├── components/
│   └── ServerWakeupBanner.tsx
├── lib/                    # Shared client utilities and helpers
├── public/                 # Static assets
├── eslint.config.mjs       # ESLint configuration
├── next.config.ts          # Next.js configuration
├── package.json            # Dependencies and scripts
└── tsconfig.json           # TypeScript configuration
```

---

## Local Development

### Prerequisites

- **Node.js** (project targets `@types/node` `^20`) and **npm**
- A **Supabase** project configured for email/password and Google OAuth authentication
- A running instance of [`skillbuild-api`](https://github.com/AnilMokhara/skillbuild-api) (or the live Render API URL)

### 1. Clone the repository and install dependencies

```bash
git clone [https://github.com/AnilMokhara/skillbuild-web.git](https://github.com/AnilMokhara/skillbuild-web.git)
cd skillbuild-web
npm install
```

### 2. Configure environment variables

Create a `.env.local` file in the project root:

```env
NEXT_PUBLIC_API_URL=[https://skillbuild-api.onrender.com](https://skillbuild-api.onrender.com)
NEXT_PUBLIC_SUPABASE_URL=your-supabase-project-url
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

| Variable | Purpose |
| :--- | :--- |
| `NEXT_PUBLIC_API_URL` | Base URL for the `skillbuild-api` backend service |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL used for authentication |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable (client-side) API key |

### 3. Start the development server

```bash
npm run dev
```

Open `http://localhost:3000` in your browser.

### Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the local Next.js development server |
| `npm run build` | Builds the application for production |
| `npm run start` | Runs the production build locally |
| `npm run lint` | Runs ESLint across the repository |

---

## Deployment

- **Frontend:** Hosted on **Vercel** at [skillbuild-web.vercel.app](https://skillbuild-web.vercel.app), connected to the `main` branch for automatic deployments on push.
- **Backend:** Hosted on **Render** at [skillbuild-api.onrender.com](https://skillbuild-api.onrender.com) from [`AnilMokhara/skillbuild-api`](https://github.com/AnilMokhara/skillbuild-api).

---

## Related Repositories

- **Frontend:** [AnilMokhara/skillbuild-web](https://github.com/AnilMokhara/skillbuild-web)
- **Backend API:** [AnilMokhara/skillbuild-api](https://github.com/AnilMokhara/skillbuild-api)

---

## Author

**Mokhara Anil**  
B.Tech CSE (AI & ML) · Lakireddy Bali Reddy College of Engineering (LBRCE)

- **GitHub:** [@AnilMokhara](https://github.com/AnilMokhara)
- **LinkedIn:** [linkedin.com/in/anil-mokhara](https://www.linkedin.com/in/anil-mokhara)

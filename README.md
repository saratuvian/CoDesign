# CoDesign

![Next.js](https://img.shields.io/badge/Next.js-16-black)
![React](https://img.shields.io/badge/React-19-61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)
![Flask](https://img.shields.io/badge/Flask-Python-green)
![Firebase](https://img.shields.io/badge/Firebase-Firestore-orange)
![APS](https://img.shields.io/badge/Autodesk-APS-red)

A full-stack collaborative web platform for interior designers and clients, designed to centralize the entire interior design workflow in a single digital workspace.

CoDesign enables project management, client collaboration, document sharing, budget tracking, meeting management, project visualization, notifications, and AI-assisted project insights through an integrated and role-based platform.

---

## 🎥 Demo Video

Watch the complete project demonstration:

**[▶ Watch the Demo](https://drive.google.com/file/d/1uttH2QpVTMzFl6f5TEfEgUnAq7IW5RyJ/view?usp=sharing)**

---

# Overview

CoDesign was developed as a Software Engineering Final Project at Azrieli College of Engineering Jerusalem.

The platform provides a shared digital workspace where interior designers and clients collaborate throughout the entire design lifecycle, from project creation and planning to budgeting, meetings, design decisions, document management, and project visualization.

Instead of relying on multiple disconnected tools, CoDesign centralizes all project information into a single platform with secure role-based access, persistent cloud storage, integrated visualization, and an AI-powered assistant.

### Core Capabilities

- Project Management
- Client Management
- Role-Based Authentication & Authorization
- Project File Management
- Meeting Scheduling and Global Calendar
- Decision Management
- Budget and Expense Tracking
- Invoice Management
- Autodesk Platform Services (APS) Visualization
- AI Project Assistant
- Activity Tracking
- Notification Center

---

# Main Features

## Designer Dashboard

Provides designers with a centralized overview of their projects, including:

- Active projects overview
- Recent project activities
- Upcoming meetings
- Notification center
- Quick access to project workspaces

---

## Client Dashboard

Provides clients with a personalized project experience, including:

- Project overview
- Project progress
- Recent activities
- Upcoming meetings
- Shared files
- Notifications
- AI Assistant

---

## Project Workspace

Each project is managed through a dedicated workspace containing:

- Overview
- Files
- Meetings
- Decisions
- Budget
- Visualizations
- AI Assistant

---

## File Management

The platform supports secure project file management through Firebase Storage.

Features include:

- File upload
- Open and download files
- Role-based visibility
- Sharing management
- Bulk selection
- Bulk deletion
- Role-based soft deletion
- Persistent cloud storage

---

## Meetings

Meeting management includes:

- Schedule meetings
- Meeting history
- Attendance confirmation
- Meeting summaries
- Global Calendar integration
- Designer-only deletion of past meetings

---

## Decisions

Decision management supports the complete approval workflow:

- Create project decisions
- Client approval or change requests
- Decision status tracking
- Client comments
- Revision workflow

---

## Budget Management

The budgeting module provides:

- Planned budget
- Expense tracking
- Financial commitments
- Remaining budget
- Supplier management
- Invoice uploads
- Budget summaries

---

## Visualizations

Integrated Autodesk Platform Services (APS) Viewer.

Supported visualization types include:

- DWG drawings
- 2D project plans
- Image visualizations
- PDF visualizations

---

## AI Assistant

The platform includes a Tool-First AI Assistant that combines deterministic project services with LLM-powered natural language responses.

Current capabilities include:

- Project Status Summary
- Budget Summary
- File Search
- Meeting Information
- Decision Information
- Visualization Information

The Assistant uses deterministic backend services whenever possible and falls back to the Groq API (Llama 3.3 70B Versatile) only for unsupported or general-purpose requests.

---

# Technology Stack

## Frontend

- Next.js 16 (App Router)
- React
- TypeScript
- Tailwind CSS
- shadcn/ui
- Lucide Icons

## Backend

- Flask
- Python

## Cloud Services

- Firebase Authentication
- Cloud Firestore
- Firebase Storage

## Visualization

- Autodesk Platform Services (APS)

## Artificial Intelligence

- Groq API
- Llama 3.3 70B Versatile
- Tool-First Hybrid Assistant Architecture

---

# System Architecture

The application follows a layered architecture that separates the user interface, business logic, cloud services, backend integrations, and AI capabilities.

```text
Frontend (Next.js 16 + React)
        │
        ▼
AppContext
        │
        ▼
Service Layer
        │
        ├────────► Firebase Authentication
        ├────────► Cloud Firestore
        ├────────► Firebase Storage
        │
        ▼
Flask Backend
        │
        ├────────► Autodesk Platform Services (APS)
        │
        └────────► AI Assistant API
                    │
                    ▼
             Assistant Orchestrator
                    │
                    ▼
              Intent Router
                    │
        ┌───────────┴───────────┐
        ▼                       ▼
Repositories            LLM Provider (Groq)
        │                       │
        ▼                       ▼
Cloud Firestore /       Natural Language
Firebase Storage / APS      Responses
```

The architecture follows a **Service-First** approach, where UI components never communicate directly with Cloud Firestore. All business logic is encapsulated inside the Service Layer and backend services, providing a clean separation of concerns and making the system easier to maintain and extend.

---

# Screenshots

## Login

![Login](images/login.png)

**Highlights**

- Secure authentication
- Modern branding
- Responsive login experience

---

## Designer Dashboard

![Designer Dashboard](images/designer-dashboard.png)

**Highlights**

- Project overview
- Recent activities
- Notification center
- Upcoming meetings

---

## Projects

![Projects](images/projects.png)

**Highlights**

- Project cards
- Search and filtering
- Project creation
- Project management

---

## Project Workspace

![Workspace](images/workspace.png)

**Highlights**

- Project navigation
- Overview dashboard
- Centralized workspace

---

## Files

![Files](images/files.png)

**Highlights**

- File upload
- File sharing
- Bulk operations
- Role-based visibility

---

## Meetings

![Meetings](images/meetings.png)

**Highlights**

- Meeting scheduling
- Global Calendar integration
- Meeting history
- Attendance management

---

## Decisions

![Decisions](images/decisions.png)

**Highlights**

- Decision workflow
- Status tracking
- Client feedback
- Revision management

---

## Budget

![Budget](images/budget.png)

**Highlights**

- Budget overview
- Expense tracking
- Supplier management
- Invoice management

---

## Visualizations

![Visualizations](images/visualizations.png)

**Highlights**

- Autodesk Platform Services Viewer
- DWG visualization
- Image and PDF support

---

## AI Assistant

![Assistant](images/assistant.png)

**Highlights**

- Project insights
- File search
- Budget summary
- Meeting information
- Natural language assistance

---

## Client Dashboard

![Client Dashboard](images/client-dashboard.png)

**Highlights**

- Personalized project overview
- Recent activities
- Shared resources
- Role-based interface

---

# Folder Structure

```text
CoDesign/
│
├── backend/
│   ├── app.py
│   ├── requirements.txt
│   ├── assistant_orchestrator.py
│   ├── repositories/
│   ├── services/
│   ├── static/
│   └── config/
│
├── frontend/
│   ├── app/
│   ├── components/
│   ├── lib/
│   ├── public/
│   ├── package.json
│   └── tsconfig.json
│
├── docs/
│   ├── architecture.md
│   ├── Firestore_Data_Model.md
│   ├── AI-Assistant-Design-v1.0.md
│   └── diagrams/
│
├── images/
│
├── README.md
├── .env.example
└── .gitignore
```

---

# Installation

## Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/CoDesign.git
cd CoDesign
```

Replace `YOUR_USERNAME` with your GitHub username after publishing the repository.

---

## Frontend

Install the frontend dependencies and start the development server:

```bash
cd frontend
npm install
npm run dev
```

The frontend will be available at:

```text
http://localhost:3000
```

---

## Backend

Install the backend dependencies and start the Flask server:

```bash
cd backend
pip install -r requirements.txt
python app.py
```

Before running the backend, configure the required environment variables and Firebase credentials as described in `.env.example`.

---

# Documentation

Additional project documentation is available in the `docs/` directory:

- Architecture Documentation
- Firestore Data Model
- AI Assistant Design
- System Diagrams

---

# Future Improvements

Planned future enhancements include:

- Advanced AI capabilities
- Drawing and floor plan understanding
- APS metadata analysis
- Retrieval-Augmented Generation (RAG)
- Multi-designer collaboration
- Team management
- Calendar synchronization
- Email and push notifications
- Multi-studio SaaS support

---

# Authors

**Sara Tuvian**

B.Sc. Software Engineering – Final Project

Azrieli College of Engineering Jerusalem

2026

## Copyright

© 2026 Sara Tuvian.

This project was developed as a Software Engineering Final Project and is currently under active development.

The source code is published for academic and portfolio purposes only.

All rights reserved.
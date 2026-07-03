# CoDesign Architecture

**Version:** 2.0  
**Status:** MVP Architecture Frozen  
**Project Phase:** Final MVP
**Last Updated:** July 2026

---

# 1. Overview

CoDesign is a collaborative web platform for interior designers and clients.

The platform centralizes the entire interior design workflow, enabling designers and clients to collaborate throughout the project lifecycle.

The system manages:

- Users and authentication
- Studios
- Clients
- Projects
- Project Members
- Meetings
- Decisions
- Budget and Expenses
- Files
- Visualizations
- Activities
- Notifications
- Settings
- AI Assistant

The architecture is based on the following principles:

- Firebase Authentication for user identity and authentication
- Cloud Firestore as the primary persistent data store
- Firebase Storage for binary file storage
- A Service Layer separating the UI from backend services
- Project-based authorization through ProjectMembers
- Support for multi-client projects
- User-targeted activities and notifications
- A Tool-First AI Assistant architecture

Project files and visualizations are stored in Firebase Storage, while Cloud Firestore stores their metadata together with permanent Storage references.

DWG visualizations are rendered using Autodesk Platform Services (APS).

---

# 2. Design Principles

The system follows these architectural principles:

- Layered architecture
- Service-first design
- Separation of concerns
- Cloud Firestore as the source of truth
- Firebase Authentication as the identity provider
- Asynchronous service APIs
- Project-centered access model
- Studio isolation
- Firebase Storage-backed file handling
- Minimal duplicated state
- UI components never access Cloud Firestore directly
- UI components never manipulate application data directly

---

# 3. High-Level Architecture

```text
UI Components
        │
        ▼
AppContext
        │
        ▼
Service Layer
      │
      ├────────► Cloud Firestore
      ├────────► Firebase Storage
      └────────► Firebase Authentication
```

## Responsibilities

### UI Components

- Render screens
- Handle user interactions
- Call services
- Present loading, empty and error states
- Never access Cloud Firestore directly
- Never manipulate application data directly

### AppContext

AppContext acts as a bridge layer.

It owns:

- Authentication state
- Current user profile
- Role
- Studio ID
- Navigation state
- Active project state
- Initial project tab state

It does not own migrated domain data.

### Service Layer

Services own:

- Business logic
- Validation
- CRUD operations
- Cloud Firestore reads and writes
- Firebase Storage operations
- Data mapping between Cloud Firestore documents and UI types
- Activity creation
- Notification creation
- Derived summaries

### Cloud Firestore

Cloud Firestore is the persistent source of truth for all migrated modules.

### Firebase Authentication

Firebase Authentication owns:

- Login
- Logout
- User identity
- User authentication
- Email
- Display name

---

# 4. Technology Stack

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

## Cloud

- Firebase Authentication
- Cloud Firestore
- Firebase Storage

## Visualization

- Autodesk Platform Services (APS Viewer)

## AI

- Groq API
- Llama 3.3 70B Versatile

## Deferred

The following capabilities are planned for future versions:

- PDF content understanding
- Drawing and floor plan understanding
- APS metadata assistant
- Calendar synchronization
- Email notifications
- Push notifications

---

# 4.1 Assistant Backend Architecture

The Assistant backend is implemented as a layered architecture.

```text
Flask Route
      │
      ▼
Assistant Orchestrator
      │
      ▼
Intent Router
      │
      ▼
Repositories
      │
      ▼
Cloud Firestore / Firebase Storage / APS
      │
      ▼
LLM Provider (Fallback only)
```

## Responsibilities

### Flask Route

- Receives Assistant requests
- Validates input
- Delegates processing to the Assistant Orchestrator

### Assistant Orchestrator

- Coordinates Assistant execution
- Selects the appropriate workflow
- Aggregates project data
- Builds the final response

### Intent Router

- Detects deterministic intents
- Selects the appropriate repository or backend service
- Avoids unnecessary LLM calls

### Repositories

Repositories perform domain-specific data retrieval and updates.

Examples include:

- Meetings Repository
- Budget Repository
- Files Repository
- Decisions Repository
- Visualizations Repository

Repositories communicate directly with Cloud Firestore, Firebase Storage and APS.

### LLM Provider

The LLM Provider is used only when deterministic processing is not applicable.

The current MVP uses the Groq API with the Llama 3.3 70B Versatile model.

Typical use cases include:

- General knowledge
- Natural language explanations
- Unsupported requests

The LLM Provider is isolated behind a provider abstraction, allowing future replacement or addition of other LLM providers (e.g. OpenAI, Gemini or other compatible models) without requiring changes to the Assistant architecture.

---

# 5. Domain Model

---

## Studio

A Studio represents a single interior design business.

Each user belongs to exactly one Studio.

The current MVP uses:

```text
studioId = "studioA"
```

A dedicated `studios` collection is not required for the current MVP.

A future SaaS version may introduce:

```text
studios/{studioId}
```

with:

- Studio name
- Owner
- Billing status
- Team settings
- Studio-level permissions

The Studio ID is not editable through the Settings screen because it controls data isolation and authorization.

---

## User

A User represents an authenticated account.

Stored in:

```text
users/{uid}
```

Fields:

```text
uid
email
displayName
phone?
role
studioId
createdAt?
updatedAt?
```

Roles:

```text
designer
client
```

Responsibilities:

- Authentication identity
- Role
- Studio membership
- User profile
- User-specific notifications

Firebase Authentication owns:

```text
uid
email
displayName
authentication state
```

Cloud Firestore (`users/{uid}`) owns:

```text
role
studioId
phone
profile mirror fields
```

The `phone` field belongs to the user profile rather than to any specific project.

---

## Client

A Client represents a business entity rather than an authenticated account.

Stored in:

```text
clients/{clientId}
```

A Client may or may not be linked to an authenticated User.

Fields:

```text
id
studioId
fullName
email
phone
companyName?
notes?
linkedUserUid?
createdAt
updatedAt
```

Important distinction:

```text
Client = Business entity
User = Authenticated account
```

A Client becomes linked to a User through:

```text
clients.linkedUserUid = users.uid
```

---

## Client Auto-Onboarding

A Designer can create a Client before the client has an authenticated account.

When the client later signs in using Firebase Authentication with the same email address:

1. The system searches for an existing Client with a matching email address.
2. If exactly one matching Client is found:
   - Creates `users/{uid}`
   - Sets the user's role to `client`
   - Copies the display name, email, phone number and `studioId`
   - Updates `clients/{clientId}.linkedUserUid`
   - Creates the required `ProjectMembers` records for all associated projects
3. If no matching Client is found, no user profile is created automatically.
4. If multiple Clients share the same email address, onboarding is aborted to avoid ambiguity.

This workflow allows Designers to create business Client records without creating authentication credentials or managing passwords.

---

## Project

A Project represents a single interior design project.

Stored in:

```text
projects/{projectId}
```

Fields include:

```text
id
studioId
name
location
status
budgetPlanned
phases
createdAt
updatedAt
```

A Project belongs to one Studio.

A Project may include one or more Clients.

A Project owns or is associated with:

- Meetings
- Decisions
- Expenses
- Files
- Visualizations
- Activities
- Notifications

Every Project must be associated with at least one Client.

---

## ProjectClients

`ProjectClients` represents the relationship between Projects and business Clients.

Stored in:

```text
projectClients/{projectId_clientId}
```

Fields:

```text
projectId
clientId
studioId
createdAt
updatedAt
```

Purpose:

- Support projects with multiple Clients
- Preserve Client as a business entity
- Enable client-specific filtering

---

## ProjectMembers

`ProjectMembers` controls authenticated access to Projects.

Stored in:

```text
projectMembers/{projectId_userUid}
```

Fields:

```text
projectId
studioId
userUid
role
clientId?
isActive
createdAt
updatedAt
```

Purpose:

- Grant authenticated users access to a Project
- Support Clients, Designers and future roles
- Enable project-based authorization

Access model:

```text
Project
   │
   ▼
ProjectMembers
   │
   ▼
Users
```

This separation enables:

- Multiple Clients per Project
- Multiple Designers in the future
- Future Project Managers
- Fine-grained authorization
- A clean separation between business entities and authenticated users

---

# 6. Authentication

Authentication is handled exclusively by Firebase Authentication.

Authentication flow:

1. The user signs in using Firebase Authentication.
2. AppContext receives the authenticated Firebase user.
3. The application loads the corresponding `users/{uid}` document from Cloud Firestore.
4. If the user profile already exists, the application continues normally.
5. If no user profile exists:
   - The system searches for a matching Client using the authenticated email address.
   - If exactly one matching Client is found:
     - Creates the user profile.
     - Links the Client.
     - Creates the required `ProjectMembers` records.
   - Otherwise, the onboarding process stops safely.

Designers never create or manage user passwords.

User authentication and password management remain the exclusive responsibility of Firebase Authentication.

---

# 7. Authorization

Authorization is project-based.

Authentication determines who the user is.

ProjectMembers determines which Projects an authenticated user can access.

Current roles:

```text
designer
client
```

Future roles:

```text
projectManager
viewer
admin
```

Authorization rules:

- Designers can access Projects that belong to their Studio.
- Clients can access only Projects for which they are registered as ProjectMembers.
- Notifications are delivered only to their intended authenticated recipients.
- Activities are filtered according to visibility and recipient.

---

# 8. Firestore Collections

Current collections:

```text
users

clients

projects

projectClients

projectMembers

meetings

expenses

files

visualizations

decisions

activities

notifications

assistant_messages
```

Collection purposes:

### users

Authenticated user profiles.

### clients

Business client entities.

### projects

Interior design projects.

### projectClients

Relationship between Projects and Clients.

### projectMembers

Relationship between authenticated Users and Projects.

### meetings

Project meetings.

Supports multiple selected clients through:

```text
clientIds[]
```

### expenses

Budget items.

Invoice files are stored in Firebase Storage, while Cloud Firestore stores their associated metadata and permanent Storage references.

### files

Project file metadata.

Stores:

- visibility
- uploader
- deletion state
- Firebase Storage reference
- metadata

Binary file content is stored in Firebase Storage.

### visualizations

Visualization metadata.

Stores:

- APS viewer reference
- Firebase Storage reference
- preview metadata
- status
- version

Image and PDF visualizations are stored in Firebase Storage.

DWG visualizations continue to be rendered through Autodesk Platform Services (APS).

### decisions

Project decisions.

### activities

Project activity feed.

### notifications

Per-user notifications.

Firestore Auto IDs are used unless deterministic IDs are required.

Deterministic IDs currently exist for:

```text
projectMembers

projectClients
```

### assistant_messages

Private Assistant conversations.

Each conversation is isolated per:

```text
projectId + userUid
```

The Assistant chat is never shared between users.

Only the owning authenticated user can load or clear their own conversation.

Assistant message UI formatting (parts, quick actions) is reconstructed dynamically and is not persisted.

---

# 9. Service Layer

Every domain is implemented through a dedicated service.

Current services include:

```text
userService

clientService

projectService

projectMemberService

meetingService

decisionService

budgetService

fileService

visualizationService

activityService

notificationService
```

Responsibilities:

- Validation
- Business rules
- Firestore CRUD
- Mapping Firestore documents
- Derived calculations
- Activity creation
- Notification creation
- Permission checks

Rules:

- Components never access Firestore directly.
- Components never manipulate mock data directly.
- Services expose asynchronous APIs.
- Services are the single owner of business logic.

---

# 10. State Management

Domain data belongs to Services.

AppContext owns only application state.

AppContext responsibilities:

- Auth user
- User profile
- Current role
- Studio ID
- Navigation
- Active project
- Initial tab state

Services own:

- Meetings
- Budget
- Files
- Visualizations
- Decisions
- Activities
- Notifications
- Clients
- Projects

This prevents duplicated state ownership.

---

# 11. Activities

Activities represent important events that occurred inside a project.

Stored in:

```text
activities
```

Each Activity contains:

```text
id
projectId
type
message
createdAt
createdBy
visibleTo
recipientUid?
```

Activities power:

- Project Overview
- Recent Updates
- Future Audit Log

Activities are immutable historical events.

Deleting or hiding a file does not delete the Activity.

---

# 12. Notifications

Notifications are user-based.

Stored in:

```text
notifications
```

Each notification contains:

```text
id
projectId
activityId?
type
message
recipientRole
recipientUid?
read
createdAt
```

Rules:

- Each authenticated user owns their own notification state.
- Notifications are never shared.
- Meeting notifications target only the selected client users.
- Upload notifications exclude the uploader.
- Read status is stored per notification.

Unread notifications appear in the TopBar.

---

# 13. Meetings

Meetings are stored in:

```text
meetings
```

Meeting fields include:

```text
id
projectId
studioId
clientIds
type
date
time
durationMinutes
status
clientResponse
location?
notes?
summary?
followUps?
proposedDate?
proposedTime?
cancelReason?
createdAt
updatedAt
createdBy
updatedBy
```

Important rules:

- A meeting belongs to one Project.
- A meeting may be relevant to one or more Clients.
- `clientIds` determines which Clients participate in the meeting.
- Designers see all meetings in their projects.
- Clients see only meetings where their business Client ID appears in `clientIds`.

Meeting creation must behave consistently from:

- Meetings tab
- Global Calendar

The meeting dialog must allow client selection when a project has multiple Clients.

---

# 14. Decisions

Decisions are stored in:

```text
decisions
```

Decision fields include:

```text
id
projectId
studioId
title
description
status
revision
image?
attachmentUrl?
attachmentName?
attachmentType?
createdAt
updatedAt
createdBy
updatedBy
approvedAt?
approvedBy?
changeRequestComment?
changeRequestedAt?
changeRequestedBy?
```

Decision workflow:

1. Designer creates a decision.
2. Client approves or requests changes.
3. Designer updates the decision if needed.
4. Activities and notifications are generated for important status changes.

Decisions are project-scoped.

---

# 15. Budget and Expenses

Budget is managed through Expenses.

Expenses are stored in:

```text
expenses
```

Expense fields include:

```text
id
projectId
studioId
item
supplier
cost
status
category
date
notes?
invoiceFileName?
invoiceUrl?
invoiceMimeType?
createdAt
updatedAt
createdBy
updatedBy
createdByUid?
createdByName?
updatedByUid?
updatedByName?
```

Budget summary is derived from Expenses.

The system computes:

```text
planned
committed
paid
remaining
utilization
isOverBudget
```

Important decision:

```text
project.budgetUsed is not the source of truth.
```

Budget usage is calculated from expenses.

Invoice files are metadata-only until Storage is enabled.

---

# 16. Files

Files are stored in Firebase Storage.

Collection:

```text
files
```

File fields include:

```text
id
projectId
studioId
name
kind
uploadDate
status
uploadedBy
uploadedByUid?
uploadedByName?
visibleTo
deletedFor
fileUrl?
storagePath?
mimeType?
originalFileName?
sizeBytes?
createdAt
updatedAt
```

Important rules:

- Binary file content is stored in Firebase Storage.
- Cloud Firestore stores the file metadata together with the permanent Storage reference.
- `localObjectUrl` is never persisted.
- Only the uploader can edit sharing.
- Non-uploaders can delete only for themselves.
- Delete is implemented as role-level soft delete.
- If both Designer and Client delete the file, the Firestore metadata document is permanently removed.
- The corresponding Storage object is also removed when the file is permanently deleted.

File upload creates:

- Activity
- Notification for relevant recipients

Uploader does not receive their own upload notification.

---

# 17. Visualizations

Visualizations are stored in Cloud Firestore together with Firebase Storage references.

The visualization binary files are stored in Firebase Storage, while Firestore stores the project metadata and permanent file references.

Collection:

```text
visualizations
```

Visualization fields include:

```text
id
projectId
studioId
name
fileName
type
version
status
viewerUrl?
previewImage?
fileUrl?
storagePath?
mimeType?
sizeBytes?
originalFileName?
createdAt
updatedAt
```

Important rules:

- APS backend remains unchanged.
- Image and PDF visualizations are stored in Firebase Storage.
- DWG visualizations continue to use the APS Viewer.
- Firestore stores permanent Storage references.
- Deleting a visualization removes both its Firestore metadata and its Storage object.
- The Viewer selects the appropriate viewer according to the visualization type.

Visualization upload creates:

- Activity
- Notification for relevant recipients

Uploader does not receive their own upload notification.

---

# 18. Settings

Settings is a user-level feature.

It is not project-specific.

Settings applies to the currently authenticated user.

Editable fields:

```text
displayName
email
phone
```

Read-only fields:

```text
role
studioId
```

Field ownership:

```text
displayName -> Firebase Auth + users/{uid}
email       -> Firebase Auth + users/{uid}
phone       -> users/{uid}
role        -> users/{uid}
studioId    -> users/{uid}
```

Designer access:

- Settings appears in the Designer sidebar.

Client access:

- Settings appears as an icon-only button in the Client TopBar.
- The Settings icon is placed immediately next to the Logout button.

Studio ID is not editable from Settings.

Reason:

```text
studioId controls data isolation and permissions.
```

Changing Studio should be an admin-level operation in the future, not a normal user setting.

---

# 19. AI Assistant

The AI Assistant is a project-scoped feature designed to assist designers and clients using deterministic project data.

The Assistant follows a **Tool-First Hybrid Architecture**.

Instead of relying on an LLM to decide which operations to execute, the backend first routes user requests through deterministic internal tools.

Only when a request cannot be handled deterministically is the LLM Provider used as a fallback.

The current MVP uses the Groq API with the Llama 3.3 70B Versatile model as the fallback LLM.

## Assistant Architecture

```text
Assistant UI
      │
      ▼
POST /api/assistant/chat
      │
      ▼
Assistant Orchestrator
      │
      ▼
Intent Router
      │
      ├───────────────┐
      ▼               ▼
Internal Tools     LLM Provider (Groq)
      │               │
      ▼               ▼
Firestore / APS   Natural Language Response
```

The Assistant Orchestrator is responsible for:

- Routing requests
- Calling internal repositories
- Aggregating project data
- Returning structured responses

The LLM Provider is **not responsible** for selecting or executing project operations.

The LLM Provider is used only for:

- Natural language generation
- General knowledge questions
- Explanations
- Unsupported requests

## Current MVP Capabilities

The Assistant MVP focuses on a small number of high-value features.

### 1. Project Status Summary

Generate a complete summary of a project by combining data from:

- Meetings
- Budget
- Decisions
- Files
- Visualizations
- Activities
- Notifications

### 2. File Search

The Assistant can search project files using deterministic backend tools.

Supported search modes include:

- Search by file name
- Search by file type

The Assistant returns:

- File metadata
- Upload information
- Direct Firebase Storage link for opening the file

### 3. Budget Summary

The Assistant can generate a deterministic budget summary including:

- Planned budget
- Committed amount
- Paid amount
- Remaining budget
- Budget utilization
- Expense count
- Expense grouping by status
- Expense grouping by category
- Expense grouping by supplier
- Invoice availability

### 4. APS Metadata Assistant (Optional)

If APS metadata is available, the Assistant may answer questions such as:

- Number of rooms
- Number of doors
- Number of windows
- Other model metadata

This capability is optional for the MVP.

## Assistant Persistence

Assistant conversations are persisted in Cloud Firestore.

Collection:

```text
assistant_messages
```

Each conversation is private to the authenticated user.

Messages are grouped by:

```text
projectId + userUid
```

The frontend reconstructs Assistant formatting dynamically from the stored message text.

The **Clear Chat** action removes only the current user's conversation for the active project.

---

# 20. Architectural Decisions (ADR)

The following architectural decisions are frozen.

---

## ADR-001

Clients remain business entities.

Authentication is handled exclusively by Users.

---

## ADR-002

Users register themselves through Firebase Authentication.

Designers never create passwords.

---

## ADR-003

Client onboarding is automatic.

When a user authenticates using an email that matches exactly one existing Client:

- Create the User profile.
- Link the Client.
- Create ProjectMembers.
- Continue normal login.

---

## ADR-004

Project access is determined exclusively through ProjectMembers.

Projects never grant access directly to Clients.

---

## ADR-005

Cloud Firestore is the single source of truth for all application data.

---

## ADR-006

Firebase Authentication owns user identity.

Cloud Firestore owns application profile data.

---

## ADR-007

All domain logic belongs to the Service Layer.

Business rules are never implemented inside UI components.

---

## ADR-008

AppContext is a bridge layer.

It owns application state but not domain data.

---

## ADR-009

Projects require at least one Client.

Projects may contain multiple Clients.

---

## ADR-010

Meetings support multiple selected Clients.

Meeting visibility, notifications and activities are filtered according to `clientIds`.

---

## ADR-011

Notifications are user-based.

Every authenticated user owns independent notification state.

---

## ADR-012

Activities represent immutable historical events.

Deleting a file or visualization must not delete the corresponding Activity.

---

## ADR-013

Files use role-based soft delete.

Deleting for one role hides the file only for that role.

The metadata document is permanently removed only after both the Designer and the Client delete it.

---

## ADR-014

Only the uploader may modify file sharing.

Other users may only delete the file for themselves.

---

## ADR-015

Budget summaries are derived.

Expenses are the only source of truth.

Projects never maintain a synchronized budget-used value.

---

## ADR-016

Visualization metadata is stored in Cloud Firestore.

Visualization binary files are stored in Firebase Storage.

Cloud Firestore stores permanent Storage references together with the visualization metadata.

DWG visualizations continue to be rendered using Autodesk Platform Services (APS).

---

## ADR-017

Settings are user-level.

Settings never belong to a project.

---

## ADR-018

Studio membership is immutable through the Settings screen.

Changing the Studio is an administrative operation.

---

## ADR-019

Activity and Notification generation is centralized inside the Service Layer.

UI components never create them directly.

---

## ADR-020

Services expose asynchronous APIs.

UI components interact only with Services.

---

## ADR-021

The AI Assistant follows a Tool-First Hybrid Architecture.

Supported business operations are executed through deterministic backend services and repositories.

The LLM Provider is used only when deterministic processing is not applicable.

---

## ADR-022

Assistant conversations are private to each authenticated user.

Conversation ownership is determined by:

```text
projectId + userUid
```

Assistant conversations are never shared between users.

---

## ADR-023

Firebase Storage stores binary project assets.

Cloud Firestore stores metadata together with permanent Storage references.

---

## ADR-024

Project navigation always starts from the Projects page.

The Project Workspace contains all project-specific modules, while the Dashboard provides only aggregated or overview information.

## ADR-021 – AI Assistant Architecture

### Status

Accepted

### Context

The AI Assistant is intended to answer project-specific questions while providing deterministic, predictable behavior for business operations.

Project data resides in Firebase (Cloud Firestore and Firebase Storage) and is accessed through the backend Service Layer.

### Decision

The AI Assistant follows a **Tool-First Hybrid Architecture**.

The Assistant Orchestrator is responsible for:

- Detecting the user intent.
- Selecting the appropriate backend service.
- Coordinating repository calls.
- Returning a structured response.

Business capabilities are implemented through deterministic backend services.

Each service accesses project data only through the Repository Layer.

The LLM Provider is **not responsible** for:

- Selecting tools.
- Querying Cloud Firestore directly.
- Executing business logic.
- Making project-state decisions.

The LLM Provider is used only as a fallback for:

- General knowledge
- Natural language generation
- Explanations
- Unsupported requests
- Future advanced document analysis

The current MVP uses the **Groq API** with the **Llama 3.3 70B Versatile** model as the fallback LLM.

### Current Tool Set

Current deterministic Assistant capabilities include:

- Project Status Summary
- File Search
- Budget Summary
- Meeting Information
- Visualization Information

Additional capabilities can be added by implementing new backend services and repositories while preserving the same architecture.

### Architecture

```text
Assistant UI
        │
        ▼
Assistant Orchestrator
        │
        ▼
Backend Services
        │
        ▼
Repositories
        │
        ▼
Cloud Firestore / Firebase Storage / APS
```

### Consequences

Advantages:

- Predictable behavior
- Consistent business logic
- Separation of concerns
- Easier testing
- Lower LLM usage
- Lower operating cost
- Better maintainability
- Easier future expansion through new tools

Trade-offs:

- Each new Assistant capability requires a dedicated backend service.
- New repositories may be required when introducing additional data domains.

## ADR-022

Assistant conversations are persisted per authenticated user.

Conversation ownership is determined by:

```text
projectId + userUid
```

Assistant conversations are never shared between users, even when multiple users belong to the same project.

UI-specific formatting is not stored in Firestore and is reconstructed dynamically by the frontend.

---

# 21. Future Extensions

The architecture has been designed to support future expansion while preserving the current layered architecture and service boundaries.

## Already Implemented

The following capabilities have already been integrated into the current architecture:

- Firebase Authentication
- Cloud Firestore integration
- Firebase Storage integration
- Permanent file URLs
- Permanent visualization URLs
- APS Viewer integration
- Tool-First AI Assistant architecture
- Repository-based Assistant data access
- Project Status Summary
- File Search
- Budget Summary
- Assistant conversation persistence
- Private Assistant conversations
- Firebase Storage support for images, PDF files and DWG project assets

## Planned Extensions

The following capabilities remain future work.

### AI

- Advanced Meetings Assistant
- Decisions Assistant enhancements
- PDF content analysis
- Drawing and floor plan understanding
- Retrieval-Augmented Generation (RAG)
- APS metadata reasoning
- Project recommendations and next-action suggestions

### Collaboration

- Real-time collaboration
- File version history
- Timeline generation
- Advanced audit log
- Suggested next actions

### Platform

- Multiple designers per project
- Project managers
- Viewer role
- Invitation workflow
- Team management
- Studio administration
- Fine-grained permissions
- Multi-studio SaaS deployment
- Billing and subscriptions

### Integrations

- MCP integrations
- External APIs
- Calendar synchronization
- Email notifications
- Push notifications

---

# 22. Firebase Storage

Project files and visualizations are stored in Firebase Storage.

Cloud Firestore stores the associated metadata together with permanent Storage references.

Files are uploaded through the frontend Service Layer, which coordinates uploads, metadata persistence and business rules.

Current Storage structure:

```text
projects/
    └── {projectId}/
            ├── files/
            └── visualizations/
```

Cloud Firestore stores:

```text
fileUrl
storagePath
mimeType
sizeBytes
originalFileName
```

This architecture provides:

- Permanent file access
- Assistant file retrieval
- Image visualization
- PDF visualization
- Secure Storage references
- Separation between binary content and metadata

DWG visualizations continue to be rendered using Autodesk Platform Services (APS).

# 23. Diagrams

Planned architecture documentation:

- High-Level Architecture Diagram
- Component Diagram
- Service Layer Diagram
- Firestore Entity Relationship Diagram (ERD)
- Authentication Flow
- Client Auto-Onboarding Flow
- Authorization Flow
- Navigation Flow
- Notification Flow
- Activity Flow
- Project Lifecycle Diagram
- Meeting Lifecycle Diagram
- File Lifecycle Diagram
- Visualization Flow
- AI Assistant Architecture

---

# End of Document
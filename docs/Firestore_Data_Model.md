# Firestore Data Model

Version: 1.0

---

# Overview

CoDesign uses Google Cloud Firestore as the primary persistent data store.

Firestore serves as the single source of truth for all project data.

The application follows a layered architecture:

```text
UI
   │
   ▼
API Routes
   │
   ▼
Service Layer
   │
   ▼
Repository Layer
   │
   ▼
Cloud Firestore
```

Components never access Firestore directly.

All reads and writes are performed through the Repository and Service layers.

---

# Collections

## users

Stores authenticated application users.

Fields:

```text
id
email
displayName
role
studioId
createdAt
updatedAt
```

---

## studios

Represents design studios.

Fields:

```text
id
name
ownerUid
createdAt
updatedAt
```

---

## clients

Stores client information.

Fields:

```text
id
studioId
name
email
phone
notes
createdAt
updatedAt
```

---

## projects

Stores all interior design projects.

Fields:

```text
id
studioId
clientId
name
description
status
location
startDate
targetDate
createdAt
updatedAt
```

---

## projectMembers

Maps users to projects.

Fields:

```text
id
projectId
userUid
role
createdAt
```

---

## meetings

Stores project meetings.

Fields:

```text
id
projectId
studioId
title
description
date
location
participants
status
createdAt
updatedAt
```

---

## decisions

Stores project decisions.

Fields:

```text
id
projectId
studioId
title
description
status
createdBy
approvedBy
createdAt
updatedAt
```

---

## expenses

Stores project expenses.

Fields:

```text
id
projectId
studioId
category
supplier
description
amount
currency
status
invoiceNumber
invoiceUrl
createdAt
updatedAt
```

---

## files

Stores uploaded file metadata.

Binary files are stored in Firebase Storage.

Fields:

```text
id
projectId
studioId
name
kind
uploadDate
status
uploadedBy
uploadedByUid
uploadedByName
visibleTo
deletedFor
fileUrl
mimeType
originalFileName
sizeBytes
storagePath
createdAt
updatedAt
```

---

## visualizations

Stores project visualization metadata.

Fields:

```text
id
projectId
studioId
name
source
fileName
status
previewImage
viewerUrl
createdAt
updatedAt
```

---

## activities

Stores project activity history.

Fields:

```text
id
projectId
studioId
type
message
createdBy
visibleTo
createdAt
```

---

## notifications

Stores user notifications.

Fields:

```text
id
projectId
studioId
activityId
recipientUid
recipientRole
type
message
read
createdAt
```

---

## assistant_messages

Stores Assistant conversation history.

Each authenticated user owns an independent conversation for each project.

Conversation uniqueness:

```text
projectId + userUid
```

Fields:

```text
id
projectId
studioId
userUid
userName
userRole
author
text
requestId
createdAt
```

Assistant-specific UI elements (message parts, quick actions, formatting) are reconstructed dynamically by the frontend and are not stored in Firestore.

---

# Relationships

```text
Studio
   │
   ├──────────────► Users
   │
   ├──────────────► Clients
   │
   └──────────────► Projects
                        │
                        ├────────────► Project Members
                        ├────────────► Meetings
                        ├────────────► Decisions
                        ├────────────► Expenses
                        ├────────────► Files
                        ├────────────► Visualizations
                        ├────────────► Activities
                        ├────────────► Notifications
                        └────────────► Assistant Messages
```

---

# Storage Strategy

Cloud Firestore stores structured application data.

Firebase Storage stores binary project assets including:

- Documents
- Images
- DWG files
- Invoices
- Visualization resources

Firestore stores only the metadata and Storage references.

---

# Data Access Principles

The application follows the Repository Pattern.

All Firestore access passes through:

```text
Repository
      │
      ▼
Service
      │
      ▼
API
      │
      ▼
Frontend
```

Business logic never accesses Firestore directly.

The Assistant follows the same architecture and retrieves project information exclusively through backend services.

---

# Assistant Data Model

Assistant conversations are persisted in Cloud Firestore.

Conversation ownership is determined by:

```text
projectId + userUid
```

Each authenticated user has a private conversation for every project.

Messages are restored automatically when reopening a project.

The "Clear Chat" action removes only the current user's conversation for the active project.

---

# Design Principles

- Cloud Firestore is the single source of truth.
- Firebase Storage stores only binary assets.
- Repository and Service layers isolate Firestore from the UI.
- Collections are organized around business entities.
- Authentication and authorization are enforced by the backend.
- Assistant conversations are private per authenticated user and project.
- Firestore stores only persistent business data; transient UI state is reconstructed dynamically by the frontend.
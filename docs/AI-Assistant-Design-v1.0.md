# AI Assistant Design

Version: 1.0

## Purpose

The AI Assistant is an intelligent project assistant integrated into CoDesign.

It enables designers and clients to interact with the system using natural language instead of navigating manually through the application.

The Assistant is project-aware and always operates within the currently opened project.

It combines deterministic backend tools with an LLM fallback to provide reliable project-specific assistance while supporting natural language interactions.

The Assistant is designed to simplify access to project information, execute supported system operations, and provide general assistance when deterministic processing is not applicable.
---

# Goals

The Assistant should:

- Answer project-related questions using available project data.
- Execute supported system operations through existing backend services.
- Retrieve and present project information in a clear and structured manner.
- Provide natural language access to system capabilities.
- Prefer deterministic backend tools whenever possible.
- Use the configured LLM Provider only when deterministic processing is not applicable.
- Respect project context, user permissions, and data isolation.

---

# Scope

## Project Information

The Assistant can retrieve and present project-related information through the existing backend services.

Supported information includes:

- Project summary
- Budget and expenses
- Meetings
- Decisions
- Files
- Visualizations

Future versions may expand support to additional project entities, activities, notifications, and other project resources.

## APS Integration (Future Extension)

The current MVP uses APS for DWG visualization through the APS Viewer.

Future versions may allow the Assistant to interact with APS metadata, including:

- Counting model elements
- Retrieving object properties
- Searching model metadata
- Answering questions about visualization models

The Assistant will not modify CAD models directly.

---

## Extended LLM Integration (Future Extension)

Future versions will extend the Assistant by integrating the LLM more deeply with Firebase project data and backend tools.

Possible capabilities include:

- Access additional project data stored in Firebase.
- Execute more advanced backend actions through existing system services.
- Perform richer project-specific reasoning using project context.
- Analyze uploaded documents and other project resources.

---

# Architecture

The Assistant follows the existing CoDesign layered architecture and adopts a Tool-First Hybrid Architecture.

```text
User
   │
   ▼
Assistant Orchestrator
   │
   ▼
Intent Detection
   │
   ├─────────────────────────────┐
   ▼                             ▼
Internal System Tools       LLM Provider (Groq)
   │                             │
   ▼                             ▼
Existing Services         Natural Language Responses
   │                      General Knowledge
   ▼                      Explanations
Cloud Firestore           Unsupported Requests
Firebase Storage
APS
```

The Backend acts as the AI Orchestrator.

The Assistant first attempts to satisfy requests using deterministic backend tools.

Only when deterministic processing is not applicable does the Assistant delegate the request to the configured LLM Provider.

The Assistant never accesses Cloud Firestore, Firebase Storage, or APS directly.

All business operations are executed through the existing Service Layer.

The LLM Provider is isolated behind a provider abstraction, allowing future replacement with other providers without changing the Assistant architecture.

---

# Tool Calling

The Assistant uses two execution paths.

## System Tool Path

Requests that map directly to existing business capabilities are executed through deterministic backend tools.

Examples:

- Project Summary
- Budget Summary
- Meetings
- Decisions
- Files
- Activities
- Notifications

These operations do not require an LLM.

The Assistant retrieves or updates project data exclusively through the existing backend services and repositories.

---

## LLM Path

When deterministic processing is not applicable, the Assistant delegates the request to the configured LLM Provider.

Typical examples include:

- General knowledge questions
- Natural language explanations
- Comparisons
- Design suggestions
- Unsupported requests

The LLM never accesses Firebase, APS, or backend services directly.

Instead, the Assistant Orchestrator determines when the LLM should be used and when deterministic backend tools should be executed.

---

# Context

The Assistant always operates within the currently opened project.

The Assistant uses the following execution context:

- Current Project
- Authenticated User
- User Role
- Existing permissions
- Available project data retrieved through backend services

All project information is retrieved through the existing Service Layer and Repository Layer.

The Assistant only retrieves or modifies information that the authenticated user is authorized to access.

Each authenticated user has an independent Assistant conversation for each project.

Conversation history is isolated by:

```text
projectId + userUid
```

---

# Conversation Persistence

Assistant conversations are persisted in Cloud Firestore.

Each authenticated user owns a private conversation for each project.

Conversation uniqueness is determined by:

```text
projectId + userUid

Messages are restored automatically when reopening the project.

The "Clear Chat" action removes only the current user's conversation for the active project.

---

# Design Principles

- Reuse the existing architecture.
- Reuse existing Services whenever possible.
- Do not duplicate business logic.
- Firestore remains the Source of Truth.
- Components never access Firestore directly.
- The Assistant is an orchestration layer, not a business layer.
- The Assistant is independent of any specific LLM provider.
- Prefer deterministic system tools over LLM calls whenever possible.
- AI should augment the system rather than replace existing business logic.
- Persist Assistant conversations per authenticated user and project.
- Keep the LLM isolated behind a provider abstraction to allow future replacement without affecting the Assistant architecture.

---

# Future Extensions

Possible future capabilities include:

- Extended LLM integration with Firebase project data and deterministic backend tools, enabling richer project-specific reasoning and additional project actions.

- APS metadata integration, allowing the Assistant to query and reason about visualization models, model elements, and other project-related metadata.

- Analysis of project resources, including documents, drawings, images, and other uploaded files.

- MCP-based integrations with external platforms and services, enabling future connectivity with calendars, email providers, cloud storage, and additional third-party systems.

- Cross-project reasoning and portfolio-level insights across multiple projects.

- AI-assisted planning, design recommendations, and decision support for designers and clients.

## Operational Decisions

- The Assistant follows a Tool-First Hybrid Architecture.
- Deterministic backend tools are always preferred over LLM calls whenever possible.
- The Assistant Orchestrator owns request routing, tool selection, and fallback behavior.
- Business operations are executed exclusively through the existing Service Layer.
- If a deterministic backend tool fails, the Assistant returns a clear error message instead of generating or inventing project data.
- If the LLM Provider fails or becomes unavailable, deterministic backend tools continue to operate normally.
- Tool results are treated as the authoritative source of project data.
- The LLM Provider must never override or contradict data returned by deterministic backend tools.
- Assistant conversations are persisted in Cloud Firestore and isolated per authenticated user and project (`projectId + userUid`).
- Write actions require explicit user intent.
- Logs must never include API keys, credentials, or private file contents.
- The LLM Provider is isolated behind a provider abstraction and can be replaced without affecting the Assistant architecture.
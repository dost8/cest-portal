# CEST Portal

## User Manual

**Prepared for:** DOST Region VIII CEST Portal users, administrators, and staff

---

## Table of Contents

1. [Introduction](#1-introduction)
2. [System Overview](#2-system-overview)
3. [User Access and Authentication](#3-user-access-and-authentication)
4. [User Roles and Permissions](#4-user-roles-and-permissions)
5. [Interface Navigation](#5-interface-navigation)
6. [Module-by-Module User Guide](#6-module-by-module-user-guide)
7. [Forms and Data Entry](#7-forms-and-data-entry)
8. [Reports, Downloads, and Exports](#8-reports-downloads-and-exports)
9. [Maps and Location-Based Features](#9-maps-and-location-based-features)
10. [AI-Assisted Features](#10-ai-assisted-features)
11. [Notifications, Email, and Communication Features](#11-notifications-email-and-communication-features)
12. [Common User Errors and Troubleshooting](#12-common-user-errors-and-troubleshooting)
13. [Frequently Asked Questions](#13-frequently-asked-questions)
14. [Best Practices for Users](#14-best-practices-for-users)
15. [Conclusion](#15-conclusion)

---

## 1. Introduction

### 1.1 Purpose of the Manual

This User Manual explains how authorized users operate the CEST Portal. It describes the portal's authentication process, dashboard layout, role-based access, data management workflows, reporting tools, geospatial features, notifications, document tracking, communication tools, and AI-assisted functions.

The manual is intended to support day-to-day use by staff members and administrators. It is also suitable as formal project documentation for evaluation, training, and system turnover.

### 1.2 Intended Readers

This manual is intended for:

| Reader | Use of the Manual |
| --- | --- |
| System administrators | Manage users, roles, settings, notifications, templates, and portal configuration. |
| RPMO staff | View regional project records, monitoring data, reports, checklists, budgets, maps, and notifications. |
| Provincial coordinators | View assigned operational records and province-relevant project information. |
| Data managers | Create, maintain, import, export, and monitor records within their assigned province. |
| Internal staff | Use communication, tracking, reporting, and dashboard tools according to assigned permissions. |
| Public tracking users | Track documents through the public QR and tracking pages when a valid tracking code is provided. |

### 1.3 System Overview

The CEST Portal is a full-stack web application and internal operations dashboard for monitoring, reporting, coordination, and document workflow activities associated with the Community Empowerment through Science and Technology program operations of DOST Region VIII.

The system provides authenticated staff access to project records, dashboards, checklists, budget information, fund utilization, reports, maps, notifications, chat, meetings, user administration, and system settings. It also includes public-facing document tracking pages for QR-code-based status monitoring.

[Insert Screenshot: CEST Portal login page]

---

## 2. System Overview

### 2.1 Purpose of the Application

The CEST Portal is designed to centralize project monitoring, administrative coordination, reporting, document tracking, and operational communication. Based on the current project files, the portal supports the following main objectives:

1. Maintain project and beneficiary records.
2. Monitor funding, liquidation, donation, and checklist compliance.
3. Track logbook entries and public/internal documents.
4. Provide dashboards, charts, and analytical summaries.
5. Generate Excel, PDF, QR code, and printable outputs.
6. Display project locations and regional distribution through map-based views.
7. Notify users about operational deadlines and workflow events.
8. Support internal communication through chat and meeting links.
9. Assist users through AI chat, conversation summaries, and inspection photo analysis.
10. Manage users, roles, permissions, and system settings.

### 2.2 Main Operational Areas

The current codebase implements the following major operational areas:

| Area | Description |
| --- | --- |
| Dashboard and analytics | Presents project, funding, liquidation, operational, and geographic metrics. |
| Project management | Creates, edits, imports, exports, reviews, and monitors CEST project records. |
| Inspections | Records inspection reports, inspection items, photos, and AI-assisted image analysis. |
| Announcements | Manages internal announcements with publication status, channels, attachments, imports, and exports. |
| Budget allocation | Tracks annual provincial allotments, DOST investment, counterpart funds, and utilization. |
| Checklists | Tracks project requirements, liquidation documents, donation documents, uploads, and generated letters. |
| DOST forms | Stores and downloads official form files through Supabase Storage. |
| Fund utilization | Tracks fund utilization records and expenditure details by province, year, fund source, and cost type. |
| Logbook | Manages incoming, outgoing, and internal logbook entries with attachments and exports. |
| Document tracker | Registers documents, creates QR tracking outputs, and records received, released, and forwarded actions. |
| Map | Displays project markers, local GeoJSON regional boundaries, filters, heat metrics, and geotagging tools. |
| Notifications | Displays notification logs and manages notification rules, SMTP testing, retries, and escalation settings. |
| Quarterly reports | Manages CEST, 4Ps, EPAHP, ELCAC, and custom quarterly report data and exports. |
| Reports | Provides accounting, impact, trend, and export-oriented reporting pages. |
| Users and roles | Manages portal users, access profiles, custom roles, and permission matrices. |
| Settings | Configures platform, email templates, checklist templates, cash program signatories, and quarterly report setup. |
| Profile | Allows users to update personal details, preferences, password, MFA, sessions, and activity records. |
| Chat and meetings | Supports direct/group chat, attachments, reactions, summaries, and Jitsi-based meeting rooms. |
| AI tools | Provides Gemini-powered portal chat and summaries, plus Groq-compatible inspection photo analysis. |

### 2.3 High-Level Workflow

A typical portal workflow is:

1. The user signs in through the login page.
2. The system verifies credentials and, if enabled, requires email code or MFA/TOTP verification.
3. The dashboard opens according to the user's role and assigned permissions.
4. The user navigates through the sidebar to records, reports, maps, checklists, budgets, notifications, or communication tools.
5. The user creates, edits, imports, exports, reviews, tracks, or monitors records according to permission scope.
6. The system records relevant activity, sends notifications when configured, and updates dashboard metrics.
7. The user signs out from the profile menu when finished.

[Insert Screenshot: Dashboard overview after successful login]

---

## 3. User Access and Authentication

### 3.1 Login Process

Authorized users access the portal from the login page. The application redirects unauthenticated users to `/login`. After successful login, authenticated users are redirected to `/dashboard`.

To sign in:

1. Open the CEST Portal in a supported browser.
2. Enter the registered email address.
3. Enter the account password.
4. Optionally enable "Remember me" if a longer session is desired and allowed.
5. Select the login button.
6. Complete any additional verification step required by the system.

[Insert Screenshot: Login form with email, password, and remember-me option]

### 3.2 Credentials Login

The portal uses credentials-based login. A valid user account must exist in the system, the account must be active, and the password must match the registered password hash.

If the login attempt fails, the user should verify:

1. The email address is spelled correctly.
2. The password is current.
3. The account has not been deactivated.
4. The portal is not under maintenance mode for non-administrative users.

### 3.3 MFA/TOTP Verification

The codebase includes user-facing multi-factor authentication through time-based one-time passwords. MFA can be configured in the Profile module under the Security tab.

When MFA is enabled for an account:

1. The user signs in with email and password.
2. The system requests a six-digit authenticator code.
3. The user opens an authenticator application and enters the current code.
4. The portal completes the login after successful verification.

Privileged users, including administrative users or users with user-management or settings-management authority, may be redirected to the profile security page until MFA is enabled.

[Insert Screenshot: MFA verification prompt]

### 3.4 Email Code Verification

The portal includes an optional login PIN/email-code workflow controlled by the platform setting `LOGIN_PIN_ENABLED`. When enabled, a login verification code is sent by email after credentials are accepted.

The email verification challenge has the following user-visible behavior:

1. The user enters email and password.
2. The portal sends a code to the registered email address.
3. The user enters the code in the login verification form.
4. The user may request a resend after the resend interval has elapsed.
5. The code expires after a limited time.

The current implementation uses a short-lived login code. Exact timing and attempt limits are implementation-defined in the current codebase, but ordinary users experience this as a time-sensitive email verification step.

[Insert Screenshot: Email code verification form]

### 3.5 Password Reset

The portal provides a password reset workflow through the forgot-password page.

To reset a password:

1. Open the login page.
2. Select the forgot-password option.
3. Enter the registered email address.
4. Check the email inbox for a password reset message.
5. Open the reset link before it expires.
6. Enter and confirm the new password.
7. Return to the login page and sign in using the new password.

[Insert Screenshot: Forgot-password request form]

### 3.6 Logout Process

Users can sign out from the profile menu in the top navigation bar.

To log out:

1. Select the user profile menu in the top navigation bar.
2. Select the logout option.
3. Confirm that the session ends and the login page appears.

[Insert Screenshot: Profile menu showing logout option]

### 3.8 Account and Session Behavior

The portal monitors active authenticated sessions. If a session is missing, expired, or revoked, the user is redirected to the login page. The Profile module also provides active session management, including session review and revocation.

The system supports ordinary sessions and extended sessions when the Remember Me option is used.

---

## 4. User Roles and Permissions

### 4.1 Permission Model

Access in the CEST Portal is controlled by roles and permissions stored in the database. The codebase defines system roles, permissions, role profiles, province scoping, and custom role management. Sidebar menu items and protected routes are filtered based on the user's permission set.

Administrators have broad access. Other users receive access according to role and configured permission profile.

### 4.2 Confirmed System Roles

The following roles are defined in the current project files:

| Role | General Access Level |
| --- | --- |
| `ADMIN` | Full administrative access to records, reports, settings, roles, users, system configuration, and management operations. |
| `DATA_MANAGER` | Operational data-management access. Can manage projects, checklists, logbook records, donations, budgets, trackers, reports, fund utilization, DOST forms, and related records within assigned scope. |
| `RPMO` | Regional monitoring and viewing access. Can view projects, checklists, logbook records, budgets, trackers, reports, fund utilization, notifications, and dashboard information. |
| `COORDINATOR` | Province-oriented viewing access. Can view project information, budgets, reports, fund utilization, notifications, and dashboard information within assigned scope. |
| `PROJECT_LEADER` | Defined in the data model and permission configuration as a project contact role, but legacy project-leader portal sign-in is blocked by the current authentication logic. |

### 4.3 Province-Based Scope

The system applies province-based scoping for selected roles. Based on the authorization logic:

1. `DATA_MANAGER` and `COORDINATOR` users are scoped to their assigned province.
2. `ADMIN` and `RPMO` users are generally not limited to a single province by default.
3. Project leaders are treated as project contacts rather than active portal users in the current authentication flow.

### 4.4 Custom Roles

The Admin Roles module allows authorized administrators to view system roles and create or manage custom roles. Custom roles are based on permission assignments and may be used to provide more precise access profiles.

[Insert Screenshot: Roles and permissions management screen]

### 4.5 Access Denied Behavior

If a user attempts to open a route without the required permission, the portal may redirect the user to an access-denied page or hide restricted navigation items. If a user believes access should be granted, they should contact a system administrator.

---

## 5. Interface Navigation

### 5.1 Dashboard Layout

The authenticated portal layout includes:

1. A top navigation bar.
2. A collapsible sidebar.
3. Main content panels.
4. Notification and profile controls.
5. Theme and language controls.
6. Chat and AI assistant entry points.

[Insert Screenshot: Authenticated portal layout with sidebar and top navigation]

### 5.2 Top Navigation Bar

The top navigation bar includes common controls:

| Control | Purpose |
| --- | --- |
| Sidebar toggle | Shows or hides the sidebar navigation. |
| Logo area | Identifies the CEST Portal and DOST branding. |
| Language switcher | Changes the user's language preference where supported. |
| Chat button | Opens internal chat and displays unread counts where available. |
| Notification bell | Opens notification-related information and alerts. |
| Theme toggle | Switches between available visual themes. |
| Profile menu | Opens Profile and Logout options. |

### 5.3 Sidebar Navigation

Sidebar links are shown according to permissions. The current codebase organizes navigation into these groups:

| Group | Typical Links |
| --- | --- |
| Overview | Dashboard, Announcements, Chat |
| Projects | Projects |
| Monitoring | Logbook, Checklists |
| Resources | DOST Forms, Budget |
| Analytics | Quarterly Reports, Fund Utilization, Map, Notifications, Reports |
| System | Users, Roles, Settings, Notification Settings |

### 5.4 Common Interface Elements

The portal uses common interface patterns across modules:

1. Metric cards for totals, percentages, and summaries.
2. Search inputs for keyword filtering.
3. Dropdown filters for province, year, status, category, and other fields.
4. Tables with sorting and visible-column controls.
5. Tabs for related views.
6. Dialogs and drawers for create, edit, detail, confirmation, upload, and preview workflows.
7. Import and export buttons for bulk data handling.
8. Toast messages and inline validation errors.
9. Pagination controls.
10. Bulk action controls when multiple rows are selected.

[Insert Screenshot: Typical table with search filters and action buttons]

### 5.5 Notifications and Alerts

The portal displays in-app notifications through the notification interface and notification bell. Some workflows may also send email notifications when SMTP configuration and notification rules are enabled.

---

## 6. Module-by-Module User Guide

### 6.1 Dashboard and Analytics

#### Purpose

The Dashboard provides a high-level operational overview of projects, funding, liquidation, reports, donations, geographic coverage, and recent activity.

#### Who Uses It

Administrators, RPMO staff, coordinators, and data managers use the Dashboard according to their permission and province scope.

#### Main Screen Elements

The Dashboard includes:

1. Summary metric cards.
2. Search and filtering controls.
3. Funding, operational, and geographical chart panels.
4. Recent activity summaries.
5. Quick links for exports, announcements, project creation, and maps.

[Insert Screenshot: Dashboard summary cards and charts]

#### Common Actions

To view dashboard information:

1. Select **Dashboard** from the sidebar.
2. Review the metric cards for project, funding, liquidation, report, and donation summaries.
3. Use filters such as province, year, search, or date range where shown.
4. Select tabs such as overview, financial, operational, or geographical.
5. Review charts for province, status, year, funding source, liquidation, and operational comparisons.

To export project data from the Dashboard:

1. Open the Dashboard.
2. Select the project export action.
3. Download the generated Excel file.

#### Notes

Dashboard data is scoped by the user's permissions and assigned province where applicable.

### 6.2 Projects

#### Purpose

The Projects module manages CEST project records, including basic project details, funding, timelines, beneficiaries, technology, liquidation, donation information, geographic data, inspections, notifications, and audit history.

#### Who Uses It

Administrators and data managers maintain project records. RPMO staff and coordinators view project records according to their permissions.

#### Main Screen Elements

The Projects page includes:

1. Summary metric cards.
2. Search input.
3. Filters for province, year, status, liquidation, donation, fund source, CEST entry point, and beneficiary type.
4. Project table with visible-column controls.
5. Import and export tools.
6. Add, view, edit, delete, and map-related actions where permitted.

[Insert Screenshot: Projects list with filters and project table]

#### Viewing Projects

To view projects:

1. Select **Projects** from the sidebar.
2. Use the search box to find records by project code, title, leaders, or agencies.
3. Apply filters to narrow the list.
4. Select a project row or view action to open details.
5. Use the project detail tabs to review information.

#### Creating a Project

To create a project:

1. Select **Projects**.
2. Select the add project action.
3. Complete the project form sections:
   - Basic information
   - Timeline and status
   - Funding
   - Beneficiaries
   - Technology
   - Liquidation
   - Narrative
4. Review required fields before submission.
5. Save the project record.

[Insert Screenshot: Project creation form with multi-step sections]

Required fields include project code, project title, year, province, implementing agency, project leader, fund source, and project status fields where shown by the form.

The form supports draft behavior during creation where available. Users should verify draft records before considering them final.

#### Editing a Project

To edit a project:

1. Open the project detail page or use the edit action from the table.
2. Modify the necessary form fields.
3. Save changes.
4. Confirm that the updated information appears in the detail view.

#### Deleting a Project

Users with delete permission may delete project records from the Projects interface. Deletion should be performed carefully because project records are connected to checklists, notifications, budgets, maps, inspections, and reports.

#### Project Detail Tabs

Project detail pages may include tabs such as:

| Tab | Purpose |
| --- | --- |
| Basic | Core project identity and descriptive information. |
| Timeline | Dates, project status, completion, and activity information. |
| Funding | DOST and counterpart funding information. |
| Beneficiaries | Beneficiary groups and related impact information. |
| Technology | Technology assistance and project interventions. |
| Economic | Economic impact and measurable results where encoded. |
| Liquidation | Liquidation status and related monitoring information. |
| Donation | Donation registry information where applicable. |
| Inspection | Inspection reports, inspection items, photos, and AI analysis. |
| Geo | Geographic coordinates and review status. |
| Notifications | Project-related notification records. |
| Audit | Change and activity information where permission permits. |

### 6.3 Project Inspections and Photo Analysis

#### Purpose

The Inspection feature records site or project inspection reports and inspection items. It also supports photo uploads and AI-assisted analysis of inspection images.

#### Who Uses It

Users with project detail and inspection access use this feature for monitoring, documentation, and evidence review.

#### Main Screen Elements

Inspection screens include:

1. Inspection report details.
2. Inspection item list.
3. Category and rating fields.
4. Photo upload or camera capture controls.
5. AI analysis results and suggested descriptions.
6. Lightbox preview for images.

[Insert Screenshot: Project inspection tab with inspection items and image controls]

#### Creating an Inspection Report

To create an inspection report:

1. Open a project detail page.
2. Select the Inspection tab.
3. Create a new inspection report.
4. Enter inspection title, inspected-by information, inspection date, rating, and remarks.
5. Save the report.

#### Adding Inspection Items

To add an inspection item:

1. Open the relevant inspection report.
2. Add an item.
3. Select a category such as Equipment, Materials, Infrastructure, Safety, Site Conditions, Documentation, or Other.
4. Enter the item name, description, tags, rating, and remarks where applicable.
5. Upload or capture photos if needed.
6. Save the item.

#### Using AI Photo Analysis

To use image analysis:

1. Upload or capture a supported inspection image.
2. Select the AI analysis action where available.
3. Review the suggested name, category, description, tags, rating, and reasoning.
4. Confirm or edit the suggested information before saving.

AI-generated results are assistive and should be reviewed by authorized personnel before being used as official inspection findings.

### 6.4 Announcements

#### Purpose

The Announcements module manages internal announcements for portal users. Announcements may be saved as drafts, published, archived, imported, exported, and distributed through configured channels.

#### Who Uses It

Users with announcement permissions can view announcements. Authorized users can create, edit, publish, archive, delete, import, or export announcement records.

#### Main Screen Elements

The page includes:

1. Announcement cards or rows.
2. Search and filter controls.
3. Status filters for Draft, Published, and Archived.
4. Channel indicators for in-app and email delivery.
5. Attachment controls.
6. Import, export, and bulk action controls where permitted.

[Insert Screenshot: Announcements list with status filter]

#### Creating an Announcement

1. Open **Announcements** from the sidebar.
2. Select the create announcement action.
3. Enter the announcement title and body.
4. Select channel and status options.
5. Add attachments where needed.
6. Save as draft or publish according to permission and workflow.

#### Managing Announcements

Authorized users may:

1. Edit announcement content.
2. Publish draft announcements.
3. Archive published announcements.
4. Delete announcements.
5. Export announcement data.
6. Import announcement records from the provided template.

### 6.5 Budget

#### Purpose

The Budget module records and summarizes budget allocation information by province and year.

#### Who Uses It

Administrators and data managers manage budget records. RPMO staff and coordinators view budget information according to permission scope.

#### Main Screen Elements

The Budget page includes:

1. Summary cards for allotted amount, DOST investment, encoded utilization, counterpart funding, and variance.
2. Search and filter controls.
3. Budget allocation table.
4. Create, edit, delete, import, and export actions where permitted.

[Insert Screenshot: Budget allocation page with summary cards]

#### Creating or Editing Budget Records

1. Open **Budget**.
2. Select the add or edit action.
3. Enter province, year, allotment, CII/GIA, leverage fund, DOST investment, actual utilization, counterpart, CEST 2, and other values where applicable.
4. Save the record.
5. Confirm that totals and variance indicators update correctly.

#### Importing and Exporting Budget Records

1. Use the provided import template for bulk uploads.
2. Upload the completed file through the import action.
3. Review imported records.
4. Use export to download budget allocation data in Excel format.

### 6.6 Checklists

#### Purpose

The Checklists module consolidates project requirement checklists, liquidation documents, donation documents, and related uploaded files.

#### Who Uses It

Users with checklist, donation, or funding-view permissions use the module to monitor compliance. Authorized users update checklist statuses and upload documents.

#### Main Screen Elements

The workspace includes:

1. Project-level checklist rows.
2. Requirement status, liquidation status, and donation status.
3. Search and filters by project title, project code, province, year, type, and completeness.
4. Project checklist dialog.
5. Document upload and download controls.
6. PDF and Excel export actions.

[Insert Screenshot: Checklist workspace showing requirement, liquidation, and donation status]

#### Reviewing a Project Checklist

1. Open **Checklists**.
2. Search or filter for the project.
3. Open the checklist row.
4. Review project requirements, liquidation documents, donation documents, and uploaded evidence.
5. Update checklist values where permission permits.
6. Save changes.

#### Uploading Checklist Documents

1. Open the relevant project checklist.
2. Select the document upload control.
3. Choose supported document or image files.
4. Upload the files.
5. Confirm that the uploaded files appear in the checklist.

The implementation supports multiple document formats and file-size limits. Users should keep file names clear and verify that uploaded files are readable.

#### Generating Checklist Outputs

The module supports:

1. Excel export of checklist data.
2. Per-project checklist PDF output.
3. Liquidation letter generation for supported project records.

### 6.7 DOST Forms

#### Purpose

The DOST Forms module provides access to official form files stored through Supabase Storage.

#### Who Uses It

Users with project-view access can view and download forms. Users with DOST forms management permission can upload, rename, replace, and delete forms.

#### Main Screen Elements

The interface includes:

1. Form list or grid view.
2. Search and file-type filters.
3. Download controls.
4. Upload, rename, replace, and delete actions where permitted.

[Insert Screenshot: DOST Forms list with file-type filter]

#### Downloading Forms

1. Open **DOST Forms**.
2. Search or filter for the needed form.
3. Select the download action.
4. Save or open the file through the browser.

#### Managing Forms

Authorized users may:

1. Upload official form files.
2. Rename existing files.
3. Replace outdated files.
4. Delete files that should no longer be available.

### 6.8 Fund Utilization

#### Purpose

The Fund Utilization module tracks allotments, utilization, balance, and expenditure details.

#### Who Uses It

Administrators and data managers maintain fund utilization records. RPMO staff and coordinators review financial utilization data.

#### Main Screen Elements

The module includes:

1. Summary cards for total records, allotment, utilization, balance, and average utilization.
2. Province and year filters.
3. Fund utilization table.
4. Import and export actions.
5. Detail pages with planned and actual expenditure tabs.

[Insert Screenshot: Fund utilization overview with filters and metrics]

#### Creating a Fund Utilization Record

1. Open **Fund Utilization**.
2. Select the create record action.
3. Enter province, year, fund source, project title, and implementing office.
4. Save the record.
5. Open the detail page to encode expenditure information.

#### Managing Expenditures

1. Open a fund utilization record.
2. Choose planned or actual expenditure tab.
3. Add an expenditure.
4. Select expenditure type such as PS, MOOE, or CO.
5. Enter category, description, allotment, monthly values, and remarks.
6. Save the entry.

### 6.9 Logbook

#### Purpose

The Logbook module records incoming, outgoing, and internal documents or transactions.

#### Who Uses It

Authorized staff use the Logbook module to register, monitor, update, import, export, and attach supporting files to logbook entries.

#### Main Screen Elements

The Logbook interface includes:

1. Tabs for internal, incoming, and outgoing records.
2. Summary metrics.
3. Search, date, and status filters.
4. Sort and visible-column controls.
5. Bulk actions.
6. Attachment upload controls.
7. Import, export, QR template, and print actions.

[Insert Screenshot: Logbook table with incoming and outgoing tabs]

#### Creating a Logbook Entry

1. Open **Logbook**.
2. Select the correct logbook classification.
3. Select the create action.
4. Enter the required document or transaction information.
5. Add attachments where necessary.
6. Save the entry.

#### Updating Statuses

1. Locate the logbook record.
2. Open the edit or status action.
3. Update the record status.
4. Save the change.
5. Confirm that the table reflects the new status.

### 6.10 Document Tracker and QR Tracking

#### Purpose

The Document Tracker registers documents, records document movement, and generates QR-code-based tracking outputs. Public users can search a tracking code or scan a QR code to view document status.

#### Who Uses It

Internal staff register and update tracked documents. Public or partner users may view tracking status through public pages if they have a valid tracking code or QR code.

#### Main Screen Elements

The internal tracker dashboard includes:

1. Tracker statistics.
2. Search and status filters.
3. Registered document table.
4. QR scanner and QR template tools.
5. Register document modal.
6. Document detail pages and timeline.

[Insert Screenshot: Internal tracker dashboard with QR actions]

#### Registering a Document

1. Open the tracker through Logbook or tracker-related navigation.
2. Select the register document action.
3. Enter the title, form link, and route type where applicable.
4. Save the document.
5. Generate or print the QR tracking template if required.

#### Updating a Tracked Document

1. Open the document detail page.
2. Select the log action control.
3. Choose the movement action, such as Received, Released, or Forwarded.
4. Enter name, contact information, unit or office, and remarks where applicable.
5. Save the log entry.

#### Public Tracking

Public tracking pages allow users to:

1. Enter a tracking code.
2. Scan a QR code.
3. View the current status and tracking timeline.
4. Submit a limited public update if the QR code includes a valid update token.

[Insert Screenshot: Public tracking page with search field]

### 6.11 Map

#### Purpose

The Map module displays project locations, regional boundaries, province summaries, and geographic distribution. It also supports geotag review and coordinate assignment for authorized users.

#### Who Uses It

Users with project geospatial-view permission can view the map. Users with edit permission may update or review project coordinates.

#### Main Screen Elements

The Map interface includes:

1. MapLibre-based regional map.
2. Local Eastern Visayas GeoJSON boundary data.
3. Project markers and clustered markers.
4. Search and filters.
5. Province heat metrics.
6. Visible project list.
7. Popups and project summaries.
8. Geotagging and bulk coordinate tools where permitted.

[Insert Screenshot: Map page with project markers and regional boundary layer]

#### Viewing Projects on the Map

1. Open **Map**.
2. Use filters for province, municipality, fund source, entry point, status, review state, or year range.
3. Select a marker to view project details.
4. Use map controls to zoom, pan, locate, or switch map layers.
5. Open project details from the popup where available.

#### Assigning Coordinates

Authorized users can assign coordinates by:

1. Selecting a project.
2. Clicking a map location or entering coordinate data through the supported workflow.
3. Saving the coordinate assignment.
4. Reviewing the geotag status.

Bulk coordinate upload is supported through CSV data with project identifiers and latitude/longitude values.

### 6.12 Notifications

#### Purpose

The Notifications module displays sent and pending notification records, supports retry and cleanup actions, and provides real-time notification monitoring where enabled.

#### Who Uses It

All users with notification access can view notifications. Authorized users manage failed notifications and notification operations.

#### Main Screen Elements

The page includes:

1. Notification statistics.
2. Search and filters for province, type, channel, status, and date range.
3. Notification table.
4. Real-time update toggle.
5. Retry, delete, bulk, and export actions where permitted.

[Insert Screenshot: Notifications page with status filters]

#### Reviewing Notifications

1. Open **Notifications**.
2. Use filters to find relevant notification records.
3. Review status, channel, priority, recipient, and message details.
4. Retry failed notifications if authorized.
5. Delete obsolete notification records where permitted.

### 6.13 Notification Settings

#### Purpose

Notification Settings configure the rules that generate deadline, overdue, follow-up, fund release, timeline, funding renewal, and quarterly report notifications.

#### Who Uses It

Only users with settings-management authority should manage notification rules.

#### Main Screen Elements

The screen includes:

1. Rule statistics.
2. Search and category filters.
3. Rule table.
4. Rule editor dialogs.
5. SMTP status and test email controls.
6. Import/export tools.
7. Bulk enable, disable, delete, duplicate, and test actions.

[Insert Screenshot: Notification rules settings page]

#### Managing Rules

To create or edit a notification rule:

1. Open **Notification Settings**.
2. Select create or edit.
3. Enter rule name, trigger type, category, priority, schedule, channels, and conditions.
4. Configure escalation behavior where applicable.
5. Save the rule.
6. Test email delivery if needed.

### 6.14 Quarterly Reports

#### Purpose

The Quarterly Reports module manages structured report data for CEST, 4Ps, EPAHP, ELCAC, and configurable custom reports.

#### Who Uses It

Authorized users enter and review quarterly report information. Administrators or report managers configure templates and exports.

#### Main Screen Elements

The page includes:

1. Tabs for CEST, 4Ps, EPAHP, ELCAC, and custom reports.
2. Quarter, year, and PSTO-related filters where applicable.
3. KPI and entry tables.
4. Save, import, export, and PDF controls.

[Insert Screenshot: Quarterly Reports page with report type tabs]

#### CEST Quarterly Reports

1. Open **Quarterly Reports**.
2. Select the CEST tab.
3. Choose quarter, year, and PSTO where applicable.
4. Encode KPI entries.
5. Save the entries.
6. Generate PDF or Excel outputs where required.

#### 4Ps Reports

1. Select the 4Ps tab.
2. Choose quarter and year.
3. Encode entries and engagements.
4. Save and export as needed.

#### EPAHP Reports

1. Select the EPAHP tab.
2. Manage programs and CBO entries.
3. Add, edit, or delete entries as permitted.
4. Generate report outputs as needed.

#### ELCAC Reports

1. Select the ELCAC tab.
2. Manage yearly project entries.
3. Encode LGE and PRLEC information.
4. Generate PDF or Excel outputs.

#### Custom Reports

Custom reports depend on report definitions configured in Settings. Use the selected quarter and year, complete the required custom fields, and save entries according to the configured report structure.

### 6.15 Reports

#### Purpose

The Reports module provides accounting, impact, trends, and export-oriented summaries.

#### Who Uses It

Administrators, RPMO staff, coordinators, and data managers use Reports for monitoring, review, and document preparation.

#### Main Screen Elements

The Reports page includes:

1. Overview metrics.
2. Province filters.
3. Accounting snapshots.
4. Impact and beneficiary analysis.
5. Trend charts.
6. Export controls.

[Insert Screenshot: Reports overview with accounting and impact tabs]

#### Generating Reports

1. Open **Reports**.
2. Apply province or search filters.
3. Select the relevant report tab.
4. Review summaries, tables, and charts.
5. Select the desired export format.
6. Download the generated file.

Available exports include project reports, liquidation reports, beneficiary reports, CEST summaries, impact assessment reports, and budget utilization outputs where supported.

### 6.16 Province Summary Reports

The codebase includes a province-summary reporting page. Users can filter by province and year, review summarized information, and export project data through the available export controls.

[Insert Screenshot: Province summary report page]

### 6.17 Users

#### Purpose

The Users module manages portal user accounts, active status, assigned role, access profile, province, and contact details.

#### Who Uses It

Administrators and users with user-management permissions manage user accounts. Users with view-only permission may inspect user records without modifying them.

#### Main Screen Elements

The Users page includes:

1. User statistics.
2. Search and filters.
3. User table.
4. Visible-column controls.
5. Export and import actions.
6. Create, edit, activate, deactivate, delete, and bulk actions where permitted.

[Insert Screenshot: Users management table with status filters]

#### Creating a User

1. Open **Users**.
2. Select create user.
3. Enter name, email, password, role or access profile, province, and mobile number where applicable.
4. Save the user account.
5. Inform the user of account access through the appropriate official channel.

#### Editing a User

1. Locate the user in the table.
2. Open edit.
3. Update name, role, access profile, province, mobile number, or password where permitted.
4. Save changes.

#### Activating or Deactivating a User

1. Select one or more users.
2. Choose activate or deactivate.
3. Confirm the action.
4. Verify that account status updates in the table.

### 6.18 Role Administration

#### Purpose

Role Administration manages role definitions and permission assignments.

#### Who Uses It

Only authorized administrators and settings managers should use this module.

#### Main Screen Elements

The module includes:

1. Role list.
2. System role indicators.
3. Custom role create and edit controls.
4. Permission matrix.
5. Role detail view.

[Insert Screenshot: Permission matrix for role administration]

#### Managing Custom Roles

1. Open **Roles** under the System group.
2. Review existing system and custom roles.
3. Create a custom role if the required access profile does not already exist.
4. Assign permissions carefully.
5. Save and assign the role to users as needed.

System roles should be treated as baseline roles. Custom roles should be documented internally before use.

### 6.19 Settings

#### Purpose

The Settings module provides administrative configuration for platform behavior, email templates, checklist setup, cash program signatories, and quarterly report setup.

#### Who Uses It

Only users with settings-management permission should modify settings.

#### Main Screen Elements

Settings include tabs or sections for:

1. Platform settings.
2. Email templates.
3. Checklist setup.
4. Cash program setup.
5. Quarterly report setup.

[Insert Screenshot: Settings page with configuration tabs]

#### Platform Settings

The project files show support for settings such as:

| Setting | Purpose |
| --- | --- |
| `PLATFORM_MAINTENANCE_MODE` | Restricts ordinary access when maintenance mode is active. |
| `LOGIN_PIN_ENABLED` | Enables or disables email-code login verification. |

#### Email Templates

Email template settings control subjects, official labels, signoff text, signatures, footers, contact information, and template bodies for supported notification workflows.

#### Checklist Setup

Checklist setup manages project requirement checklist templates and signatory settings used by generated checklist and liquidation documents.

#### Cash Program Setup

Cash program setup manages signatory configuration used in generated cash-program or fund-utilization documents where supported.

#### Quarterly Report Setup

Quarterly report setup configures CEST quarters, PSTO entries, KPIs, custom report definitions, report fields, and report cards.

### 6.20 Profile

#### Purpose

The Profile module lets users manage personal details, preferences, security, sessions, and activity history.

#### Who Uses It

All authenticated users use the Profile module to maintain their account information.

#### Main Screen Elements

The Profile page includes:

1. Profile details.
2. Avatar upload and removal.
3. Preferences.
4. Security settings.
5. Active sessions.
6. Activity log.
7. Personal data export.

[Insert Screenshot: Profile page with security tab]

#### Updating Profile Details

1. Open the profile menu.
2. Select **Profile**.
3. Update name, mobile number, department, position, location, bio, LinkedIn, or avatar where available.
4. Save changes.

#### Updating Preferences

1. Open the Preferences tab.
2. Select theme, language, and notification preferences.
3. Save changes.

#### Changing Password

1. Open the Security tab.
2. Enter the current password.
3. Enter and confirm the new password.
4. Save the password change.

#### Managing MFA

1. Open the Security tab.
2. Start MFA setup.
3. Confirm the current password.
4. Scan the QR code or enter the secret into an authenticator application.
5. Enter the six-digit code.
6. Confirm setup.

To disable MFA, use the disable control and provide the required password and verification code.

#### Managing Sessions

Users can review active sessions and revoke sessions. This is useful when an account was used on a shared computer or an unknown device appears in the session list.

### 6.21 Chat and Meetings

#### Purpose

The Chat module supports internal direct and group communication, file attachments, message reactions, read status, conversation summaries, and meeting links.

#### Who Uses It

Authenticated users use Chat for internal coordination. Access depends on the portal session and available user list.

#### Main Screen Elements

Chat includes:

1. Conversation list.
2. Search field.
3. Direct and group chat creation.
4. Message composer.
5. Attachments and media previews.
6. Reactions, pinned messages, forwarding, editing, and deletion controls.
7. Read/unread indicators.
8. Conversation summary tools.
9. Meeting or call controls where available.

[Insert Screenshot: Chat interface with conversation list and message panel]

#### Sending Messages

1. Open **Chat**.
2. Select or create a conversation.
3. Enter a message.
4. Attach files where needed.
5. Send the message.

#### Summarizing a Conversation

1. Open a conversation.
2. Select the summarization action where available.
3. Review the AI-generated summary.
4. Use the summary as an aid, not as an official record unless validated.

#### Meetings

The project includes Jitsi Meet integration through meeting-room routes. Users may join meeting rooms from supported call or meeting controls. The configured Jitsi domain is determined by deployment configuration.

[Insert Screenshot: Jitsi meeting room embedded in the portal]

### 6.22 AI Chatbot

#### Purpose

The portal includes a Gemini-powered CEST AI assistant for authorized users. It can answer scoped questions about portal data and assist with operational summaries.

#### Who Uses It

Users with project-view access can access the AI chatbot where it appears in the authenticated portal layout.

#### Main Screen Elements

The AI chatbot includes:

1. Chat message history.
2. Suggested prompts.
3. Message input.
4. Export chat option.
5. Loading and error states.

[Insert Screenshot: CEST AI chatbot panel]

#### Using the AI Chatbot

1. Open the chatbot from the portal layout.
2. Select a suggested prompt or enter a question.
3. Review the AI response.
4. Ask follow-up questions where useful.
5. Export the chat as text if needed.

AI responses are generated from scoped system context and should be treated as assistive. Users should verify official figures against records, reports, and exported data.

---

## 7. Forms and Data Entry

### 7.1 Common Form Behavior

Forms in the portal generally follow these patterns:

1. Required fields are indicated through validation.
2. Invalid fields display error messages.
3. Date, numeric, select, and text fields enforce expected formats.
4. Unsaved changes may require confirmation before leaving.
5. Some forms are divided into steps or tabs.
6. Some forms allow draft saving.

[Insert Screenshot: Form validation messages on a required field]

### 7.2 Validation Messages

The application uses structured validation in many forms. Common validation issues include:

| Error Type | Cause | Recommended Action |
| --- | --- | --- |
| Required field | A mandatory field was left blank. | Complete the field and submit again. |
| Invalid email | Email format is incorrect. | Enter a valid email address. |
| Invalid number | A numeric field contains text or an unsupported value. | Enter a valid number. |
| Invalid date | A date is missing or incorrectly formatted. | Select or enter a valid date. |
| Weak password | The new password does not satisfy strength requirements. | Use a longer and more complex password. |
| File too large | Uploaded file exceeds the accepted limit. | Compress the file or upload a smaller file. |
| Unsupported file type | File extension is not allowed for the module. | Use a supported file type. |

### 7.3 File and Image Uploads

The portal supports uploads in modules such as Profile, Project Inspections, Checklists, Logbook, DOST Forms, Announcements, and Chat.

Users should observe the following:

1. Upload only approved file types for the module.
2. Keep files within size limits shown by the interface.
3. Use clear and professional file names.
4. Verify uploaded files by opening or previewing them after upload.
5. Avoid uploading confidential files to the wrong record or conversation.

### 7.4 Import Templates

The project includes CSV import templates under the public import-template directory. User-facing import actions are available in modules such as Projects, Announcements, Budget, Checklists, Logbook, Notification Rules, Quarterly Reports, Tracker Documents, Fund Utilization, and Users.

When importing:

1. Download the correct template.
2. Preserve the template headers.
3. Enter data using the expected format.
4. Leave optional IDs empty when creating new records.
5. Upload the completed file.
6. Review the import result and correct validation errors if any.

[Insert Screenshot: Import dialog with template download and file upload controls]

---

## 8. Reports, Downloads, and Exports

### 8.1 Excel Exports

Excel exports are implemented for several modules, including projects, announcements, budget allocations, checklists, notifications, users, fund utilization, quarterly reports, and reports.

To export:

1. Open the relevant module.
2. Apply filters if only a subset of data is needed.
3. Select the Excel or export action.
4. Wait for the file to generate.
5. Download and review the spreadsheet.

### 8.2 PDF Generation

PDF outputs are implemented for supported reports and documents, including checklist-related outputs, liquidation letters, fund utilization outputs, quarterly reports, and other printable documents where the module exposes PDF actions.

To generate a PDF:

1. Open the record or report page.
2. Confirm that the displayed data is correct.
3. Select the PDF or print action.
4. Download or print the generated PDF.

### 8.3 QR Code Outputs

QR code generation is used in the document tracker. The system supports QR templates and printable tracking outputs.

To generate a QR tracking output:

1. Register or open a tracked document.
2. Select the QR template or print/download control.
3. Print or download the QR code output.
4. Attach the QR code to the corresponding document or workflow as required.

[Insert Screenshot: QR tracking template preview]

### 8.4 Printable Documents

Some modules generate printable records or formal documents. Users should review signatory information and document content before printing. If signatory details are incorrect, an authorized administrator should update the relevant settings.

---

## 9. Maps and Location-Based Features

### 9.1 Map Interaction

The Map module supports:

1. Zooming and panning.
2. Selecting map markers.
3. Viewing popups.
4. Filtering by project attributes.
5. Switching map layers.
6. Reviewing province-level heat metrics.
7. Viewing visible projects in a side panel.

### 9.2 Markers and Approximate Locations

Project markers may represent exact coordinates or approximate municipality-based locations when exact coordinates are not available. Users should check marker details and geotag review status before using map outputs as official location evidence.

### 9.3 Geotag Review

Authorized users can assign or review coordinates. Geotag changes may mark a record as needing review until approved or resolved through the configured workflow.

### 9.4 GeoJSON Boundary Data

The system uses local Eastern Visayas GeoJSON data for map boundaries. This supports regional and province-level visualization without relying exclusively on external boundary services.

---

## 10. AI-Assisted Features

### 10.1 Gemini Chatbot

The CEST AI chatbot is powered by Google Gemini according to the current project files. It provides contextual responses based on permitted portal data and operational prompts.

Example visible uses include:

1. Summarizing dashboard insights.
2. Reviewing budget utilization patterns.
3. Explaining checklist status.
4. Providing high-level operational guidance from available data.

### 10.2 Chat Summarization

The Chat module includes AI-assisted conversation summarization. This summarizes recent messages and should be reviewed by users before being used for official purposes.

### 10.3 Vision Analysis for Inspection Photos

Inspection photo analysis uses a Groq-compatible vision API. It can suggest inspection item details from uploaded images. Results are assistive and should be validated by inspection personnel.

### 10.4 AI Use Limitations

AI-assisted outputs:

1. May be incomplete or require review.
2. Should not replace official records.
3. Should not be used to disclose confidential information outside authorized channels.
4. Should be verified against source records and generated reports.

---

## 11. Notifications, Email, and Communication Features

### 11.1 In-App Notifications

In-app notifications appear through the portal notification interfaces. Notification records may include delivery status, priority, type, channel, date, and related project or workflow information.

### 11.2 Email Notifications

The portal supports SMTP-based email workflows. Email may be used for login verification codes, password reset messages, announcement delivery, notification rules, alerts, and other configured workflows.

If email is unavailable, users may experience delays or failures in workflows that depend on email delivery.

### 11.3 Notification Rules

Notification rules can generate automated reminders and follow-ups for operational events such as deadlines, overdue requirements, fund release, timeline events, funding renewal, and quarterly reports.

Only authorized administrators should create or modify notification rules.

### 11.4 Chat

Internal chat supports direct and group conversations, attachments, reactions, read status, pinned messages, forwarding, edit/delete operations, and AI summaries.

### 11.5 Jitsi Meet Integration

The portal includes meeting-room integration using Jitsi Meet. Users can join meeting rooms through supported meeting links or call controls.

---

## 12. Common User Errors and Troubleshooting

### 12.1 Login Issues

| Issue | Possible Cause | Resolution |
| --- | --- | --- |
| Invalid credentials | Wrong email or password. | Re-enter credentials or use password reset. |
| Account inactive | Account was deactivated. | Contact an administrator. |
| Maintenance mode | Platform is in maintenance mode. | Wait for maintenance to end or contact an administrator. |
| Project leader blocked | Legacy project-leader sign-in is blocked. | Contact staff for the correct access process. |

### 12.2 MFA or Email Code Issues

| Issue | Possible Cause | Resolution |
| --- | --- | --- |
| Authenticator code rejected | Code expired or device time is incorrect. | Use a fresh code and verify device time. |
| Email code not received | SMTP issue, email delay, or incorrect email address. | Check spam folder, resend when available, or contact an administrator. |
| Code expired | Verification took too long. | Request a new code. |
| Too many failed attempts | Security limits were reached. | Wait or contact an administrator. |

### 12.3 Validation Errors

If a form cannot be submitted:

1. Review highlighted fields.
2. Complete required information.
3. Correct invalid dates, numbers, email addresses, or passwords.
4. Save again.

### 12.4 Upload Errors

If upload fails:

1. Confirm the file type is supported by the module.
2. Check file size.
3. Rename the file if the name contains unusual characters.
4. Refresh the page and try again.
5. Contact an administrator if storage is unavailable.

### 12.5 Export or Download Issues

If a file does not download:

1. Confirm that the browser allows downloads.
2. Apply a smaller filter range if the export is large.
3. Refresh and try again.
4. Contact an administrator if PDF or Excel generation repeatedly fails.

### 12.6 Permission or Access Issues

If a page is missing from the sidebar or shows access denied:

1. Confirm that the account has the correct role.
2. Ask an administrator to review assigned permissions.
3. Check whether province scope limits the data shown.

### 12.7 Network or Browser Issues

If the portal behaves unexpectedly:

1. Check internet connection.
2. Refresh the page.
3. Sign out and sign back in.
4. Try a modern browser.
5. Report persistent errors to the system administrator.

---

## 13. Frequently Asked Questions

### 13.1 Why can I see fewer projects than another user?

Project visibility depends on role, permissions, and assigned province. Data managers and coordinators may be limited to their assigned province.

### 13.2 Why is a menu item missing from my sidebar?

The sidebar is permission-based. If a menu item is missing, your account may not have permission for that module.

### 13.3 Can I export filtered data?

Many export actions respect filters or module context. Apply filters before selecting export when a filtered output is needed.

### 13.4 Can I upload any file type?

No. Uploads are limited by module-specific file type and size restrictions.

### 13.5 Are AI responses official records?

No. AI responses are assistive. Official records are the saved portal data, approved documents, reports, and exports.

### 13.6 What should I do if an authenticator code fails?

Use the newest code from the authenticator application and confirm that the device clock is accurate.

### 13.7 Can public users update document tracking information?

Public update actions are limited and depend on the QR code or tracking link containing a valid update token.

### 13.8 Can a project be viewed on the map without exact coordinates?

The map may show approximate markers based on available municipality information. Exact geotags should be reviewed before official use.

### 13.9 Who can manage users and roles?

Only users with user-management or settings-management permissions can manage users and roles.

### 13.10 Where can I update my password and MFA settings?

Open the profile menu, select **Profile**, and use the Security tab.

---

## 14. Best Practices for Users

1. Sign out after using the portal, especially on shared computers.
2. Keep passwords private and use strong passwords.
3. Enable MFA when available, especially for privileged accounts.
4. Verify project, funding, and report data before exporting or submitting documents.
5. Use import templates exactly as provided.
6. Keep uploaded file names descriptive and professional.
7. Review AI-generated summaries and image-analysis suggestions before relying on them.
8. Confirm province and year filters before interpreting dashboard or report values.
9. Avoid deleting records unless the action is clearly authorized and necessary.
10. Report missing permissions, broken downloads, or incorrect system templates to an administrator.

---

## 15. Conclusion

The CEST Portal provides a centralized environment for project monitoring, administrative coordination, document tracking, reporting, notifications, communication, and geospatial review. Users should operate the system according to assigned roles and verify sensitive outputs before official use. Administrators should maintain accurate user permissions, templates, notification rules, and system settings to preserve the reliability of portal operations.

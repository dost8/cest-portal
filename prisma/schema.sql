-- =============================================================================
-- CEST Monitoring Portal schema.
-- Reference DDL for PostgreSQL deployment.
-- =============================================================================

-- =========================
-- 1. PROJECTS
-- Core CEST project records.
-- =========================
CREATE TABLE IF NOT EXISTS "Project" (
  id                            TEXT PRIMARY KEY,
  "cestCode"                    TEXT NOT NULL UNIQUE, -- Project code
  title                         TEXT NOT NULL,
  year                          INTEGER NOT NULL,
  province                      TEXT NOT NULL,
  "implementingAgency"          TEXT NOT NULL,
  "projectLeader"               TEXT NOT NULL,
  "projectLeaderEmail"          TEXT,
  "projectLeaderMobile"         TEXT,
  "secondaryImplementingAgency" TEXT,
  "secondaryProjectLeader"      TEXT,
  "secondaryProjectLeaderEmail" TEXT,
  "secondaryProjectLeaderMobile" TEXT,
  "agencyEmail"                 TEXT,
  "agencyContactPerson"         TEXT,
  "agencyMobile"                TEXT,
  "fundSource"                  TEXT NOT NULL,
  "amountDisbursed"             REAL,
  "internallyManaged"           TEXT,
  "projectType"                 TEXT,
  "dostFunding"                 REAL NOT NULL DEFAULT 0,
  "counterpartFundingSource"    TEXT,
  "counterpartFunding"          REAL,
  "secondaryFundingSource"      TEXT,
  "secondaryFunding"            REAL,
  "totalFunding"                REAL NOT NULL DEFAULT 0,
  "dateOfFundRelease"           DATETIME,
  "checkLddapNo"                TEXT,
  "projectStart"                DATETIME,
  "projectEnd"                  DATETIME,
  "extensionRealignment"        TEXT,
  "semestralDeadline"           DATETIME,
  "firstSemestralDeadline"      TEXT,
  "secondSemestralDeadline"     TEXT,
  "semestralReportingDeadline"  DATETIME,
  "firstSemestralReport"        TEXT,
  "secondSemestralReport"       TEXT,
  "liquidationDueDate"          DATETIME,
  status                        TEXT NOT NULL DEFAULT 'ONGOING',
  "liquidationStatus"           TEXT NOT NULL DEFAULT 'FOR_LIQUIDATION',
  "donationStatus"              TEXT NOT NULL DEFAULT 'NOT_APPLICABLE',
  "technologyDeployed"          TEXT NOT NULL DEFAULT '[]', -- JSON technologies
  "noOfTechnologiesDeployed"    INTEGER,
  "specificTechDeployed"        TEXT,
  "cestEntryPoints"             TEXT NOT NULL DEFAULT '[]', -- JSON entry points
  "cestHealth"                  BOOLEAN NOT NULL DEFAULT FALSE,
  "cestEconomic"                BOOLEAN NOT NULL DEFAULT FALSE,
  "cestDrrm"                    BOOLEAN NOT NULL DEFAULT FALSE,
  "cestEnvironmental"           BOOLEAN NOT NULL DEFAULT FALSE,
  "cestHrd"                     BOOLEAN NOT NULL DEFAULT FALSE,
  "trainingToBeConducted"       TEXT,

  "nameOfGroupBeneficiaries"    TEXT,
  "isGIDA"                      BOOLEAN NOT NULL DEFAULT FALSE,
  "isConflictArea"              BOOLEAN NOT NULL DEFAULT FALSE,
  "isWomensOrg"                 BOOLEAN NOT NULL DEFAULT FALSE,
  "isIndigenousPeople"          BOOLEAN NOT NULL DEFAULT FALSE,
  "isMarginalizedCommunity"     BOOLEAN NOT NULL DEFAULT FALSE,
  "noOfCommunities"             INTEGER,
  "noOfGroupBeneficiaries"      INTEGER,
  "individualBeneficiariesMale"   INTEGER,
  "individualBeneficiariesFemale" INTEGER,
  "noOfIndividualBeneficiaries" INTEGER,
  "pwdBeneficiaries"            INTEGER,
  "seniorCitizenBeneficiaries"  INTEGER,
  "farmerBeneficiaries"         INTEGER,
  "fisherfolkBeneficiaries"     INTEGER,
  "personsDeprivedOfLiberty"    INTEGER,
  "fourPsCount"                 INTEGER,
  "noOf4PsBeneficiaries"        INTEGER,

  "incomeBefore"                REAL,
  "incomeAfter"                 REAL,
  "incomeChangePercent"         REAL,
  "productionBefore"            REAL,
  "productionAfter"             REAL,
  "productionChangePercent"     REAL,
  "employmentBefore"            REAL,
  "employmentAfter"             REAL,
  "employmentChangePercent"     REAL,

  "dateLiquidated"              DATETIME,
  "amountLiquidated"            REAL,
  "unexpendedBudget"            REAL,
  "utilizationOfFundsStatus"    TEXT,

  "utilizationRate"             REAL,
  "driveLink"                   TEXT,
  objectives                    TEXT,
  accomplishments               TEXT,
  "impactToLocality"            TEXT,
  remarks                       TEXT,
  "isDraft"                     BOOLEAN NOT NULL DEFAULT FALSE,
  deleted                       BOOLEAN NOT NULL DEFAULT FALSE,
  "deletedAt"                   DATETIME,

  latitude                      REAL,
  longitude                     REAL,
  municipality                  TEXT,
  barangay                      TEXT,
  "locationDescription"         TEXT,
  "geoTagMethod"                TEXT,
  "geoTaggedAt"                 DATETIME,
  "geoTaggedBy"                 TEXT,
  "geoReviewStatus"             TEXT NOT NULL DEFAULT 'UNREVIEWED',
  "geoReviewedAt"               DATETIME,
  "geoReviewedBy"               TEXT,
  "geoReviewNotes"              TEXT,

  "createdAt"                   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"                   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_project_province ON "Project" (province);
CREATE INDEX IF NOT EXISTS idx_project_status ON "Project" (status);
CREATE INDEX IF NOT EXISTS idx_project_year ON "Project" (year);
CREATE INDEX IF NOT EXISTS idx_project_liq_status ON "Project" ("liquidationStatus");
CREATE INDEX IF NOT EXISTS idx_project_donation ON "Project" ("donationStatus");
CREATE INDEX IF NOT EXISTS idx_project_prov_year ON "Project" (province, year);
CREATE INDEX IF NOT EXISTS idx_project_prov_status ON "Project" (province, status);
CREATE INDEX IF NOT EXISTS idx_project_status_year ON "Project" (status, year);
CREATE INDEX IF NOT EXISTS idx_project_deleted_secondary_leader_email ON "Project" (deleted, "secondaryProjectLeaderEmail");
CREATE INDEX IF NOT EXISTS idx_project_deleted_geo_review ON "Project" (deleted, "geoReviewStatus");
CREATE INDEX IF NOT EXISTS idx_project_type ON "Project" ("projectType");

-- =========================
-- 2. RPMO PROJECTS
-- =========================
CREATE TABLE IF NOT EXISTS "RpmoProject" (
  id                    TEXT PRIMARY KEY,
  "projectNo"           INTEGER NOT NULL,
  title                 TEXT NOT NULL,
  year                  INTEGER NOT NULL,
  "fundCharging"        TEXT,
  amount                REAL,
  "projectDuration"     TEXT,
  "semestralDue"        TEXT,
  "liquidationDueDate"  DATETIME,
  status                TEXT NOT NULL DEFAULT 'ONGOING',
  "liquidationStatus"   TEXT NOT NULL DEFAULT 'FOR_LIQUIDATION',
  "driveLink"           TEXT,
  remarks               TEXT,
  "createdAt"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_rpmo_year ON "RpmoProject" (year);
CREATE INDEX IF NOT EXISTS idx_rpmo_status ON "RpmoProject" (status);

-- =========================
-- 3. FUNDING CHECKLIST
-- =========================
-- =========================
-- 4. DONATION REGISTRY
-- =========================
CREATE TABLE IF NOT EXISTS "DonationRegistry" (
  id                    TEXT PRIMARY KEY,
  "projectId"           TEXT NOT NULL UNIQUE REFERENCES "Project"(id) ON DELETE CASCADE,
  "seqNo"               INTEGER,
  province              TEXT NOT NULL,
  "letterRequest"       TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
  "letterRequestUrl"    TEXT,
  endorsement           TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
  "endorsementUrl"      TEXT,
  "equipmentList"       TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
  "equipmentListUrl"    TEXT,
  par                   TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
  "parUrl"              TEXT,
  tafr                  TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
  "tafrUrl"             TEXT,
  ptr                   TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
  "ptrUrl"              TEXT,
  itr                   TEXT NOT NULL DEFAULT 'NOT_SUBMITTED',
  "itrUrl"              TEXT,
  remarks               TEXT,
  "createdAt"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_dr_province ON "DonationRegistry" (province);

-- =========================
-- 6. QR CODE REGISTRY
-- =========================
-- =========================
-- 7. LIQUIDATION DOC CHECKLIST
-- =========================
CREATE TABLE IF NOT EXISTS "LiquidationDocChecklist" (
  id                    TEXT PRIMARY KEY,
  "projectId"           TEXT UNIQUE REFERENCES "Project"(id) ON DELETE CASCADE,
  "seqNo"               INTEGER,
  province              TEXT NOT NULL,
  "projectTitle"        TEXT NOT NULL,
  year                  INTEGER,
  amount                REAL,
  proponent             TEXT,
  "dateReleased"        DATETIME,
  "implementationStart" DATETIME,
  "implementationEnd"   TEXT,
  afr                   BOOLEAN NOT NULL DEFAULT FALSE,
  "terminalReports"     BOOLEAN NOT NULL DEFAULT FALSE,
  par                   BOOLEAN NOT NULL DEFAULT FALSE,
  lep                   BOOLEAN NOT NULL DEFAULT FALSE,
  "personnelList"       BOOLEAN NOT NULL DEFAULT FALSE,
  rci                   BOOLEAN NOT NULL DEFAULT FALSE,
  rd                    BOOLEAN NOT NULL DEFAULT FALSE,
  "copyOfOr"            BOOLEAN NOT NULL DEFAULT FALSE,
  jev                   BOOLEAN NOT NULL DEFAULT FALSE,
  "insuranceWarranty"   BOOLEAN NOT NULL DEFAULT FALSE,
  "scheduleAP"          BOOLEAN NOT NULL DEFAULT FALSE,
  "reportIncome"        BOOLEAN NOT NULL DEFAULT FALSE,
  "certCompletion"      BOOLEAN NOT NULL DEFAULT FALSE,
  form14                BOOLEAN NOT NULL DEFAULT FALSE,
  status                TEXT NOT NULL DEFAULT 'PENDING',
  remarks               TEXT,
  "forDonation"         TEXT,
  "acctAfr"             BOOLEAN NOT NULL DEFAULT FALSE,
  "acctLep"             BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- =========================
-- 8. LOGBOOK INTERNAL
-- =========================
CREATE TABLE IF NOT EXISTS "LogbookInternal" (
  id              TEXT PRIMARY KEY,
  code            TEXT NOT NULL,
  date            DATETIME NOT NULL,
  time            TEXT NOT NULL,
  "documentTitle" TEXT NOT NULL,
  "documentType"  TEXT,
  "releasedBy"    TEXT,
  "receivedBy"    TEXT,
  status          TEXT NOT NULL DEFAULT 'Ongoing',
  remarks         TEXT,
  extra1          TEXT,
  extra2          TEXT,
  "attachmentLinks" TEXT NOT NULL DEFAULT '[]',
  "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_li_date ON "LogbookInternal" (date);
CREATE INDEX IF NOT EXISTS idx_li_code ON "LogbookInternal" (code);
CREATE INDEX IF NOT EXISTS idx_li_status ON "LogbookInternal" (status);

-- =========================
-- 9. LOGBOOK INCOMING
-- =========================
CREATE TABLE IF NOT EXISTS "LogbookIncoming" (
  id              TEXT PRIMARY KEY,
  code            TEXT NOT NULL,
  date            DATETIME NOT NULL,
  time            TEXT NOT NULL,
  "documentTitle" TEXT NOT NULL,
  "documentType"  TEXT,
  amount          REAL,
  source          TEXT,
  "receivedBy"    TEXT,
  "releasedTo"    TEXT,
  status          TEXT NOT NULL DEFAULT 'Received',
  remarks         TEXT,
  "proofLink"     TEXT,
  "attachmentLinks" TEXT NOT NULL DEFAULT '[]',
  "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_lin_date ON "LogbookIncoming" (date);
CREATE INDEX IF NOT EXISTS idx_lin_code ON "LogbookIncoming" (code);
CREATE INDEX IF NOT EXISTS idx_lin_status ON "LogbookIncoming" (status);

-- =========================
-- 10. LOGBOOK OUTGOING
-- =========================
CREATE TABLE IF NOT EXISTS "LogbookOutgoing" (
  id              TEXT PRIMARY KEY,
  code            TEXT NOT NULL,
  date            DATETIME NOT NULL,
  time            TEXT NOT NULL,
  "documentTitle" TEXT NOT NULL,
  amount          REAL,
  "checkAda"      TEXT,
  "dateReleasedCheck" DATETIME,
  "documentType"  TEXT,
  "releasedBy"    TEXT,
  "receivedBy"    TEXT,
  status          TEXT NOT NULL DEFAULT 'Done',
  remarks         TEXT,
  comment         TEXT,
  "attachmentLinks" TEXT NOT NULL DEFAULT '[]',
  "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_lo_date ON "LogbookOutgoing" (date);
CREATE INDEX IF NOT EXISTS idx_lo_code ON "LogbookOutgoing" (code);
CREATE INDEX IF NOT EXISTS idx_lo_status ON "LogbookOutgoing" (status);

-- =============================================================================
-- 11. USERS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "User" (
  id                    TEXT PRIMARY KEY,
  name                  TEXT NOT NULL,
  email                 TEXT NOT NULL UNIQUE,
  password              TEXT NOT NULL,
  role                  TEXT NOT NULL DEFAULT 'DATA_MANAGER',
  province              TEXT,
  mobile                TEXT,
  avatar                TEXT,
  department            TEXT,
  position              TEXT,
  location              TEXT,
  bio                   TEXT,
  "linkedIn"            TEXT,
  preferences           TEXT DEFAULT '{}',
  "twoFactorEnabled"    BOOLEAN NOT NULL DEFAULT FALSE,
  "twoFactorSecret"     TEXT,
  "loginCount"          INTEGER NOT NULL DEFAULT 0,
  "lastLogin"           DATETIME,
  "emailVerified"       BOOLEAN NOT NULL DEFAULT FALSE,
  theme                 TEXT NOT NULL DEFAULT 'system',
  language              TEXT NOT NULL DEFAULT 'en',
  notifications         TEXT DEFAULT '{}',
  active                BOOLEAN NOT NULL DEFAULT TRUE,
  deleted               BOOLEAN NOT NULL DEFAULT FALSE,
  "deletedAt"           DATETIME,
  "createdAt"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_user_role     ON "User" (role);
CREATE INDEX IF NOT EXISTS idx_user_active   ON "User" (active);
CREATE INDEX IF NOT EXISTS idx_user_province ON "User" (province);

-- =============================================================================
-- 12. BUDGET_ALLOCATIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "BudgetAllocation" (
  id              TEXT PRIMARY KEY,
  province        TEXT NOT NULL,
  year            INTEGER NOT NULL,
  allotted        REAL NOT NULL DEFAULT 0,
  "ciiGia"        REAL NOT NULL DEFAULT 0,
  "leverageFund"  REAL NOT NULL DEFAULT 0,
  "dostInvested"  REAL NOT NULL DEFAULT 0,
  "actualUtilized" REAL NOT NULL DEFAULT 0,
  counterpart     REAL NOT NULL DEFAULT 0,
  cest2           REAL NOT NULL DEFAULT 0,
  others          REAL NOT NULL DEFAULT 0,
  "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE (province, year)
);

-- =============================================================================
-- 13. NOTIFICATION_RULES
-- =============================================================================
CREATE TABLE IF NOT EXISTS "NotificationRule" (
  id                      TEXT PRIMARY KEY,
  "triggerType"           TEXT NOT NULL UNIQUE,
  name                    TEXT DEFAULT '',
  description             TEXT DEFAULT '',
  enabled                 BOOLEAN NOT NULL DEFAULT TRUE,
  "leadDays"              TEXT NOT NULL DEFAULT '[]',
  "customLeadDays"        TEXT DEFAULT '[]',
  "emailEnabled"          BOOLEAN NOT NULL DEFAULT TRUE,
  "inAppEnabled"          BOOLEAN NOT NULL DEFAULT TRUE,
  "scheduleStart"         TEXT DEFAULT '09:00',
  "scheduleEnd"           TEXT DEFAULT '18:00',
  "weekdaysOnly"          BOOLEAN NOT NULL DEFAULT TRUE,
  timezone                TEXT DEFAULT 'Asia/Manila',
  "minIntervalHours"      INTEGER DEFAULT 24,
  "maxDailyNotifications" INTEGER DEFAULT 3,
  "escalateTo"            TEXT,
  "escalateEmail"         TEXT,
  "escalateMobile"        TEXT,
  "escalationLevel"       INTEGER NOT NULL DEFAULT 1,
  "maxEscalationLevels"   INTEGER NOT NULL DEFAULT 3,
  conditions              TEXT DEFAULT '{}',
  "emailTemplateId"       TEXT,
  category                TEXT DEFAULT 'general',
  priority                TEXT NOT NULL DEFAULT 'medium',
  "isTemplate"            BOOLEAN NOT NULL DEFAULT FALSE,
  "templateUses"          INTEGER NOT NULL DEFAULT 0,
  "createdBy"             TEXT,
  "updatedBy"             TEXT,
  "createdAt"             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notif_rule_enabled  ON "NotificationRule" (enabled);
CREATE INDEX IF NOT EXISTS idx_notif_rule_category ON "NotificationRule" (category);

-- =============================================================================
-- 14. NOTIFICATION_ESCALATIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "NotificationEscalation" (
  id              TEXT PRIMARY KEY,
  "ruleId"        TEXT NOT NULL REFERENCES "NotificationRule"(id) ON DELETE CASCADE,
  level           INTEGER NOT NULL,
  "triggerType"   TEXT NOT NULL,
  "delayHours"    INTEGER NOT NULL,
  "escalateTo"    TEXT,
  "escalateEmail" TEXT,
  "escalateMobile" TEXT,
  "emailEnabled"  BOOLEAN NOT NULL DEFAULT TRUE,
  conditions      TEXT DEFAULT '{}',
  "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("ruleId", level)
);

-- =============================================================================
-- 15. NOTIFICATION_DELIVERY_REPORTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "NotificationDeliveryReport" (
  id              TEXT PRIMARY KEY,
  "ruleId"        TEXT NOT NULL REFERENCES "NotificationRule"(id) ON DELETE CASCADE,
  "projectId"     TEXT,
  channel         TEXT NOT NULL,
  recipient       TEXT NOT NULL,
  status          TEXT NOT NULL,
  "sentAt"        DATETIME NOT NULL,
  "deliveredAt"   DATETIME,
  "errorMessage"  TEXT,
  "retryCount"    INTEGER NOT NULL DEFAULT 0,
  metadata        TEXT DEFAULT '{}',
  "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_notif_delivery_rule   ON "NotificationDeliveryReport" ("ruleId");
CREATE INDEX IF NOT EXISTS idx_notif_delivery_status ON "NotificationDeliveryReport" (status);
CREATE INDEX IF NOT EXISTS idx_notif_delivery_sent   ON "NotificationDeliveryReport" ("sentAt");

-- =============================================================================
-- 16. NOTIFICATION_LOG
-- =============================================================================
CREATE TABLE IF NOT EXISTS "NotificationLog" (
  id              TEXT PRIMARY KEY,
  "projectId"     TEXT NOT NULL REFERENCES "Project"(id) ON DELETE CASCADE,
  "triggerType"   TEXT NOT NULL,
  channel         TEXT NOT NULL,
  recipient       TEXT NOT NULL,
  "sentAt"        DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status          TEXT NOT NULL,
  "errorMsg"      TEXT,
  "retriedAt"     DATETIME,
  "retryCount"    INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_nl_project_id ON "NotificationLog" ("projectId");
CREATE INDEX IF NOT EXISTS idx_nl_status     ON "NotificationLog" (status);
CREATE INDEX IF NOT EXISTS idx_nl_sent_at    ON "NotificationLog" ("sentAt");

-- =============================================================================
-- 17. AUDIT_LOGS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "AuditLog" (
  id          TEXT PRIMARY KEY,
  "projectId" TEXT NOT NULL REFERENCES "Project"(id) ON DELETE CASCADE,
  "userId"    TEXT NOT NULL REFERENCES "User"(id),
  field       TEXT NOT NULL,
  "oldValue"  TEXT,
  "newValue"  TEXT,
  "changedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_audit_project ON "AuditLog" ("projectId");
CREATE INDEX IF NOT EXISTS idx_audit_user    ON "AuditLog" ("userId");
CREATE INDEX IF NOT EXISTS idx_audit_changed ON "AuditLog" ("changedAt");

-- =============================================================================
-- 19. INSPECTION_REPORTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "InspectionReport" (
  id              TEXT PRIMARY KEY,
  "projectId"     TEXT NOT NULL REFERENCES "Project"(id) ON DELETE CASCADE,
  title           TEXT NOT NULL,
  "inspectedBy"   TEXT NOT NULL,
  "inspectedAt"   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "overallRating" TEXT NOT NULL DEFAULT 'GOOD',
  remarks         TEXT,
  "createdAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_insp_report_project ON "InspectionReport" ("projectId");

-- =============================================================================
-- 20. INSPECTION_ITEMS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "InspectionItem" (
  id          TEXT PRIMARY KEY,
  "reportId"  TEXT NOT NULL REFERENCES "InspectionReport"(id) ON DELETE CASCADE,
  category    TEXT NOT NULL,
  "itemName"  TEXT NOT NULL,
  description TEXT,
  "photoUrl"  TEXT,
  rating      TEXT NOT NULL DEFAULT 'GOOD',
  remarks     TEXT,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_insp_item_report ON "InspectionItem" ("reportId");

-- =============================================================================
-- 21. SAVED_VIEWS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "SavedView" (
  id          TEXT PRIMARY KEY,
  "userId"    TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT,
  filters     TEXT NOT NULL,
  "isDefault" BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("userId", name)
);

-- =============================================================================
-- 22. SAVED_REPORTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "SavedReport" (
  id          TEXT PRIMARY KEY,
  "userId"    TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  name        TEXT NOT NULL,
  description TEXT,
  filters     TEXT NOT NULL,
  "chartType" TEXT,
  layout      TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("userId", name)
);

-- =============================================================================
-- 23. PASSWORD_RESETS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "PasswordReset" (
  id          TEXT PRIMARY KEY,
  "userId"    TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  token       TEXT NOT NULL UNIQUE,
  "expiresAt" DATETIME NOT NULL,
  used        BOOLEAN NOT NULL DEFAULT FALSE,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_pw_reset_user       ON "PasswordReset" ("userId");
CREATE INDEX IF NOT EXISTS idx_pw_reset_expires_at ON "PasswordReset" ("expiresAt");

-- =============================================================================
-- 24. LOGIN_VERIFICATION_CHALLENGES
-- =============================================================================
CREATE TABLE IF NOT EXISTS "LoginVerificationChallenge" (
  id                    TEXT PRIMARY KEY,
  "userId"              TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  "challengeTokenHash"  TEXT NOT NULL UNIQUE,
  "codeHash"            TEXT NOT NULL,
  "expiresAt"           DATETIME NOT NULL,
  "resendAvailableAt"   DATETIME NOT NULL,
  "verifiedAt"          DATETIME,
  "consumedAt"          DATETIME,
  attempts              INTEGER NOT NULL DEFAULT 0,
  "createdAt"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt"           DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_login_verify_user_expires
  ON "LoginVerificationChallenge" ("userId", "expiresAt");
CREATE INDEX IF NOT EXISTS idx_login_verify_expires
  ON "LoginVerificationChallenge" ("expiresAt");

-- =============================================================================
-- 25. USER_SESSIONS
-- =============================================================================
CREATE TABLE IF NOT EXISTS "UserSession" (
  id          TEXT PRIMARY KEY,
  "userId"    TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  token       TEXT NOT NULL UNIQUE,
  "ipAddress" TEXT,
  "userAgent" TEXT,
  "isActive"  BOOLEAN NOT NULL DEFAULT TRUE,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "expiresAt" DATETIME NOT NULL,
  "lastSeen"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_session_user       ON "UserSession" ("userId");
CREATE INDEX IF NOT EXISTS idx_session_is_active  ON "UserSession" ("isActive");
CREATE INDEX IF NOT EXISTS idx_session_expires_at ON "UserSession" ("expiresAt");

-- =============================================================================
-- 26. USER_ACTIVITIES
-- =============================================================================
CREATE TABLE IF NOT EXISTS "UserActivity" (
  id           TEXT PRIMARY KEY,
  "userId"     TEXT NOT NULL REFERENCES "User"(id) ON DELETE CASCADE,
  action       TEXT NOT NULL,
  resource     TEXT,
  "resourceId" TEXT,
  metadata     TEXT DEFAULT '{}',
  "ipAddress"  TEXT,
  "userAgent"  TEXT,
  "createdAt"  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_useract_user       ON "UserActivity" ("userId");
CREATE INDEX IF NOT EXISTS idx_useract_created_at ON "UserActivity" ("createdAt");
CREATE INDEX IF NOT EXISTS idx_useract_action     ON "UserActivity" (action);

-- =============================================================================
-- FIELD NAME NORMALIZATION REFERENCE
-- =============================================================================
-- Spreadsheet keys normalized by the import script.
--
-- JSON Key Variant                                    → Prisma column
-- -----------------------------------------------------------------------
-- "Beneficiaries > Municipality"                     → municipality
-- "Name of Beneficiaries > Municipality"             → municipality
-- "Beneficiaries > Municipal"                        → municipality
-- "Beneficiaries > Baranggay"                        → barangay
-- "Human Respource Development"                      → cestHrd
-- "Humar Resource Development"                       → cestHrd
-- "Humar Respource Development"                      → cestHrd
-- "Human Resource Development"                       → cestHrd
-- "TECHNOLY DEPLOYED > No. of Technologies Deployed" → noOfTechnologiesDeployed
-- "TECHNOLOGY DEPLOYED > No. of Technologies ..."    → noOfTechnologiesDeployed
-- "Pesons Deprived of Liberty"                       → personsDeprivedOfLiberty
-- "Persons Deprived of Liberty"                      → personsDeprivedOfLiberty
-- "Extension & Realignment"                          → extensionRealignment
-- "Extension/Realignment"                            → extensionRealignment
-- "Extension"                                        → extensionRealignment
-- "Type of Communities > Marginalized Community"     → isMarginalizedCommunity
-- "Type of Communities > Marginalized Communities"   → isMarginalizedCommunity
-- "remarks recon"                                    → remarks
-- "REMARKS"                                          → remarks
-- "No. of Communities (based on Municipality)"       → noOfCommunities
-- "No. of Group Beneficiaries (based on ...)"        → noOfGroupBeneficiaries
-- "No. of 4Ps Beneficiaries (based on household ...)"→ noOf4PsBeneficiaries
-- "Due for Liquidation (with 3-month leeway period)" → liquidationDueDate (text)
-- "Link \n(Scanned Documents) \nc/o RPMO"            → driveLink (URL extracted)
-- "Training to be conduct"                           → trainingToBeConducted
-- "Project Status\n(Ongoing/ Completed/ ...)"        → status (normalized)
-- =============================================================================

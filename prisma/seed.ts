/** Seeds default users, roles, permissions, and notification rules. */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import type { Role } from "../src/config/permissions";
import { seedPermissions } from "./seeds/permissions";

function getDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error("DATABASE_URL is required to seed the database.");
  }

  return databaseUrl;
}

const adapter = new PrismaPg({ connectionString: getDatabaseUrl() });
const prisma = new PrismaClient({ adapter });

// Require an explicit opt-in before touching production data.
if (
  process.env.NODE_ENV === "production" &&
  process.env.ALLOW_PRODUCTION_SEED !== "true"
) {
  throw new Error(
    "Refusing to run the default seed in production. Set ALLOW_PRODUCTION_SEED=true only for an approved production seeding procedure.",
  );
}

interface SeedUser {
  name: string;
  email: string;
  passwordEnvVar: string;
  role: Role;
  province?: string | null;
}

interface DefaultSystemSetting {
  key: string;
  value: string;
  isSecret: boolean;
}

const seedUsers: SeedUser[] = [
  {
    name: "System Administrator",
    email: "admin@dost8.gov.ph",
    passwordEnvVar: "SEED_ADMIN_PASSWORD",
    role: "ADMIN",
  },
  {
    name: "RPMO Staff",
    email: "rpmo@dost8.gov.ph",
    passwordEnvVar: "SEED_RPMO_PASSWORD",
    role: "RPMO",
  },
  {
    name: "Province Coordinator",
    email: "coordinator@dost8.gov.ph",
    passwordEnvVar: "SEED_COORDINATOR_PASSWORD",
    role: "COORDINATOR",
  },
  {
    name: "Biliran Data Manager",
    email: "biliran.dm@dost8.gov.ph",
    passwordEnvVar: "SEED_DATA_MANAGER_PASSWORD",
    role: "DATA_MANAGER",
    province: "BILIRAN",
  },
  {
    name: "Leyte Data Manager",
    email: "leyte.dm@dost8.gov.ph",
    passwordEnvVar: "SEED_DATA_MANAGER_PASSWORD",
    role: "DATA_MANAGER",
    province: "LEYTE",
  },
  {
    name: "Southern Leyte Data Manager",
    email: "southernleyte.dm@dost8.gov.ph",
    passwordEnvVar: "SEED_DATA_MANAGER_PASSWORD",
    role: "DATA_MANAGER",
    province: "SOUTHERN_LEYTE",
  },
  {
    name: "Samar Data Manager",
    email: "samar.dm@dost8.gov.ph",
    passwordEnvVar: "SEED_DATA_MANAGER_PASSWORD",
    role: "DATA_MANAGER",
    province: "SAMAR",
  },
  {
    name: "Eastern Samar Data Manager",
    email: "easternsamar.dm@dost8.gov.ph",
    passwordEnvVar: "SEED_DATA_MANAGER_PASSWORD",
    role: "DATA_MANAGER",
    province: "EASTERN_SAMAR",
  },
  {
    name: "Northern Samar Data Manager",
    email: "northernsamar.dm@dost8.gov.ph",
    passwordEnvVar: "SEED_DATA_MANAGER_PASSWORD",
    role: "DATA_MANAGER",
    province: "NORTHERN_SAMAR",
  },
];

const defaultSystemSettings: DefaultSystemSetting[] = [
  {
    key: "LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_DESIGNATION",
    value: "Regional Director",
    isSecret: false,
  },
  {
    key: "LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_NAME",
    value: "JOHN GLENN D. OCAÑA, DMT",
    isSecret: false,
  },
  {
    key: "LIQUIDATION_DOCUMENT_LETTER_SIGNATORY_OFFICE",
    value: "DOST8",
    isSecret: false,
  },
  {
    key: "LOGIN_PIN_ENABLED",
    value: "false",
    isSecret: false,
  },
  {
    key: "PLATFORM_MAINTENANCE_MODE",
    value: "false",
    isSecret: false,
  },
];

const PASSWORD_PLACEHOLDER_PATTERN =
  /generate|replace|your-|change-me|placeholder|password/i;
const MIN_SEED_PASSWORD_LENGTH = 14;

function getSeedPassword(envVar: string) {
  const password = process.env[envVar]?.trim();

  // Fail fast so bad credentials are easy to trace.
  if (!password) {
    throw new Error(`${envVar} is required to seed default users.`);
  }

  if (
    password.length < MIN_SEED_PASSWORD_LENGTH ||
    PASSWORD_PLACEHOLDER_PATTERN.test(password)
  ) {
    throw new Error(
      `${envVar} must be a non-placeholder password with at least ${MIN_SEED_PASSWORD_LENGTH} characters.`,
    );
  }

  return password;
}

function getRequiredSeedPasswords() {
  const passwords = new Map<string, string>();
  const passwordEnvVars = Array.from(
    new Set(seedUsers.map((user) => user.passwordEnvVar)),
  );

  for (const envVar of passwordEnvVars) {
    passwords.set(envVar, getSeedPassword(envVar));
  }

  return passwords;
}

async function getSeedRoleProfiles() {
  const roleNames = Array.from(new Set(seedUsers.map((user) => user.role)));

  // Permission seeding should create these roles first.
  const roles = await prisma.role.findMany({
    where: { name: { in: roleNames } },
    select: { id: true, name: true },
  });
  const roleByName = new Map(roles.map((role) => [role.name, role]));
  const missingRoles = roleNames.filter(
    (roleName) => !roleByName.has(roleName),
  );

  if (missingRoles.length > 0) {
    throw new Error(`Missing seeded role profiles: ${missingRoles.join(", ")}`);
  }

  return roleByName;
}

async function main() {
  const seedPasswords = getRequiredSeedPasswords();

  // Sync roles before linking default users.
  await seedPermissions(prisma);

  const roleProfiles = await getSeedRoleProfiles();
  const passwordHashes = new Map<string, string>();

  for (const seedUser of seedUsers) {
    const seedPassword = seedPasswords.get(seedUser.passwordEnvVar)!;

    // Reuse hashes when several users share the same seed password.
    if (!passwordHashes.has(seedPassword)) {
      passwordHashes.set(seedPassword, await bcrypt.hash(seedPassword, 12));
    }

    const roleProfile = roleProfiles.get(seedUser.role);
    if (!roleProfile) {
      throw new Error(`Role profile not found for ${seedUser.role}`);
    }

    const user = await prisma.user.upsert({
      where: { email: seedUser.email },
      update: {
        name: seedUser.name,
        role: seedUser.role,
        roleId: roleProfile.id,
        province: seedUser.province ?? null,
        active: true,
        deleted: false,
        deletedAt: null,
      },
      create: {
        name: seedUser.name,
        email: seedUser.email,
        password: passwordHashes.get(seedPassword)!,
        role: seedUser.role,
        province: seedUser.province ?? null,
        roleId: roleProfile.id,
        active: true,
        deleted: false,
      },
    });

    console.log(`Seeded ${seedUser.role}:`, user.email);
  }

  // Keep legacy project leaders out of portal sign-in.
  const disabledProjectLeaders = await prisma.user.updateMany({
    where: {
      role: "PROJECT_LEADER",
      deleted: false,
    },
    data: {
      active: false,
      deleted: true,
      deletedAt: new Date(),
    },
  });

  if (disabledProjectLeaders.count > 0) {
    console.log(
      "Disabled Project Leader portal users:",
      disabledProjectLeaders.count,
    );
  }

  console.log("Default users synced:", seedUsers.length);

  // Create required runtime configuration without overwriting admin edits.
  for (const setting of defaultSystemSettings) {
    await prisma.systemSetting.upsert({
      where: { key: setting.key },
      update: {
        isSecret: setting.isSecret,
      },
      create: {
        key: setting.key,
        value: setting.value,
        isSecret: setting.isSecret,
        updatedBy: "",
      },
    });
  }

  console.log("System settings seeded:", defaultSystemSettings.length);

  const rules = [
    {
      triggerType: "SEMESTRAL_DEADLINE",
      leadDays: JSON.stringify([30, 15, 7]),
      enabled: true,
    },
    {
      triggerType: "SEMESTRAL_REPORTING_DEADLINE",
      leadDays: JSON.stringify([30, 15, 7]),
      enabled: true,
    },
    {
      triggerType: "SEMESTRAL_OVERDUE",
      leadDays: JSON.stringify([0, 7, 14]),
      enabled: true,
      escalateTo: "RPMO",
      escalateEmail: "rpmo@dost8.gov.ph",
    },
    {
      triggerType: "LIQUIDATION_DEADLINE",
      leadDays: JSON.stringify([30, 15, 7]),
      enabled: true,
    },
    {
      triggerType: "LIQUIDATION_OVERDUE",
      leadDays: JSON.stringify([0, 5, 10]),
      enabled: true,
      escalateTo: "Director",
      escalateEmail: "director@dost8.gov.ph",
    },
    {
      triggerType: "FUND_RELEASE",
      leadDays: JSON.stringify([0]),
      enabled: true,
    },
    {
      triggerType: "TIMELINE_EXPIRY",
      leadDays: JSON.stringify([120]),
      enabled: true,
    },
    {
      triggerType: "TIMELINE_EXPIRED",
      leadDays: JSON.stringify([0, 15]),
      enabled: true,
    },
    {
      triggerType: "EXTENSION_REMINDER",
      leadDays: JSON.stringify([120]),
      enabled: true,
    },
    {
      triggerType: "EXTENSION_SUBMISSION_DUE",
      leadDays: JSON.stringify([90]),
      enabled: true,
    },
    {
      triggerType: "EXTENSION_PROCESSING_WINDOW",
      leadDays: JSON.stringify([30]),
      enabled: true,
    },
    {
      triggerType: "FUNDING_RENEWAL_REMINDER",
      leadDays: JSON.stringify([90]),
      enabled: true,
    },
    {
      triggerType: "CONTINUED_FUNDING_SUBMISSION_DUE",
      leadDays: JSON.stringify([60]),
      enabled: true,
    },
    {
      triggerType: "QUARTERLY_REPORT_DEADLINE",
      leadDays: JSON.stringify([30]),
      enabled: true,
    },
    {
      triggerType: "QUARTERLY_REPORT_URGENT",
      leadDays: JSON.stringify([7, 5, 3, 1]),
      enabled: true,
    },
    {
      triggerType: "DONATION_DUE",
      leadDays: JSON.stringify([0]),
      enabled: true,
    },
  ];

  // Upsert only creates missing rules; existing rule edits stay intact.
  for (const rule of rules) {
    await prisma.notificationRule.upsert({
      where: { triggerType: rule.triggerType },
      update: {},
      create: rule,
    });
  }

  console.log("Notification rules seeded:", rules.length);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

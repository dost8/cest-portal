-- Enable RLS on public tables exposed through Supabase PostgREST.
--
-- No anon/authenticated policies are added here on purpose. This application
-- performs database reads and writes through the server-side Prisma connection,
-- while the browser Supabase client is used for realtime/storage features.
-- With RLS enabled and no table policies, Supabase API roles are denied by
-- default, resolving the Security Advisor "unrestricted" table findings without
-- opening a second authorization path around the app's API routes.
--
-- Do not FORCE RLS here: direct database owner/service connections used by
-- migrations and Prisma must continue to manage these tables.
do $$
declare
  table_name text;
  table_names text[] := array[
    '_prisma_migrations',
    'Announcement',
    'AuditLog',
    'BlockedUser',
    'BudgetAllocation',
    'CestDocument',
    'CestImplementationExpectedExpense',
    'CestImplementationImportBatch',
    'CestImplementationMonitoringRow',
    'CestImplementationPlanRow',
    'CestImplementationStatusRow',
    'CestTrackingLog',
    'ChecklistDocument',
    'Conversation',
    'ConversationParticipant',
    'DonationRegistry',
    'FundUtilization',
    'FundUtilizationComponent',
    'FundUtilizationExpenditure',
    'InspectionItem',
    'InspectionReport',
    'LiquidationDocChecklist',
    'Logbook',
    'LoginVerificationChallenge',
    'Message',
    'MessageAttachment',
    'MessageReaction',
    'NotificationEscalation',
    'NotificationLog',
    'NotificationRule',
    'PasswordReset',
    'Permission',
    'Project',
    'ProjectRequirementChecklist',
    'Psto',
    'PublicLogbookUpdateToken',
    'QrCestEntry',
    'QrCestJobsGenerated',
    'QrCestKpi',
    'QrElcacLgeEntry',
    'QrElcacPrlecEntry',
    'QrElcacProject',
    'QrEpahpEntry',
    'QrEpahpProgram',
    'QrFourPsEngagement',
    'QrFourPsEntry',
    'ReportQuarter',
    'Role',
    'RolePermission',
    'RpmoProject',
    'SavedReport',
    'SavedView',
    'SystemSetting',
    'User',
    'UserActivity',
    'UserSession'
  ];
begin
  foreach table_name in array table_names loop
    execute format('alter table if exists public.%I enable row level security', table_name);
  end loop;
end $$;

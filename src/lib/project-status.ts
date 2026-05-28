const LIQUIDATION_PRESERVE_ON_COMPLETION = new Set([
  "PARTIALLY_LIQUIDATED",
  "FULLY_LIQUIDATED",
  "CLEARED",
]);

type ProjectLifecycleInput = {
  status?: string | null;
  liquidationStatus?: string | null;
};

export function applyCompletedProjectLiquidationRule<
  T extends ProjectLifecycleInput,
>(project: T): T {
  if (project.status !== "COMPLETED") {
    return project;
  }

  if (
    project.liquidationStatus &&
    LIQUIDATION_PRESERVE_ON_COMPLETION.has(project.liquidationStatus)
  ) {
    return project;
  }

  return {
    ...project,
    liquidationStatus: "FOR_LIQUIDATION",
  };
}

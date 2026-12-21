export function isMaintenanceMode(
  value = process.env.MAINTENANCE_MODE
): boolean {
  return value?.trim().toLowerCase() === "true";
}

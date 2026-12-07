import { isIpAllowed, normalizeClientIp } from '@/lib/ipUtils';
import {
  findActiveAllowedIpStrings,
  findDisabledAllowedIpStrings,
  hasIpBypassPermission,
} from '@/repository/ipRestriction.repository';

/**
 * Evaluates IP restriction parity with CB CRM (CRM `allowed_ips` & `role_permissions` as single source of truth):
 * 1. ADMIN or any role granted `settings:ip-restrictions` bypasses IP restriction.
 * 2. Explicitly disabled (`isActive = false`) IPs are blocked (even loopback).
 * 3. Localhost loopback (`127.0.0.1`, `::1`, `localhost`) is permitted unless explicitly disabled.
 * 4. Otherwise `clientIp` must match an active IPv4, IPv6, or IPv4 CIDR entry in `allowed_ips`.
 */
export async function isAccessAllowedFromIp(
  userId: string,
  clientIp: string
): Promise<boolean> {
  if (await hasIpBypassPermission(userId)) {
    return true;
  }

  const normalizedIp = normalizeClientIp(clientIp);
  const disabledIps = await findDisabledAllowedIpStrings();

  if (
    disabledIps.includes(normalizedIp) ||
    (normalizedIp === '::1' && disabledIps.includes('127.0.0.1'))
  ) {
    return false;
  }

  if (
    normalizedIp === '127.0.0.1' ||
    normalizedIp === '::1' ||
    normalizedIp === 'localhost'
  ) {
    return true;
  }

  const activeAllowedIps = await findActiveAllowedIpStrings();
  return isIpAllowed(normalizedIp, activeAllowedIps);
}

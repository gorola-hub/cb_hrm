/**
 * Client IP extraction and CIDR subnet matching utilities matching CB CRM's IP restriction contract.
 */

export function normalizeClientIp(rawIp: string): string {
  const trimmed = rawIp.trim();
  if (trimmed.startsWith('::ffff:')) {
    return trimmed.substring(7);
  }
  return trimmed;
}

export function getClientIp(
  headers?: Headers | Record<string, string | string[] | undefined> | null
): string {
  if (!headers) return '127.0.0.1';

  let rawIp = '';

  if ('get' in headers && typeof headers.get === 'function') {
    const h = headers as Headers;
    const xForwardedFor = h.get('x-forwarded-for');
    if (xForwardedFor) {
      rawIp = xForwardedFor.split(',')[0].trim();
    } else {
      rawIp = h.get('x-real-ip')?.trim() || '127.0.0.1';
    }
  } else {
    const hObj = headers as Record<string, string | string[] | undefined>;
    const xff = hObj['x-forwarded-for'] || hObj['X-Forwarded-For'];
    const xri = hObj['x-real-ip'] || hObj['X-Real-IP'];
    if (xff) {
      rawIp = Array.isArray(xff) ? xff[0] : String(xff).split(',')[0].trim();
    } else if (xri) {
      rawIp = Array.isArray(xri) ? xri[0] : String(xri).trim();
    } else {
      rawIp = '127.0.0.1';
    }
  }

  return normalizeClientIp(rawIp);
}

function ipToInt(ip: string): number | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  let num = 0;
  for (let i = 0; i < 4; i++) {
    const octet = parseInt(parts[i], 10);
    if (Number.isNaN(octet) || octet < 0 || octet > 255) return null;
    num = (num << 8) + octet;
  }
  return num >>> 0;
}

function isIpInCidr(ip: string, cidr: string): boolean {
  const [rangeIp, bitsStr = '32'] = cidr.split('/');
  const prefixLength = parseInt(bitsStr, 10);

  if (Number.isNaN(prefixLength) || prefixLength < 0 || prefixLength > 32) {
    return false;
  }

  const clientInt = ipToInt(ip);
  const rangeInt = ipToInt(rangeIp);

  if (clientInt === null || rangeInt === null) {
    return false;
  }

  if (prefixLength === 0) return true;
  const mask = prefixLength === 32 ? 0xffffffff : (~(0xffffffff >>> prefixLength)) >>> 0;
  return (clientInt & mask) === (rangeInt & mask);
}

export function isIpAllowed(clientIp: string, allowedIpList: string[]): boolean {
  const normalizedIp = normalizeClientIp(clientIp);

  for (const allowedEntry of allowedIpList) {
    const trimmedEntry = allowedEntry.trim();
    if (!trimmedEntry) continue;

    if (trimmedEntry.includes('/')) {
      if (isIpInCidr(normalizedIp, trimmedEntry)) {
        return true;
      }
    } else if (
      normalizedIp === trimmedEntry ||
      (normalizedIp === '::1' && (trimmedEntry === '127.0.0.1' || trimmedEntry === 'localhost'))
    ) {
      return true;
    }
  }

  return false;
}

import { describe, it, expect, vi, afterEach, afterAll } from 'vitest';
import { GET } from '@/app/api/health/route';
import { prisma } from '@/lib/prisma';

describe('GET /api/health', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns status 200 and healthy payload envelope with connected database', async () => {
    const response = await GET();
    expect(response.status).toBe(200);

    const data = await response.json();
    expect(data).toMatchObject({
      status: 'healthy',
      service: 'cb_hrm',
      database: 'connected',
      timestamp: expect.any(String),
    });
  });

  it('returns status 500 and unhealthy payload when database check fails', async () => {
    vi.spyOn(prisma, '$queryRaw').mockRejectedValueOnce(new Error('DB connection refused'));

    const response = await GET();
    expect(response.status).toBe(500);

    const data = await response.json();
    expect(data).toMatchObject({
      status: 'unhealthy',
      service: 'cb_hrm',
      database: 'disconnected',
      timestamp: expect.any(String),
    });
  });
});

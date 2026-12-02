import type { PoolClient } from 'pg';

export async function hasAvailability(db:PoolClient,providerId:string,startsAt:string,durationMinutes:number) {
  const result=await db.query(
    `SELECT s.id FROM provider_schedules s JOIN users u ON u.id=s.provider_id
      WHERE s.provider_id=$1 AND u.role='doctor' AND u.active AND s.starts_at<=$2::timestamptz
      AND s.ends_at >= $2::timestamptz + make_interval(mins => $3) FOR SHARE OF s,u`,
    [providerId,startsAt,durationMinutes],
  );
  return !!result.rowCount;
}


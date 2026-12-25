import { getDataSource } from '@/db/data-source';
import { User } from '@/db/entities/user.entity';
import { UserAccountStatus, UserRole } from '@/db/enums';
import {
  MOODLE_SYSTEM_USER_EMAIL,
  MOODLE_SYSTEM_USER_ID,
  MOODLE_SYSTEM_USER_NAME,
} from '@/lib/system-accounts';

let systemUserReady = false;

/** Tài khoản hệ thống `SYSTEM_MOODLE` (không đăng nhập được) — tạo nếu chưa có. */
export async function ensureMoodleSystemUser(): Promise<string> {
  const dataSource = await getDataSource();
  if (systemUserReady) {
    const exists = await dataSource.getRepository(User).existsBy({ userId: MOODLE_SYSTEM_USER_ID });
    if (exists) return MOODLE_SYSTEM_USER_ID;
  }
  await dataSource
    .createQueryBuilder()
    .insert()
    .into(User)
    .values({
      userId: MOODLE_SYSTEM_USER_ID,
      fullName: MOODLE_SYSTEM_USER_NAME,
      email: MOODLE_SYSTEM_USER_EMAIL,
      role: UserRole.ADMIN,
      accountStatus: UserAccountStatus.SUSPENDED,
      authUserId: null,
    })
    .orIgnore()
    .execute();
  systemUserReady = true;
  return MOODLE_SYSTEM_USER_ID;
}

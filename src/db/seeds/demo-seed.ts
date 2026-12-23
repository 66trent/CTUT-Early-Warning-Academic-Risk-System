import { type DataSource } from 'typeorm';
import { type Auth } from '@/lib/auth';
import { vnEndOfDay, vnStartOfDay } from '@/lib/dates';
import { staffDomainForSamples } from '@/lib/email-domains';
import {
  DEMO_ADVISOR_IDS,
  DEMO_ADVISOR_NAMES,
  DEMO_CLASS_ACCOUNTS,
  DEMO_PENDING_ADVISOR,
} from '@/lib/demo-accounts';
import { type Env } from '@/lib/env';
import { AdministrativeClass } from '../entities/administrative-class.entity';
import { Term } from '../entities/term.entity';
import { User } from '../entities/user.entity';
import { UserAccountStatus, UserRole } from '../enums';
import { ensureStaffAccount } from './base-seed';

/**
 * Dữ liệu nền của chế độ trình diễn (docs/du-lieu/HK2_2025/README.md): lớp sinh hoạt, Cố vấn học
 * tập, học kỳ. Danh sách sinh viên + 5 lớp học phần nạp bằng `npm run demo:load`.
 */
export const DEMO_ADVISORS = DEMO_ADVISOR_IDS.map((userId) => ({
  userId,
  fullName: DEMO_ADVISOR_NAMES[userId],
}));

/**
 * Khoa CNTT: 5 lớp mã theo mẫu `KTPM2411`, tên "<Ngành> K<khóa>", mỗi lớp 1 Cố vấn học tập.
 */
export const DEMO_CLASSES = DEMO_CLASS_ACCOUNTS.map((c) => ({
  classId: c.classId,
  className: `${c.majorName} K${c.cohortYear}`,
  departmentId: 'K.CNTT',
  majorId: c.majorId,
  cohortYear: c.cohortYear,
  advisorId: c.advisorId,
}));

/** Học kỳ của bộ dữ liệu docs/du-lieu/HK2_2025 — đã kết thúc nên mọi mốc đánh giá ở quá khứ. */
export const DEMO_TERMS = [
  {
    termId: 'HK2_2025',
    termName: 'Học kỳ 2, 2025–2026',
    academicYear: '2025-2026',
    startDate: '2026-01-05',
    endDate: '2026-05-17',
  },
] as const;

export const DEMO_CURRENT_TERM_ID = 'HK2_2025';

export interface DemoSeedReport {
  advisorsCreated: number;
}

/**
 * Idempotent: chạy lại không tạo trùng; lớp (CVHT), học kỳ (ngày, chưa chốt, học kỳ hiện tại)
 * được đưa về đúng giá trị demo trong `docs/du-lieu/HK2_2025/README.md`.
 */
export async function seedDemo(
  dataSource: DataSource,
  auth: Auth,
  env: Env,
): Promise<DemoSeedReport> {
  if (!env.DEMO_MODE || !env.DEMO_ADVISOR_PASSWORD) {
    throw new Error('seed:demo chỉ chạy khi DEMO_MODE=true và có DEMO_ADVISOR_PASSWORD.');
  }
  const domain = staffDomainForSamples(env.STAFF_EMAIL_DOMAIN);
  let advisorsCreated = 0;
  for (const advisor of DEMO_ADVISORS) {
    const created = await ensureStaffAccount(dataSource, auth, {
      ...advisor,
      email: `${advisor.userId.toLowerCase()}${domain}`,
      role: UserRole.ADVISOR,
      password: env.DEMO_ADVISOR_PASSWORD,
    });
    if (created) advisorsCreated += 1;
  }

  await dataSource.getRepository(User).upsert(
    {
      ...DEMO_PENDING_ADVISOR,
      email: `${DEMO_PENDING_ADVISOR.userId.toLowerCase()}${domain}`,
      role: UserRole.ADVISOR,
      accountStatus: UserAccountStatus.PENDING_APPROVAL,
    },
    ['userId'],
  );

  await dataSource.transaction(async (em) => {
    await em.getRepository(AdministrativeClass).upsert(DEMO_CLASSES, ['classId']);
    await em.getRepository(Term).upsert(
      DEMO_TERMS.map((t) => ({
        termId: t.termId,
        termName: t.termName,
        academicYear: t.academicYear,
        startDate: vnStartOfDay(t.startDate),
        endDate: vnEndOfDay(t.endDate),
        // Ngoại lệ CHỈ cho dữ liệu demo (DEMO_MODE): đưa học kỳ demo về chưa chốt để diễn tập lại
        // kịch bản bảo vệ. Ở chế độ thường, học kỳ đã chốt không mở lại được (docs/rules/09).
        closedAt: null,
      })),
      ['termId'],
    );
    await em.update(Term, { isCurrent: true }, { isCurrent: false });
    await em.update(Term, { termId: DEMO_CURRENT_TERM_ID }, { isCurrent: true });
  });
  return { advisorsCreated };
}

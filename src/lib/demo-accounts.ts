/**
 * Tài khoản của chế độ trình diễn (docs/du-lieu/HK2_2025/README.md): 5 lớp sinh hoạt Khoa CNTT, mỗi
 * lớp 1 Cố vấn học tập + 1 sinh viên đăng nhập nhanh. Họ tên là giả.
 * File không import thư viện server — dùng chung cho seed, Better Auth và màn đăng nhập.
 */
export const DEMO_CLASS_ACCOUNTS = [
  {
    classId: 'CNTT2411',
    majorId: 'CNTT',
    majorName: 'Công nghệ thông tin',
    advisorId: 'GV002',
    cohortYear: '2024',
  },
  {
    classId: 'KTPM2411',
    majorId: 'KTPM',
    majorName: 'Kỹ thuật phần mềm',
    advisorId: 'GV001',
    cohortYear: '2024',
  },
  {
    classId: 'HTTT2411',
    majorId: 'HTTT',
    majorName: 'Hệ thống thông tin',
    advisorId: 'GV003',
    cohortYear: '2024',
  },
  {
    classId: 'KHMT2411',
    majorId: 'KHMT',
    majorName: 'Khoa học máy tính',
    advisorId: 'GV004',
    cohortYear: '2024',
  },
  {
    classId: 'KHDL2411',
    majorId: 'KHDL',
    majorName: 'Khoa học dữ liệu',
    advisorId: 'GV005',
    cohortYear: '2024',
  },
] as const;

/** Mã sinh viên đăng nhập nhanh của 1 lớp. */
export const demoStudentOf = (classId: string) => `${classId}903`;

/** Cố vấn học tập GV001–GV005 (theo thứ tự mã). */
export const DEMO_ADVISOR_IDS = ['GV001', 'GV002', 'GV003', 'GV004', 'GV005'] as const;

/** Họ tên (giả) của Cố vấn học tập. */
export const DEMO_ADVISOR_NAMES: Record<(typeof DEMO_ADVISOR_IDS)[number], string> = {
  GV001: 'Nguyễn Hoàng Anh',
  GV002: 'Trần Thị Mỹ Duyên',
  GV003: 'Lê Quốc Bảo',
  GV004: 'Phạm Ngọc Hân',
  GV005: 'Võ Minh Trí',
};

/** Cố vấn học tập ở trạng thái chờ duyệt, để trình diễn màn hình duyệt tài khoản. */
export const DEMO_PENDING_ADVISOR = { userId: 'GV007', fullName: 'Bùi Anh Khoa' } as const;

/** Sinh viên đăng nhập nhanh không cần Google — chỉ khi đã có hồ sơ (docs/rules/06). */
export const DEMO_STUDENT_ACCOUNTS = [
  'CNTT2411903',
  'KTPM2411903',
  'HTTT2411903',
  'KHMT2411903',
  'KHDL2411903',
] as const;

export const DEMO_ACCOUNTS = ['ADMIN', ...DEMO_ADVISOR_IDS, ...DEMO_STUDENT_ACCOUNTS] as const;
export type DemoAccount = (typeof DEMO_ACCOUNTS)[number];

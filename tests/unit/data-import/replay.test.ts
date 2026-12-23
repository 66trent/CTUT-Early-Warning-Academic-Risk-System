import { describe, expect, it } from 'vitest';
import { isLocalMailCatcher } from '@/lib/mail-safety';
import {
  packReplayBatches,
  parseDatasetCsv,
  readDatasetFolders,
} from '@/modules/data-import/replay/dataset-folder';
import { sliceDataset } from '@/modules/data-import/replay/slice';
import { parseStatusMapOverride, resolveStatusMaps } from '@/modules/data-import/replay/status-map';
import { replayWeek, replayWeekCount, weeksToRun } from '@/modules/data-import/replay/weeks';
import {
  type DatasetRow,
  type DatasetTables,
  emptyTables,
  toCsv,
} from '@/modules/data-import/teacher-files/dataset-files';

/** Phase 16 — lệnh chạy lại theo tuần: phần thuần (docs/rules/09, 12). */
const START = new Date('2027-01-04T00:00:00+07:00'); // thứ Hai
const S = 'TSTLHP01';

describe('Tuần học của học kỳ chạy lại', () => {
  it('tuần k đều đặn từ ngày bắt đầu, asOf = 23:59:59 ngày cuối tuần (giờ VN)', () => {
    expect(replayWeek(START, 1).asOf.toISOString()).toBe('2027-01-10T16:59:59.000Z');
    expect(replayWeek(START, 6).start.toISOString()).toBe('2027-02-07T17:00:00.000Z');
    // Tuần nghỉ Tết vẫn là 1 tuần — không bỏ.
    expect(replayWeek(START, 7).asOf.toISOString()).toBe('2027-02-21T16:59:59.000Z');
  });

  it('số tuần: tuần cuối là tuần chứa ngày kết thúc', () => {
    expect(replayWeekCount(START, new Date('2027-01-10T23:59:59.999+07:00'))).toBe(1);
    expect(replayWeekCount(START, new Date('2027-01-11T23:59:59.999+07:00'))).toBe(2);
    expect(replayWeekCount(START, new Date('2027-04-25T23:59:59.999+07:00'))).toBe(16);
  });

  it('nhảy tuần → chạy bù; cùng tuần → chạy lại; lùi tuần / quá tuần cuối → từ chối', () => {
    expect(weeksToRun(null, 1, 16)).toEqual({ ok: true, weeks: [1] });
    expect(weeksToRun(null, 3, 16)).toEqual({ ok: true, weeks: [1, 2, 3] });
    expect(weeksToRun(4, 6, 16)).toEqual({ ok: true, weeks: [5, 6] });
    expect(weeksToRun(4, 4, 16)).toEqual({ ok: true, weeks: [4] });
    expect(weeksToRun(4, 3, 16)).toMatchObject({ ok: false });
    expect(weeksToRun(4, 17, 16)).toMatchObject({ ok: false });
    expect(weeksToRun(null, 0, 16)).toMatchObject({ ok: false });
  });
});

function tables(partial: Partial<Record<keyof DatasetTables, DatasetRow[]>>): DatasetTables {
  return { ...emptyTables(), ...partial };
}
const row = (r: Record<string, string>): DatasetRow => ({ ma_lop_hoc_phan: S, ...r });

describe('Cắt bộ dữ liệu chuẩn tới hết tuần k (bảng ở docs/rules/12)', () => {
  const asOf = replayWeek(START, 2).asOf; // 17/01/2027 23:59:59
  const full = tables({
    'lop-hoc-phan': [
      row({
        hoc_ky: 'HK2_2026',
        ten_hoc_phan: 'Học phần thử',
        nhat_ky_tu: '2027-01-04T00:00:00+07:00',
        nhat_ky_toi: '2027-04-30T00:00:00+07:00',
        sao_luu_luc: '2027-05-02T08:00:00+07:00',
      }),
    ],
    'ghi-danh': [
      row({ mssv: 'SV1', ghi_danh_luc: '' }),
      row({ mssv: 'SV2', ghi_danh_luc: '2027-01-05T08:00:00+07:00' }),
      row({ mssv: 'SV3', ghi_danh_luc: '2027-02-01T08:00:00+07:00' }),
    ],
    nhom: [
      row({ ma_nhom: 'N1', mssv: 'SV1' }),
      row({ ma_nhom: 'N1', mssv: 'SV3' }),
      row({ ma_nhom: 'N2', mssv: '' }),
    ],
    'buoi-hoc': [
      row({ ma_buoi: 'B1', bat_dau: '2027-01-06T07:00:00+07:00', tao_luc: '' }),
      row({ ma_buoi: 'B2', bat_dau: '2027-01-13T07:00:00+07:00', tao_luc: '' }),
      row({ ma_buoi: 'B3', bat_dau: '2027-01-20T07:00:00+07:00', tao_luc: '' }),
      row({
        ma_buoi: 'BU',
        bat_dau: '2027-01-15T07:00:00+07:00',
        tao_luc: '2027-01-20T09:00:00+07:00',
      }),
    ],
    'diem-danh-buoi': [
      row({ mssv: 'SV1', ma_buoi: 'B1', ky_hieu: 'P', ghi_luc: '' }),
      row({ mssv: 'SV1', ma_buoi: 'B2', ky_hieu: 'A', ghi_luc: '2027-01-18T07:00:00+07:00' }),
      row({ mssv: 'SV1', ma_buoi: 'B3', ky_hieu: 'P', ghi_luc: '' }),
      row({ mssv: 'SV1', ma_buoi: 'BU', ky_hieu: 'P', ghi_luc: '' }),
      row({ mssv: 'SV2', ma_buoi: 'B2', ky_hieu: 'P', ghi_luc: '2027-01-13T07:05:00+07:00' }),
      row({ mssv: 'SV1', ma_buoi: 'KHONG_CO', ky_hieu: 'P', ghi_luc: '' }),
    ],
    bai: [
      row({ ma_bai: 'Q1', loai: 'QUIZ', them_luc: '2027-01-05T00:00:00+07:00' }),
      row({ ma_bai: 'Q2', loai: 'QUIZ', them_luc: '2027-01-25T00:00:00+07:00' }),
      row({ ma_bai: 'A1', loai: 'ASSIGNMENT', them_luc: '' }),
    ],
    'han-rieng': [
      row({ ma_bai: 'A1', mssv: 'SV1', dat_luc: '2027-01-10T00:00:00+07:00' }),
      row({ ma_bai: 'A1', mssv: 'SV2', dat_luc: '2027-01-30T00:00:00+07:00' }),
      row({ ma_bai: 'Q2', mssv: 'SV1', dat_luc: '' }),
    ],
    'luot-trac-nghiem': [
      row({
        mssv: 'SV1',
        ma_bai: 'Q1',
        bat_dau: '2027-01-17T23:50:00+07:00',
        nop_luc: '2027-01-18T00:10:00+07:00',
      }),
      row({ mssv: 'SV2', ma_bai: 'Q1', bat_dau: '2027-01-18T08:00:00+07:00', nop_luc: '' }),
    ],
    'nop-bai': [
      row({
        mssv: 'SV1',
        ma_bai: 'A1',
        nop_lan_dau: '2027-01-12T00:00:00+07:00',
        sua_lan_cuoi: '2027-01-19T00:00:00+07:00',
      }),
      row({
        mssv: 'SV2',
        ma_bai: 'A1',
        nop_lan_dau: '',
        sua_lan_cuoi: '2027-01-16T00:00:00+07:00',
      }),
      row({ mssv: 'SV1', ma_bai: 'A1', nop_lan_dau: '2027-01-20T00:00:00+07:00' }),
    ],
    'diem-bai': [
      row({ mssv: 'SV1', ma_bai: 'A1', diem: '8', cham_luc: '2027-01-15T00:00:00+07:00' }),
      row({ mssv: 'SV2', ma_bai: 'A1', diem: '7', cham_luc: '' }),
      row({ mssv: 'SV1', ma_bai: 'Q1', diem: '9', cham_luc: '2027-01-18T00:10:00+07:00' }),
    ],
    'tai-lieu': [
      row({ ma_tai_lieu: 'T1', dang_luc: '2027-01-04T08:00:00+07:00' }),
      row({ ma_tai_lieu: 'T2', dang_luc: '2027-01-19T08:00:00+07:00' }),
    ],
    'mo-tai-lieu': [
      row({ mssv: 'SV1', ma_tai_lieu: 'T1', mo_lan_dau: '2027-01-05T08:00:00+07:00' }),
      row({ mssv: 'SV1', ma_tai_lieu: 'T1', mo_lan_dau: '2027-01-18T08:00:00+07:00' }),
      row({ mssv: 'SV2', ma_tai_lieu: 'T2', mo_lan_dau: '2027-01-17T08:00:00+07:00' }),
    ],
    'truy-cap-ngay': [
      row({ mssv: 'SV1', ngay: '2027-01-17' }),
      row({ mssv: 'SV1', ngay: '2027-01-18' }),
      row({ mssv: 'SV3', ngay: '2027-01-10' }),
    ],
  });
  const cut = sliceDataset(full, asOf, 'CL2_2026');
  const keys = (rows: DatasetRow[], ...cols: string[]) =>
    rows.map((r) => cols.map((c) => r[c]).join('|'));

  it('lop-hoc-phan: học kỳ chạy lại, mốc nguồn cắt về asOf', () => {
    expect(cut['lop-hoc-phan'][0]).toMatchObject({
      hoc_ky: 'CL2_2026',
      nhat_ky_tu: '2027-01-04T00:00:00+07:00',
      nhat_ky_toi: '2027-01-17T23:59:59+07:00',
      sao_luu_luc: '2027-01-17T23:59:59+07:00',
    });
  });

  it('em ghi danh sau mốc: chưa có dòng nào (kể cả nhóm); nhóm chưa có ai giữ nguyên', () => {
    expect(keys(cut['ghi-danh'], 'mssv')).toEqual(['SV1', 'SV2']);
    expect(keys(cut.nhom, 'ma_nhom', 'mssv')).toEqual(['N1|SV1', 'N2|']);
    expect(keys(cut['truy-cap-ngay'], 'mssv', 'ngay')).toEqual(['SV1|2027-01-17']);
  });

  it('buổi: tạo sau mốc → bỏ (kèm điểm danh); điểm danh của buổi sau mốc / ghi sau mốc → bỏ', () => {
    expect(keys(cut['buoi-hoc'], 'ma_buoi')).toEqual(['B1', 'B2', 'B3']);
    // B3 sau mốc, BU tạo sau mốc, SV1-B2 ghi sau mốc; mã buổi không có trong bộ dữ liệu → GIỮ để báo lỗi.
    expect(keys(cut['diem-danh-buoi'], 'mssv', 'ma_buoi')).toEqual([
      'SV1|B1',
      'SV2|B2',
      'SV1|KHONG_CO',
    ]);
  });

  it('bài + hạn riêng + lượt + nộp + điểm theo đúng cột thời điểm', () => {
    expect(keys(cut.bai, 'ma_bai')).toEqual(['Q1', 'A1']);
    expect(keys(cut['han-rieng'], 'ma_bai', 'mssv')).toEqual(['A1|SV1']);
    // Lượt bắt đầu trước mốc, nộp sau mốc → nạp như đang làm.
    expect(cut['luot-trac-nghiem'].map((r) => [r.mssv, r.nop_luc])).toEqual([['SV1', '']]);
    expect(cut['nop-bai'].map((r) => [r.mssv, r.nop_lan_dau, r.sua_lan_cuoi])).toEqual([
      ['SV1', '2027-01-12T00:00:00+07:00', ''],
      ['SV2', '', '2027-01-16T00:00:00+07:00'],
    ]);
    // Điểm không có lúc chấm → không bao giờ nạp; chấm sau mốc → chưa nạp.
    expect(keys(cut['diem-bai'], 'mssv', 'ma_bai')).toEqual(['SV1|A1']);
  });

  it('tài liệu đăng sau mốc → bỏ cả lượt mở', () => {
    expect(keys(cut['tai-lieu'], 'ma_tai_lieu')).toEqual(['T1']);
    expect(keys(cut['mo-tai-lieu'], 'mssv', 'ma_tai_lieu')).toEqual(['SV1|T1']);
  });

  it('không đổi bảng gốc; mốc sau mọi dữ liệu → giữ toàn bộ dòng', () => {
    expect(full['buoi-hoc']).toHaveLength(4);
    const all = sliceDataset(full, new Date('2027-12-31T00:00:00+07:00'), 'CL2_2026');
    expect(all['diem-danh-buoi']).toHaveLength(full['diem-danh-buoi'].length);
    expect(all['diem-bai']).toHaveLength(2);
    expect(all.nhom).toHaveLength(3);
  });
});

describe('Đọc + chia lô bộ dữ liệu', () => {
  it('thư mục cha chứa nhiều lớp học phần = liệt kê từng thư mục con', async () => {
    const root = 'docs/du-lieu/HK2_2025/bo-du-lieu';
    const all = await readDatasetFolders([root]);
    expect(all.files).toHaveLength(5 * 14);
    expect(new Set(all.tables['lop-hoc-phan'].map((r) => r.ma_lop_hoc_phan)).size).toBe(5);
    const one = await readDatasetFolders([`${root}/010100089102`]);
    expect(one.files).toHaveLength(14);
    await expect(readDatasetFolders(['docs/bao-cao'])).rejects.toThrow('Không thấy file');
  });

  it('CSV có BOM đọc lại được đúng như khi ghi', () => {
    const rows = [row({ mssv: 'SV1', ma_buoi: 'B1', ky_hieu: 'P', ghi_luc: '', tu_bam: '1' })];
    expect(parseDatasetCsv(toCsv('diem-danh-buoi', rows))).toEqual([
      { ma_lop_hoc_phan: S, mssv: 'SV1', ma_buoi: 'B1', ky_hieu: 'P', ghi_luc: '', tu_bam: '1' },
    ]);
  });

  it('1 lô 14 file gộp mọi lớp học phần; quá trần dòng → chia theo lớp, tên file có tiền tố', () => {
    const data = tables({
      'lop-hoc-phan': [
        row({ ten_hoc_phan: 'A' }),
        { ...row({ ten_hoc_phan: 'B' }), ma_lop_hoc_phan: 'TSTLHP02' },
      ],
      'truy-cap-ngay': [
        row({ mssv: 'SV1', ngay: '2027-01-05' }),
        { ...row({ mssv: 'SV2', ngay: '2027-01-05' }), ma_lop_hoc_phan: 'TSTLHP02' },
      ],
    });
    const one = packReplayBatches(data);
    expect(one).toHaveLength(1);
    expect(one[0]?.files.map((f) => f.fileName)).toContain('buoi-hoc.csv');
    expect(one[0]?.files).toHaveLength(14);
    const split = packReplayBatches(data, 2);
    expect(split.map((b) => b.sections)).toEqual([['TSTLHP01'], ['TSTLHP02']]);
    expect(split[1]?.files[0]?.fileName).toBe('TSTLHP02_lop-hoc-phan.csv');
  });
});

describe('Ký hiệu điểm danh tự xác nhận (người dùng chốt 2026-12-20)', () => {
  const pending = (acronym: string, suggested: 'P' | 'L' | 'E' | 'A' | null) => ({
    sectionCode: S,
    acronym,
    description: null,
    suggested,
    confirmedMark: null,
  });

  it('đoán được → tự xác nhận; cờ --ky-hieu thắng gợi ý; không đoán được → còn thiếu', () => {
    const { entries, unresolved } = resolveStatusMaps(
      [
        pending('P', 'P'),
        pending('X', null),
        pending('V', 'A'),
        { ...pending('L', 'L'), confirmedMark: 'L' },
      ],
      [parseStatusMapOverride('V=E')],
    );
    expect(entries).toEqual([
      { sectionCode: S, acronym: 'P', mark: 'P', source: 'guess' },
      { sectionCode: S, acronym: 'V', mark: 'E', source: 'flag' },
    ]);
    expect(unresolved.map((u) => u.acronym)).toEqual(['X']);
  });

  it('cú pháp cờ: "<mã lớp>:<ký hiệu>=<P|L|E|A>" hoặc "<ký hiệu>=<…>"', () => {
    expect(parseStatusMapOverride('tstlhp01:CP=e')).toEqual({
      sectionCode: 'TSTLHP01',
      acronym: 'CP',
      mark: 'E',
    });
    expect(parseStatusMapOverride('KP=A')).toEqual({ sectionCode: null, acronym: 'KP', mark: 'A' });
    expect(() => parseStatusMapOverride('KP=X')).toThrow();
    expect(() => parseStatusMapOverride('KP')).toThrow();
  });
});

describe('Chặn thư học kỳ chạy lại: chỉ MailHog cục bộ (docs/rules/11)', () => {
  it('localhost / 127.0.0.1 / mailhog cổng 1025 → được; máy chủ khác hoặc cổng khác → chặn', () => {
    expect(isLocalMailCatcher('localhost', 1025)).toBe(true);
    expect(isLocalMailCatcher('127.0.0.1', 1025)).toBe(true);
    expect(isLocalMailCatcher('MailHog', 1025)).toBe(true);
    expect(isLocalMailCatcher('mailhog', 587)).toBe(false);
    expect(isLocalMailCatcher('smtp.ctuet.edu.vn', 1025)).toBe(false);
  });
});

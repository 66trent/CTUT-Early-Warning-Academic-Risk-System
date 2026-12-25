import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { getEnv } from '@/lib/env';
import { SnakeNamingStrategy } from './naming-strategy';

import { AdministrativeClass } from './entities/administrative-class.entity';
import { AlertStateHistory } from './entities/alert-state-history.entity';
import { Alert } from './entities/alert.entity';
import { AttendanceStatusMap } from './entities/attendance-status-map.entity';
import { AttendanceSymbol } from './entities/attendance-symbol.entity';
import { ClassSession } from './entities/class-session.entity';
import { ContentAudience } from './entities/content-audience.entity';
import { DailyActivity } from './entities/daily-activity.entity';
import { LearningResource } from './entities/learning-resource.entity';
import { LmsDueOverride } from './entities/lms-due-override.entity';
import { LmsGrade } from './entities/lms-grade.entity';
import { ResourceView } from './entities/resource-view.entity';
import { SectionGroupMember } from './entities/section-group-member.entity';
import { SectionGroup } from './entities/section-group.entity';
import { SectionSourceCoverage } from './entities/section-source-coverage.entity';
import { SessionAttendance } from './entities/session-attendance.entity';
import { AuditLog } from './entities/audit-log.entity';
import { Course } from './entities/course.entity';
import { Department } from './entities/department.entity';
import { Enrollment } from './entities/enrollment.entity';
import { EvaluationRun } from './entities/evaluation-run.entity';
import { ImportBatchFile } from './entities/import-batch-file.entity';
import { ImportBatch } from './entities/import-batch.entity';
import { ImportErrorRow } from './entities/import-error-row.entity';
import { Intervention } from './entities/intervention.entity';
import { LmsActivity } from './entities/lms-activity.entity';
import { LmsAssignmentSubmission } from './entities/lms-assignment-submission.entity';
import { LmsQuizAttempt } from './entities/lms-quiz-attempt.entity';
import { Major } from './entities/major.entity';
import { MoodleConnectionState } from './entities/moodle-connection-state.entity';
import { MoodleCourseLink } from './entities/moodle-course-link.entity';
import { MoodleEventInbox } from './entities/moodle-event-inbox.entity';
import { MoodleSyncRun } from './entities/moodle-sync-run.entity';
import { MoodleTermRule } from './entities/moodle-term-rule.entity';
import { UpdateNotification } from './entities/update-notification.entity';
import { Notification } from './entities/notification.entity';
import { RiskScoreLog } from './entities/risk-score-log.entity';
import { RuleTrigger } from './entities/rule-trigger.entity';
import { RuleVersion } from './entities/rule-version.entity';
import { Rule } from './entities/rule.entity';
import { Student } from './entities/student.entity';
import { Term } from './entities/term.entity';
import { User } from './entities/user.entity';
import { Phase1Identity1791766886196 } from './migrations/1791766886196-Phase1Identity';
import { Phase3aImport1791807992637 } from './migrations/1791807992637-Phase3aImport';
import { Phase3bSourceRecords1791810699905 } from './migrations/1791810699905-Phase3bSourceRecords';
import { Phase4ProcessPublishedAt1791826670549 } from './migrations/1791826670549-Phase4ProcessPublishedAt';
import { Phase4RuleEngine1791825968315 } from './migrations/1791825968315-Phase4RuleEngine';
import { Phase5Alerts1791894767461 } from './migrations/1791894767461-Phase5Alerts';
import { Phase7AlertsSchedule1792054500276 } from './migrations/1792054500276-Phase7AlertsSchedule';
import { Phase7CurrentSignals1792056820711 } from './migrations/1792056820711-Phase7CurrentSignals';
import { Phase8aSourceRecordsV21792338213883 } from './migrations/1792338213883-Phase8aSourceRecordsV2';
import { Phase8fImportFiles1792505510980 } from './migrations/1792505510980-Phase8fImportFiles';
import { Phase9aMajors1792659703130 } from './migrations/1792659703130-Phase9aMajors';
import { Phase10bMoodleSync1794090492630 } from './migrations/1794090492630-Phase10bMoodleSync';
import { Phase10bExtendedDue1794091272457 } from './migrations/1794091272457-Phase10bExtendedDue';
import { Phase10cMoodleAuto1794093584029 } from './migrations/1794093584029-Phase10cMoodleAuto';
import { Phase10cUpdateNotifications1794112792767 } from './migrations/1794112792767-Phase10cUpdateNotifications';
import { Phase12StudentEmail1797353996614 } from './migrations/1797353996614-Phase12StudentEmail';
import { Phase14SessionData1797700470930 } from './migrations/1797700470930-Phase14SessionData';
import { Phase15DropOffCampus1797744583886 } from './migrations/1797744583886-Phase15DropOffCampus';
import { Phase16ReplayTerm1797776483047 } from './migrations/1797776483047-Phase16ReplayTerm';
import { Phase17RuleSetV31797814000000 } from './migrations/1797814000000-Phase17RuleSetV3';
import { Phase18OneRuleSet1797931824678 } from './migrations/1797931824678-Phase18OneRuleSet';
import { Phase18bMoodleFlow1798036536844 } from './migrations/1798036536844-Phase18bMoodleFlow';

// Entity và migration: import trực tiếp từng class — KHÔNG dùng glob (docs/rules/01).
export const ENTITIES = [
  User,
  Department,
  Major,
  AdministrativeClass,
  Student,
  Term,
  AuditLog,
  ImportBatch,
  ImportBatchFile,
  ImportErrorRow,
  Course,
  Enrollment,
  LmsActivity,
  LmsQuizAttempt,
  LmsAssignmentSubmission,
  Rule,
  RuleVersion,
  EvaluationRun,
  RuleTrigger,
  RiskScoreLog,
  Alert,
  AlertStateHistory,
  Intervention,
  Notification,
  MoodleCourseLink,
  MoodleSyncRun,
  MoodleEventInbox,
  MoodleTermRule,
  MoodleConnectionState,
  UpdateNotification,
  // Bản 3 — dữ liệu theo buổi / theo bài / theo ngày (Phase 14, docs/rules/10).
  SectionSourceCoverage,
  SectionGroup,
  SectionGroupMember,
  ClassSession,
  AttendanceStatusMap,
  AttendanceSymbol,
  SessionAttendance,
  LmsDueOverride,
  LmsGrade,
  LearningResource,
  ContentAudience,
  ResourceView,
  DailyActivity,
];
const MIGRATIONS = [
  Phase1Identity1791766886196,
  Phase3aImport1791807992637,
  Phase3bSourceRecords1791810699905,
  Phase4RuleEngine1791825968315,
  Phase4ProcessPublishedAt1791826670549,
  Phase5Alerts1791894767461,
  Phase7AlertsSchedule1792054500276,
  Phase7CurrentSignals1792056820711,
  Phase8aSourceRecordsV21792338213883,
  Phase8fImportFiles1792505510980,
  Phase9aMajors1792659703130,
  Phase10bMoodleSync1794090492630,
  Phase10bExtendedDue1794091272457,
  Phase10cMoodleAuto1794093584029,
  Phase10cUpdateNotifications1794112792767,
  Phase12StudentEmail1797353996614,
  Phase14SessionData1797700470930,
  Phase15DropOffCampus1797744583886,
  Phase16ReplayTerm1797776483047,
  Phase17RuleSetV31797814000000,
  Phase18OneRuleSet1797931824678,
  Phase18bMoodleFlow1798036536844,
];

const POOL_MAX = { web: 20, worker: 10 } as const;

/**
 * Next.js production nhân bản module dùng chung giữa route handler và trang → mỗi bản sao có
 * class entity riêng; TypeORM tra metadata theo đúng đối tượng class, nên 1 DataSource dùng chung
 * sẽ báo EntityMetadataNotFoundError. Vì vậy cache theo class `User` của từng bản sao.
 * Dev (hot-reload): bản sao mới thay bản cũ → hủy DataSource cũ để không rò connection.
 */
declare global {
  var __ewarsDataSources: Map<typeof User, Promise<DataSource>> | undefined;
}

const MODULE_KEY = User;

export function createDataSource(): DataSource {
  const env = getEnv();
  return new DataSource({
    type: 'postgres',
    url: env.DATABASE_URL,
    schema: 'public',
    synchronize: false,
    migrationsRun: false,
    logging: env.NODE_ENV === 'development' ? ['error', 'warn', 'migration'] : ['error'],
    namingStrategy: new SnakeNamingStrategy(),
    entities: ENTITIES,
    migrations: MIGRATIONS,
    migrationsTableName: 'typeorm_migrations',
    extra: {
      max: POOL_MAX[env.PROCESS_ROLE],
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 5_000,
    },
  });
}

/** DataSource của bản sao module này — tự `initialize()` lần đầu, các lời gọi song song dùng chung Promise. */
export function getDataSource(): Promise<DataSource> {
  const cache = (globalThis.__ewarsDataSources ??= new Map<typeof User, Promise<DataSource>>());
  const existing = cache.get(MODULE_KEY);
  if (existing) return existing;

  if (process.env.NODE_ENV === 'development') {
    for (const [key, stale] of cache) {
      cache.delete(key);
      void stale.then((ds) => ds.destroy()).catch(() => undefined);
    }
  }
  const pending = createDataSource()
    .initialize()
    .catch((error: unknown) => {
      cache.delete(MODULE_KEY);
      throw error;
    });
  cache.set(MODULE_KEY, pending);
  return pending;
}

export async function closeDataSource(): Promise<void> {
  const cache = globalThis.__ewarsDataSources;
  const pending = cache?.get(MODULE_KEY);
  cache?.delete(MODULE_KEY);
  if (!pending) return;
  const dataSource = await pending.catch(() => undefined);
  if (dataSource?.isInitialized) await dataSource.destroy();
}

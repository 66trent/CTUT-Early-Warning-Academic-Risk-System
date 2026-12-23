import { In, IsNull, Not } from 'typeorm';
import { getDataSource } from '@/db/data-source';
import { AdministrativeClass } from '@/db/entities/administrative-class.entity';
import { Alert } from '@/db/entities/alert.entity';
import { ClassSession } from '@/db/entities/class-session.entity';
import { Department } from '@/db/entities/department.entity';
import { EvaluationRun } from '@/db/entities/evaluation-run.entity';
import { LmsActivity } from '@/db/entities/lms-activity.entity';
import { Student } from '@/db/entities/student.entity';
import { Term } from '@/db/entities/term.entity';
import { User } from '@/db/entities/user.entity';
import { RuleVersion } from '@/db/entities/rule-version.entity';
import {
  AlertStatus,
  EvaluationRunStatus,
  RuleStatus,
  UserAccountStatus,
  UserRole,
} from '@/db/enums';
import { RISK_SCORE_RULE_CODE } from '@/modules/rule-engine/evaluator/config';
import { buildSetupSteps, type SetupCounts, type SetupStep } from './setup-steps';

async function termCounts(termId: string) {
  const ds = await getDataSource();
  const [attendanceSessions, activities, completedRuns, alerts, waiting] = await Promise.all([
    ds
      .getRepository(ClassSession)
      .createQueryBuilder('s')
      .where('s.termId = :termId', { termId })
      .andWhere('EXISTS (SELECT 1 FROM session_attendances a WHERE a.session_id = s.id)')
      .getCount(),
    ds.getRepository(LmsActivity).countBy({ termId }),
    ds.getRepository(EvaluationRun).countBy({ termId, status: EvaluationRunStatus.COMPLETED }),
    ds.getRepository(Alert).countBy({ termId }),
    ds.getRepository(Alert).countBy({
      termId,
      status: In([AlertStatus.OPEN, AlertStatus.REOPENED]),
    }),
  ]);
  return { attendanceSessions, activities, completedRuns, alerts, waitingAlerts: waiting };
}

export async function getSetupCounts(): Promise<SetupCounts> {
  const ds = await getDataSource();
  const advisors = (status: UserAccountStatus) =>
    ds.getRepository(User).countBy({ role: UserRole.ADVISOR, accountStatus: status });
  const [
    departments,
    activeAdvisors,
    pendingAdvisors,
    classes,
    withoutAdvisor,
    students,
    term,
    activeRules,
  ] = await Promise.all([
    ds.getRepository(Department).count(),
    advisors(UserAccountStatus.ACTIVE),
    advisors(UserAccountStatus.PENDING_APPROVAL),
    ds.getRepository(AdministrativeClass).count(),
    ds.getRepository(AdministrativeClass).countBy({ advisorId: IsNull() }),
    ds.getRepository(Student).count(),
    ds.getRepository(Term).findOneBy({ isCurrent: true }),
    ds.getRepository(RuleVersion).countBy({
      status: RuleStatus.ACTIVE,
      ruleCode: Not(RISK_SCORE_RULE_CODE),
    }),
  ]);
  const perTerm = term
    ? await termCounts(term.termId)
    : {
        attendanceSessions: 0,
        activities: 0,
        completedRuns: 0,
        alerts: 0,
        waitingAlerts: 0,
      };
  return {
    departments,
    activeAdvisors,
    pendingAdvisors,
    classes,
    classesWithoutAdvisor: withoutAdvisor,
    students,
    activeRules,
    currentTerm: term
      ? { termId: term.termId, termName: term.termName, closed: term.closedAt !== null }
      : null,
    ...perTerm,
  };
}

export async function getSetupSteps(): Promise<SetupStep[]> {
  return buildSetupSteps(await getSetupCounts());
}

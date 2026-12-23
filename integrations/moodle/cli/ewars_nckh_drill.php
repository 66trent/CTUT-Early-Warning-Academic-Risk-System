<?php
// CTUT-EWARS — NCKH: thử "dựng lại" 1 lớp học phần từ dữ liệu cuối kỳ (docs/nckh-sv/THU_DUNG_LAI_LOP_HOC_PHAN.md).
//
// Dựng 1 khóa GIỐNG EL TRƯỜNG (theo ảnh 18/12/2026): điểm danh thứ 4 13:20–15:50 sinh viên tự bấm P, mục
// "Nộp bài lý thuyết", "Thực hành nhóm 1/2" (bài theo nhóm, link bài ngoài), 2 bài trắc nghiệm; sinh viên TỰ
// GHI DANH. Mô phỏng cả HK1 2025–2026 (10/09–31/12/2025) bằng ĐÚNG mã của Moodle (sự kiện thật → nhật ký
// thật), rồi lùi thời gian từng thao tác về đúng lúc nó "xảy ra".
//
// Chạy trong container (MSYS_NO_PATHCONV=1 docker compose exec -T moodle php /var/www/html/ewars-cli/…):
//   --seed [--students=60] [--rng=2025]  dựng khóa + mô phỏng → /tmp/nckh-drill/truth.json (dữ liệu gốc)
//   --export=logs|att-full|att-names|att-groups|grades   in 1 file như GIẢNG VIÊN tải (ra stdout)
//   --backups                            sao lưu như GV (không kèm SV) + như quản trị → /tmp/nckh-drill/*.mbz
//   --restore-test                       khôi phục 2 bản sao lưu vào khóa mới, so với khóa gốc → restore.json
// KHÔNG dùng cho Moodle thật. Course ID number "NCKHTHU01" (không 12 chữ số → plugin local_ewars bỏ qua).

define('CLI_SCRIPT', true);

require('/var/www/html/config.php');
require_once($CFG->libdir . '/clilib.php');
require(__DIR__ . '/lib_mo_phong.php');

const DRILL_IDNUMBER = 'NCKHTHU01';
const DRILL_OUT = '/tmp/nckh-drill';

[$options] = cli_get_params(
    ['seed' => false, 'students' => 60, 'rng' => 2025, 'export' => '', 'backups' => false, 'restore-test' => false,
        'help' => false],
    ['h' => 'help']
);
if ($options['help'] || (!$options['seed'] && $options['export'] === '' && !$options['backups'] && !$options['restore-test'])) {
    echo "Dùng: --seed [--students=60] [--rng=2025] | --export=logs|att-full|att-names|att-groups|grades | --backups"
        . " | --restore-test\n";
    exit(0);
}
set_exception_handler(function (Throwable $e): void {
    fwrite(STDERR, 'LỖI: ' . $e->getMessage() . PHP_EOL . $e->getTraceAsString() . PHP_EOL);
    exit(1);
});
@mkdir(DRILL_OUT, 0777, true);

function d_course(): stdClass {
    global $DB;
    return $DB->get_record('course', ['idnumber' => DRILL_IDNUMBER], '*', MUST_EXIST);
}

if ($options['seed']) {
    drill_seed((int) $options['students'], (int) $options['rng']);
} else if ($options['export'] !== '') {
    drill_export($options['export']);
} else if ($options['backups']) {
    drill_backups();
} else if ($options['restore-test']) {
    drill_restore_test();
}
exit(0);

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// 1. DỰNG KHÓA + MÔ PHỎNG HỌC KỲ
// ═════════════════════════════════════════════════════════════════════════════════════════════════

/** Họ tên Việt giả, có 1 cặp TRÙNG họ tên (lớp đông hay gặp) để thử ghép nhật ký theo tên. */
function d_names(int $n): array {
    $ho = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Huỳnh', 'Võ', 'Phan', 'Trương', 'Đặng', 'Bùi', 'Đỗ', 'Ngô', 'Dương', 'Lý'];
    $dem = ['Văn', 'Thị', 'Minh', 'Ngọc', 'Hoàng', 'Thanh', 'Quốc', 'Gia', 'Hữu', 'Thị Kim', 'Bảo', 'Đức'];
    $ten = ['An', 'Bình', 'Châu', 'Duy', 'Giang', 'Hà', 'Hiếu', 'Hùng', 'Khoa', 'Linh', 'Long', 'Mai', 'Nam', 'Ngân',
        'Nhi', 'Phát', 'Phúc', 'Quân', 'Tâm', 'Thảo', 'Thịnh', 'Trâm', 'Trí', 'Tú', 'Vy', 'Yến', 'Khang', 'Lộc'];
    $out = [];
    $seen = [];
    while (count($out) < $n) {
        $last = $ho[d_rint(0, count($ho) - 1)] . ' ' . $dem[d_rint(0, count($dem) - 1)];
        $first = $ten[d_rint(0, count($ten) - 1)];
        if (isset($seen[$last . $first])) {
            continue;
        }
        $seen[$last . $first] = true;
        $out[] = [$last, $first];
    }
    $out[$n - 1] = $out[7]; // Cặp trùng họ tên.
    return $out;
}

function drill_seed(int $nstudents, int $seed): void {
    global $DB, $CFG;
    mt_srand($seed);
    \core\session\manager::set_user(get_admin());
    $generator = new testing_data_generator();
    $scriptstart = time();

    // Ghi nhật ký NGAY từng sự kiện (mặc định gom 50) để lùi thời gian đúng từng thao tác.
    $oldbuffer = get_config('logstore_standard', 'buffersize');
    set_config('buffersize', 1, 'logstore_standard');
    set_config('sendcoursewelcomemessage', 0, 'enrol_self');

    // ── Xóa lần dựng trước ──
    if ($old = $DB->get_record('course', ['idnumber' => DRILL_IDNUMBER])) {
        delete_course($old, false);
        d_log('- xóa khóa thử cũ');
    }
    $categoryid = $DB->get_field('course_categories', 'id', ['idnumber' => 'NCKHTHU']);
    d_delete_restored($categoryid);
    if (!$categoryid) {
        $categoryid = core_course_category::create(['name' => 'NCKH — Thử dựng lại', 'idnumber' => 'NCKHTHU'])->id;
    }
    $last = (int) $DB->get_field_sql('SELECT COALESCE(MAX(id), 0) FROM {logstore_standard_log}');

    // ── Tài khoản ──
    $teacher = $DB->get_record('user', ['username' => 'gvthu']) ?: $generator->create_user([
        'username' => 'gvthu', 'password' => generate_password(20), 'firstname' => 'Giảng viên', 'lastname' => 'Thử',
        'email' => 'gvthu@example.invalid', 'timezone' => DRILL_TZ, 'lang' => 'en',
    ]);
    $names = d_names($nstudents);
    $students = [];
    for ($i = 0; $i < $nstudents; $i++) {
        $mssv = sprintf('NCKH25%03d', $i + 1);
        $u = $DB->get_record('user', ['username' => strtolower($mssv)]);
        if ($u) {
            $DB->update_record('user', (object) ['id' => $u->id, 'lastname' => $names[$i][0], 'firstname' => $names[$i][1]]);
        } else {
            $u = $generator->create_user([
                'username' => strtolower($mssv), 'password' => generate_password(20), 'idnumber' => $mssv,
                'lastname' => $names[$i][0], 'firstname' => $names[$i][1],
                'email' => strtolower($mssv) . '@student.example.invalid', 'timezone' => DRILL_TZ, 'lang' => 'en',
            ]);
        }
        $students[] = $DB->get_record('user', ['id' => $u->id]);
    }

    // ── Khóa học giống EL trường ──
    $course = $generator->create_course([
        'fullname' => 'Hệ thống phân tán (thử dựng lại)', 'shortname' => 'NCKH-THU-HTPT', 'idnumber' => DRILL_IDNUMBER,
        'category' => $categoryid, 'format' => 'topics', 'numsections' => 4,
        'startdate' => d_ts('2025-09-08 00:00'), 'enddate' => d_ts('2025-12-31 23:59'), 'enablecompletion' => 0,
    ]);
    $sectionnames = [1 => 'Bài giảng', 2 => 'Nộp bài lý thuyết', 3 => 'Thực hành nhóm 1', 4 => 'Thực hành nhóm 2'];
    foreach ($sectionnames as $num => $name) {
        $DB->set_field('course_sections', 'name', $name, ['course' => $course->id, 'section' => $num]);
    }
    $generator->enrol_user($teacher->id, $course->id, 'editingteacher');
    $groups = [
        1 => $generator->create_group(['courseid' => $course->id, 'name' => 'Nhóm thực hành 1']),
        2 => $generator->create_group(['courseid' => $course->id, 'name' => 'Nhóm thực hành 2']),
    ];

    // Tự ghi danh: bật, không hạn, không tự hủy khi không hoạt động (quy ước B0).
    $selfplugin = enrol_get_plugin('self');
    $selfinstance = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'self']);
    if (!$selfinstance) {
        $selfplugin->add_instance($course, []);
        $selfinstance = $DB->get_record('enrol', ['courseid' => $course->id, 'enrol' => 'self'], '*', MUST_EXIST);
    }
    $DB->update_record('enrol', (object) [
        'id' => $selfinstance->id, 'status' => ENROL_INSTANCE_ENABLED, 'enrolperiod' => 0, 'customint2' => 0,
        'customint4' => 0, 'customint6' => 1, 'password' => '',
    ]);
    $selfinstance = $DB->get_record('enrol', ['id' => $selfinstance->id]);

    // ── Điểm danh: 17 buổi thứ 4, 13:20–15:50; SV tự bấm; hết buổi chưa bấm → A ──
    $att = $generator->create_module('attendance', [
        'course' => $course->id, 'section' => 0, 'name' => 'Điểm danh', 'grade' => 100,
        'intro' => 'Chọn P - Present để điểm danh trên mỗi buổi học',
    ]);
    $statuses = $DB->get_records_menu('attendance_statuses', ['attendanceid' => $att->id, 'deleted' => 0, 'setnumber' => 0],
        '', 'acronym, id');
    $DB->set_field('attendance_statuses', 'setunmarked', 1, ['id' => $statuses['A']]);
    $sessions = [];
    $first = new DateTimeImmutable('2025-09-10 13:20', new DateTimeZone(DRILL_TZ));
    for ($w = 0; $w < 17; $w++) {
        $start = $first->modify("+{$w} weeks")->getTimestamp();
        $sessions[$w + 1] = (object) ['week' => $w + 1, 'start' => $start, 'end' => $start + 150 * 60,
            'id' => $DB->insert_record('attendance_sessions', (object) [
                'attendanceid' => $att->id, 'groupid' => 0, 'sessdate' => $start, 'duration' => 150 * 60,
                'lasttaken' => null, 'lasttakenby' => 0, 'timemodified' => $start - 7 * DAYSECS,
                'description' => 'Điểm danh từng buổi học', 'descriptionformat' => FORMAT_HTML,
                'studentscanmark' => 1, 'allowupdatestatus' => 0, 'studentsearlyopentime' => 0, 'autoassignstatus' => 0,
                'studentpassword' => '', 'subnet' => '', 'automark' => ATTENDANCE_AUTOMARK_CLOSE, 'automarkcompleted' => 0,
                'statusset' => 0, 'absenteereport' => 1, 'preventsharedip' => 0, 'preventsharediptime' => 0,
                'caleventid' => 0, 'calendarevent' => 0, 'includeqrcode' => 0, 'rotateqrcode' => 0,
                'rotateqrcodesecret' => '', 'automarkcmid' => 0,
            ])];
    }

    // ── Bài giảng (tài liệu) 14 tuần ──
    $resources = [];
    for ($w = 1; $w <= 14; $w++) {
        $r = $generator->create_module('resource', ['course' => $course->id, 'section' => 1, 'name' => "Bài giảng tuần {$w}"]);
        $resources[$w] = $r;
        $DB->set_field('course_modules', 'added', $sessions[$w]->start - 2 * DAYSECS, ['id' => $r->cmid]);
    }

    // ── Bài lý thuyết (nộp ảnh/văn bản, có hạn, không chấm) ──
    $assigngen = $generator->get_plugin_generator('mod_assign');
    $theory = [
        ['Các giao thức', '2025-09-21 00:00', '2025-09-24 23:59'],
        ['HAProxy', '2025-10-01 00:00', '2025-10-01 23:59'],
        ['Redis', '2025-10-01 00:00', '2025-10-08 23:59'],
        ['Docker', '2025-10-15 00:00', '2025-10-22 23:59'],
        ['Kubernetes', '2025-10-29 00:00', '2025-11-05 23:59'],
        ['CI/CD', '2025-11-19 00:00', '2025-11-26 23:59'],
        ['Giám sát hệ thống', '2025-12-03 00:00', '2025-12-10 23:59'],
    ];
    $assigns = [];
    foreach ($theory as [$name, $open, $due]) {
        $assigns[] = d_make_assign($assigngen, $course, 2, $name, d_ts($open), d_ts($due), 0);
    }
    // ── Thực hành theo nhóm: link bài ngoài + bài nộp, hạn khác nhau giữa 2 nhóm ──
    $urls = [];
    foreach ([3 => '2025-10-24', 4 => '2025-10-31', 5 => '2025-11-07', 6 => '2025-11-14'] as $b => $friday) {
        $fri = d_ts("{$friday} 00:00");
        foreach ([1, 2] as $g) {
            $urls[] = (object) ['group' => $g, 'buoi' => $b, 'mod' => $generator->create_module('url', [
                'course' => $course->id, 'section' => 2 + $g, 'name' => "Bài thực hành buổi {$b}",
                'externalurl' => "https://example.com/thuc-hanh/buoi-{$b}",
            ])];
        }
        // Nhóm 1: mở Chủ nhật, hạn Thứ 7 tuần sau. Nhóm 2: mở Thứ 6, hạn Chủ nhật tuần sau; buổi 6 nộp tại lớp.
        $assigns[] = d_make_assign($assigngen, $course, 3, "Buổi {$b} - Nộp bài thực hành", $fri + 2 * DAYSECS,
            $fri + 8 * DAYSECS + 86340, 1);
        if ($b === 6) {
            $assigns[] = d_make_assign($assigngen, $course, 4, 'Buổi 6: Triển khai hệ thống lên hosting',
                $fri + 7 * HOURSECS, $fri + 11 * HOURSECS + 30 * MINSECS, 2);
        } else {
            $assigns[] = d_make_assign($assigngen, $course, 4, "Buổi {$b} - Nộp bài thực hành", $fri,
                $fri + 9 * DAYSECS + 86340, 2);
        }
    }
    // ── Trắc nghiệm giống ảnh: giữa kỳ 15/11 9:20–11:44 (42 phút, mật khẩu), kiểm tra 16/11 14:00–15:00 ──
    $quizzes = [
        d_make_quiz($generator, $course, 'Trắc nghiệm giữa kỳ 15/11', d_ts('2025-11-15 09:20'), d_ts('2025-11-15 11:44'),
            42 * MINSECS, 20),
        d_make_quiz($generator, $course, 'Kiểm tra trắc nghiệm', d_ts('2025-11-16 14:00'), d_ts('2025-11-16 15:00'),
            40 * MINSECS, 10),
    ];
    rebuild_course_cache($course->id, true);
    // Nhật ký lúc giảng viên dựng khóa → trước học kỳ.
    $last = d_backdate_logs($last, d_ts('2025-09-01 08:00'), '10.20.1.1');

    // ── Kịch bản từng sinh viên ──
    $kinds = array_merge(array_fill(0, 30, 'cham'), array_fill(0, 8, 'sasut'), array_fill(0, 5, 'bosom'),
        array_fill(0, 7, 'thatthuong'), array_fill(0, 5, 'nuocrut'), array_fill(0, 5, 'satgio'));
    $kinds = array_slice(array_pad($kinds, $nstudents, 'cham'), 0, $nstudents);
    shuffle($kinds);
    $plan = [];
    foreach ($students as $i => $s) {
        $plan[$s->id] = (object) ['user' => $s, 'kind' => $kinds[$i], 'group' => $i % 2 + 1,
            'stopweek' => d_rint(4, 6), 'lateenrol' => false, 'flags' => []];
    }
    // 3 em đăng ký muộn (giữa buổi 2 và 3), 1 em bị GV hủy ghi danh cuối kỳ (em bỏ sớm).
    $chamids = array_keys(array_filter($plan, fn($p) => $p->kind === 'cham'));
    foreach (array_slice($chamids, 0, 3) as $uid) {
        $plan[$uid]->lateenrol = true;
    }
    $bosomids = array_keys(array_filter($plan, fn($p) => $p->kind === 'bosom'));
    $unenrolid = $bosomids[0] ?? null;

    $actions = [];
    $truthbehaviour = [];
    $add = function (int $t, string $type, array $data, int $prio = 5) use (&$actions): void {
        $actions[] = ['t' => $t, 'prio' => $prio, 'type' => $type] + $data;
    };
    foreach ($plan as $uid => $p) {
        $enrolt = $p->lateenrol ? $sessions[2]->end + d_rint(1, 5) * DAYSECS
            : $sessions[1]->start - d_rint(1, 5) * DAYSECS - d_rint(0, 40000);
        $add($enrolt, 'enrol', ['uid' => $uid, 'group' => $groups[$p->group]->id], 1);
        foreach ($sessions as $w => $sess) {
            $ratt = d_attend_prob($p, $w);
            $weekstart = $sess->start - 2 * DAYSECS - 13 * HOURSECS; // Thứ 2 00:00 (xấp xỉ).
            if ($weekstart + 7 * DAYSECS < $enrolt) {
                continue;
            }
            // Vào khóa học trong tuần.
            $nviews = d_views($p, $w);
            for ($k = 0; $k < $nviews; $k++) {
                $t = max($enrolt + 60, $weekstart + d_rint(0, 6) * DAYSECS + d_rint(7, 23) * HOURSECS + d_rint(0, 3599));
                $add($t, 'viewcourse', ['uid' => $uid]);
                if (isset($resources[$w]) && d_rnd() < 0.6) {
                    $add($t + d_rint(5, 300), 'viewcm', ['uid' => $uid, 'cmid' => $resources[$w]->cmid, 'mod' => 'resource']);
                }
            }
            if ($sess->start < $enrolt) {
                continue;
            }
            // Buổi học.
            $present = d_rnd() < $ratt;
            $what = $present ? 'comat' : 'vang';
            if ($present) {
                if ($p->kind === 'cham' && d_rnd() < 0.03) {
                    $what = 'comat_quenbam'; // Có mặt nhưng quên bấm → tự A → GV sửa P hôm sau.
                    $add($sess->end + 20 * HOURSECS, 'teacherset', ['uid' => $uid, 'sid' => $sess->id, 'acr' => 'P'], 7);
                } else {
                    $add($sess->start + d_rint(0, 40 * 60), 'selfmark', ['uid' => $uid, 'sid' => $sess->id, 'home' => false]);
                }
            } else if ($p->kind === 'thatthuong' && d_rnd() < 0.3) {
                $what = 'vang_obambanP'; // Ở nhà vẫn bấm P (IP ngoài trường).
                $add($sess->start + d_rint(0, 60 * 60), 'selfmark', ['uid' => $uid, 'sid' => $sess->id, 'home' => true]);
            } else if (in_array($p->kind, ['cham', 'sasut'], true) && $w <= 15 && d_rnd() < 0.25) {
                $what = 'vang_coly'; // GV sửa E hôm sau.
                $add($sess->end + 22 * HOURSECS, 'teacherset', ['uid' => $uid, 'sid' => $sess->id, 'acr' => 'E'], 7);
            }
            $truthbehaviour[$uid][$w] = $what;
        }
        // Bài nộp.
        foreach ($assigns as $a) {
            if ($a->group && $a->group !== $p->group) {
                continue;
            }
            $w = d_week_of($sessions, $a->due);
            if ($a->due < $enrolt || d_rnd() >= d_submit_prob($p, $w)) {
                continue;
            }
            $t = d_submit_time($p, $a);
            $add($t - d_rint(60, 3600), 'viewcm', ['uid' => $uid, 'cmid' => $a->cmid, 'mod' => 'assign']);
            $add($t, 'submit', ['uid' => $uid, 'aid' => $a->id, 'cmid' => $a->cmid]);
            if ($a->group) {
                foreach ($urls as $url) {
                    if ($url->group === $p->group && str_contains($a->name, "Buổi {$url->buoi}")) {
                        $add($t - d_rint(3600, 2 * DAYSECS), 'viewcm', ['uid' => $uid, 'cmid' => $url->mod->cmid, 'mod' => 'url']);
                    }
                }
            }
        }
        // Trắc nghiệm.
        foreach ($quizzes as $qi => $q) {
            $w = d_week_of($sessions, $q->timeopen);
            if (d_rnd() >= d_attend_prob($p, $w) + 0.05) {
                continue;
            }
            $start = $q->timeopen + d_rint(0, 20 * 60);
            $fast = $p->kind === 'thatthuong' && d_rnd() < 0.4;
            $dur = $fast ? d_rint(150, 300) : d_rint((int) ($q->timelimit * 0.35), $q->timelimit - 30);
            $correct = d_correct($p, $q->nquestions);
            $add($start - d_rint(30, 300), 'viewcm', ['uid' => $uid, 'cmid' => $q->cmid, 'mod' => 'quiz']);
            $add($start, 'quizstart', ['uid' => $uid, 'qi' => $qi]);
            $add($start + $dur, 'quizfinish', ['uid' => $uid, 'qi' => $qi, 'correct' => $correct], 6);
        }
    }
    // Gia hạn riêng 1 em ở bài "Docker" (GV làm trên Moodle).
    $docker = $assigns[3];
    $extuid = $chamids[5];
    $add($docker->due - DAYSECS, 'extension', ['uid' => $extuid, 'aid' => $docker->id, 'cmid' => $docker->cmid,
        'until' => $docker->due + 3 * DAYSECS], 2);
    // Hết buổi → tự đặt A cho ai chưa điểm danh (đúng mã plugin).
    foreach ($sessions as $sess) {
        $add($sess->end + 60, 'automark', ['sid' => $sess->id], 9);
    }
    usort($actions, fn($a, $b) => [$a['t'], $a['prio']] <=> [$b['t'], $b['prio']]);
    d_log('Mô phỏng ' . count($actions) . ' thao tác…');

    $ctx = (object) ['course' => $course, 'att' => $att, 'statuses' => $statuses, 'selfplugin' => $selfplugin,
        'selfinstance' => $selfinstance, 'teacher' => $teacher, 'quizzes' => $quizzes, 'attempts' => [],
        'scriptstart' => $scriptstart];
    $n = 0;
    foreach ($actions as $a) {
        $ip = d_action_ip($a);
        d_run_action($ctx, $a, $ip);
        $last = d_backdate_logs($last, $a['t'], $ip);
        if (++$n % 1000 === 0) {
            d_log("  {$n}/" . count($actions));
        }
    }
    $DB->set_field('attendance_sessions', 'automarkcompleted', 1, ['attendanceid' => $att->id]);

    // ── Dữ liệu gốc (trước khi GV lỡ hủy ghi danh) ──
    $truth = d_truth($course, $att, $plan, $truthbehaviour, $sessions, $assigns, $quizzes, $resources, $urls);

    // ── GV lỡ hủy ghi danh 1 em bỏ học (để thấy dữ liệu mất ra sao) ──
    if ($unenrolid) {
        \core\session\manager::set_user($teacher);
        $selfplugin->unenrol_user($selfinstance, $unenrolid);
        $last = d_backdate_logs($last, d_ts('2026-01-05 09:00'), '10.20.1.1');
        $truth['bi_huy_ghi_danh'] = $plan[$unenrolid]->user->idnumber;
    }
    \core\session\manager::set_user(get_admin());
    file_put_contents(DRILL_OUT . '/truth.json', json_encode($truth, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    set_config('buffersize', $oldbuffer === false ? 50 : $oldbuffer, 'logstore_standard');
    purge_all_caches();
    d_log('OK: khóa ' . $course->shortname . ' (id ' . $course->id . '), ' . count($students) . ' SV, '
        . count($actions) . ' thao tác → ' . DRILL_OUT . '/truth.json');
}

function d_week_of(array $sessions, int $t): int {
    $w = 1;
    foreach ($sessions as $k => $s) {
        if ($s->start <= $t) {
            $w = $k;
        }
    }
    return $w;
}

function d_attend_prob(stdClass $p, int $w): float {
    return match ($p->kind) {
        'cham' => 0.95,
        'sasut' => $w <= 6 ? 0.9 : max(0.2, 0.9 - 0.1 * ($w - 6)),
        'bosom' => $w < $p->stopweek ? 0.8 : 0.0,
        'thatthuong' => 0.6,
        'nuocrut' => $w <= 8 ? 0.55 : 0.9,
        'satgio' => 0.9,
        default => 0.9,
    };
}

function d_submit_prob(stdClass $p, int $w): float {
    return match ($p->kind) {
        'cham' => 0.95,
        'sasut' => $w <= 6 ? 0.85 : max(0.1, 0.85 - 0.12 * ($w - 6)),
        'bosom' => $w < $p->stopweek ? 0.7 : 0.0,
        'thatthuong' => 0.55,
        'nuocrut' => $w <= 8 ? 0.4 : 0.9,
        'satgio' => 0.9,
        default => 0.9,
    };
}

function d_views(stdClass $p, int $w): int {
    return match ($p->kind) {
        'cham' => d_rint(3, 6),
        'sasut' => max(0, d_rint(2, 5) - intdiv(max(0, $w - 6), 2)),
        'bosom' => $w < $p->stopweek ? d_rint(1, 4) : 0,
        'thatthuong' => d_rint(0, 5),
        'nuocrut' => $w <= 8 ? d_rint(0, 2) : d_rint(3, 7),
        'satgio' => d_rint(2, 4),
        default => 3,
    };
}

function d_submit_time(stdClass $p, stdClass $a): int {
    $window = $a->due - $a->open;
    if ($window < 6 * HOURSECS) {
        return $a->open + d_rint((int) ($window * 0.4), $window - 60); // Nộp tại lớp.
    }
    $late = match ($p->kind) { 'thatthuong' => 0.2, 'satgio' => 0.1, 'sasut' => 0.15, default => 0.03 };
    if (d_rnd() < $late) {
        return $a->due + d_rint(HOURSECS, 3 * DAYSECS);
    }
    if (in_array($p->kind, ['satgio', 'nuocrut'], true) && d_rnd() < 0.85) {
        return $a->due - d_rint(60, 2 * HOURSECS - 60);
    }
    return $a->open + d_rint((int) ($window * 0.1), (int) ($window * 0.9));
}

function d_correct(stdClass $p, int $n): int {
    [$lo, $hi] = match ($p->kind) {
        'cham' => [0.7, 1.0], 'sasut' => [0.35, 0.75], 'thatthuong' => [0.3, 0.8], 'nuocrut' => [0.5, 0.9],
        'satgio' => [0.6, 0.9], default => [0.4, 0.8],
    };
    return (int) round($n * ($lo + ($hi - $lo) * d_rnd()));
}

/** Dữ liệu gốc đọc thẳng từ CSDL Moodle — để so với dữ liệu dựng lại từ file. */
function d_truth(stdClass $course, stdClass $att, array $plan, array $behaviour, array $sessions, array $assigns,
        array $quizzes, array $resources, array $urls): array {
    global $DB;
    $students = [];
    foreach ($plan as $uid => $p) {
        $ue = $DB->get_record_sql('SELECT ue.timestart FROM {user_enrolments} ue JOIN {enrol} e ON e.id = ue.enrolid
                                    WHERE e.courseid = ? AND ue.userid = ?', [$course->id, $uid]);
        $students[] = ['userid' => $uid, 'mssv' => $p->user->idnumber, 'ho' => $p->user->lastname, 'ten' => $p->user->firstname,
            'email' => $p->user->email, 'nhom' => $p->group, 'kieu' => $p->kind, 'dang_ky_muon' => $p->lateenrol,
            'ghi_danh_luc' => $ue ? (int) $ue->timestart : null, 'hanh_vi_buoi' => $behaviour[$uid] ?? []];
    }
    $attendance = $DB->get_records_sql(
        'SELECT l.id, l.studentid, l.sessionid, s.acronym, l.timetaken, l.remarks, l.ipaddress, l.takenby
           FROM {attendance_log} l JOIN {attendance_statuses} s ON s.id = l.statusid
           JOIN {attendance_sessions} ss ON ss.id = l.sessionid WHERE ss.attendanceid = ?', [$att->id]);
    $submissions = $DB->get_records_sql(
        "SELECT s.id, s.userid, s.assignment, s.status, s.timemodified FROM {assign_submission} s
           JOIN {assign} a ON a.id = s.assignment WHERE a.course = ? AND s.latest = 1 AND s.status = 'submitted'",
        [$course->id]);
    $extensions = $DB->get_records_sql(
        'SELECT f.id, f.userid, f.assignment, f.extensionduedate FROM {assign_user_flags} f JOIN {assign} a ON a.id = f.assignment
          WHERE a.course = ? AND f.extensionduedate > 0', [$course->id]);
    $attempts = $DB->get_records_sql(
        'SELECT qa.id, qa.userid, qa.quiz, qa.timestart, qa.timefinish, qa.state, qa.sumgrades, q.sumgrades AS maxsum, q.grade
           FROM {quiz_attempts} qa JOIN {quiz} q ON q.id = qa.quiz WHERE q.course = ? AND qa.preview = 0', [$course->id]);
    $logs = $DB->get_records_sql(
        "SELECT id, userid, eventname, contextinstanceid, timecreated, ip FROM {logstore_standard_log}
          WHERE courseid = ? AND timecreated >= ? ORDER BY id", [$course->id, d_ts('2025-09-02 00:00')]);
    return [
        'khoa' => ['id' => (int) $course->id, 'shortname' => $course->shortname, 'idnumber' => $course->idnumber],
        'buoi' => array_values(array_map(fn($s) => ['id' => (int) $s->id, 'buoi' => $s->week, 'bat_dau' => $s->start,
            'ket_thuc' => $s->end], $sessions)),
        'bai_nop' => array_map(fn($a) => (array) $a, $assigns),
        'trac_nghiem' => array_map(fn($q) => (array) $q, $quizzes),
        'tai_lieu' => array_values(array_map(fn($r) => ['cmid' => (int) $r->cmid, 'ten' => $r->name], $resources)),
        'link_thuc_hanh' => array_map(fn($u) => ['cmid' => (int) $u->mod->cmid, 'nhom' => $u->group, 'buoi' => $u->buoi], $urls),
        'sinh_vien' => $students,
        'diem_danh' => array_values(array_map(fn($r) => ['userid' => (int) $r->studentid, 'sessionid' => (int) $r->sessionid,
            'trang_thai' => $r->acronym, 'luc' => (int) $r->timetaken, 'ghi_chu' => $r->remarks, 'ip' => $r->ipaddress,
            'tu_bam' => (int) $r->takenby === (int) $r->studentid], $attendance)),
        'nop_bai' => array_values(array_map(fn($r) => ['userid' => (int) $r->userid, 'assignid' => (int) $r->assignment,
            'luc' => (int) $r->timemodified], $submissions)),
        'gia_han' => array_values(array_map(fn($r) => ['userid' => (int) $r->userid, 'assignid' => (int) $r->assignment,
            'den' => (int) $r->extensionduedate], $extensions)),
        'luot_lam' => array_values(array_map(fn($r) => ['userid' => (int) $r->userid, 'quizid' => (int) $r->quiz,
            'bat_dau' => (int) $r->timestart, 'nop' => (int) $r->timefinish, 'trang_thai' => $r->state,
            'diem' => $r->maxsum > 0 ? round($r->sumgrades / $r->maxsum * $r->grade, 2) : null], $attempts)),
        'nhat_ky' => array_values(array_map(fn($r) => ['userid' => (int) $r->userid, 'su_kien' => $r->eventname,
            'cmid' => (int) $r->contextinstanceid, 'luc' => (int) $r->timecreated, 'ip' => $r->ip], $logs)),
    ];
}

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// 2. XUẤT FILE NHƯ GIẢNG VIÊN (đi đúng mã các trang tải về của Moodle; in ra stdout)
// ═════════════════════════════════════════════════════════════════════════════════════════════════

function drill_export(string $what): void {
    global $DB;
    d_export(d_course(), $DB->get_record('user', ['username' => 'gvthu'], '*', MUST_EXIST), $what);
}

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// 3. SAO LƯU (như GV / như quản trị) + KHÔI PHỤC THỬ
// ═════════════════════════════════════════════════════════════════════════════════════════════════

function drill_backups(): void {
    global $CFG, $DB;
    require_once($CFG->dirroot . '/backup/util/includes/backup_includes.php');
    $course = d_course();
    $teacher = $DB->get_record('user', ['username' => 'gvthu'], '*', MUST_EXIST);
    $report = [];
    // GV: giữ mặc định (quyền GV không có moodle/backup:userinfo → Moodle tự khóa "kèm người dùng").
    $report['gv'] = d_backup($course, $teacher, [], DRILL_OUT . '/sao-luu-gv.mbz');
    // Quản trị, mặc định của trang (kèm người dùng; nhật ký theo cài đặt backup_general_logs).
    $report['qt_mac_dinh'] = d_backup($course, get_admin(), [], DRILL_OUT . '/sao-luu-qt-mac-dinh.mbz');
    // Quản trị, tick thêm "Bao gồm nhật ký khóa học".
    $report['qt_kem_nhat_ky'] = d_backup($course, get_admin(), ['users' => 1, 'logs' => 1], DRILL_OUT . '/sao-luu-qt.mbz');
    file_put_contents(DRILL_OUT . '/backups.json', json_encode($report, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    echo json_encode($report, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), PHP_EOL;
}

function drill_restore_test(): void {
    global $CFG, $DB;
    require_once($CFG->dirroot . '/backup/util/includes/restore_includes.php');
    \core\session\manager::set_user(get_admin());
    $orig = d_course();
    d_delete_restored($orig->category);
    $result = ['goc' => d_course_summary($orig)];
    foreach (['gv' => 'sao-luu-gv.mbz', 'qt' => 'sao-luu-qt.mbz'] as $key => $file) {
        $tmp = restore_controller::get_tempdir_name($orig->id, get_admin()->id);
        $path = make_backup_temp_directory($tmp);
        get_file_packer('application/vnd.moodle.backup')->extract_to_pathname(DRILL_OUT . '/' . $file, $path);
        $newid = restore_dbops::create_new_course("Khôi phục {$key}", 'NCKH-THU-KP-' . strtoupper($key), $orig->category);
        $rc = new restore_controller($tmp, $newid, backup::INTERACTIVE_NO, backup::MODE_GENERAL, get_admin()->id,
            backup::TARGET_NEW_COURSE);
        $rc->execute_precheck();
        $rc->execute_plan();
        $rc->destroy();
        // Khôi phục ghi đè tên theo bản sao lưu ("… copy 1") → đặt lại tên dễ nhận.
        $label = $key === 'gv' ? 'sao lưu của giảng viên' : 'sao lưu của quản trị';
        $DB->update_record('course', (object) ['id' => $newid, 'idnumber' => '',
            'shortname' => 'NCKH-THU-KP-' . strtoupper($key), 'fullname' => "Khôi phục từ {$label} (thử dựng lại)"]);
        $result[$key] = d_course_summary($DB->get_record('course', ['id' => $newid]));
    }
    file_put_contents(DRILL_OUT . '/restore.json', json_encode($result, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT));
    echo json_encode($result, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), PHP_EOL;
}

/** Xóa các khóa khôi phục thử của lần trước (mọi khóa trong danh mục NCKHTHU trừ khóa gốc). */
function d_delete_restored($categoryid): void {
    global $DB;
    if (!$categoryid) {
        return;
    }
    foreach ($DB->get_records_select('course', 'category = ? AND (idnumber IS NULL OR idnumber <> ?)',
            [$categoryid, DRILL_IDNUMBER]) as $old) {
        delete_course($old, false);
        d_log('- xóa khóa khôi phục cũ ' . $old->shortname);
    }
    fix_course_sortorder();
}

/** Tóm tắt 1 khóa để so khóa gốc với khóa khôi phục: cấu trúc (tên + mốc giờ) và dữ liệu sinh viên. */
function d_course_summary(stdClass $course): array {
    global $DB;
    $cid = $course->id;
    $assigns = $DB->get_records('assign', ['course' => $cid], 'name, duedate', 'id, name, allowsubmissionsfromdate, duedate');
    $quizzes = $DB->get_records('quiz', ['course' => $cid], 'name', 'id, name, timeopen, timeclose, timelimit');
    $att = $DB->get_record('attendance', ['course' => $cid]);
    $sessions = $att ? $DB->get_records('attendance_sessions', ['attendanceid' => $att->id], 'sessdate', 'id, sessdate, duration,
        studentscanmark, automark') : [];
    $sig = fn(array $rows) => md5(json_encode(array_values($rows)));
    $attlog = $att ? $DB->get_records_sql(
        'SELECT l.id, l.studentid, ss.sessdate, s.acronym, l.timetaken, l.remarks FROM {attendance_log} l
           JOIN {attendance_sessions} ss ON ss.id = l.sessionid JOIN {attendance_statuses} s ON s.id = l.statusid
          WHERE ss.attendanceid = ? ORDER BY l.studentid, ss.sessdate', [$att->id]) : [];
    $subs = $DB->get_records_sql(
        "SELECT s.id, s.userid, a.name, a.duedate, s.timemodified FROM {assign_submission} s JOIN {assign} a ON a.id = s.assignment
          WHERE a.course = ? AND s.latest = 1 AND s.status = 'submitted' ORDER BY s.userid, a.name, a.duedate", [$cid]);
    $attempts = $DB->get_records_sql(
        'SELECT qa.id, qa.userid, q.name, qa.timestart, qa.timefinish, qa.sumgrades FROM {quiz_attempts} qa
           JOIN {quiz} q ON q.id = qa.quiz WHERE q.course = ? AND qa.preview = 0 ORDER BY qa.userid, q.name', [$cid]);
    $logs = $DB->get_records_sql(
        'SELECT id, userid, eventname, timecreated FROM {logstore_standard_log} WHERE courseid = ?
            AND timecreated < ? ORDER BY userid, timecreated, eventname, id', [$cid, d_ts('2026-01-01 00:00')]);
    $members = $DB->count_records_sql('SELECT COUNT(1) FROM {groups_members} gm JOIN {groups} g ON g.id = gm.groupid
                                         WHERE g.courseid = ?', [$cid]);
    $strip = fn(array $rows) => array_map(function ($r) {
        $r = (array) $r;
        unset($r['id']);
        return $r;
    }, $rows);
    return [
        'khoa_id' => (int) $cid,
        'so_bai_nop' => count($assigns), 'cau_truc_bai_nop' => $sig($strip($assigns)),
        'so_trac_nghiem' => count($quizzes), 'cau_truc_trac_nghiem' => $sig($strip($quizzes)),
        'so_buoi' => count($sessions), 'cau_truc_buoi' => $sig($strip($sessions)),
        'so_nhom' => $DB->count_records('groups', ['courseid' => $cid]), 'so_thanh_vien_nhom' => $members,
        'so_ghi_danh_sv' => count(get_enrolled_users(context_course::instance($cid), 'mod/assign:submit')),
        'so_dong_diem_danh' => count($attlog), 'dau_van_tay_diem_danh' => $sig($strip($attlog)),
        'so_bai_da_nop' => count($subs), 'dau_van_tay_nop_bai' => $sig($strip($subs)),
        'so_luot_lam' => count($attempts), 'dau_van_tay_luot_lam' => $sig($strip($attempts)),
        'so_dong_nhat_ky' => count($logs), 'dau_van_tay_nhat_ky' => $sig($strip($logs)),
    ];
}

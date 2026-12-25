<?php
// CTUT-EWARS — dựng 5 lớp học phần của 1 học kỳ trên Moodle và mô phỏng thao tác của sinh viên + giảng viên
// (docs/rules/12, docs/du-lieu/HK2_2025/README.md). Cấu trúc đọc từ <mã học kỳ>/khoa-hoc.json, danh sách sinh viên
// từ <mã học kỳ>/sinh-vien.csv. Mọi thao tác đi qua API của Moodle rồi lùi thời gian → nhật ký, sổ điểm, điểm danh
// có đúng dạng như khóa thật; dữ liệu là MÔ PHỎNG (họ tên, hành vi đều sinh ra, lặp lại được theo hạt giống).
//
// Chạy trong container (npm run moodle:hoc-ky lo việc này):
//   --chuan-bi                 xóa khóa của lần dựng trước, tạo danh mục + tài khoản
//   --khoa=<mã lớp học phần>   dựng 1 khóa + mô phỏng (các khóa chạy song song được)
//   --mat-khau                 chỉ đặt lại mật khẩu mọi tài khoản mô phỏng = MOODLE_DEMO_PASSWORD (không đụng khóa)
//   --ket-thuc                 bật lại cron + ghi nhật ký theo gói sau khi dựng xong mọi khóa
//   --khoa=<mã> --xuat=logs|att-full|grades [--ngon-ngu=en]   in 1 file như giảng viên tải (stdout), mặc định giao
//                              diện tiếng Việt như Moodle của trường
//   --khoa=<mã> --xuat=backup                 sao lưu như giảng viên (không kèm sinh viên) → stdout
// KHÔNG dùng cho Moodle thật.

define('CLI_SCRIPT', true);

require('/var/www/html/config.php');
require_once($CFG->libdir . '/clilib.php');
require(__DIR__ . '/lib_mo_phong.php');

/** Tiền tố Course ID number khi đang dựng → plugin local_ewars chưa gửi hàng chục nghìn sự kiện sang EWARS. */
const H_TAM = 'TAM-';

[$options] = cli_get_params(['hoc-ky' => 'HK2_2025', 'chuan-bi' => false, 'mat-khau' => false, 'ket-thuc' => false, 'khoa' => '', 'xuat' => '', 'ngon-ngu' => 'vi', 'hat-giong' => 2026], []);
set_exception_handler(function (Throwable $e): void {
    fwrite(STDERR, 'LỖI: ' . $e->getMessage() . PHP_EOL . $e->getTraceAsString() . PHP_EOL);
    exit(1);
});
if (!preg_match('/^[A-Z0-9_]+$/', $options['hoc-ky'])) {
    throw new coding_exception('Mã học kỳ không hợp lệ');
}
$dir = __DIR__ . '/' . $options['hoc-ky'];
$spec = json_decode(file_get_contents("{$dir}/khoa-hoc.json"), false, 32, JSON_THROW_ON_ERROR);
$roster = h_roster("{$dir}/sinh-vien.csv");

if ($options['chuan-bi']) {
    h_prepare($spec, $roster);
    exit(0);
}
if ($options['mat-khau']) {
    h_passwords($spec, $roster);
    exit(0);
}
if ($options['ket-thuc']) {
    set_config('buffersize', 50, 'logstore_standard');
    set_config('cron_enabled', 1);
    purge_all_caches();
    exit(0);
}
$cfg = current(array_filter($spec->khoa, fn($k) => $k->ma === (string) $options['khoa']));
if (!$cfg) {
    throw new coding_exception('Không có khóa ' . $options['khoa'] . ' trong khoa-hoc.json');
}
if ($options['xuat'] !== '') {
    h_export($cfg, $options['xuat'], $options['ngon-ngu']);
} else {
    h_seed($spec, $cfg, $roster, (int) $options['hat-giong']);
}
exit(0);

/** mssv => [ho_dem, ten, email, lop]. */
function h_roster(string $path): array {
    $rows = array_map(fn($l) => str_getcsv($l, ',', '"', ''), file($path, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES));
    array_shift($rows);
    $out = [];
    foreach ($rows as [$mssv, $name, $email, $class]) {
        $parts = explode(' ', $name);
        $first = array_pop($parts);
        $out[$mssv] = (object) ['mssv' => $mssv, 'ho' => implode(' ', $parts), 'ten' => $first, 'email' => $email, 'lop' => $class];
    }
    return $out;
}

/** Xóa khóa của lần dựng trước (CHỈ khóa có Course ID number nằm trong khoa-hoc.json). */
function h_delete(string $code): void {
    global $DB;
    foreach ([$code, H_TAM . $code] as $idnumber) {
        if ($old = $DB->get_record('course', ['idnumber' => $idnumber])) {
            // Đổi mã trước khi xóa → plugin local_ewars không gửi hàng trăm sự kiện "rời khóa" sang EWARS.
            $DB->set_field('course', 'idnumber', H_TAM . 'XOA-' . $old->id, ['id' => $old->id]);
            delete_course($old->id, false);
            d_log("- xóa khóa cũ {$idnumber}");
        }
    }
}

function h_prepare(stdClass $spec, array $roster): void {
    global $DB;
    \core\session\manager::set_user(get_admin());
    foreach ($spec->khoa as $k) {
        h_delete($k->ma);
    }
    // Cron của Moodle không được chen vào (nó tự điểm danh A mọi buổi đã qua khi khóa đang dựng dở).
    set_config('cron_enabled', 0);
    // Ghi nhật ký NGAY từng sự kiện (mặc định gom 50) để lùi thời gian đúng từng thao tác.
    set_config('buffersize', 1, 'logstore_standard');
    set_config('sendcoursewelcomemessage', 0, 'enrol_self');
    if (!$DB->record_exists('course_categories', ['idnumber' => $spec->danh_muc->ma])) {
        core_course_category::create(['name' => $spec->danh_muc->ten, 'idnumber' => $spec->danh_muc->ma]);
    }
    $generator = new testing_data_generator();
    $password = h_demo_password();
    $upsert = function (string $username, array $fields) use ($DB, $generator, $password): void {
        $fields += ['timezone' => DRILL_TZ, 'lang' => 'vi'];
        if ($id = $DB->get_field('user', 'id', ['username' => $username])) {
            $DB->update_record('user', (object) (['id' => $id] + $fields));
        } else {
            $generator->create_user(['username' => $username, 'password' => $password] + $fields);
        }
    };
    foreach ($spec->khoa as $k) {
        $upsert($k->gv->ten_dang_nhap, ['lastname' => $k->gv->ho_dem, 'firstname' => $k->gv->ten,
            'email' => $k->gv->ten_dang_nhap . '@ctuet.edu.vn']);
    }
    foreach ($roster as $s) {
        $upsert(strtolower($s->mssv), ['idnumber' => $s->mssv, 'lastname' => $s->ho, 'firstname' => $s->ten, 'email' => $s->email]);
    }
    h_passwords($spec, $roster);
    d_log('OK: ' . count($roster) . ' sinh viên, ' . count($spec->khoa) . ' giảng viên');
}

/** Mật khẩu chung của giảng viên + sinh viên mô phỏng (docs/huong-dan-moodle.md mục 3), đọc từ .env qua container. */
function h_demo_password(): string {
    $password = (string) getenv('MOODLE_DEMO_PASSWORD');
    if ($password === '') {
        throw new coding_exception('Thiếu MOODLE_DEMO_PASSWORD trong .env (điền xong chạy lại npm run moodle:up)');
    }
    return $password;
}

/** Đặt mật khẩu chung cho mọi tài khoản mô phỏng ĐANG CÓ; không đụng admin, tài khoản dịch vụ, khóa học. */
function h_passwords(stdClass $spec, array $roster): void {
    global $DB;
    $usernames = array_merge(array_map(fn($k) => $k->gv->ten_dang_nhap, $spec->khoa),
        array_map(fn($s) => strtolower($s->mssv), array_values($roster)));
    [$in, $params] = $DB->get_in_or_equal(array_unique($usernames), SQL_PARAMS_NAMED);
    $where = "username {$in} AND auth = :auth AND deleted = 0";
    $params['auth'] = 'manual';
    // Cùng 1 mật khẩu nên băm 1 lần (băm riêng 331 lần mất hơn 20 giây).
    $DB->set_field_select('user', 'password', hash_internal_user_password(h_demo_password()), $where, $params);
    d_log('OK: đặt mật khẩu MOODLE_DEMO_PASSWORD cho ' . $DB->count_records_select('user', $where, $params) . ' tài khoản');
}

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// LỊCH
// ═════════════════════════════════════════════════════════════════════════════════════════════════

/** Thứ (2–7) của tuần HỌC thứ $w (bỏ tuần nghỉ) → Unix timestamp. */
function h_at(stdClass $spec, int $w, int $thu, string $gio): int {
    $day = new DateTimeImmutable($spec->hoc_ky->bat_dau, new DateTimeZone(DRILL_TZ));
    $n = 1;
    while (true) {
        $iso = $day->format('Y-m-d');
        $off = $iso >= $spec->hoc_ky->nghi[0] && $iso <= $spec->hoc_ky->nghi[1];
        if (!$off && $n++ === $w) {
            break;
        }
        $day = $day->modify('+7 days');
    }
    return d_ts($day->modify('+' . ($thu - 2) . ' days')->format('Y-m-d') . ' ' . $gio);
}

/** Tuần học (1–15) chứa thời điểm $t — tuần nghỉ tính vào tuần học liền trước. */
function h_week(array $weekstarts, int $t): int {
    $w = 1;
    foreach ($weekstarts as $k => $start) {
        if ($start <= $t) {
            $w = $k;
        }
    }
    return $w;
}

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// HÀNH VI — đặc điểm riêng từng sinh viên (liên tục, có nhiễu) + 6 kiểu diễn biến
// ═════════════════════════════════════════════════════════════════════════════════════════════════

/** Phân phối chuẩn, chặn 2 đầu. */
function h_normal(float $mean, float $sd, float $lo, float $hi): float {
    $z = sqrt(-2 * log(1 - d_rnd())) * cos(2 * M_PI * d_rnd());
    return max($lo, min($hi, $mean + $sd * $z));
}

function h_pick(array $weights): string {
    $r = d_rnd() * array_sum($weights);
    foreach ($weights as $k => $w) {
        if (($r -= $w) < 0) {
            return $k;
        }
    }
    return array_key_last($weights);
}

/** Đặc điểm theo hạt giống của RIÊNG sinh viên → em học 2 khóa có hành vi tương tự nhau ở cả 2. */
function h_traits(string $mssv, int $seed): stdClass {
    mt_srand(crc32("{$seed}|{$mssv}"));
    $kind = h_pick(['deu' => 63, 'satgio' => 12, 'nuocrut' => 7, 'thatthuong' => 8, 'sasut' => 7, 'bosom' => 3]);
    [$att, $sub, $view, $late] = match ($kind) {
        'deu' => [0.94, 0.94, 4.2, 0.04], 'satgio' => [0.91, 0.90, 3.0, 0.12], 'nuocrut' => [0.86, 0.84, 1.8, 0.12],
        'thatthuong' => [0.77, 0.74, 2.4, 0.20], 'sasut' => [0.91, 0.88, 3.6, 0.12], 'bosom' => [0.80, 0.70, 2.4, 0.12],
    };
    $diligence = h_normal(0, 1, -2.2, 2.2);
    // Năng lực tương quan VỪA PHẢI với chăm chỉ: có em đi học đều mà điểm thấp, có em hay vắng mà điểm khá.
    $ability = h_normal(0.76 + 0.05 * $diligence, 0.12, 0.25, 0.98);
    return (object) [
        'kind' => $kind,
        'att' => max(0.2, min(0.995, $att + 0.035 * $diligence)),
        'sub' => max(0.15, min(0.99, $sub + 0.05 * $diligence)),
        'view' => max(0.4, $view * (1 + 0.22 * $diligence)),
        'late' => max(0.0, $late - 0.02 * $diligence),
        'ability' => $ability,
        'turn' => d_rint(5, 10),
        'slope' => 0.05 + 0.10 * d_rnd(),
        'evening' => d_rnd() < 0.6,
        'excuse' => 0.1 + 0.3 * d_rnd(),
    ];
}

/** Hệ số tham gia ở tuần học $w theo kiểu diễn biến. */
function h_level(stdClass $p, int $w): float {
    return match ($p->kind) {
        'sasut' => $w < $p->turn ? 1.0 : max(0.15, 1 - $p->slope * ($w - $p->turn + 1)),
        'bosom' => $w < $p->turn ? 1.0 : ($w === $p->turn ? 0.4 : 0.0),
        'nuocrut' => $w <= 8 ? 0.85 : 1.3,
        default => 1.0,
    };
}

/** Xác suất tham gia tuần $w: nền × diễn biến × tuần xấu ngẫu nhiên. */
function h_prob(stdClass $p, string $what, int $w): float {
    return min(0.99, $p->$what * h_level($p, $w) * ($p->badweeks[$w] ?? 1.0));
}

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// DỰNG KHÓA
// ═════════════════════════════════════════════════════════════════════════════════════════════════

/** Tạo hoạt động rồi lùi giờ thêm + nhật ký "đã tạo" về đúng lúc giảng viên thêm vào khóa. */
function h_added(stdClass $ctx, int $cmid, int $t): void {
    global $DB;
    $DB->set_field('course_modules', 'added', $t, ['id' => $cmid]);
    $ctx->last = d_backdate_logs($ctx->last, $t, '10.20.1.1', (int) $ctx->course->id);
}

function h_group_only(int $groupid): string {
    return json_encode(['op' => '&', 'c' => [['type' => 'group', 'id' => $groupid]], 'showc' => [false]]);
}

function h_seed(stdClass $spec, stdClass $k, array $roster, int $seed): void {
    global $DB;
    $scriptstart = time();
    \core\session\manager::set_user(get_admin());
    h_delete($k->ma);
    $generator = new testing_data_generator();
    $teacher = $DB->get_record('user', ['username' => $k->gv->ten_dang_nhap], '*', MUST_EXIST);
    $termstart = d_ts($spec->hoc_ky->bat_dau . ' 00:00');
    mt_srand(crc32("{$seed}|{$k->ma}"));

    $course = $generator->create_course([
        'fullname' => $k->ten, 'shortname' => $k->ten_ngan, 'idnumber' => H_TAM . $k->ma,
        'category' => $DB->get_field('course_categories', 'id', ['idnumber' => $spec->danh_muc->ma], MUST_EXIST),
        'format' => 'topics', 'numsections' => 5, 'startdate' => $termstart,
        'enddate' => d_ts($spec->hoc_ky->ket_thuc . ' 23:59'), 'enablecompletion' => 0, 'summary' => '',
    ]);
    $ctx = (object) ['course' => $course, 'teacher' => $teacher, 'attempts' => [], 'scriptstart' => $scriptstart, 'last' => 0];
    $setup = $termstart - 10 * DAYSECS + 9 * HOURSECS;
    $names = [1 => 'Bài giảng', 2 => 'Bài tập', 3 => 'Thực hành nhóm 1', 4 => 'Thực hành nhóm 2', 5 => 'Trắc nghiệm'];
    $grouped = isset($k->nhom);
    foreach ($names as $num => $name) {
        $DB->set_field('course_sections', 'name', $name, ['course' => $course->id, 'section' => $num]);
        if (!($k->bai_nhom ?? []) && in_array($num, [3, 4], true)) {
            $DB->set_field('course_sections', 'visible', 0, ['course' => $course->id, 'section' => $num]);
            $DB->set_field('course_sections', 'name', 'Thực hành', ['course' => $course->id, 'section' => $num]);
        }
    }
    $generator->enrol_user($teacher->id, $course->id, 'editingteacher');
    $groups = [];
    if ($grouped) {
        foreach ([1, 2] as $g) {
            $groups[$g] = $generator->create_group(['courseid' => $course->id, 'name' => "Nhóm thực hành {$g}"]);
            if ($k->nhom->gioi_han) {
                $DB->set_field('course_sections', 'availability', h_group_only((int) $groups[$g]->id),
                    ['course' => $course->id, 'section' => 2 + $g]);
            }
        }
    }
    [$ctx->selfplugin, $ctx->selfinstance] = h_self_enrol($course);
    $ctx->att = $generator->create_module('attendance', ['course' => $course->id, 'section' => 0, 'name' => 'Điểm danh',
        'grade' => 100, 'intro' => 'Điểm danh từng buổi học']);
    $ctx->statuses = $DB->get_records_menu('attendance_statuses', ['attendanceid' => $ctx->att->id, 'deleted' => 0, 'setnumber' => 0],
        '', 'acronym, id');
    $DB->set_field('attendance_statuses', 'setunmarked', 1, ['id' => $ctx->statuses['A']]);
    h_added($ctx, (int) $ctx->att->cmid, $setup);

    $weekstarts = [];
    for ($w = 1; $w <= $k->so_buoi; $w++) {
        $weekstarts[$w] = h_at($spec, $w, 2, '00:00');
    }
    $sessions = h_sessions($ctx, $spec, $k, $groups, $setup);
    $resources = [];
    foreach ($k->tai_lieu as $i => $name) {
        $w = $i + 1;
        $r = $generator->create_module('resource', ['course' => $course->id, 'section' => 1, 'name' => "Tuần {$w}: {$name}", 'intro' => $name]);
        // Giờ đăng ghi sẵn trong khoa-hoc.json, không bốc ngẫu nhiên: Moodle cũng dùng mt_rand() khi tạo hoạt động, nên
        // bốc ở đây thì mỗi phiên bản Moodle ra một bộ dữ liệu khác.
        $added = d_ts($k->tai_lieu_dang[$i]);
        $resources[$w] = (object) ['cmid' => (int) $r->cmid, 'added' => $added];
        h_added($ctx, $resources[$w]->cmid, $added);
    }
    [$assigns, $ctx->quizzes] = h_activities($ctx, $generator, $spec, $k, $groups);
    rebuild_course_cache($course->id, true);

    // ── Người học ──
    $members = array_filter($roster, fn($s) => $s->lop === $k->lop);
    foreach ($k->hoc_lai ?? [] as $mssv) {
        $members[$mssv] = $roster[$mssv];
    }
    $plan = [];
    $i = 0;
    foreach ($members as $mssv => $s) {
        $p = h_traits($mssv, $seed);
        $p->user = $DB->get_record('user', ['idnumber' => $mssv], '*', MUST_EXIST);
        $p->mssv = $mssv;
        $p->group = $grouped ? $i % 2 + 1 : 0;
        $p->enrolt = $termstart - d_rint(0, 6) * DAYSECS + d_rint(8, 22) * HOURSECS + d_rint(0, 3599);
        $p->badweeks = [];
        $plan[(int) $p->user->id] = $p;
        $i++;
    }
    mt_srand(crc32("{$seed}|{$k->ma}|hanh-vi"));
    foreach ($plan as $p) {
        for ($w = 1; $w <= $k->so_buoi; $w++) {
            if (d_rnd() < 0.05) {
                $p->badweeks[$w] = 0.35; // Ốm, việc riêng…
            }
        }
        // Tuần đầu sau Tết nhiều em lên trễ.
        $p->badweeks[6] = min($p->badweeks[6] ?? 1.0, d_rnd() < 0.15 ? 0.4 : 1.0);
    }
    $steady = array_keys(array_filter($plan, fn($p) => in_array($p->kind, ['deu', 'satgio'], true)));
    foreach (array_slice($steady, 0, $k->dang_ky_muon ?? 0) as $j => $uid) {
        $plan[$uid]->enrolt = $weekstarts[2 + $j % 2] + d_rint(3, 6) * DAYSECS + d_rint(8, 20) * HOURSECS;
    }
    $quit = array_slice(array_keys(array_filter($plan, fn($p) => in_array($p->kind, ['bosom', 'sasut'], true))), 0, $k->rut_giua_ky ?? 0);

    $actions = h_student_actions($k, $plan, $sessions, $weekstarts, $resources, $assigns, $ctx->quizzes, $groups);
    foreach (array_slice($steady, 10, $k->gia_han ?? 0) as $j => $uid) {
        $a = $assigns[1 + $j % (count($assigns) - 1)];
        $actions[] = ['t' => $a->due - DAYSECS, 'prio' => 2, 'type' => 'extension', 'uid' => $uid, 'aid' => $a->id,
            'cmid' => $a->cmid, 'until' => $a->due + 3 * DAYSECS];
    }
    foreach ($quit as $j => $uid) {
        $actions[] = ['t' => $weekstarts[9 + $j] + 34 * HOURSECS, 'prio' => 9, 'type' => 'unenrol', 'uid' => $uid];
        $actions = array_values(array_filter($actions, fn($a) => ($a['uid'] ?? 0) !== $uid || $a['t'] <= $weekstarts[9 + $j] + 34 * HOURSECS));
    }
    usort($actions, fn($a, $b) => [$a['t'], $a['prio']] <=> [$b['t'], $b['prio']]);
    d_log("{$k->ma} {$k->ten}: " . count($plan) . ' sinh viên, ' . count($actions) . ' thao tác');

    foreach ($actions as $n => $a) {
        $ip = d_action_ip($a);
        h_run($ctx, $a, $ip);
        $ctx->last = d_backdate_logs($ctx->last, $a['t'], $ip, (int) $course->id);
        if (($n + 1) % 2000 === 0) {
            d_log("  {$k->ma} " . ($n + 1) . '/' . count($actions));
        }
    }
    $DB->set_field('course', 'idnumber', $k->ma, ['id' => $course->id]);
    $DB->set_field('attendance_sessions', 'automarkcompleted', 2, ['attendanceid' => $ctx->att->id]);
    \core\session\manager::set_user(get_admin());
    rebuild_course_cache($course->id, true);
    @mkdir('/tmp/hoc-ky', 0777, true);
    file_put_contents("/tmp/hoc-ky/{$k->ma}.json", json_encode(array_values(array_map(fn($p) => ['mssv' => $p->mssv, 'kieu' => $p->kind,
        'tuan_doi' => $p->turn, 'nang_luc' => round($p->ability, 3), 'di_hoc' => round($p->att, 3)], $plan)), JSON_UNESCAPED_UNICODE));
    d_log("OK {$k->ma} (id {$course->id}) " . (time() - $scriptstart) . 's');
}

/** Tự ghi danh: bật, không hạn, không tự hủy khi không hoạt động. */
function h_self_enrol(stdClass $course): array {
    global $DB;
    $plugin = enrol_get_plugin('self');
    if (!$DB->record_exists('enrol', ['courseid' => $course->id, 'enrol' => 'self'])) {
        $plugin->add_instance($course, []);
    }
    $id = $DB->get_field('enrol', 'id', ['courseid' => $course->id, 'enrol' => 'self'], MUST_EXIST);
    $DB->update_record('enrol', (object) ['id' => $id, 'status' => ENROL_INSTANCE_ENABLED, 'enrolperiod' => 0, 'customint2' => 0,
        'customint4' => 0, 'customint6' => 1, 'password' => '']);
    return [$plugin, $DB->get_record('enrol', ['id' => $id])];
}

/** Buổi lý thuyết cả lớp + buổi thực hành theo nhóm. */
function h_sessions(stdClass $ctx, stdClass $spec, stdClass $k, array $groups, int $setup): array {
    global $DB;
    $self = $k->diem_danh === 'tu_bam';
    $add = function (int $w, int $start, int $minutes, int $g) use ($ctx, $DB, $setup, $self, $groups): stdClass {
        $id = $DB->insert_record('attendance_sessions', (object) [
            'attendanceid' => $ctx->att->id, 'groupid' => $g ? $groups[$g]->id : 0, 'sessdate' => $start, 'duration' => $minutes * 60,
            'lasttaken' => null, 'lasttakenby' => 0, 'timemodified' => $setup, 'description' => $g ? 'Buổi thực hành' : 'Buổi lý thuyết',
            'descriptionformat' => FORMAT_HTML, 'studentscanmark' => $self ? 1 : 0, 'allowupdatestatus' => 0,
            'studentsearlyopentime' => 0, 'autoassignstatus' => 0, 'studentpassword' => '', 'subnet' => '',
            'automark' => $self ? ATTENDANCE_AUTOMARK_CLOSE : ATTENDANCE_AUTOMARK_DISABLED, 'automarkcompleted' => 0,
            'statusset' => 0, 'absenteereport' => 1, 'preventsharedip' => 0, 'preventsharediptime' => 0, 'caleventid' => 0,
            'calendarevent' => 0, 'includeqrcode' => 0, 'rotateqrcode' => 0, 'rotateqrcodesecret' => '', 'automarkcmid' => 0,
        ]);
        return (object) ['id' => $id, 'week' => $w, 'start' => $start, 'end' => $start + $minutes * 60, 'group' => $g];
    };
    $out = [];
    for ($w = 1; $w <= $k->so_buoi; $w++) {
        $out[] = $add($w, h_at($spec, $w, $k->thu, $k->gio), $k->phut, 0);
        if (isset($k->nhom->gio) && $w >= $k->nhom->tu_tuan && $w <= $k->nhom->den_tuan) {
            foreach ([1, 2] as $g) {
                $out[] = $add($w, h_at($spec, $w, $k->nhom->thu, $k->nhom->gio[$g - 1]), $k->nhom->phut, $g);
            }
        }
    }
    return $out;
}

function h_activities(stdClass $ctx, testing_data_generator $generator, stdClass $spec, stdClass $k, array $groups): array {
    global $DB;
    $gen = $generator->get_plugin_generator('mod_assign');
    $assigns = [];
    $make = function (stdClass $b, int $section, int $g) use ($ctx, $gen, $spec, $k, $DB): stdClass {
        // Mở sau buổi học của tuần; hạn 23:59 sau `han` ngày (0 = giảng viên quên đặt hạn).
        $open = h_at($spec, $b->tuan, $g ? $k->nhom->thu : $k->thu, $g ? $k->nhom->gio[$g - 1] : $k->gio) + 3 * HOURSECS;
        $due = $b->han ? d_ts(date('Y-m-d', $open + $b->han * DAYSECS + 7 * HOURSECS) . ' 23:59') : 0;
        $a = d_make_assign($gen, $ctx->course, $section, $b->ten, $open, $due, $g);
        $a->week = $b->tuan;
        $a->broken = $b->khong_ai_nop ?? false;
        $a->effective = $due ?: $open + 12 * DAYSECS;
        h_added($ctx, $a->cmid, $open - 2 * HOURSECS);
        return $a;
    };
    foreach ($k->bai_nop as $b) {
        $a = $make($b, 2, 0);
        if (isset($b->nhom2_them)) {
            $a->groupdue = $a->due + $b->nhom2_them * DAYSECS;
            $DB->insert_record('assign_overrides', (object) ['assignid' => $a->id, 'groupid' => $groups[2]->id, 'userid' => null,
                'sortorder' => 1, 'allowsubmissionsfromdate' => null, 'duedate' => $a->groupdue, 'cutoffdate' => null]);
        }
        $assigns[] = $a;
    }
    foreach ($k->bai_nhom ?? [] as $b) {
        foreach ([1, 2] as $g) {
            $assigns[] = $make($b, 2 + $g, $g);
        }
    }
    $quizzes = [];
    foreach ($k->trac_nghiem as $b) {
        $open = h_at($spec, $b->tuan, $k->thu, $k->gio) + ($k->phut - $b->phut - 15) * 60;
        $close = $b->mo_ngay ? d_ts(date('Y-m-d', $open + $b->mo_ngay * DAYSECS + 7 * HOURSECS) . ' 23:59') : $open + ($b->phut + 15) * 60;
        $q = d_make_quiz($generator, $ctx->course, $b->ten, $open, $close, $b->phut * 60, $b->cau, 5);
        $q->week = $b->tuan;
        h_added($ctx, $q->cmid, $open - 2 * DAYSECS);
        $quizzes[] = $q;
    }
    return [$assigns, $quizzes];
}

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// THAO TÁC
// ═════════════════════════════════════════════════════════════════════════════════════════════════

function h_poisson(float $mean): int {
    $l = exp(-$mean);
    $n = 0;
    for ($p = d_rnd(); $p > $l; $p *= d_rnd()) {
        $n++;
    }
    return $n;
}

/** Giờ trong ngày sinh viên hay vào khóa. */
function h_clock(stdClass $p): int {
    $hour = $p->evening && d_rnd() < 0.75 ? d_rint(18, 23) : d_rint(7, 22);
    return $hour * HOURSECS + d_rint(0, 3599);
}

function h_student_actions(stdClass $k, array $plan, array $sessions, array $weekstarts, array $resources, array $assigns,
        array $quizzes, array $groups): array {
    $out = [];
    $add = function (int $t, string $type, array $data, int $prio = 5) use (&$out): void {
        $out[] = ['t' => $t, 'prio' => $prio, 'type' => $type] + $data;
    };
    $taken = []; // sid => uid => ký hiệu (giảng viên điểm danh).
    $forgot = [];
    foreach ($sessions as $s) {
        $forgot[$s->id] = !$s->group && in_array($s->week, $k->quen_mo_diem_danh ?? [], true) ? 'A'
            : (!$s->group && in_array($s->week, $k->quen_diem_danh ?? [], true) ? '-' : '');
    }
    foreach ($plan as $uid => $p) {
        $add($p->enrolt, 'enrol', ['uid' => $uid, 'group' => $p->group ? $groups[$p->group]->id : 0], 1);
        h_browse($add, $p, $uid, $weekstarts, $resources);
        foreach ($sessions as $s) {
            if ($s->start < $p->enrolt || ($s->group && $s->group !== $p->group) || $forgot[$s->id] !== '') {
                continue;
            }
            $present = d_rnd() < h_prob($p, 'att', $s->week);
            $late = $present && d_rnd() < $p->late;
            $excused = !$present && h_level($p, $s->week) > 0.3 && d_rnd() < $p->excuse;
            if ($k->diem_danh === 'gv') {
                $taken[$s->id][$uid] = $present ? ($late ? 'L' : 'P') : ($excused ? 'E' : 'A');
            } else if ($present) {
                if (d_rnd() < 0.015) { // Có mặt nhưng quên bấm → giảng viên sửa hôm sau.
                    $add($s->end + 20 * HOURSECS, 'teacherset', ['uid' => $uid, 'sid' => $s->id, 'acr' => 'P'], 10);
                } else {
                    $add($s->start + ($late ? d_rint(16, 50) : d_rint(0, 14)) * 60 + d_rint(0, 59), 'selfmark',
                        ['uid' => $uid, 'sid' => $s->id, 'acr' => $late ? 'L' : 'P', 'home' => false]);
                }
            } else if ($excused) {
                $add($s->end + 22 * HOURSECS, 'teacherset', ['uid' => $uid, 'sid' => $s->id, 'acr' => 'E'], 10);
            } else if ($p->kind === 'thatthuong' && d_rnd() < 0.12) { // Ở nhà vẫn bấm có mặt.
                $add($s->start + d_rint(60, 3600), 'selfmark', ['uid' => $uid, 'sid' => $s->id, 'acr' => 'P', 'home' => true]);
            }
        }
        h_submissions($add, $p, $uid, $assigns);
        h_quizzes($add, $p, $uid, $quizzes);
    }
    foreach ($sessions as $s) {
        if ($k->diem_danh === 'gv') {
            $add($s->start + 20 * 60, 'teachertake', ['sid' => $s->id, 'marks' => $taken[$s->id] ?? []], 8);
        } else if ($forgot[$s->id] !== '-') {
            $add($s->end + 60, 'automark', ['sid' => $s->id], 9);
        }
    }
    // Giảng viên chấm bài 2–6 ngày sau hạn, chấm 1 lượt cả lớp; bài nộp trễ hơn nữa chấm riêng 2 ngày sau khi nộp.
    foreach ($assigns as $a) {
        $evening = fn(int $t, int $days): int => d_ts(userdate($t + $days * DAYSECS, '%Y-%m-%d', DRILL_TZ) . ' 19:00');
        $gradeat = $evening($a->effective, d_rint(2, 6));
        foreach ($out as $o) {
            if ($o['type'] === 'submit' && $o['aid'] === $a->id) {
                $add(max($gradeat, $evening($o['t'], 2)) + d_rint(0, 3 * HOURSECS), 'grade',
                    ['uid' => $o['uid'], 'aid' => $a->id, 'cmid' => $a->cmid, 'score' => $o['score']], 7);
            }
        }
    }
    return $out;
}

/** Vào khóa học, mở bài giảng của tuần (hoặc xem lại bài cũ). Tuần nghỉ Tết hầu như không vào. */
function h_browse(callable $add, stdClass $p, int $uid, array $weekstarts, array $resources): void {
    foreach ($weekstarts as $w => $start) {
        $mean = $p->view * h_level($p, $w) * ($p->badweeks[$w] ?? 1.0);
        for ($i = h_poisson($mean); $i > 0; $i--) {
            $t = $start + d_rint(0, 6) * DAYSECS + h_clock($p);
            if ($t < $p->enrolt + 60) {
                continue;
            }
            $add($t, 'viewcourse', ['uid' => $uid]);
            if (d_rnd() < 0.62) {
                $which = $resources[d_rnd() < 0.75 ? $w : d_rint(1, $w)];
                $which = $which->added < $t || $w === 1 ? $which : $resources[$w - 1]; // Bài tuần này chưa đăng → xem bài trước.
                if ($which->added < $t) {
                    $add($t + d_rint(10, 400), 'viewcm', ['uid' => $uid, 'cmid' => $which->cmid, 'mod' => 'resource']);
                }
            }
        }
    }
    if (d_rnd() < 0.2 && h_level($p, 5) > 0.5) {
        $add($weekstarts[5] + d_rint(8, 19) * DAYSECS + h_clock($p), 'viewcourse', ['uid' => $uid]);
    }
}

function h_submissions(callable $add, stdClass $p, int $uid, array $assigns): void {
    foreach ($assigns as $a) {
        if ($a->broken || ($a->group && $a->group !== $p->group) || $a->effective < $p->enrolt
            || d_rnd() >= h_prob($p, 'sub', $a->week + 1 <= 15 ? $a->week + 1 : 15)) {
            continue;
        }
        $due = $p->group === 2 && isset($a->groupdue) ? $a->groupdue : $a->effective;
        $from = max($a->open, $p->enrolt + HOURSECS);
        $late = $a->due && d_rnd() < $p->late;
        if ($late) {
            $t = $due + d_rint(HOURSECS, 60 * HOURSECS);
        } else if ($due - $from < 3 * HOURSECS) {
            $t = $from + d_rint(60, max(120, $due - $from - 60));
        } else if (in_array($p->kind, ['satgio', 'nuocrut'], true) && d_rnd() < 0.75) {
            $t = $due - d_rint(120, 2 * HOURSECS);
        } else {
            $t = $from + (int) (($due - $from) * (0.1 + 0.88 * d_rnd()));
        }
        $score = 10 * h_normal($p->ability * (0.6 + 0.4 * min(1, h_level($p, $a->week))), 0.11, 0.05, 1.0) - ($late ? 1 : 0);
        $add($t - d_rint(120, 5400), 'viewcm', ['uid' => $uid, 'cmid' => $a->cmid, 'mod' => 'assign']);
        $add($t, 'submit', ['uid' => $uid, 'aid' => $a->id, 'cmid' => $a->cmid, 'score' => max(0.5, round($score * 4) / 4)]);
    }
}

function h_quizzes(callable $add, stdClass $p, int $uid, array $quizzes): void {
    foreach ($quizzes as $qi => $q) {
        $prob = min(0.98, h_prob($p, 'sub', $q->week) + 0.03);
        if ($q->timeclose < $p->enrolt || d_rnd() >= $prob) {
            continue;
        }
        $room = max(1, $q->timeclose - $q->timelimit - $q->timeopen);
        $start = $q->timeopen + ($room < DAYSECS || d_rnd() < 0.5 ? d_rint(0, min($room, 900)) : d_rint(0, $room));
        $start = max($start, $p->enrolt + 600);
        $dur = $p->kind === 'thatthuong' && d_rnd() < 0.3 ? d_rint(90, 240)
            : d_rint((int) ($q->timelimit * 0.35), $q->timelimit - 30);
        $rate = h_normal($p->ability * (0.65 + 0.35 * min(1, h_level($p, $q->week))), 0.12, 0.05, 1.0);
        $add($start - d_rint(20, 240), 'viewcm', ['uid' => $uid, 'cmid' => $q->cmid, 'mod' => 'quiz']);
        $add($start, 'quizstart', ['uid' => $uid, 'qi' => $qi]);
        $add($start + $dur, 'quizfinish', ['uid' => $uid, 'qi' => $qi, 'correct' => (int) round($rate * $q->nquestions)], 6);
    }
}

/** Thao tác riêng của kịch bản học kỳ; còn lại dùng chung thư viện. */
function h_run(stdClass $ctx, array $a, string $ip): void {
    global $DB;
    $t = $a['t'];
    switch ($a['type']) {
        case 'teachertake':
            \core\session\manager::set_user($ctx->teacher);
            $form = [];
            foreach ($a['marks'] as $uid => $acr) {
                $form["user{$uid}"] = $ctx->statuses[$acr];
                $form["remarks{$uid}"] = '';
            }
            if ($form) {
                d_att_structure($ctx, $a['sid'])->take_from_form_data((object) $form);
                $DB->set_field('attendance_log', 'timetaken', $t, ['sessionid' => $a['sid']]);
                $DB->set_field('attendance_sessions', 'lasttaken', $t, ['id' => $a['sid']]);
            }
            break;
        case 'grade':
            \core\session\manager::set_user($ctx->teacher);
            $cm = get_coursemodule_from_id('assign', $a['cmid'], 0, false, MUST_EXIST);
            $assign = new assign(context_module::instance($cm->id), $cm, $ctx->course);
            $grade = $assign->get_user_grade($a['uid'], true);
            $grade->grade = $a['score'];
            $grade->grader = $ctx->teacher->id;
            $assign->update_grade($grade);
            $DB->execute('UPDATE {assign_grades} SET timecreated = ?, timemodified = ? WHERE assignment = ? AND userid = ?',
                [$t, $t, $a['aid'], $a['uid']]);
            break;
        case 'unenrol':
            \core\session\manager::set_user($ctx->teacher);
            $ctx->selfplugin->unenrol_user($ctx->selfinstance, $a['uid']);
            break;
        default:
            d_run_action($ctx, $a, $ip);
    }
}

// ═════════════════════════════════════════════════════════════════════════════════════════════════
// XUẤT 4 FILE NHƯ GIẢNG VIÊN
// ═════════════════════════════════════════════════════════════════════════════════════════════════

function h_export(stdClass $k, string $what, string $lang): void {
    global $DB, $CFG;
    $course = $DB->get_record('course', ['idnumber' => $k->ma], '*', MUST_EXIST);
    $teacher = $DB->get_record('user', ['username' => $k->gv->ten_dang_nhap], '*', MUST_EXIST);
    if ($what === 'backup') {
        require_once($CFG->dirroot . '/backup/util/includes/backup_includes.php');
        $path = make_request_directory() . '/sao-luu.mbz';
        d_backup($course, $teacher, [], $path);
        readfile($path);
        return;
    }
    force_current_language($lang);
    d_export($course, $teacher, $what);
}

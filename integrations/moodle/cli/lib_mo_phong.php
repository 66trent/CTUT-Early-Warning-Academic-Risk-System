<?php
// CTUT-EWARS — hàm dùng chung để dựng khóa học, mô phỏng thao tác và xuất file như giảng viên bằng ĐÚNG mã của
// Moodle (sự kiện thật → nhật ký thật), rồi lùi thời gian từng thao tác. Dùng bởi ewars_nckh_drill.php và
// ewars_hoc_ky.php. KHÔNG dùng cho Moodle thật.

defined('MOODLE_INTERNAL') || die();

require_once($CFG->libdir . '/testing/generator/lib.php');
require_once($CFG->libdir . '/gradelib.php');
require_once($CFG->dirroot . '/course/lib.php');
require_once($CFG->dirroot . '/group/lib.php');
require_once($CFG->dirroot . '/mod/quiz/locallib.php');
require_once($CFG->dirroot . '/mod/assign/locallib.php');
require_once($CFG->dirroot . '/mod/url/lib.php');
require_once($CFG->dirroot . '/mod/resource/lib.php');
require_once($CFG->dirroot . '/mod/attendance/lib.php');
require_once($CFG->dirroot . '/mod/attendance/locallib.php');
require_once($CFG->dirroot . '/mod/attendance/classes/structure.php');
require_once($CFG->dirroot . '/mod/attendance/renderhelpers.php');
// Nạp ở phạm vi toàn cục: các file này dùng $CFG không khai báo global (nạp trong hàm sẽ hỏng đường dẫn).
require_once($CFG->dirroot . '/grade/export/lib.php');
require_once($CFG->dirroot . '/grade/export/xls/grade_export_xls.php');

const DRILL_TZ = 'Asia/Ho_Chi_Minh';

/** "2025-09-10 13:20" giờ Việt Nam → Unix timestamp. */
function d_ts(string $local): int {
    return (new DateTimeImmutable($local, new DateTimeZone(DRILL_TZ)))->getTimestamp();
}

/** Số ngẫu nhiên [0,1) theo hạt giống (mt_srand) — lặp lại được. */
function d_rnd(): float {
    return mt_rand() / (mt_getrandmax() + 1);
}

function d_rint(int $a, int $b): int {
    return mt_rand($a, $b);
}

function d_log(string $msg): void {
    fwrite(STDERR, $msg . PHP_EOL);
}

/**
 * Lùi thời gian mọi dòng nhật ký ghi sau mốc $last về $t (và IP giả). Trả mốc mới. Có $courseid → chỉ đụng nhật ký
 * của khóa đó (nhiều khóa dựng song song).
 */
function d_backdate_logs(int $last, int $t, string $ip, int $courseid = 0): int {
    global $DB;
    if ($courseid) {
        $max = (int) $DB->get_field_sql('SELECT COALESCE(MAX(id), 0) FROM {logstore_standard_log} WHERE id > ? AND courseid = ?',
            [$last, $courseid]);
        if ($max) {
            $DB->execute('UPDATE {logstore_standard_log} SET timecreated = ?, ip = ? WHERE id > ? AND id <= ? AND courseid = ?',
                [$t, $ip, $last, $max, $courseid]);
        }
        return max($last, $max);
    }
    $DB->execute('UPDATE {logstore_standard_log} SET timecreated = ?, ip = ? WHERE id > ?', [$t, $ip, $last]);
    return (int) $DB->get_field_sql('SELECT COALESCE(MAX(id), 0) FROM {logstore_standard_log}');
}

function d_campus_ip(): string {
    return '10.20.' . d_rint(1, 30) . '.' . d_rint(2, 250);
}

function d_home_ip(): string {
    return '113.161.' . d_rint(1, 250) . '.' . d_rint(2, 250);
}

function d_make_assign($assigngen, stdClass $course, int $section, string $name, int $open, int $due, int $group): stdClass {
    global $DB;
    $inst = $assigngen->create_instance([
        'course' => $course->id, 'section' => $section, 'name' => $name, 'intro' => '', 'allowsubmissionsfromdate' => $open,
        'duedate' => $due, 'cutoffdate' => 0, 'gradingduedate' => 0, 'grade' => 10, 'submissiondrafts' => 0,
        'assignsubmission_onlinetext_enabled' => 1, 'assignsubmission_file_enabled' => 0, 'sendnotifications' => 0,
        'sendstudentnotifications' => 0,
    ]);
    $DB->set_field('course_modules', 'added', $open - DAYSECS, ['id' => $inst->cmid]);
    return (object) ['id' => (int) $inst->id, 'cmid' => (int) $inst->cmid, 'name' => $name, 'open' => $open, 'due' => $due,
        'group' => $group];
}

function d_make_quiz(testing_data_generator $generator, stdClass $course, string $name, int $open, int $close, int $limit,
        int $nq, int $section = 1): stdClass {
    $quizgen = $generator->get_plugin_generator('mod_quiz');
    $qgen = $generator->get_plugin_generator('core_question');
    $quiz = $quizgen->create_instance([
        'course' => $course->id, 'section' => $section, 'name' => $name, 'intro' => '', 'timeopen' => $open, 'timeclose' => $close,
        'timelimit' => $limit, 'quizpassword' => 'ctut', 'grade' => 10, 'sumgrades' => $nq, 'attempts' => 1,
        'grademethod' => QUIZ_GRADEHIGHEST, 'preferredbehaviour' => 'deferredfeedback',
    ]);
    $cat = $qgen->create_question_category(['contextid' => context_module::instance($quiz->cmid)->id]);
    for ($i = 1; $i <= $nq; $i++) {
        quiz_add_quiz_question(d_truefalse($cat, "{$name} — câu {$i}")->id, $quiz, 1);
    }
    return (object) ['id' => (int) $quiz->id, 'cmid' => (int) $quiz->cmid, 'name' => $name, 'timeopen' => $open,
        'timeclose' => $close, 'timelimit' => $limit, 'nquestions' => $nq];
}

/** 1 câu Đúng/Sai qua API lưu câu hỏi (như ewars_seed_demo.php). */
function d_truefalse(stdClass $category, string $name): stdClass {
    global $USER;
    $html = fn(string $text) => ['text' => $text, 'format' => FORMAT_HTML];
    $question = (object) ['qtype' => 'truefalse', 'category' => $category->id, 'createdby' => $USER->id, 'idnumber' => null,
        'status' => \core_question\local\bank\question_version_status::QUESTION_STATUS_READY];
    $form = (object) ['category' => $category->id . ',' . $category->contextid, 'name' => $name,
        'questiontext' => $html("{$name}: phát biểu này đúng."), 'generalfeedback' => $html(''), 'defaultmark' => 1,
        'penalty' => 1, 'correctanswer' => '1', 'feedbacktrue' => $html(''), 'feedbackfalse' => $html(''),
        'showstandardinstruction' => 0, 'status' => \core_question\local\bank\question_version_status::QUESTION_STATUS_READY];
    return question_bank::get_qtype('truefalse')->save_question($question, $form);
}

function d_action_ip(array $a): string {
    if (in_array($a['type'], ['automark', 'teacherset', 'extension', 'teachertake', 'grade', 'unenrol'], true)) {
        return '10.20.1.1';
    }
    if ($a['type'] === 'selfmark') {
        return $a['home'] ? d_home_ip() : d_campus_ip();
    }
    if (in_array($a['type'], ['quizstart', 'quizfinish'], true)) {
        return d_campus_ip();
    }
    return d_rnd() < 0.7 ? d_home_ip() : d_campus_ip();
}

/** Chạy 1 thao tác bằng ĐÚNG API của Moodle, rồi lùi thời gian các bảng nghiệp vụ liên quan về $a['t']. */
function d_run_action(stdClass $ctx, array $a, string $ip): void {
    global $DB;
    $t = $a['t'];
    $course = $ctx->course;
    $user = isset($a['uid']) ? $DB->get_record('user', ['id' => $a['uid']]) : null;
    switch ($a['type']) {
        case 'enrol':
            \core\session\manager::set_user($user);
            $ctx->selfplugin->enrol_self($ctx->selfinstance, null);
            if ($a['group']) {
                groups_add_member($a['group'], $user->id);
                $DB->set_field('groups_members', 'timeadded', $t, ['groupid' => $a['group'], 'userid' => $user->id]);
            }
            $DB->execute('UPDATE {user_enrolments} SET timestart = ?, timecreated = ?, timemodified = ?
                           WHERE enrolid = ? AND userid = ?', [$t, $t, $t, $ctx->selfinstance->id, $user->id]);
            break;
        case 'viewcourse':
            \core\session\manager::set_user($user);
            course_view(context_course::instance($course->id));
            break;
        case 'viewcm':
            \core\session\manager::set_user($user);
            d_view_cm($course, $a['cmid'], $a['mod']);
            break;
        case 'selfmark':
            \core\session\manager::set_user($user);
            $structure = d_att_structure($ctx, $a['sid']);
            $structure->take_from_student((object) ['status' => $ctx->statuses[$a['acr'] ?? 'P'], 'sessid' => $a['sid']]);
            $DB->execute('UPDATE {attendance_log} SET timetaken = ?, ipaddress = ? WHERE sessionid = ? AND studentid = ?',
                [$t, $ip, $a['sid'], $user->id]);
            $DB->set_field('attendance_sessions', 'lasttaken', $t, ['id' => $a['sid']]);
            break;
        case 'automark':
            \core\session\manager::set_user(get_admin());
            $sess = $DB->get_record('attendance_sessions', ['id' => $a['sid']]);
            $cm = get_coursemodule_from_instance('attendance', $ctx->att->id, $course->id);
            \mod_attendance\local\automark::session($sess, $course, $cm, $DB->get_record('attendance', ['id' => $ctx->att->id]));
            $DB->execute('UPDATE {attendance_log} SET timetaken = ? WHERE sessionid = ? AND timetaken >= ?',
                [$t, $a['sid'], $ctx->scriptstart]);
            break;
        case 'teacherset':
            \core\session\manager::set_user($ctx->teacher);
            $structure = d_att_structure($ctx, $a['sid']);
            $structure->take_from_form_data((object) [
                'user' . $user->id => $ctx->statuses[$a['acr']], 'remarks' . $user->id => 'GV sửa',
            ]);
            $DB->execute('UPDATE {attendance_log} SET timetaken = ? WHERE sessionid = ? AND studentid = ?',
                [$t, $a['sid'], $user->id]);
            $DB->set_field('attendance_sessions', 'lasttaken', $t, ['id' => $a['sid']]);
            break;
        case 'submit':
            \core\session\manager::set_user($user);
            $cm = get_coursemodule_from_id('assign', $a['cmid'], 0, false, MUST_EXIST);
            $assign = new assign(context_module::instance($cm->id), $cm, $course);
            $notices = [];
            $assign->save_submission((object) ['onlinetext_editor' => ['text' => 'Ảnh chụp bài làm', 'format' => FORMAT_HTML,
                'itemid' => file_get_unused_draft_itemid()]], $notices);
            if ($notices) {
                throw new moodle_exception('Nộp bài lỗi: ' . implode('; ', $notices));
            }
            $DB->execute('UPDATE {assign_submission} SET timecreated = ?, timemodified = ?, timestarted = ?
                           WHERE assignment = ? AND userid = ? AND latest = 1', [$t, $t, $t, $a['aid'], $user->id]);
            break;
        case 'extension':
            \core\session\manager::set_user($ctx->teacher);
            $cm = get_coursemodule_from_id('assign', $a['cmid'], 0, false, MUST_EXIST);
            $assign = new assign(context_module::instance($cm->id), $cm, $course);
            $assign->save_user_extension($user->id, $a['until']);
            break;
        case 'quizstart':
            \core\session\manager::set_user($user);
            $q = $ctx->quizzes[$a['qi']];
            $attempt = quiz_prepare_and_start_new_attempt(quiz::create($q->id, $user->id), 1, null,
                false, [], [], $user->id);
            $ctx->attempts[$user->id . '-' . $a['qi']] = (int) $attempt->id;
            $DB->update_record('quiz_attempts', (object) ['id' => $attempt->id, 'timestart' => $t, 'timemodified' => $t]);
            break;
        case 'quizfinish':
            \core\session\manager::set_user($user);
            $attemptid = $ctx->attempts[$user->id . '-' . $a['qi']];
            d_submit_attempt($attemptid, $a['correct'], $t);
            $DB->update_record('quiz_attempts', (object) ['id' => $attemptid, 'timefinish' => $t, 'timemodified' => $t]);
            break;
        default:
            throw new coding_exception('Thao tác lạ: ' . $a['type']);
    }
}

function d_att_structure(stdClass $ctx, int $sessionid): mod_attendance_structure {
    global $DB;
    $cm = get_coursemodule_from_instance('attendance', $ctx->att->id, $ctx->course->id, false, MUST_EXIST);
    $pageparams = new mod_attendance_take_page_params();
    $pageparams->sessionid = $sessionid;
    $pageparams->grouptype = 0;
    return new mod_attendance_structure($DB->get_record('attendance', ['id' => $ctx->att->id]), $cm, $ctx->course,
        context_module::instance($cm->id), $pageparams);
}

function d_view_cm(stdClass $course, int $cmid, string $mod): void {
    global $DB;
    $cm = get_coursemodule_from_id($mod, $cmid, 0, false, MUST_EXIST);
    $context = context_module::instance($cm->id);
    $instance = $DB->get_record($mod, ['id' => $cm->instance], '*', MUST_EXIST);
    if ($mod === 'resource') {
        resource_view($instance, $course, $cm, $context);
    } else if ($mod === 'url') {
        url_view($instance, $course, $cm, $context);
    } else {
        $class = "\\mod_{$mod}\\event\\course_module_viewed";
        $event = $class::create(['objectid' => $instance->id, 'context' => $context]);
        $event->add_record_snapshot($mod, $instance);
        $event->trigger();
    }
}

/** Trả lời đúng $correct câu đầu rồi nộp + chấm (như ewars_seed_demo.php). */
function d_submit_attempt(int $attemptid, int $correct, int $finish): void {
    $attemptobj = quiz_attempt::create($attemptid);
    $postdata = [];
    foreach ($attemptobj->get_slots() as $slot) {
        $qa = $attemptobj->get_question_attempt($slot);
        $postdata[$qa->get_control_field_name('sequencecheck')] = (string) $qa->get_sequence_check_count();
        $postdata[$qa->get_flag_field_name()] = '0';
        $summary = get_string($slot <= $correct ? 'true' : 'false', 'qtype_truefalse');
        foreach ($qa->get_question()->un_summarise_response($summary) as $name => $value) {
            $postdata[$qa->get_qt_field_name($name)] = (string) $value;
        }
    }
    $attemptobj->process_submitted_actions($finish, false, $postdata);
    $attemptobj->process_finish($finish, false);
}

/**
 * Điểm danh → Xuất (Excel), tất cả buổi kể cả chưa điểm danh, kèm ghi chú + mô tả. Chép đúng phần xử lý sau
 * khi bấm OK của mod/attendance/export.php (trang đó là script, không gọi lại được).
 *   att-full   = tick mọi ô mã định danh (Student ID nội bộ + các trường định danh của trang)
 *   att-names  = không tick ô nào (chỉ họ tên)
 *   att-groups = như att-full, hoạt động Điểm danh đặt "Nhóm thấy nhau" → thêm cột Nhóm
 */
function d_export_attendance(stdClass $course, string $variant): void {
    global $DB, $CFG;
    $attrec = $DB->get_record('attendance', ['course' => $course->id], '*', MUST_EXIST);
    $cm = get_coursemodule_from_instance('attendance', $attrec->id, $course->id, false, MUST_EXIST);
    if ($variant === 'att-groups') {
        $DB->set_field('course_modules', 'groupmode', VISIBLEGROUPS, ['id' => $cm->id]);
        rebuild_course_cache($course->id, true);
        $cm = get_coursemodule_from_instance('attendance', $attrec->id, $course->id, false, MUST_EXIST);
    }
    try {
        $context = context_module::instance($cm->id);
        require_capability('mod/attendance:export', $context);
        $att = new mod_attendance_structure($attrec, $cm, $course, $context);
        $ident = [];
        if ($variant !== 'att-names') {
            if (in_array('id', explode(',', (string) get_config('attendance', 'customexportfields')), true)) {
                $ident['id'] = 1;
            }
            foreach (\core_user\fields::for_identity($context, false)->get_required_fields() as $field) {
                $ident[$field] = 1;
            }
        }
        $formdata = (object) ['group' => 0, 'includeallsessions' => 1, 'includenottaken' => 1, 'includeremarks' => 1,
            'includedescription' => 1, 'selectedusers' => 0, 'format' => 'excel'];
        if ($ident) {
            $formdata->ident = $ident;
        }

        $pageparams = new mod_attendance_page_with_filter_controls();
        $pageparams->init($cm);
        $pageparams->page = 0;
        $pageparams->group = 0;
        $pageparams->set_current_sesstype(mod_attendance_page_with_filter_controls::SESSTYPE_ALL);
        $pageparams->view = ATT_VIEW_ALL;
        $pageparams->init_start_end_date();
        $att->pageparams = $pageparams;
        $reportdata = new mod_attendance\output\report_data($att);

        $data = new stdClass();
        $data->tabhead = [get_string('lastname'), get_string('firstname')];
        $data->course = $att->course->fullname;
        $data->group = get_string('allparticipants');
        $groupmode = groups_get_activity_groupmode($cm, $course);
        if (!empty($groupmode)) {
            $data->tabhead[] = get_string('groups');
        }
        foreach (array_keys($ident) as $opt) {
            $data->tabhead[] = $opt === 'id' ? get_string('studentid', 'attendance') : get_string($opt);
        }
        foreach ($reportdata->sessions as $sess) {
            $text = userdate($sess->sessdate, get_string('strftimedmyhm', 'attendance')) . ' '
                . ($sess->groupid ? $reportdata->groups[$sess->groupid]->name : get_string('commonsession', 'attendance'));
            if (!empty($sess->description)) {
                $text .= ' ' . strip_tags($sess->description);
            }
            $data->tabhead[] = $text;
            $data->tabhead[] = '';
        }
        foreach ($reportdata->statuses as $sts) {
            $data->tabhead[] = $sts->acronym;
        }
        $data->tabhead[] = get_string('takensessions', 'attendance');
        $data->tabhead[] = get_string('points', 'attendance');
        $data->tabhead[] = get_string('percentage', 'attendance');
        $data->table = [];
        foreach ($reportdata->users as $user) {
            $row = [$user->lastname, $user->firstname];
            if (!empty($groupmode)) {
                $row[] = implode(', ', array_column(groups_get_all_groups($course->id, $user->id, 0, 'g.name'), 'name'));
            }
            foreach (array_keys($ident) as $opt) {
                $row[] = $user->$opt;
            }
            $cells = new user_sessions_cells_text_generator($reportdata, $user);
            $row = array_merge($row, $cells->get_cells(true));
            $summary = $reportdata->summary->get_taken_sessions_summary_for($user->id);
            foreach ($reportdata->statuses as $sts) {
                $row[] = $summary->userstakensessionsbyacronym[$sts->setnumber][$sts->acronym] ?? 0;
            }
            $row[] = $summary->numtakensessions;
            $row[] = $summary->pointssessionscompleted;
            $row[] = format_float($summary->takensessionspercentage * 100);
            $data->table[] = $row;
        }
        attendance_exporttotableed($data, 'diem-danh', 'excel');
    } finally {
        if ($variant === 'att-groups') {
            $DB->set_field('course_modules', 'groupmode', NOGROUPS, ['id' => $cm->id]);
            rebuild_course_cache($course->id, true);
        }
    }
}

function d_backup(stdClass $course, stdClass $user, array $set, string $dest): array {
    \core\session\manager::set_user($user);
    $bc = new backup_controller(backup::TYPE_1COURSE, $course->id, backup::FORMAT_MOODLE, backup::INTERACTIVE_YES,
        backup::MODE_GENERAL, $user->id);
    $plan = $bc->get_plan();
    foreach ($set as $name => $value) {
        $setting = $plan->get_setting($name);
        if ($setting->get_status() === backup_setting::NOT_LOCKED) {
            $setting->set_value($value);
        }
    }
    $info = [];
    foreach (['users', 'logs', 'groups', 'activities'] as $name) {
        $s = $plan->get_setting($name);
        $info[$name] = ['gia_tri' => $s->get_value(), 'bi_khoa' => $s->get_status() !== backup_setting::NOT_LOCKED];
    }
    $bc->finish_ui();
    $bc->execute_plan();
    $file = $bc->get_results()['backup_destination'];
    $file->copy_content_to($dest);
    $info['kich_thuoc_kb'] = round($file->get_filesize() / 1024);
    $file->delete();
    $bc->destroy();
    return $info;
}

/** Xuất 1 file như giảng viên tải về (đi đúng mã các trang tải của Moodle; in ra stdout). */
function d_export(stdClass $course, stdClass $teacher, string $what): void {
    global $CFG, $PAGE;
    \core\session\manager::set_user($teacher);
    $PAGE->set_course($course);
    if ($what === 'logs') {
        // Khóa học → Báo cáo → Nhật ký → Tất cả ngày, Tất cả hoạt động → Tải xuống (Excel).
        if (!has_capability('report/log:view', context_course::instance($course->id))) {
            throw new moodle_exception('Giảng viên không có quyền xem nhật ký');
        }
        $report = new report_log_renderable('', $course, 0, 0, '', 0, -1, false, false, true, true,
            new moodle_url('/report/log/index.php', ['id' => $course->id]), 0, 'excel', 0, 100, 'timecreated ASC');
        $report->setup_table();
        $report->download();
    } else if (str_starts_with($what, 'att-')) {
        d_export_attendance($course, $what);
    } else if ($what === 'grades') {
        // Điểm → Xuất → Excel (mặc định: mọi cột điểm, điểm thật, chỉ ghi danh đang hoạt động). Form của Moodle gửi
        // danh sách cột theo thứ tự sổ điểm; không gửi thì cột xếp theo thứ tự ghi trong CSDL, 2 bài trùng tên bị đảo.
        $items = (new grade_seq($course->id, (bool) grade_get_setting($course->id, 'aggregationposition',
            $CFG->grade_aggregationposition)))->items;
        $export = new grade_export_xls($course, 0, (object) ['itemids' => array_fill_keys(array_column($items, 'id'), 1),
            'display' => ['real' => GRADE_DISPLAY_TYPE_REAL],
            'decimals' => 2, 'export_onlyactive' => 1, 'export_feedback' => 0]);
        $export->print_grades();
    } else {
        throw new coding_exception('Không biết xuất gì: ' . $what);
    }
}

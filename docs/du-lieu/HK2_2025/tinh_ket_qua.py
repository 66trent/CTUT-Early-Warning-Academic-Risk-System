"""Tính kết quả mong đợi của 14 luật (docs/rules/08) THẲNG từ bộ dữ liệu chuẩn, từng tuần học.

Viết riêng bằng Python, chỉ theo lời đặc tả, KHÔNG dùng mã của rule-engine hay tầng nạp dữ liệu — để
đối chiếu độc lập: test `tests/integration/hk2-2025-acceptance.test.ts` so dấu hiệu hệ thống tạo ra với
file này. Ngưỡng = giá trị mặc định trong docs/rules/08.

Chạy:  python docs/du-lieu/HK2_2025/tinh_ket_qua.py
Ra:    ket-qua-mong-doi.json  { tuần: { "mã lớp học phần|MSSV": "ATT-01:HIGH …" } }
       bang-doi-chieu.csv      số liệu trung gian (T, H, V, D, B, K …) của 1/5 sinh viên ở 4 mốc, để kiểm lại bằng tay
Chỉ cần Python 3.9+, không cần cài thêm gói.
"""
import csv
import json
import os
from collections import defaultdict
from datetime import datetime, timedelta

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "bo-du-lieu")
TERM_START = datetime.fromisoformat("2026-01-05T00:00:00+07:00")
WEEKS = 19
MARKS = (6, 10, 15, 19)
HOUR = timedelta(hours=1)
DAY = timedelta(days=1)


def read(section, name):
    path = os.path.join(DATA, section, f"{section}_{name}.csv")
    with open(path, encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def at(text):
    return datetime.fromisoformat(text) if text else None


def end_of_week(k):
    return TERM_START + timedelta(days=7 * k) - timedelta(milliseconds=1)


def day_start(date_text):
    return datetime.fromisoformat(f"{date_text}T00:00:00+07:00")


def day_of(moment):
    return moment.strftime("%Y-%m-%d")


class Section:
    """Dữ liệu 1 lớp học phần, đọc 1 lần cho mọi tuần."""

    def __init__(self, code):
        self.code = code
        self.groups = defaultdict(set)
        for r in read(code, "nhom"):
            self.groups[r["mssv"]].add(r["ma_nhom"])
        self.students = {r["mssv"]: at(r["ghi_danh_luc"]) for r in read(code, "ghi-danh")}
        self.sessions = sorted(
            (
                {
                    "key": r["ma_buoi"],
                    "start": at(r["bat_dau"]),
                    "end": at(r["bat_dau"]) + timedelta(minutes=int(r["thoi_luong_phut"])),
                    "group": r["ma_nhom"],
                }
                for r in read(code, "buoi-hoc")
            ),
            key=lambda s: s["start"],
        )
        start = {s["key"]: s["start"] for s in self.sessions}
        self.marks = [
            (r["mssv"], r["ma_buoi"], r["ky_hieu"], at(r["ghi_luc"]) or start[r["ma_buoi"]])
            for r in read(code, "diem-danh-buoi")
        ]
        self.activities = {
            r["ma_bai"]: {
                "key": r["ma_bai"],
                "quiz": r["loai"] == "QUIZ",
                "due": at(r["han_nop"]),
                "open": at(r["mo_tu"]) or at(r["them_luc"]),
                "for": r["ap_dung"],
            }
            for r in read(code, "bai")
        }
        self.planned = int(read(code, "lop-hoc-phan")[0]["so_bai_ca_ky"])
        self.overrides = [
            (r["ma_bai"], at(r["han_nop"]), r["ma_nhom"], r["mssv"], at(r["dat_luc"]))
            for r in read(code, "han-rieng")
        ]
        self.first_submit = {}
        for r in read(code, "nop-bai"):
            self.first_submit[r["mssv"], r["ma_bai"]] = at(r["nop_lan_dau"]) or at(r["sua_lan_cuoi"])
        self.attempts = defaultdict(list)
        for r in read(code, "luot-trac-nghiem"):
            self.attempts[r["mssv"], r["ma_bai"]].append((int(r["lan_thu"]), at(r["bat_dau"]), at(r["nop_luc"])))
        self.grades = {
            (r["mssv"], r["ma_bai"]): (r["diem"], r["diem_toi_da"], at(r["cham_luc"]))
            for r in read(code, "diem-bai")
        }
        self.resources = {r["ma_tai_lieu"]: (at(r["dang_luc"]), r["ap_dung"]) for r in read(code, "tai-lieu")}
        self.views = {(r["mssv"], r["ma_tai_lieu"]): at(r["mo_lan_dau"]) for r in read(code, "mo-tai-lieu")}
        self.learning = [
            (r["mssv"], r["ngay"], at(r["hoc_dau_luc"]), at(r["hoc_cuoi_luc"]))
            for r in read(code, "truy-cap-ngay")
            if int(r["thao_tac_hoc"]) > 0
        ]

    def applies(self, scope, student):
        """`ap_dung` trống = cả lớp; `nhom:<mã>` / `sv:<MSSV>` ngăn bằng `;`."""
        if not scope:
            return True
        parts = [p.strip() for p in scope.split(";")]
        return any(
            (p.startswith("nhom:") and p[5:] in self.groups[student]) or p in (f"sv:{student}", student)
            for p in parts
        )


def session_states(sec, as_of):
    """UPCOMING / PENDING (chưa điểm danh, chưa quá 48 giờ) / UNTAKEN / SUSPECT / TAKEN."""
    seen = defaultdict(set)
    for _, key, mark, recorded in sec.marks:
        if recorded <= as_of:
            seen[key].add(mark)
    states = {}
    for s in sec.sessions:
        if s["start"] > as_of:
            states[s["key"]] = "UPCOMING"
        elif not seen[s["key"]]:
            states[s["key"]] = "UNTAKEN" if s["start"] + 48 * HOUR <= as_of else "PENDING"
        elif seen[s["key"]] & {"P", "L"}:
            states[s["key"]] = "TAKEN"
        else:
            states[s["key"]] = "SUSPECT"
    return states


def submitted_at(sec, student, activity, as_of):
    """Lần nộp đầu tại mốc; None = chưa nộp."""
    if activity["quiz"]:
        done = [end for _, _, end in sec.attempts.get((student, activity["key"]), []) if end and end <= as_of]
        return min(done) if done else None
    first = sec.first_submit.get((student, activity["key"]))
    return first if first and first <= as_of else None


def due_of(sec, student, activity, as_of):
    known = [o for o in sec.overrides if o[0] == activity["key"] and (o[4] is None or o[4] <= as_of)]
    personal = [o[1] for o in known if o[3] == student]
    group = [o[1] for o in known if o[2] and o[2] in sec.groups[student]]
    return personal[0] if personal else max(group) if group else activity["due"]


def attendance_rules(sec, student, enrolled, as_of, states, marks, out, info):
    mine = [
        s
        for s in sec.sessions
        if (not s["group"] or s["group"] in sec.groups[student]) and (not enrolled or s["start"] >= enrolled)
    ]
    overdue = [s for s in mine if states[s["key"]] != "UPCOMING" and s["start"] + 48 * HOUR <= as_of]
    broken = sum(states[s["key"]] in ("UNTAKEN", "SUSPECT") for s in overdue)
    total = len(mine)  # gồm cả buổi bỏ sót và buổi nghi lỗi: thiếu dữ liệu không làm học phần ngắn đi
    held = [marks[s["key"]] for s in mine if states[s["key"]] == "TAKEN" and s["key"] in marks]
    absent = sum(m in "AE" for m in held)
    info.update(T=total, H=len(held), V=absent)
    if broken * 100 > 30 * len(overdue) or not held:
        return mine
    if absent * 100 > 20 * total:
        out["ATT-01"] = "CRITICAL"
    elif absent * 100 >= 15 * total:
        out["ATT-01"] = "HIGH"
    elif absent * 100 >= 10 * total:
        out["ATT-01"] = "MEDIUM"
    if held.count("L") >= 3:
        out["ATT-03"] = "LOW"
    streak = 0
    for m in reversed(held):
        if m not in "AE":
            break
        streak += 1
    if streak >= 2:
        out["ATT-04"] = "HIGH" if streak >= 3 else "MEDIUM"
    # Dự báo chỉ trên số buổi còn lại (chưa học hoặc đang chờ điểm danh).
    left = sum(states[s["key"]] in ("UPCOMING", "PENDING") for s in mine)
    if len(held) >= 5 and absent * 100 <= 20 * total and absent >= 2 and absent * (len(held) + left) * 100 > 20 * total * len(held):
        out["ATT-05"] = "HIGH"
    return mine


def work_rules(sec, student, enrolled, as_of, suspect, medians, out, info):
    if sec.planned < 2:
        return
    mine = []
    for a in sec.activities.values():
        due = due_of(sec, student, a, as_of)
        if sec.applies(a["for"], student) and not (enrolled and due and due < enrolled):
            mine.append((a, due, submitted_at(sec, student, a, as_of)))
    due_now = sorted(
        ((a, due, done) for a, due, done in mine if due and due <= as_of and a["key"] not in suspect),
        key=lambda x: (x[1], x[0]["key"]),
    )
    missed = [a for a, _, done in due_now if done is None]
    info.update(D=len(due_now), B=len(missed))
    if len(due_now) < 2:
        return
    b, d = len(missed), len(due_now)
    if b >= 3 and b * 100 >= 40 * d:
        out["LMS-05"] = "HIGH"
    elif b >= 2 and b * 100 >= 20 * d:
        out["LMS-05"] = "MEDIUM"
    streak = 0
    for _, _, done in reversed(due_now):
        if done:
            break
        streak += 1
    if streak >= 2:
        out["LMS-06"] = "HIGH" if streak >= 3 else "MEDIUM"

    # Bài có điểm biết được tại mốc, xếp theo hạn (bài không hạn: theo lúc có điểm).
    graded = []
    for a, due, done in mine:
        score, maximum, graded_at = sec.grades.get((student, a["key"]), ("", "", None))
        if not score or not maximum or float(maximum) == 0 or done is None:
            continue
        if a["quiz"]:
            ends = [end for _, _, end in sec.attempts[student, a["key"]] if end]
            known = max(ends)
        else:
            known = graded_at
        if known and known <= as_of:
            percent = (2 * 10000 * round(float(score) * 100000) // round(float(maximum) * 100000) + 1) // 2
            graded.append((due or known, a["key"], percent))
    graded.sort()
    if len(graded) >= 3 and sum(p for _, _, p in graded[-3:]) < 5000 * 3:
        out["LMS-02"] = "MEDIUM"

    papers = [(a, due, done) for a, due, done in mine if not a["quiz"] and done]
    late = sum(1 for _, due, done in papers if due and done > due)
    if late >= 2 and late * 100 >= 30 * len(papers):
        out["LMS-04"] = "LOW"
    long_open = [
        (due, done) for a, due, done in papers if due and a["open"] and due - a["open"] >= DAY and done <= due
    ]
    last_minute = sum(due - done <= 2 * HOUR for due, done in long_open)
    if len(long_open) >= 4 and last_minute * 100 >= 60 * len(long_open):
        out["LMS-07"] = "LOW"

    fast = 0
    for a, _, done in mine:
        if a["quiz"] and done and a["key"] in medians:
            fast += 100 * first_duration(sec, student, a["key"], as_of) < 25 * medians[a["key"]]
    if fast >= 2:
        out["LMS-08"] = "LOW"


def first_duration(sec, student, key, as_of):
    done = sorted(t for t in sec.attempts.get((student, key), []) if t[2] and t[2] <= as_of)
    return int((done[0][2] - done[0][1]).total_seconds()) if done else None


def engagement_rules(sec, student, enrolled, as_of, mine, states, days, class_days, out, info):
    mine = [s for s in mine if states[s["key"]] != "SUSPECT"]
    past = [s for s in mine if s["start"] <= as_of]
    own = days.get(student, {})
    if not past:
        return
    last = max(own.values()) if own else None
    gap = 0
    for i, s in enumerate(past):
        if last and last >= s["start"]:
            continue
        until = day_of(past[i + 1]["start"]) if i + 1 < len(past) else "9999"
        gap += any(day_of(s["start"]) <= d < until for d in class_days)
    info["K"] = gap
    if gap >= 2:
        out["ENG-01"] = "HIGH" if gap >= 3 else "MEDIUM"

    weeks = []
    k = 1
    while end_of_week(k) <= as_of:
        first, stop = TERM_START + timedelta(days=7 * (k - 1)), TERM_START + timedelta(days=7 * k)
        names = {day_of(first + timedelta(days=i)) for i in range(7)}
        if any(first <= s["start"] < stop for s in mine) and names & class_days:
            weeks.append(len(names & own.keys()))
        k += 1
    if len(weeks) >= 4:
        recent, base = sum(weeks[-2:]), sum(weeks[:-2])
        n = len(weeks) - 2
        if recent * n < base and base >= n:
            out["ENG-02"] = "MEDIUM"

    counted = opened = 0
    for key, (posted, scope) in sec.resources.items():
        if not sec.applies(scope, student) or (enrolled and posted < enrolled):
            continue
        if any(posted < s["end"] <= as_of for s in mine):
            counted += 1
            seen = sec.views.get((student, key))
            opened += bool(seen and seen <= as_of)
    if counted >= 3 and opened * 100 < 30 * counted:
        out["ENG-03"] = "LOW"


SOURCES = (("ATT-01", "ATT-04", "ATT-05"), ("LMS-05", "LMS-06", "LMS-02"), ("ENG-01", "ENG-02"))


def evaluate(sec, as_of):
    """{mssv: (dấu hiệu, số liệu trung gian)} của 1 lớp học phần tại 1 mốc."""
    present = {m: e for m, e in sec.students.items() if not e or e <= as_of}
    states = session_states(sec, as_of)
    marks = defaultdict(dict)
    for student, key, mark, recorded in sec.marks:
        if recorded <= as_of:
            marks[student][key] = mark
    suspect, medians = set(), {}
    for a in sec.activities.values():
        audience = [m for m in present if sec.applies(a["for"], m)]
        dues = [a["due"]] + [o[1] for o in sec.overrides if o[0] == a["key"] and o[2] and (o[4] or as_of) <= as_of]
        reached = [d for d in dues if d and d <= as_of]
        if reached and audience and not any(submitted_at(sec, m, a, as_of) for m in audience):
            suspect.add(a["key"])
        if a["quiz"]:
            times = sorted(t for t in (first_duration(sec, m, a["key"], as_of) for m in present) if t is not None)
            if len(times) >= 5:
                half = len(times) // 2
                medians[a["key"]] = times[half] if len(times) % 2 else (times[half - 1] + times[half]) / 2
    days, class_days = defaultdict(dict), set()
    for student, day, first, last in sec.learning:
        begin = first or day_start(day)
        if student in present and day_start(day) <= as_of and begin <= as_of:
            days[student][day] = last or day_start(day) + DAY
            class_days.add(day)
    result = {}
    for student, enrolled in present.items():
        out, info = {}, {}
        mine = attendance_rules(sec, student, enrolled, as_of, states, marks[student], out, info)
        work_rules(sec, student, enrolled, as_of, suspect, medians, out, info)
        engagement_rules(sec, student, enrolled, as_of, mine, states, days, class_days, out, info)
        if sum(any(out.get(r, "LOW") != "LOW" for r in rules) for rules in SOURCES) >= 2:
            out["COMB-01"] = "HIGH"
        result[student] = (out, info)
    return result


def main():
    sections = [Section(code) for code in sorted(os.listdir(DATA))]
    expected, table = {}, []
    for week in range(1, WEEKS + 1):
        rows = {}
        for sec in sections:
            for i, (student, (out, info)) in enumerate(sorted(evaluate(sec, end_of_week(week)).items())):
                signals = " ".join(f"{r}:{out[r]}" for r in sorted(out))
                if signals:
                    rows[f"{sec.code}|{student}"] = signals
                if week in MARKS and i % 5 == 2:
                    table.append([week, sec.code, student, *(info.get(c, "") for c in "THVDBK"), signals])
        expected[str(week)] = rows
    with open(os.path.join(HERE, "ket-qua-mong-doi.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(expected, f, ensure_ascii=False, indent=1)
        f.write("\n")
    with open(os.path.join(HERE, "bang-doi-chieu.csv"), "w", encoding="utf-8-sig", newline="") as f:
        out = csv.writer(f, lineterminator="\n")
        out.writerow(["tuan", "ma_lop_hoc_phan", "mssv", "T", "H", "V", "D", "B", "K", "dau_hieu"])
        out.writerows(table)
    print(f"{len(sections)} lop hoc phan, {WEEKS} tuan, {sum(map(len, expected.values()))} dong")


if __name__ == "__main__":
    main()

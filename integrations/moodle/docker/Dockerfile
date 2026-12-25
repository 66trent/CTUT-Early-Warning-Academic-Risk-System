# Moodle 4.1.22+ (Build: 20251212) + plugin Attendance + gói tiếng Việt — CÙNG phiên bản với Moodle của trường
# (elearning.ctuet.edu.vn, xác nhận 2026-12-25). CHỈ để phát triển / trình diễn đồ án, KHÔNG phải cấu hình
# triển khai thật (docs/tich-hop-moodle.md). Ảnh nền chính thức của MoodleHQ (Moodle 4.1 chạy PHP 7.4–8.1).
FROM moodlehq/moodle-php-apache:8.1-bookworm AS source

# Bản "4.1.22+" là bản cập nhật hằng tuần, không có gói tải riêng → lấy đúng commit của kho chính thức. Git tự kiểm
# nội dung theo mã commit nên mã nguồn không thể lệch.
ARG MOODLE_COMMIT=860bd3783d366fe3a5ec38b6df1412d065ba4211
ARG MOODLE_RELEASE="4.1.22+ (Build: 20251212)"
# Nhánh MOODLE_401_STABLE của mod_attendance (2023020109). Bản trường đang cài: chưa biết.
ARG ATTENDANCE_COMMIT=8b6e7e429426d6f6f6a7f24131ea77896d5c8339
# Gói tiếng Việt của Moodle 4.1. MoodleHQ cập nhật bản dịch thì mã này đổi: kiểm gói mới rồi sửa lại.
ARG LANG_VI_SHA256=9d7b344bd91dddeb917fd130541857b2160033161e409d21c866bd411c6a2a3d

RUN set -eux; \
    fetch() { \
      git init -q "$2"; \
      git -C "$2" fetch -q --depth 1 "$1" "$3"; \
      git -C "$2" checkout -q FETCH_HEAD; \
      rm -rf "$2/.git"; \
    }; \
    fetch https://github.com/moodle/moodle.git /src/moodle "${MOODLE_COMMIT}"; \
    fetch https://github.com/danmarsden/moodle-mod_attendance.git /src/moodle/mod/attendance "${ATTENDANCE_COMMIT}"; \
    grep -qF "'${MOODLE_RELEASE}'" /src/moodle/version.php; \
    curl -fsSL -o /tmp/vi.zip https://packaging.moodle.org/langpack/4.1/vi.zip; \
    echo "${LANG_VI_SHA256}  /tmp/vi.zip" | sha256sum -c -; \
    mkdir -p /src/lang; \
    unzip -q /tmp/vi.zip -d /src/lang

FROM moodlehq/moodle-php-apache:8.1-bookworm

COPY --from=source --chown=www-data:www-data /src/moodle /var/www/html
# Gói ngôn ngữ nằm trong image (config.php trỏ langotherroot), không phụ thuộc volume dữ liệu.
COPY --from=source --chown=www-data:www-data /src/lang /var/www/moodle-lang
COPY config.php /var/www/html/config.php
COPY entrypoint.sh /usr/local/bin/ewars-moodle-entrypoint
RUN chmod 0755 /usr/local/bin/ewars-moodle-entrypoint; mkdir -p /var/www/moodledata
# Script CLI của EWARS (integrations/moodle/cli) gắn vào /var/www/ewars-cli (docker-compose) — NGOÀI thư mục web,
# vì Moodle 4.1 phục vụ thẳng cả /var/www/html.

EXPOSE 80
ENTRYPOINT ["/usr/local/bin/ewars-moodle-entrypoint"]

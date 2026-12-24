# Rà soát mã chạy của kit: những điểm đã biết, chưa sửa · 2026-12-24

Danh sách của nhánh `claude/code-audit-b2556a`. Các điểm dưới đây do người đọc độc lập nêu khi xem nhánh; phiên này đối chiếu với mã, **chưa chạy lại từng trường hợp**. Không điểm nào được sửa ở nhánh này. Phần đã sửa nằm ở `CHANGELOG.md`, mục Unreleased.

| # | Chỗ | Hiện tượng | Hệ quả | Khuyến nghị |
|---|---|---|---|---|
| 1 | `scripts/detect-stack.cjs`, `GRADLE_SKIP` và `holdsKotlin` | Dự án Java dùng Kotlin DSL có tệp `.kt` trong thư mục tài nguyên, `docs/`, `out/`, `bin/`, `vendor/` hoặc `build-logic-*` bị nhận là Kotlin | Hồ sơ công nghệ ghi sai ngôn ngữ. Theo người đọc, `main` trước nhánh này cũng nhận như vậy | Chỉ tính tệp `.kt` nằm dưới `src/<tập nguồn>/java` hoặc `src/<tập nguồn>/kotlin`; làm khi có dự án thật gặp phải |
| 2 | `scripts/detect-stack.cjs`, `holdsKotlin` (`entries = 20000`) | Phép tìm dừng sau 20.000 tên, gần gốc trước | Dự án rất lớn có Kotlin nằm sâu sẽ được nhận là Java, không có lời báo | Giữ giới hạn; nếu sửa thì ghi vào hồ sơ là phép tìm đã dừng sớm |
| 3 | `scripts/activation.cjs`, `writeJson` | Ghi thẳng vào tệp đích, không qua tệp tạm | Tiến trình bị tắt đúng lúc ghi `.claude/settings.local.json` để lại JSON hỏng | Làm trước ba điểm kia: ghi tệp tạm cạnh đích rồi đổi tên, như `writeRegistry` |
| 4 | `scripts/activation.cjs`, `writeRegistry` | Tiến trình bị tắt giữa lúc ghi tệp tạm và lúc đổi tên để lại `projects.json.<pid>.tmp` | Tệp thừa trong `~/.bearingkit/state/activation/`; danh sách thật không hỏng | Dọn tệp tạm cũ ở lần ghi sau; làm cùng điểm 3 |
| 5 | `scripts/antigravity.cjs`, `isOwn` | So hai đường dẫn bằng `===`, phân biệt chữ hoa và chữ thường (đọc mã, chưa chạy thử) | Trên Windows, kho mặc định đang trống mà gõ khác kiểu chữ thì bị coi là của người khác: `install` từ chối, không xóa gì | So không phân biệt hoa thường trên Windows, như `doctor` đã làm |

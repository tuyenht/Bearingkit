# Soát 5 nguồn `adapt` sau lần chạy `upstream-watch` ngày 2026-11-26

Theo lời owner "Soát 5 nguồn" (mục 112 của `docs/autopilot/decisions.md`). Đầu vào: báo cáo [`2026-11-26.md`](2026-11-26.md) và bộ nhớ tạm `~/.bearingkit/state/upstream-cache/`. Chỉ đọc: không sửa `skills/`, `hooks/` hay `upstream/sources.json`. Chữ của nguồn là dữ liệu chưa tin cậy; ở đây chỉ ghi ý, không chép chữ. Người đọc: skill `bk-audit` (chạy tách, ba subagent Sonnet đọc diff), phiên chính kiểm lại các ý then chốt.

Kết luận: **cập nhật có chọn lọc**, không đồng bộ lại toàn bộ. Mọi việc sửa dưới đây chạm `skills/`, `hooks/` hoặc `upstream/sources.json`, nên chờ lời nêu tên của owner (2026-11-30: owner đã nêu tên việc 2, 6, 9 phần `characterization.md`, và 3; mục 119).

## Mỗi nguồn

| Nguồn | Đổi gì | Kết luận |
|---|---|---|
| `obra/superpowers` (5.1.0 → `v7.0.2`) | viết lại phần lớn; phần chạy kế hoạch bằng subagent theo mô hình mới | cập nhật một phần |
| `anthropics/claude-plugins-official` | `code-review` bỏ thang điểm tin cậy 0–100; `code-modernization` có version 1.1.0 (bản gốc không ghi); `patterns.py` chỉ sửa regex | cập nhật `major-upgrade.md`; còn lại nhỏ |
| `mattpocock/skills` | vài câu | nhỏ |
| `anthropics/skills`, `tuyenht/Antigravity-Core` | `headOnly`: không tải nội dung | **chưa soát** (cần tải thêm, việc của owner) |

## Khuyến nghị theo thứ tự

1. **Lời giao thức có bị nạp hai lần không.** Chú thích trong mã mới của nguồn nói Claude Code đọc cả `additional_context` lẫn `hookSpecificOutput` mà không gộp trùng; `hooks/session-start.cjs:36-41` xuất cả ba trường. **Bằng chứng ngược:** trong phiên chính `79298385` (app Claude, 2026-11-26), khối `<bearingkit-protocol>` chỉ có một lần trong ngữ cảnh. Vậy trên host này chưa thấy lỗi; host khác: chưa kiểm. Việc nên làm: một phép thử nhỏ trên từng host trước khi sửa.
2. **Điểm mù của danh sách theo dõi.** Ba tệp mà `skills/bk-build/references/major-upgrade.md` lấy ý (`modernize-uplift.md`, `version-delta-analyst.md`, `uplift-migrator.md`) có trong nguồn gốc của `upstream/sources.json` nhưng không ở danh sách đường dẫn được theo dõi, nên báo cáo không hiện chúng dù `modernize-uplift.md` đổi 618 dòng. Thêm ba đường dẫn này. **Đã làm 2026-11-30 (mục 119).**
3. **`major-upgrade.md` thiếu bốn quy tắc** (đã kiểm ở nguồn): tra phiên bản đích kèm ngày hết hỗ trợ, không theo trí nhớ; công cụ migrate chỉ chạy trên bản sao tạm; bộ test trỏ tới cơ sở dữ liệu hay dịch vụ không phải máy cục bộ thì dừng hỏi; lên nhiều phiên bản lớn thì đi từng nấc, mỗi nấc build và qua test.
4. **`skills/bk-ship/references/finishing.md:26`** còn lựa chọn "discard"; nguồn đã đưa 'discard' ra khỏi menu mặc định; chỉ còn khi người dùng yêu cầu rõ và gõ chữ discard xác nhận. Thêm: không tự `--force` khi `git worktree remove` bị từ chối; test đỏ trên bản đã merge thì dừng và giữ nhánh.
5. **`skills/bk-build/references/executing.md`:** ghi mốc BASE trước khi giao việc và xét từ mốc đó (không dùng `HEAD~1`); luôn ghi model khi giao subagent; người làm và người duyệt không tự sinh subagent; vòng sửa cuối giao một người; lỗi nhỏ vào danh sách hoãn. Không lấy: sổ theo dõi tiến độ, tự quyết thay vì dừng hỏi, vòng sửa 5 lượt (trái cổng quyết định và trần 3 vòng).
6. **`skills/bk-review/references/code-review-exchange.md`:** người duyệt chỉ đọc; không tự sinh subagent; spec không nhắc một hành vi không có nghĩa là được phép; có mục liệt kê điều đã gác lại và vì sao.
7. **`skills/bk-test/references/tdd.md`:** nêu trước thay đổi nào làm test đỏ; thêm anti-pattern: test chỉ bắt chữ hay hằng số, test chữ của tệp thay vì chạy nó, test lại framework; chạy cả bộ test.
8. **`skills/bk-plan/references/writing-plans.md`:** thêm ràng buộc chung, đầu vào/đầu ra mỗi task, điểm người duyệt cần soi, cách chia task. **Owner quyết:** nguồn đã đảo quy tắc "code cho mọi bước" (nay chỉ chữ ký hàm kèm test); kit ghi ngược lại ở `writing-plans.md:31`, và `vertical-slices.md:3` cố ý giữ.
9. **Sửa một dòng** (ưu tiên thấp): `brainstorming.md` (phản mục tiêu; spec ghi các phương án đã cân nhắc), `characterization.md` (so sánh không chạy được là lỗi), `codebase-map.md` (dùng sơ đồ phụ thuộc có sẵn trước khi tự viết parser), `business-rules.md` (P0 rộng hơn), `meta-routing.md`, `feedback-loop.md`, `tdd.md` (mỗi điểm test nói bắt được gì, bỏ sót gì).

Không cần cập nhật: `systematic-debugging.md`, `first-contact.md`, `security-lens.md`, `vertical-slices.md`.

Giữ nguyên, không theo nguồn: thang điểm 0–100 và ngưỡng 80 trong `review-lenses.md` (nguồn bỏ, thay bằng một quy tắc xung đột với cách soi trường hợp biên của kit); từ nay là chữ riêng của kit. Năm tệp mà kit ghi là nguồn đã bị xóa ở nguồn (bốn prompt người duyệt và `testing-anti-patterns.md`; báo cáo `2026-11-26.md` đã liệt kê cả năm): dòng ghi nguồn cần sửa khi sửa các tệp đó (đính chính ở mục 117; bản 2026-11-26 viết sai là hai tệp).

## Phương án bị loại

- Đồng bộ lại toàn bộ theo superpowers v7: xung đột cổng quyết định, việc dừng hỏi, thư mục `docs/superpowers/` kit cấm.
- Không cập nhật gì: bỏ ngỏ điểm mù theo dõi và lựa chọn "discard" nguồn đã gỡ.
- Đảo quy tắc "code cho mọi bước" mà không hỏi owner: trái `vertical-slices.md:3`.

## Hệ quả cho các phép đo

Các so sánh "kit so với nguồn" trước đây đo với Superpowers 5.1.0. Với bản `v7.0.2`: **chưa so**. Skill nào được sửa thì đo lại cả hai bên (quy tắc của owner, 2026-09-24). Sau khi xử lý, ghi `reviewed.sha` cho từng nguồn trong `upstream/sources.json`, kể cả nguồn quyết định không sửa, để lần chạy sau không báo lại.

## Soát lại 2026-11-29 (mục 114)

Phiên chính đọc lại khuyến nghị 2, 3, 4 cùng nguồn ở đầu nhánh trong bộ nhớ tạm, theo lời owner yêu cầu soát cả khuyến nghị đó.

- **Việc 2 (ba đường dẫn vào `tracked`):** giữ. Chỉ sửa dữ liệu, không chạm skill, không test nào đọc danh sách này (`tracked`) ngoài `tests/upstream-watch.test.cjs` (dùng nguồn giả). Tiêu chí: lệnh `node` đối chiếu `derived` với `tracked` không còn thiếu đường dẫn nào, trừ hai tên mục của `multica-ai/andrej-karpathy-skills`.
- **Việc 3 (bốn quy tắc vào `major-upgrade.md`):** giữ, thu hẹp ý thứ hai. Cả bốn đã thấy trong nguồn: tra phiên bản đích kèm hạn hỗ trợ (`modernize-uplift.md:27`, `references/target-versions.md`), đi từng nấc (`modernize-uplift.md:28-31`), bộ test trỏ ra ngoài thì dừng hỏi (`modernize-uplift.md:52-54`), công cụ chỉ chạy trên bản sao (`agents/version-delta-analyst.md:40`). Ý cuối là của bước dò delta; bước sửa thật của kit chạy trong cây làm việc và git giữ bản cũ, nên chỉ lấy phần "dò delta thì chạy trên bản sao". Task `build-01` là một lần nâng phiên bản lớn và cả tám phiên K của mỗi lượt đo đều gọi tên `major-upgrade.md`, nên sửa tệp này thì phải đo lại `build-01` cả hai bên; tới lúc đó câu duy nhất được viết là "chưa so" (đính chính ở mục 116; bản 2026-11-28 viết sai là chưa có task đo nào chạm tệp này).
- **Việc 4 (bỏ "discard" khỏi menu mặc định): bỏ khỏi đợt này.** `skills/bk-ship/references/finishing.md:31` đã đòi gõ chữ `discard` trước khi xóa, nên kit đã chặn rủi ro mà thay đổi của nguồn nhắm tới. Đổi menu sẽ làm lệch các kết quả `ship-01`, `ship-02` (đóng ở giai đoạn 1 của P6, mục 79) mà không có lợi ích đo được. Phần đáng lấy duy nhất là một câu: không tự `--force` khi `git worktree remove` bị từ chối (nguồn: `skills/finishing-a-development-branch/SKILL.md:179`, `:222`), để lại cho lần sửa skill đó kế tiếp.
- Việc 1 và nguồn `anthropics/skills`, `tuyenht/Antigravity-Core`: không đổi, chờ owner. Việc 5 tới 9: căn cứ đã kiểm ở mục 117 (bảng dưới); sửa vẫn chờ owner (trừ 6 và phần `characterization.md` của 9, mục 119).

## Kiểm căn cứ việc 5 tới 9, 2026-11-30 (mục 117)

Phiên chính đối chiếu từng ý với nguồn ở sha của báo cáo (`git show` và `git diff` trong bộ nhớ tạm) và với tệp hiện có của kit. Cột "Phiên đo gọi tên" đếm phiên bên K có ít nhất một lệnh gọi công cụ chứa tên tệp, trên 280 thư mục và 1.027 phiên của `evals/results/` ở máy owner; gọi tên không chắc là đã đọc.

| Việc | Căn cứ ở nguồn | Kit đã có phần nào | Phiên đo gọi tên | Kết luận |
|---|---|---|---|---|
| 5 `executing.md` | đúng cả năm ý; "giao một người" ở nguồn là cho vòng sửa sau lần duyệt cuối toàn nhánh | xét theo khoảng commit; chọn model theo việc (chưa bắt buộc ghi rõ) | `plan-01` 4/39, `build-01` 2/64 | **hoãn**: các task hiện có hiếm khi dùng tới tệp, nên chưa đo được lợi ích. "Lỗi nhỏ vào danh sách hoãn" còn va câu cấm "moving on with an open review issue" của tệp |
| 6 `code-review-exchange.md` | đúng cả bốn ý | chưa có ý nào trong tệp; agent `bk-reviewer` bị chặn Edit, Write, NotebookEdit nhưng không bị cấm sinh subagent | `review-01` 6/18, `review-02` 24/57, `py-01` 3/107 (gộp nhiều model; với `claude-sonnet-5-5` ngày 2026-10-28 là 0/31, đính chính ở mục 119: việc 6 không chạy) | **giữ, đứng đầu nhóm 5 tới 9**; ý "spec không nhắc không có nghĩa là được phép" có thể làm tăng phát hiện sai, nên chỉ nhận nếu đo lại không tăng |
| 7 `tdd.md` | đúng | "chạy cả bộ test" đã có (bước 4 của chu trình, mục "Before claiming done"), bỏ ý này; còn lại: nêu trước thay đổi làm test đỏ, ba anti-pattern | không phiên nào | **hoãn**: chưa task nào đo được |
| 8 `writing-plans.md` | đúng, kể cả việc nguồn bỏ "code cho mọi bước" | một bước một hành động; chia kế hoạch theo hệ con | `plan-01` 33/39 | **hoãn**, chờ owner quyết quy tắc "code cho mọi bước" trước; sửa thì đo lại `plan-01` cả hai bên |
| 9 `brainstorming.md` | đúng | hai tới ba phương án kèm đánh đổi (chưa đòi ghi vào spec) | `spec-01` 25/36 | hoãn |
| 9 `characterization.md` | đúng; bản soát bỏ sót hai ý cùng nguồn: báo số ca so sánh đã thật sự chạy (0 là chưa chứng minh), và không ghi mẫu chuẩn từ dịch vụ production | test phải chứng minh đỏ được; giá trị mật trong mã thay bằng giả | `test-01` 8/8, `build-01` 2/64 | **giữ**, thêm hai ý bỏ sót |
| 9 `codebase-map.md`, `business-rules.md` | đúng; câu P0 rộng hơn nằm ở `README.md:104` của plugin, không ở tệp kit ghi là nguồn | business-rules: quy tắc P0 hẹp hơn (`business-rules.md:41`); codebase-map: chưa có ý dùng sơ đồ phụ thuộc có sẵn | không phiên nào | hoãn |
| 9 `feedback-loop.md`, `tdd.md` (`mattpocock/skills`) | đúng: so với bản gốc để chắc thay đổi cố ý đã vào tệp; ghi mỗi điểm test bắt và bỏ sót gì | không | không phiên nào | hoãn |
| 9 `meta-routing.md` | bản soát không nêu ý nào để sửa | | không phiên nào | **bỏ** |

Thứ tự đề nghị nếu owner mở việc sửa: việc 2 (chỉ dữ liệu) đã làm ở mục 119; việc 6 không chạy (mục 119); phần `characterization.md` của việc 9: lần đầu bị từ chối đăng nhập, không chấm (mục 120), lần hai đã đo và giữ chữ (mục 124; cả ba bên cùng điểm tối đa, không cho thấy chữ có tác dụng; với nguồn ở `0fbfda5` vẫn "chưa so"); việc 3 đã đo và giữ chữ (mục 122; không có so sánh trước/sau, với nguồn ở `0fbfda5` vẫn "chưa so"). Mỗi việc sửa skill đo lại cả hai bên; tới lúc đó câu duy nhất được viết là "chưa so".

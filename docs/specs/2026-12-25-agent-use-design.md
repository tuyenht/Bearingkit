# Đếm việc dùng bốn agent của kit · thiết kế

Trạng thái: **owner duyệt 2026-12-25 (mục 179).** Cho việc 2 của `docs/plans/2026-12-24-v04-plan.md`. Đã qua một lượt phản biện độc lập (Opus).

## Vì sao không đếm lại ngay

Lần đếm 2026-12-08 (mục 140) cho 0 lần ở dự án khác, nhưng `bk-review`, `bk-db`, `bk-perf` và `bk-design` không gọi tên agent của mình. Đếm lại khi chưa nối thì chỉ ra lại số 0 đó.

## Cách làm, theo thứ tự

1. **Lệnh đếm có bài thử:** `node scripts/agent-use.cjs --root <thư mục lịch sử> --skip <mẫu | none> --kit-repo <mẫu> [--since <ngày>]`. Chỉ đọc. `--root` và `--skip` bắt buộc, để không phiên nào đọc lịch sử, hay dự án ngoài phạm vi, do vô ý. Chỉ in số đếm; dự án là số thứ tự. Không tính worktree của kit, fixture và phiên đo. Một lời gọi lặp lại trong lịch sử chỉ tính một lần. Bài thử chạy trên lịch sử giả, có trường hợp khác 0 và bằng 0, và so cây thư mục trước và sau.
2. **Đếm mốc:** số lần mỗi skill mẹ được mở ngoài repo kit (cả khi mô hình tự mở lẫn khi người dùng gõ lệnh `/`). Chỉ nối agent có skill mẹ được mở. Skill mẹ: `bk-reviewer` ← `bk-review`; `bk-query-optimizer` ← `bk-db`, `bk-perf`; `bk-design-critic` ← `bk-design`, `bk-review`; `bk-researcher` ← `bk-research`.
3. **Nối từng agent, mỗi lần một skill**, đo trước và sau theo luật đối chiếu nguồn. Không hơn thì không nối, và agent đó tới thẳng bước 5.
4. **Đếm lại 30 ngày sau khi bản có nối được cài** (owner cài).
5. **Kết luận.** Tối đa hai kỳ 30 ngày; sau đó owner quyết giữ, gộp hay bỏ.

## Ngưỡng, chốt trước khi đếm

- **Đạt:** từ 3 lần gọi trở lên, ở từ 2 dự án ngoài repo kit. Worktree tính chung với dự án của nó (phiên điều phối chốt 2026-12-25, trước lần đếm đầu, không phải owner; nó làm ngưỡng chặt hơn).
- **Xem lại:** skill mẹ mở từ 5 lần trở lên mà agent 0 lần. Đây chỉ là lý do để đọc lại điều kiện gọi trong thân skill, không phải đề xuất bỏ: `bk-review` chỉ gọi người rà khi thay đổi lớn hoặc nhạy cảm, nên 0 lần có thể là đúng.
- **Chưa đủ dữ liệu:** mọi trường hợp còn lại.

Đề xuất cũ của kế hoạch (không đạt 3 lần ở 2 dự án trong 30 ngày thì bỏ) phạt agent vì tháng đó không có việc cho nó. Ngưỡng đó chưa từng được đăng ký.

## Phần của owner

- Đã cho 2026-12-25: quyền đọc `~/.claude/projects` cho đúng lệnh này, mọi lần đếm của việc này, chỉ lấy số đếm.
- Đã chốt 2026-12-25: ngưỡng ở trên; lệnh được đọc lịch sử phiên ở mỗi lần đếm của việc này, chỉ lấy số đếm, bỏ qua dự án ngoài phạm vi, và chỉ sau khi lệnh qua rà.
- Còn lại: cài bản có nối, khi tới bước 4.

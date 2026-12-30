# Cổng gác push · thiết kế

Trạng thái: **owner duyệt 2026-12-25 (mục 179).** Đây là thiết kế một trang mà việc 3 và 4 của `docs/plans/2026-12-24-v04-plan.md` đòi; gốc là spec v1 §10 (`ship-gate`, `temp-bypass-gate`, `hot-path-flag`). Bản đầu dùng hook `PreToolUse` của Claude Code; một lượt phản biện độc lập (Opus) cho thấy hướng đó bỏ lọt trường hợp hay gặp nhất, nên đã đổi; lượt đọc thứ hai (Opus khác) thử lại cách mới ở repo nháp và các điểm sửa của nó đã vào đây.

## Nó làm gì

Khi **agent** đẩy mã, Git chạy cổng này trước (`pre-push`). Cổng từ chối và nói lý do nếu phần sắp đẩy có một trong bốn điều:

1. **Khoá bí mật:** một commit sắp đẩy có dòng thêm mới mang dạng khoá. Quét từng commit, kể cả commit gộp, vì khoá thêm vào rồi xoá đi vẫn nằm trong lịch sử.
2. **Chưa kiểm tra:** phần sắp đẩy có đổi tệp mã, mà trên đúng nội dung đó chưa có lệnh nào được ghi là đạt, hoặc bản ghi mới nhất của một lệnh là trượt, hoặc `detect-stack` liệt kê Biome hay Pint mà chưa có bản ghi đạt của lệnh ấy (câu 9 của `docs/specs/2026-09-12-d5-owner-questions.md`).
3. **Chưa rà:** tệp thuộc vùng nhạy cảm chưa có lượt rà độc lập trên đúng nội dung đó.
4. **Đoạn tạm:** dòng thêm mới trong tệp mã có chữ `TEMPORARY` đứng riêng trong chú thích, mà cùng dòng không có ngày `YYYY-MM-DD` hoặc ngày đã qua.

**Lối đi qua khi báo nhầm:** người dùng tự gõ `git push` ở terminal của mình. Cổng chỉ hoạt động khi có biến `CLAUDECODE` mà Claude Code đặt cho lệnh của agent. Cửa sổ do agent mở (ví dụ `code .`) thừa hưởng biến này nên vẫn bị giữ; thông báo từ chối phải in cách qua: `env -u CLAUDECODE git push`, hoặc trong PowerShell `Remove-Item Env:CLAUDECODE` rồi đẩy lại. Ngược lại, agent chạy nơi không có biến (container, SSH, WSL) hay đẩy qua API thì cổng im. Agent không có lối riêng: gặp báo nhầm thì dừng và nói với người dùng.

Đây là lời nhắc chắc tay, không phải hàng rào an ninh: `--no-verify`, hay xoá biến môi trường, là qua được. Lớp chặn thật cho khoá là chặn đẩy khoá của GitHub (đã bật cho repo kit, mục 178; dự án khác phải tự bật).

## Vì sao để Git gọi, không dùng hook của Claude Code

Git từ 2.54 nhận hook khai báo trong cấu hình, không cần ghi vào `.git/hooks`. Đã thử 2026-12-25 trên Git 2.56.1, Windows, ở một repo nháp:

| | Git gọi (`pre-push`) | Hook `PreToolUse` của Claude Code |
|---|---|---|
| `git commit … && git push` trong một lệnh | bắt được | bỏ lọt: lúc hook chạy, commit chưa có |
| Biết đẩy gì, tới đâu | Git đưa sẵn nhánh, mã commit, remote | phải tự đọc câu lệnh, sót `git -c … push`, alias, script |
| Chi phí khi không push | không có | mở Node ở cả nhiều lệnh không phải git (có `$VAR`, `$()`) |
| Chạy cạnh hook sẵn có của dự án | có | không liên quan |
| Người dùng tự đẩy | cổng im, trừ cửa sổ do agent mở | cổng im |
| Hỏi người dùng ngay tại chỗ | không | có |

Đổi lại: Git cũ hơn 2.54 thì cổng không chạy mà cũng không báo, nên lệnh cài phải kiểm phiên bản.

## Cách làm

- **Phần sắp đẩy:** đọc từ Git; lấy commit chưa có trên **chính remote đích** (`--not --remotes=<đích>`), để mã đã ở remote riêng vẫn bị xét khi đẩy ra remote công khai. Đẩy bằng URL thì tìm remote có cùng URL; không có thì trừ mã commit ở đích mà Git đưa sẵn, nếu máy có commit đó; không có nữa mới coi là lần đầu công bố. Xoá nhánh thì cho qua. Giới hạn: thông tin remote trên máy đã cũ thì phạm vi có thể lệch. Remote có địa chỉ đẩy riêng (`pushurl`): commit đã có ở địa chỉ lấy về thì không được xét. Remote đã đổi địa chỉ (`git remote set-url`): commit đã có ở địa chỉ cũ cũng không được xét, cho tới khi `git fetch --prune`.
- **Bằng chứng kiểm tra:** `scripts/record-guardrail.cjs` ghi thêm mã cây của toàn bộ nội dung lúc đó, dùng lại `snapshot()` của `scripts/review-loop.cjs`. Lúc push, so cây ấy với cây ở đầu nhánh: không tệp mã nào khác thì đạt. Tệp mã có lúc kiểm tra mà quên commit thì bị giữ và nêu tên. Với mỗi lệnh, lấy bản ghi mới nhất trên cây đó. Cách này để lại object rời trong kho git ở máy, gồm cả tệp chưa theo dõi và không bị ignore; chúng không được đẩy đi.
- **Bằng chứng rà:** thành một danh sách thay cho một ô, kèm mã cây; một tệp nhạy cảm đạt khi nội dung của nó khớp với một lượt rà có nêu tên nó.
- **Cùng một kho:** bản ghi tìm theo kho git, nên kiểm tra ở worktree hay thư mục con vẫn dùng được ở nhánh chính.
- **Dạng khoá, đuôi tệp mã, vùng nhạy cảm:** lấy từ `scripts/privacy-scan.cjs` và `scripts/detect-stack.cjs`. Chỉ in loại và chỗ, không in giá trị.
- **Bật và tắt:** `bearingkit gate` chép cổng vào `~/.bearingkit/gate/`, kèm tệp `gate.gitconfig` chứa đủ `command` và `event`, rồi **in** một lệnh để người dùng tự chạy: `git config --global --add include.path '~/.bearingkit/gate/gate.gitconfig'` (bỏ `--global` nếu chỉ cho một dự án); tắt bằng `git config --global --unset-all --fixed-value include.path '~/.bearingkit/gate/gate.gitconfig'`. Không in riêng `event` và `command`: có `event` mà thiếu `command` thì Git từ chối cả commit, fetch và push. Bản chép ghi phiên bản, `doctor` báo khi nó cũ.
- **Lỗi thì cho qua:** đã thử, nếu tệp cổng bị mất thì Git chặn luôn cả người dùng. Vì vậy lệnh khai báo đúng nguyên văn là `test -z $CLAUDECODE || { test ! -f ~/.bearingkit/gate/gate.cjs && echo bearingkit gate missing >&2; } || node ~/.bearingkit/gate/gate.cjs`: xét biến trước khi mở Node, và `node` đứng cuối vì Git nối thêm tham số vào cuối lệnh. Lỗi bên trong tệp cổng thì cho qua kèm một dòng báo, trừ khi cổng thấy điều phải giữ (phần khác lỗi khi đang quét khoá thì phần quét khoá vẫn chạy nốt); máy thiếu Node thì chỉ agent bị chặn.
- **Quá lâu:** cổng tự dừng ở 8 giây, nói rõ phần chưa quét và cho qua, trừ khi trước đó đã thấy điều phải giữ. Lần đầu công bố cả lịch sử thì chỉ sang `privacy-scan.cjs`.

**Chỗ mù, ghi rõ cho người dùng:** "tệp mã" là đuôi mà `detect-stack` biết; ở repo này nó không gồm `package.json`, workflow, `.sh`, `.ps1`, `.sql` và `SKILL.md`. Sửa tệp trong lúc đang kiểm tra không bị phát hiện. Cũng không thấy: dự án không có manifest ở gốc (điều 2 và 4 không chạy, cổng phải nói ra; điều 1 và 3 vẫn chạy), thay đổi trong submodule, chữ `TEMPORARY` ở dòng giữa của chú thích khối mà dòng đó không mở đầu bằng dấu sao, hay trong tệp UTF-16; khoá nằm ở hai dòng mà dòng giá trị đã có từ commit trước, commit sau mới thêm dòng tên; khoá trong lời nhắn commit, trong thẻ hay trong tên tệp; tệp do chính lần gộp sửa mà Git chỉ coi là nhị phân (cổng phải nói ra), tệp mã bị `.gitignore` che mà quên commit, và lệnh kiểm tra chỉ phủ một phần dự án.

## Khác thiết kế đã chốt (owner đã duyệt cả tám điểm)

1. Git gọi thay cho hook của host; một cổng thay cho ba hook; không theo dõi từng lần sửa tệp.
2. Gác cả agent con (bản gốc cho agent con đi qua).
3. Chỉ push; phần deploy trong dòng v0.4 của spec v2 §13 để đợt sau. Lệnh deploy mỗi nền tảng một kiểu, và `bk-ops` đã bắt chờ duyệt.
4. Mức thời gian: **trung vị dưới 2 giây mỗi lần push**, thay cho 100 ms. Đo tay 2026-12-25 trên máy owner, 21 lần, không lưu số thô: chỉ mở Node đã 118 ms, mỗi lệnh git 131 tới 177 ms, nên 100 ms không thể đạt. Đo với cổng thật cùng ngày, 20 lần `git push --dry-run` ở một bản chép repo này, 5 commit sắp đẩy, không lưu số thô: trung vị 488 ms (449 tới 537), không có cổng là 183 ms (155 tới 212). Đo lại cách đó sau lượt sửa đầu tiên, 19 commit sắp đẩy: 509 ms (470 tới 584), không có cổng là 194 ms (160 tới 224).
5. Bỏ hai thứ của bản gốc: đánh dấu `REMOVE`, và nhận vùng nhạy cảm theo nội dung.
6. Giữ ở mọi lần đẩy cho tới khi sửa xong, thay cho chỉ nhắc một lần mỗi trạng thái.
7. Coi cổng này là "hook thật" cho Biome và Pint ở câu 9; không viết hook định dạng riêng.
8. Dùng thật tới 10 lần giữ, thay cho một tuần.

## Nghiệm thu

- Bài thử viết trước, mỗi điều một cặp phải giữ và phải cho qua: khoá giả, khoá thêm rồi xoá, khoá trong commit gộp; kiểm tra rồi commit, commit rồi kiểm tra, sửa sau khi kiểm tra, quên commit một tệp, amend, đổi tên, xoá; chỉ sửa tài liệu; hai remote; đẩy lần đầu; đẩy tag; worktree; thư mục con; đường dẫn có dấu; CRLF; cổng bị mất; dự án có Biome, có Pint, không có gì; đẩy bằng URL; submodule; không có manifest ở gốc; bật ở cả hai mức; người dùng tự đẩy.
- Trung vị dưới 2 giây, 20 lần, trên repo này.
- Dùng thật ở repo kit tới khi có ít nhất 10 lần giữ; owner phân loại đúng hay nhầm. Quá một phần ba là nhầm thì không khuyên người dùng bật. Dưới 10 thì chưa kết luận. Điều 3 thử ở một repo mẫu, vì ở repo kit chỉ có fixture khớp vùng nhạy cảm.
- Antigravity: biến môi trường của nó chưa biết; để sau.

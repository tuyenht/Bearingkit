# Chuẩn bị phát hành: quét riêng tư, yêu cầu đăng, lịch sử git, hai PR Dependabot · 2026-12-24

Trạng thái: **hướng đã chốt 2026-12-25 (mục 179): giữ lịch sử, gói gọn trên nhánh `release`, commit mới dùng địa chỉ `noreply`; chưa đăng gì.** Dòng 4 và 5 của mục 5 đã xong (mục 178). Tệp này chỉ đọc và đề xuất: không đăng gói nào, không tạo tài khoản, không viết lại lịch sử, không đụng PR. Các dòng 2, 7, 8, 9 của mục 5 còn chờ owner.

## Tóm tắt một trang

| Câu hỏi | Trả lời |
|---|---|
| Có lộ khoá bí mật không? | **Không thấy.** Quét 825 commit và 3.573 phiên bản tệp của mọi nhánh và tag: không có khoá của nhà cung cấp, token, JWT hay khoá riêng. Sáu chỗ có dạng "địa chỉ kèm mật khẩu" đều là mẫu `localhost` trong fixture |
| Thông tin cá nhân thì sao? | Một địa chỉ thư thật nằm trong danh tính của 775 commit đã công khai, và một tên tài khoản Windows ở 8 tệp (7 tệp hiện tại, 1 chỉ còn trong lịch sử). Kết quả quét tên riêng và đường dẫn dự án khác **chỉ nằm trong báo cáo gửi owner**, không ghi ở đây |
| Đăng lên thư mục plugin của Anthropic được chưa? | Chưa thấy điều kiện chặn nào bị vi phạm trong các mục đã so. Nhưng bản hiện tại sẽ bị **giữ lại cho người duyệt**: 1.161 tệp (mức 512), hai tệp trên 256 KiB, một hook chạy tệp `.cjs`. Nên đăng từ một gói gọn |
| Đăng npm được chưa? | Tên `bearingkit` chưa ai đăng ký. Còn thiếu tài khoản có 2FA và quyết định có chở `evals` không (khoảng 79% dung lượng); lệnh `upstream-watch` sẽ hỏng khi cài từ npm |
| Có nên gộp lịch sử thành một commit? | **Khuyến nghị: giữ lịch sử hiện tại.** Gộp không rút lại được thứ đã công khai, lại làm các mã commit mà tài liệu trích dẫn (504 mã khác nhau) mất chỗ trỏ. Spec v2 §13 lúc đó ghi "publication from a squashed history", nên đổi câu đó là quyết định của owner (đã đổi, mục 179) |
| Hai PR Dependabot? | **Khuyến nghị: đóng cả hai.** PR 1 làm thay đổi chính bài đo; PR 2 làm fixture khác bản đã hiệu chỉnh |

**Owner cần quyết** (chi tiết ở mục 5): giữ hay gộp lịch sử; đăng từ gói gọn hay cả repo, và gói gọn nằm ở đâu; có ghi `version` cho thư mục plugin không; `evals` có vào gói npm không; đóng hai PR và tắt cập nhật bảo mật tự động của Dependabot; bật quét khoá bí mật; dùng địa chỉ `noreply` cho commit từ nay.

## 1. Quét riêng tư

### Cách quét

`scripts/privacy-scan.cjs` chỉ đọc. Nó quét nội dung mọi phiên bản tệp mà các nhánh với tới, đường dẫn, lời commit, tên người ghi commit, tên nhánh và tag. Nó in loại, đường dẫn, mã commit và số đếm, không in giá trị tìm thấy. Tên riêng cần tìm được đưa vào bằng một tệp nằm ngoài repo.

**Chỉ số đếm là đăng được, danh sách chỗ thì không:** repo công khai nên một đường dẫn kèm mã commit dẫn thẳng tới giá trị. Kết quả của lượt quét có `--names-file` là bản đồ tới tên riêng, phải để ngoài repo; script tự nhắc điều này khi chạy.

```
# mọi nhánh và tag trên máy
node scripts/privacy-scan.cjs
# phần đã công khai
node scripts/privacy-scan.cjs --refs --remotes=origin --refs --tags --tree origin/main
```

Mã thoát: 0 là không thấy gì chặn (script tự nhắc rằng các giới hạn bên dưới vẫn áp dụng), 1 là có dạng khoá bí mật hoặc tên riêng, 2 là không quét được (kể cả khi không có commit nào khớp, clone nông, hay danh sách tên rỗng). Trên repo này mã thoát là 1, do sáu mẫu `localhost` nêu dưới đây.

**Chứng minh quét được:** `tests/privacy-scan.test.cjs` dựng repo tạm, trồng một mẫu cho từng loại trong 20 loại rồi kiểm cả hai chiều: loại nào cũng bị tìm thấy, và không giá trị nào lọt ra màn hình. Nó cũng kiểm giá trị đã xoá khỏi cây, giá trị chỉ có trong commit gộp, trong lời commit, đường dẫn, tên nhánh, 44 cách viết khoá thường gặp (có nháy, không nháy, YAML, JSON, dòng chú thích, giữa dòng lệnh, trong địa chỉ web, sau chữ `Bearer`…), các cách nối chữ của một tên riêng, tệp UTF-16. Script không để biến môi trường `GIT_*`, cấu hình `diff.relative` và `diff.ignoreSubmodules`, commit bị thay thế hay cắt ghép làm sót lịch sử, và thoát 2 khi không quét đủ thứ được yêu cầu: clone nông, thiếu nội dung một tệp hoặc tệp quá lớn để đọc, tên ref mơ hồ hoặc không đúng y nguyên trong danh sách ref (kể cả khác chữ hoa, chữ thường), tag trỏ vào một tệp hay thư mục, danh sách tên không phải UTF-8. Mỗi chốt chặn được gỡ thử một lần và bài thử đều báo hỏng.

### Kết quả (2026-12-24, nhánh này ở `1ee191f`, `origin/main` ở `241ab35`; "trong cây" là cây của `1ee191f`; phiên khác đang push nên số commit còn tăng)

| Phạm vi | Commit | Phiên bản tệp | Dung lượng |
|---|---|---|---|
| Mọi nhánh và tag trên máy | 825 | 3.573 | 137,9 MB |
| Đã có trên GitHub (các nhánh `origin/*` và 8 tag) | 823 | 3.573 | 137,9 MB |

Số chỗ tìm thấy của từng loại bằng nhau ở hai phạm vi, nghĩa là **mọi loại phát hiện đều đã công khai**.

| Loại | Chỗ | Đánh giá |
|---|---|---|
| Khoá nhà cung cấp, token, JWT, khoá riêng, phép gán khoá (14 dạng) | 0 | Không thấy trong bất kỳ phiên bản nào |
| Địa chỉ kèm mật khẩu | 6 (2 giá trị) | Vô hại: đều là `env.example` của fixture, trỏ `localhost`. `evals/bench/review-03/{main,branch}` (`6e58937`), `evals/bench/review-04/{main,branch}` (`3c7b057`), `evals/bench/real-04/{main,branch}` (`9325257`) |
| Địa chỉ IP | 5 | `docs/handoff/2026-10-08-site-and-readme.md` (`d760e31`) ghi bản ghi DNS công khai của bearingkit.dev. `docs/compat/2026-09-23-bk-research-tool-claims.md` (`d864173`) và `docs/handoff/2026-09-26-p2-bk-build-guard.md` (`c2a484d`) là số phiên bản có dạng giống IP. `docs/handoff/2026-09-23.md` (`3876c32`, chỉ còn trong lịch sử) cũng là số phiên bản, của `language_server.exe`. Chỗ thứ năm là mẫu giả trong bài thử của chính script (`6123958`, chỉ còn trong lịch sử) |
| Thư điện tử trong tệp | 32 (26 giá trị) | Phần lớn là người bịa trong fixture và địa chỉ liên hệ công khai của dự án; một hộp thư cá nhân, nêu trong báo cáo riêng |
| Thư điện tử trong danh tính commit | 1 địa chỉ, 777 commit (775 đã công khai) | Địa chỉ thật của tác giả |
| Tên tài khoản Windows trong đường dẫn | 9 (2 giá trị) | Tên thật: 7 trong cây, 1 chỉ trong lịch sử, mức nhạy cảm thấp. Chỗ còn lại là mẫu giả trong bài thử của script (`6123958`, chỉ trong lịch sử) |
| Tên riêng, đường dẫn tới dự án khác | không ghi ở đây | Xem báo cáo gửi owner |

### Giới hạn

- Khớp dạng chưa phải bằng chứng là khoá thật; khoá có dạng lạ thì không bị phát hiện.
- Mật khẩu ngắn hơn 16 ký tự, hoặc không có cả chữ lẫn số, không bị coi là khoá khi gán cho biến; giá trị không nháy có `$` hay dấu phẩy, và giá trị có nháy mà chứa ngoặc, cũng vậy.
- Không bắt được: tệp UTF-16 không có hai byte đánh dấu ở đầu; tên riêng có dấu trong tệp mã hoá 8 bit kiểu cũ; địa chỉ IPv6; mật khẩu dưới 6 ký tự trong địa chỉ web; tên biến không nói nó là khoá (ví dụ `credential`); lời của tag nằm bên trong một tag khác, hoặc được git chép vào một commit gộp.
- Chỉ tìm được tên riêng đã liệt kê, kể cả khi các chữ nối bằng dấu cách, `%20`, `+`, dấu chấm, gạch nối, gạch dưới hay viết liền. Tên liệt kê dạng viết liền thì không bị tách ra; muốn tìm cả dạng tách thì ghi thêm một dòng. Ảnh và tệp nhị phân chỉ được đọc như văn bản.
- Không quét `refs/pull/*` trên GitHub, nội dung issue, PR, và log Actions.

### Trạng thái trên GitHub

Đọc bằng `gh` ngày 2026-12-24: repo công khai, 0 fork, 0 bản phát hành, 8 tag. Trong 14 ngày có 463 lượt clone từ 158 nguồn; một phần có thể là máy CI (chưa kiểm). `main` không được bảo vệ. API trả về `disabled` cho cả quét khoá bí mật lẫn chặn push có khoá, trong khi trang [Secret scanning](https://docs.github.com/en/code-security/concepts/secret-security/secret-scanning) nói repo công khai được quét tự động miễn phí; chưa rõ vì sao hai nguồn khác nhau, owner nên xem ở phần Settings.

## 2. Yêu cầu để đăng

Mọi trang dưới đây đọc ngày 2026-12-24.

### 2.1 Marketplace riêng của repo: đã chạy được

[Trang tham chiếu marketplace](https://code.claude.com/docs/en/plugins/marketplace-reference) đòi `name`, `owner`, `plugins`, và mỗi mục có `name`, `source`. `.claude-plugin/marketplace.json` có đủ. Người dùng tự thêm marketplace này, không cần nộp đơn. Vì không ghi `version`, bản cài đi theo mã commit; bài thử `tests/manifests.test.cjs` đang giữ đúng điều đó.

### 2.2 Thư mục plugin của Anthropic

Nộp qua cổng [claude.ai/directory/manage](https://claude.ai/directory/manage) theo trang [Submit](https://claude.com/docs/plugins/submit) và [Publish](https://claude.com/docs/directory/publish). Marketplace cộng đồng `claude-community` đã được đánh dấu `deprecated`, tức không nên dùng nữa ([nguồn](https://code.claude.com/docs/en/plugins/anthropic-marketplaces)). So với [danh sách kiểm trước khi nộp](https://claude.com/docs/plugins/pre-submission-checklist):

| Yêu cầu | Nếu thiếu | Repo hôm nay |
|---|---|---|
| Gói trả phí (Pro trở lên), GitHub nối với claude.ai | không nộp được | owner tự kiểm |
| `README.md` từ 40 từ; `LICENSE` hoặc trường `license` | chặn | **đạt** (MIT) |
| Không symlink, submodule, Git LFS; không tệp rác hệ điều hành | chặn hoặc cảnh báo | **đạt** |
| `.gitattributes` không có `export-ignore`, `export-subst`, `filter` | dừng kiểm | **chưa rõ**: ba thứ đó không có, nhưng trang cũng cấm "thuộc tính khác làm đổi nội dung tệp", mà `.gitattributes` có `*.ps1 text eol=crlf`. Bốn tệp `.ps1` đều ở `evals`, nên gói gọn có thể bỏ dòng này |
| Repo dưới 50 MiB nén và dưới 256 MiB khi giải nén, dưới 10.000 tệp và thư mục; mỗi tệp dưới 5 MiB | dừng kiểm | **đạt** (`git archive`: zip 3,9 MB, tar 11,2 MB; 1.161 tệp, 389 thư mục) |
| Không có thông tin đăng nhập thật trong bất kỳ tệp nào, kể cả tài liệu và ví dụ | chặn | **đạt theo bản quét ở mục 1**: chỉ có sáu mẫu `localhost` trong fixture ở `evals`, không phải thông tin thật. Công cụ của thư mục có báo nhầm các mẫu này không thì chưa kiểm; gói gọn không chở `evals` nên tránh được |
| Tối đa 512 tệp trong thư mục plugin | người duyệt xem | **thiếu**: 1.161 tệp (`evals` 722, `docs` 188, `skills` 123) |
| Tệp không phải ảnh hay font dưới 256 KiB | người duyệt xem | **thiếu**: `docs/autopilot/decisions.md` (705.018 byte), `docs/specs/2026-09-18-item-inventory.md` (464.346 byte) |
| Hook chỉ chạy shell đơn giản | người duyệt xem | **thiếu**: `hooks/hooks.json` chạy `node …/session-start.cjs`. Gói gọn cũng không tránh được mục này |
| `description`, `author`, `version` trong `plugin.json` | cảnh báo | **thiếu** `version`, có chủ ý |
| Biểu tượng PNG hoặc JPEG vuông 512–2048 px | cảnh báo (theo công cụ kiểm) | **thiếu**. Công cụ kiểm nói biểu tượng chỉ được lấy ở lần lưu đầu tiên, nên phải có **trước khi** tạo bản nháp |
| Địa chỉ hỗ trợ, tài liệu | [chính sách thư mục](https://support.claude.com/en/articles/13145358-anthropic-software-directory-policy) đòi có kênh hỗ trợ | có trang chủ và issue; `plugin.json` chưa có `supportUrl`, `documentationUrl` |
| Ít nhất ba ví dụ chạy được | chính sách thư mục | chưa đối chiếu README với yêu cầu này |
| Qua bản quét an ninh; README nói hết những gì plugin chạy, gửi, tải về | **bản nộp đầu trượt thì bị từ chối** | chưa đối chiếu README; hook mở phiên, `~/.bearingkit` và `upstream-watch` (có gọi mạng) phải được nêu rõ |
| Tên chưa có tổ chức khác dùng | chặn | chưa kiểm: chỉ cổng nộp kiểm được |
| Trả lời câu hỏi về dữ liệu; chọn bốn cam kết và thư liên hệ | không nộp được | owner làm lúc nộp |
| Chấp nhận Directory Terms | không nộp được | điều khoản **chưa đọc**; chỉ owner chấp nhận |

`claude plugin validate . --strict` (2.1.332) **thoát lỗi** vì ba cảnh báo: thiếu `version`, `CLAUDE.md` ở gốc không được nạp như ngữ cảnh của plugin, thiếu biểu tượng. Thêm `--profile directory` (kiểu kiểm dành cho thư mục) cũng cho các cảnh báo này. Trang [Publish](https://code.claude.com/docs/en/plugins/publish) nói nên bỏ `--strict` nếu cố ý không ghi `version`.

**Chỗ cần owner chọn, `version`:** trang nộp nói nếu `plugin.json` có `version` thì phải tăng ở mỗi bản. Không ghi thì chỉ bị cảnh báo. Khuyến nghị: giữ không ghi `version` ở repo này, và ghi `version` trong gói gọn dùng để đăng.

### 2.3 npm

Nguồn: [đăng gói công khai](https://docs.npmjs.com/creating-and-publishing-unscoped-public-packages), [2FA khi đăng](https://docs.npmjs.com/requiring-2fa-for-package-publishing-and-settings-modification), [trusted publishing](https://docs.npmjs.com/trusted-publishers), [luật gỡ gói](https://docs.npmjs.com/policies/unpublish).

| Yêu cầu | Repo hôm nay |
|---|---|
| Tên chưa bị dùng | `registry.npmjs.org/bearingkit` trả 404: chưa ai đăng ký. npm vẫn có thể từ chối tên |
| Tài khoản có 2FA, hoặc token được phép bỏ qua 2FA | **thiếu**, owner tự tạo |
| `name`, `version`, giấy phép, `bin` | **đạt**; `version` đang là 0.1.0 |
| Trusted publishing: npm ≥11.5.1, Node ≥22.14, quyền `id-token: write` | **thiếu** workflow đăng. Cấu hình mới mặc định chỉ cho `npm stage publish`; muốn `npm publish` thẳng thì phải bật riêng |
| `repository.url` khớp đúng địa chỉ GitHub | đang ghi tắt `github:tuyenht/Bearingkit`; nên ghi địa chỉ đầy đủ (dạng tắt có được nhận không: chưa kiểm) |
| Cấu hình trusted publishing phải có lần đăng thành công trong 2 ngày | chỉ tạo khi sẵn sàng đăng |

Chạy thử đóng gói (`pnpm pack --dry-run`, không đăng): **872 tệp, 4,06 MB**. Các chỗ hở:

1. `evals/bench` chiếm 662 tệp, 3,23 MB (khoảng 79%). Bỏ nó khỏi gói thì phải bỏ hoặc báo rõ hai lệnh `bench` và `evals` ở bản npm.
2. `upstream/sources.json` không có trong `files`, mà `scripts/upstream-watch.cjs:332` đọc nó: `bearingkit upstream-watch` sẽ hỏng khi cài từ npm (suy từ mã, chưa chạy). `scripts/bench.cjs:61` cũng đọc tệp này.
3. `CHANGELOG.md` và `PROVENANCE.md` không có trong gói.
4. **Đừng đóng gói từ một checkout đang dùng.** `files` có `evals`, nên `evals/results/` (bị git bỏ qua, chứa dữ liệu thô của phiên đo) có thể lọt vào gói. Bản kiểm độc lập thấy đúng vậy trên một gói thu nhỏ cùng cấu hình; lần chạy ở đây dùng bản sạch nên không thấy.
5. Máy này không có `npm`, nên việc đăng nên chạy trên CI, cũng là nơi luôn có checkout sạch.

**Không sửa được sau khi đăng:** một cặp `tên@phiên bản` đã dùng thì không bao giờ dùng lại được. Gỡ dễ chỉ trong 72 giờ đầu và khi chưa có gói nào phụ thuộc.

### 2.4 Khuyến nghị cách đăng

**Khuyến nghị: đăng cả hai nơi từ một gói gọn dựng bằng script**, gồm `skills`, `agents`, `hooks`, `scripts`, `bin`, `upstream/sources.json`, các manifest, `LICENSE`, `NOTICE` và README. Gói này ở dưới 512 tệp, không mang `docs` và `evals`, nên cũng không chở theo ghi chép nội bộ. Thư mục plugin chỉ đọc từ một nhánh hoặc tag trên GitHub, nên gói phải được commit ở đâu đó: *đề xuất* nhánh `release` riêng trong repo này, chỉ script ghi vào. Đánh đổi: thêm một bước dựng và một bài thử so gói với repo. Đã loại: một repo thứ hai (thêm một nơi phải giữ đồng bộ); đăng thẳng cả repo (luôn bị giữ ở mức số tệp, và người cài tải cả bộ đo); xoá `docs` và `evals` khỏi repo (mất bằng chứng).

## 3. Lịch sử git: gộp hay giữ

### Khuyến nghị: giữ lịch sử hiện tại

- **Không có khoá bí mật để xoá.** Đó là lý do chính đáng nhất cho việc viết lại, và nó không có ở đây.
- **Gộp không thu hồi được gì.** [GitHub ghi rõ](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/removing-sensitive-data-from-a-repository): dữ liệu còn trong các bản clone, fork, trang xem theo mã commit và tham chiếu của PR; bộ phận hỗ trợ chỉ giúp xoá dữ liệu nhạy cảm. Repo đã được clone.
- **Gộp làm đứt bằng chứng.** Tài liệu và mã nhắc commit 3.712 lần, 504 commit khác nhau, trong đó 422 nằm trên `main` (đếm chuỗi 7–40 ký tự hex khớp một commit có thật, trong các tệp md, cjs, json, yml, html được theo dõi). Gộp `main` làm 422 mã đó mất chỗ trỏ; xoá nhánh và tag cũ thì mất nốt phần còn lại.
- **Đánh đổi:** địa chỉ thư và tên tài khoản cũ vẫn xem được trong lịch sử. Giảm về sau bằng cách sửa các tệp đang sống và dùng địa chỉ `noreply` của GitHub cho commit mới.

Đã loại: gộp thành một commit (các lý do trên); dùng `git filter-repo` chỉ để thay tên và địa chỉ (vẫn đổi mọi mã commit từ chỗ sửa đầu tiên, vẫn không thu hồi được bản đã clone).

### Nếu gộp thì chuyện gì xảy ra

| Đối tượng | Hậu quả | Cách biết |
|---|---|---|
| Plugin Claude Code đang theo `main` | **Vẫn cập nhật được**: marketplace được clone lại, plugin chuyển sang mã mới | đo trong cấu hình cô lập với một repo mẫu, 2.1.332 |
| Bản clone cập nhật bằng `git pull --ff-only` | **Hỏng** ("Not possible to fast-forward"); phải clone lại | đo |
| `bearingkit update` từ bản clone | in dấu `!` rồi chạy tiếp với bản cũ, dễ bị bỏ sót | đọc `scripts/activation.cjs:442` |
| Dự án Antigravity đã `activate` | giữ bản chép cũ cho tới khi clone lại và cập nhật | suy từ mã |
| Nhánh đang mở và các worktree | mất gốc chung với `main`, phải chuyển từng nhánh sang | suy từ cách git hoạt động |
| Hai PR Dependabot | phải đóng; `refs/pull/*` vẫn giữ commit cũ | tài liệu GitHub |
| Mã commit trong tài liệu | không còn trong lịch sử mới; 15 liên kết `blob/main` vẫn sống | đếm |
| `tests/plan-run.test.cjs:55-61` | hỏng **nếu xoá cả** nhánh `p5b-bk-plan` và tag `p5b-plan-01-record`, nơi giữ các commit đã khoá. Chỉ gộp `main` thì không hỏng | đọc mã, `git branch --contains` |

### Các bước, nếu owner vẫn chọn gộp

Chưa bước nào được chạy. Bước 5 là chỗ không quay lại hoàn toàn được với người ngoài.

1. **Dừng ghi:** không phiên nào còn mở; mọi nhánh cần giữ đã gộp hoặc ghi lại.
2. **Sao lưu hai bản:** `git clone --mirror`, và `git bundle create … --all` ở một nơi khác; thử khôi phục từ bundle rồi so danh sách nhánh, tag. Đẩy bản mirror lên một repo **riêng tư** để giữ mã commit cũ tra được.
3. **Dựng commit mới trên nhánh mồ côi** với cây tệp giống hệt `main`; `git diff main` phải rỗng.
4. **Sửa phần sẽ hỏng:** bài thử `plan-run`, `fetch-depth`, và một ghi chú nói mã commit cũ tra ở đâu. Chạy đủ bộ kiểm thử và quét riêng tư trên lịch sử mới.
5. **Owner đẩy đè `main`** và xử lý nhánh, tag cũ. Luật hiện tại cấm phiên làm việc này.
6. **Báo người dùng:** README và CHANGELOG ghi "clone lại"; đóng hai PR; chỉ liên hệ GitHub Support nếu có dữ liệu nhạy cảm thật.
7. **Kiểm sau:** cài mới, cập nhật từ bản cũ, CI xanh.

**Đường lùi:** đẩy lại `main`, nhánh và tag từ bundle ở bước 2. Mã commit cũ sống lại nguyên vẹn vì nội dung không đổi. Người đã clone bản gộp lại phải clone thêm lần nữa.

## 4. Hai PR Dependabot

Cả hai đổi một dòng: `next` 15.1.0 → 15.5.29.

| PR | Tệp | Ảnh hưởng tới phép đo | Khuyến nghị |
|---|---|---|---|
| 1 | `evals/bench/review-04/main/package.json` | **Làm hỏng bài đo.** `branch/package.json` vẫn ghi 15.1.0, nên diff đưa cho AI rà sẽ có thêm một dòng **hạ cấp** `next`: một lỗi mới không có trong bản đăng ký | **Đóng** |
| 2 | `evals/bench/review-03/main/package.json` | Diff không đổi vì nhánh không có `package.json`, nhưng fixture khác bản đã hiệu chỉnh. `real-04`, bản chép khoá bằng sha256 của nó, không bị đụng, nên hai bản sẽ lệch nhau | **Đóng** |

Kết quả đã ghi không mất hiệu lực; chỉ các lượt chạy sau khi gộp sẽ khác điều kiện. Các fixture này không được cài hay chạy như ứng dụng, và kit không có phụ thuộc nào, nên cảnh báo không phải lỗ hổng của người dùng kit.

**Để không tái diễn:** tắt "Dependabot security updates" trong Settings (owner). Cách khác là `ignore` trong `dependabot.yml`; đừng dựa vào `exclude-paths` cho cập nhật bảo mật khi chưa thử ([trang tuỳ chọn](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-options-reference)).

## 5. Owner cần quyết

| # | Việc | Khuyến nghị |
|---|---|---|
| 1 | Giữ hay gộp lịch sử (đổi câu trong spec v2 §13 nếu giữ) | Giữ (đã chốt, mục 179) |
| 2 | Xử lý các phát hiện trong báo cáo riêng | Sửa các tệp đang sống, qua phiên điều phối |
| 3 | Địa chỉ thư cho commit mới | Dùng địa chỉ `noreply` của GitHub (đã chốt, mục 179) |
| 4 | Quét khoá bí mật và chặn push có khoá | Bật cả hai |
| 5 | PR 1 và 2; cập nhật bảo mật tự động của Dependabot | Đóng cả hai; tắt |
| 6 | Đăng từ gói gọn hay cả repo; gói gọn nằm ở đâu | Gói gọn, trên nhánh `release` do script ghi (đã chốt, mục 179) |
| 7 | `version` | Không ghi ở repo; ghi trong gói gọn |
| 8 | `evals` trong gói npm | Không chở |
| 9 | Tài khoản npm có 2FA; đọc và chấp nhận Directory Terms | Chỉ owner làm được, khi tới lúc đăng |

## 6. Chưa kiểm

- Chưa chạy nút **Validate** của cổng nộp plugin (cần đăng nhập), nên kết luận ở 2.2 dựa trên tài liệu và công cụ dòng lệnh.
- Chưa cài thử kit từ một gói npm thật.
- Chưa đối chiếu README với toàn bộ chính sách thư mục (chính sách riêng tư, tài khoản thử, tài liệu gỡ lỗi; có mục có thể không áp dụng).
- Phép đo ở mục 3 dùng một repo mẫu, chưa dùng chính repo này.

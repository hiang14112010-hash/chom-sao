# Web hiệu ứng tay AR — "Màng · Tan biến · Thiên hà"

Ngày: 2026-12-14

## 1. Ý đồ

Một trang web mở trên điện thoại (camera trước, màn hình dọc). Người dùng dùng tay
để tạo hiệu ứng lên chính mình, quay lại thành video để đăng story/TikTok.

Lý do làm: có một video viral (web của người khác, tay xoè thì hạt lấp lánh bám tay,
nắm tay thì hạt tụ thành đồ Noel). Mục tiêu là làm ra thứ **nhìn qua là thấy hơn hẳn**:
đẹp hơn, mượt hơn, nhiều chuyển động hơn, và có ý tưởng khác chứ không chép.

Bản gốc chỉ "thêm đồ vật lên màn hình". Bản này **biến đổi chính người dùng và thế giới
quanh tay**: kéo màng nhìn thấy thế giới khác, tan biến thành bụi, cầm thiên hà trên tay.

## 2. Mục tiêu / không làm / thất bại

**Mục tiêu**
- 3 chế độ: Màng, Tan biến, Thiên hà. Đổi bằng ký hiệu tay, có chuyển cảnh liền mạch.
- Mượt: render 60 fps, tracking tay không giật (có làm mượt), trên iPhone đời gần đây
  và Android tầm trung.
- Quay video ngay trong web, video sạch (không UI thừa, không tiếng), lưu vào máy.
- 3 giây đầu của video phải "wow".

**Không làm**
- Không chủ đề Noel/Tết, không hình đồ vật tụ hạt kiểu bản gốc.
- Không backend, không tài khoản, không lưu gì lên server.
- Không app native, không filter TikTok/Snap.

**Thất bại dù chạy được**
- Giật/lag hơn bản gốc.
- Đổi chế độ nhầm khi đang chơi.
- UI rối, che mặt, lọt vào video.

## 3. Ràng buộc

- Camera trên web bắt buộc HTTPS. Sản phẩm là web tĩnh, deploy lên host HTTPS miễn phí
  (chọn nơi lúc deploy, hỏi người dùng lúc đó).
- Mọi xử lý chạy trên máy người dùng (MediaPipe WASM + GPU). Model tải từ CDN lần đầu.
- iOS Safari: cần chạm để bắt đầu (bật camera + âm thanh), MediaRecorder xuất MP4.
- Người dùng chính dùng iPhone (thấy từ video quay màn hình).

## 4. Các hướng đã cân nhắc

| Hướng | Được | Mất |
|---|---|---|
| **Web: Three.js + MediaPipe Tasks Vision** (chọn) | Gửi link là chạy, tự do shader/vật lý, cử chỉ tuỳ ý | Phải tự tối ưu hiệu năng trên điện thoại |
| Filter TikTok Effect House / Snap Lens Studio | Tracking sẵn, phân phối trong app | Giới hạn shader/vật lý, không làm được màng mô phỏng, chỉ chạy trong app đó |
| App native (iOS/Android) | Hiệu năng cao nhất | Phải cài app, lâu, không đúng yêu cầu "bản web" |

Người dùng chọn bản web; phần kỹ thuật giao cho builder → chọn Three.js + MediaPipe.

## 5. Trải nghiệm (đã chốt với người dùng)

### 5.1 Đổi chế độ — ký hiệu riêng, giữ 0.7 s (người dùng chọn kiểu A)
| Ký hiệu (giữ ~0.7 s, có vòng sáng chạy đầy quanh tay) | Kết quả |
|---|---|
| ☝️ một ngón | Chế độ ① Màng |
| ✌️ hai ngón | Chế độ ② Tan biến |
| 🤟 "I love you" | Chế độ ③ Thiên hà |
| 👎 giữ 1 s | Bật/tắt quay video |

Thả ký hiệu trước khi vòng đầy → huỷ, không đổi gì.

### 5.2 Chế độ ① Màng
- Mỗi đầu ngón (chỗ vân tay) có chấm sáng bám theo.
- **Một tay**: màng nhỏ căng giữa các đầu ngón đang xoè (như màng chân vịt).
- **Hai tay**: chụm đầu ngón lại gần nhau rồi kéo ra → màng lớn căng giữa 10 đầu ngón.
  (Người dùng để builder chọn; builder chọn kiểu "C": một tay ra màng nhỏ, hai tay gần thì
  nhập thành màng lớn.)
- Nhìn **qua màng** thấy hiệu ứng; ngoài màng là camera thường.
- Màng có vật lý: rung, gợn sóng khi kéo nhanh; viền ánh cầu vồng kiểu bong bóng xà phòng.
- Kéo quá giãn/quá nhanh → màng rách thành hạt bay ra, sau đó có thể tạo màng lại.
- **Đổi hiệu ứng**: chạm đầu ngón cái vào đầu ngón giữa → hiệu ứng mới lan ra từ chỗ chạm
  như gợn nước.
- Danh sách hiệu ứng (theo thứ tự): Holo cầu vồng, Đen trắng phim cũ (hạt nhiễu),
  Ảnh nhiệt, X-quang (âm bản + viền), Matrix ASCII, Pixel 8-bit, Glitch lệch màu,
  Truyện tranh chấm bi, Nhìn đêm, Kính vạn hoa.

### 5.3 Chế độ ② Tan biến
- Tách người khỏi nền (segmentation). Người được vẽ lại bằng hạt bám theo pixel thật.
- **Vẫy tay** qua đâu thì phần cơ thể chỗ đó bị thổi tan thành bụi bay theo hướng tay.
- **Nắm chặt rồi bung xoè mạnh** (thay cho búng tay, vì búng tay khó nhận bằng camera)
  → toàn thân tan dần từ vai lan lên mặt.
- **Vỗ tay** (hai lòng bàn tay chạm nhau nhanh) → bụi bay ngược về, ghép lại thành người.
- Chỗ người đã tan: hiển thị nền (xem mục 7, quyết định của builder).

### 5.4 Chế độ ③ Thiên hà
- Xoè tay: ngân hà xoắn ốc 3D xoay trên lòng bàn tay, nghiêng theo tay.
- Nắm lại: ngân hà sụp thành hố đen, bẻ cong (lensing) hình camera quanh tay — mặt ở gần bị
  hút méo vào; có đĩa bồi tụ sáng.
- Xoè bung mạnh: Big Bang, sao bay đầy màn hình, rồi ngân hà mới hình thành lại trên tay.

### 5.5 Chuyển cảnh giữa chế độ
- Màng → Tan biến: màng rách, mảnh vụn bay vào người, người bắt đầu tan.
- Tan biến → Thiên hà: bụi của người xoáy về lòng bàn tay thành ngân hà (người ghép lại sau).
- Thiên hà → Màng: Big Bang, sao bay ra rồi tụ lại thành chấm sáng ở đầu ngón.
- Các cặp còn lại (ngược chiều): builder làm chuyển cảnh tương tự, ngắn ≤ 1 s.

### 5.6 Chung
- Bloom/phát sáng cho hạt; hạt có đuôi mờ; tối nhẹ viền màn hình (vignette).
- Âm thanh tự tổng hợp bằng WebAudio (không dùng nhạc có bản quyền): "vút", "lách tách",
  ngân nhẹ khi đổi chế độ.
- Quay video: chỉ hình (không tiếng, xem 6c), lưu vào Ảnh qua share sheet iOS.
  Khi quay, ẩn mọi UI trừ chấm đỏ nhỏ (chấm đỏ không lọt vào video).
- Màn mở đầu: nút "Bắt đầu" + bảng ký hiệu tay ngắn gọn. Lần đầu vào mỗi chế độ hiện gợi ý
  nhỏ vài giây rồi ẩn.

## 6. Kỹ thuật (quyết định của builder)

- Vite + TypeScript, Three.js, `@mediapipe/tasks-vision`. Build ra file tĩnh.
- MediaPipe: `GestureRecognizer` (2 tay, có sẵn landmarks + nhãn Pointing_Up/Victory/
  ILoveYou/Thumb_Down/Closed_Fist/Open_Palm), `ImageSegmenter` (selfie) chỉ bật ở chế độ
  Tan biến để tiết kiệm. GPU delegate.
- Detection ~30 lần/s, render 60 fps; làm mượt landmark bằng One Euro filter + nội suy.
- Hạt chạy trên GPU (GPGPU ping-pong texture hoặc tính trong vertex shader), không cập nhật
  từng hạt bằng JS.
- Màng: lưới lò xo (Verlet) ~24×24, biên ghim vào đường cong qua các đầu ngón; fragment
  shader lấy texture camera áp hiệu ứng; viền iridescent theo độ dày giả lập.
- Hố đen: shader biến dạng toạ độ texture camera quanh tâm tay.
- Tự hạ chất lượng (số hạt, độ phân giải bloom) khi fps tụt.

## 6b. Quyết định thêm của builder (sau vòng đọc thử)

- **Bắt đầu quay**: chạm nút ⏺ hoặc giữ 👎 1 s → đếm ngược 3-2-1 rồi mới ghi, nên video
  không mở đầu bằng 👎. Khi bắt đầu ghi có một hiệu ứng "mở màn" ngắn (hạt sáng quét
  ngang) để 3 giây đầu có điểm nhấn.
- **UI không lọt vào video**: chỉ canvas WebGL được ghi. Vòng sáng giữ ký hiệu, chấm đỏ,
  gợi ý nằm ở lớp HTML phía trên, người dùng vẫn thấy khi quay nhưng video thì không có.
- **Thứ tự hạ chất lượng khi tụt fps**: segmentation chạy thưa hơn → bớt hạt → hạ độ phân
  giải bloom → tắt đuôi hạt. Ưu tiên giữ mượt hơn giữ chi tiết.
- **Định dạng video**: ưu tiên MP4 (iOS Safari, Chrome mới đều hỗ trợ), WebM chỉ là
  phương án dự phòng.
- **Mốc so sánh**: video gốc (25 s, quay màn hình iPhone) đã có; mượt tối thiểu phải bằng
  nó, mục tiêu hơn rõ.
- **Duyệt mockup**: người dùng tự duyệt.

## 6c. Người dùng chốt (vòng hỏi sau đọc thử)

- **Máy**: iPhone 14 (Safari). Đây là thiết bị chuẩn để canh hiệu năng: 60 fps trên iPhone 14.
- **Video chỉ cần lưu vào máy** (Ảnh), người dùng tự đăng/ghép sau. Lưu qua share sheet iOS
  → "Lưu video".
- **Video không có tiếng**: không thu mic, không ghi âm thanh hiệu ứng vào video (người dùng
  tự ghép nhạc). Không cần xin quyền micro.
- Âm thanh hiệu ứng vẫn phát lúc chơi cho vui, có nút tắt (quyết định của builder).
- **Dựng máy, dùng cả hai tay** (người dùng chốt). Hai tay là cách chơi chính: màng lớn
  10 ngón, vỗ tay ghép người. Vẫn giữ đường một tay cho chắc (màng nhỏ một tay, giữ ✊ 1 s
  để ghép người) vì khi một tay ra khỏi khung hình thì vẫn chơi tiếp được.
- Vì dựng máy, tay ở xa camera hơn (~40–80 cm): ngưỡng nhận cử chỉ canh theo khoảng cách đó.

## 6d. Phong cách (người dùng chốt sau bản phác thảo)

Tham chiếu: `phac-thao/4-chom-sao-chi-hieu-ung.png`.

- **Chòm sao, chỉ có hiệu ứng.** Camera giữ màu thật: không phủ màu, không vignette,
  không chữ, không nút trên màn hình chơi.
- Đầu ngón: sao 4 cánh lõi trắng, quầng vàng hổ phách. Khớp tay: sao nhỏ. Xương tay: nét
  mảnh vàng nhạt có quầng → bàn tay thành một chòm sao.
- Hiệu ứng phải đọc rõ trên phòng sáng: lõi trắng + quầng ấm, không chỉ cộng sáng (additive)
  — cần một lớp quầng đậm hơn để không bị chìm trên nền sáng.
- Vòng giữ ký hiệu: vòng chia độ thiên văn (vạch chia + 12 sao), giữ tới đâu sao sáng tới đó.
- Màu theo chế độ: Màng ánh ngọc trai, Tan biến vàng hổ phách, Thiên hà tím than + xanh lam.
- **Báo trạng thái bằng hiệu ứng, không bằng chữ:**
  - Đổi chế độ: sao vẽ nhanh một chòm biểu tượng của chế độ mới (≈1 s) rồi tan; có trong video.
  - Bắt đầu quay: 3 sao trên đầu ngón cái sáng lần lượt (thay 3-2-1).
  - Đang quay: chấm đỏ rất nhỏ ở góc, lớp HTML, không vào video.
  - Màn đầu: duy nhất một nút "Bắt đầu" (iOS bắt buộc chạm để bật camera); sau đó không còn chữ.
  - Nút tắt âm thanh: không có; âm thanh hiệu ứng mặc định tắt? → builder: để bật, chạm 2 lần
    vào màn hình để tắt/bật.

## 7. Để lại cho builder
- Số hạt cụ thể, màu sắc, thời lượng animation, tham số vật lý.
- Nền ở chỗ người đã tan: builder chọn cách lấp (ví dụ chụp nền lúc người không che, hoặc
  làm mờ/tối thành khoảng không có sao).
- Ngưỡng nhận vỗ tay, chạm ngón, bung tay.
- Nơi deploy (hỏi người dùng lúc deploy).

## 8. Bước tiếp theo
Trước khi code thật: làm **mockup trên trình duyệt** cho người dùng xem phong cách (màu,
glow, UI, cách vòng sáng giữ ký hiệu trông thế nào), rồi mới lên kế hoạch và code.

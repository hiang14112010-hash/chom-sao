# Chòm Sao v2 — Hệ Mặt Trời, Thiên hà điện ảnh, icon trên mặt

Ngày: 2026-12-15. Thay thế các phần tương ứng trong `design.md`; phần không nhắc ở đây giữ nguyên.

## 1. Vì sao làm lại

Người dùng thử v1 trên iPhone: nhìn **thô, sơ sài**, nhất là Thiên hà và chuyển cảnh. Mốc chất lượng mới
là video tham chiếu hệ mặt trời điện ảnh mà người dùng gửi: hành tinh 3D có bề mặt thật, Mặt Trời rực
sáng có quầng, quỹ đạo mảnh nghiêng, vành đai tiểu hành tinh 3D, tinh vân phía sau, và khi lại gần một
hành tinh thì hiện **thông số khoa học bằng chữ mảnh** (ký hiệu ♂ ♃ ♄, trục quay, θ, T, a, P, ø, g, số mặt trăng).

## 2. Chốt với người dùng

| Thay đổi | Chi tiết |
|---|---|
| Bỏ chế độ **Tan biến** | Xoá khỏi web. |
| Ký hiệu mới | ☝️ **Màng** · ✌️ **Hệ Mặt Trời** (mới) · 🤟 **Thiên hà** (làm lại). 👎 vẫn là quay video. |
| **Hệ Mặt Trời** | Chụm ngón cái + trỏ vào hành tinh → nhặt lên, hành tinh to ra và bám tay, hiện thông số. **Vung tay rồi thả** → hành tinh bay; đập vào hành tinh khác → **vỡ tung**. Vài giây sau hành tinh mọc lại trên quỹ đạo. Thả nhẹ → bay về quỹ đạo. |
| **Thiên hà** | Giữ, nâng lên chất lượng điện ảnh như video mẫu. |
| **Màng** | **Không tự rách khi kéo dài.** Chỉ khi chụm hai tay lại sát nhau thì màng mới khép/vỡ. |
| **Nền** ở Hệ Mặt Trời & Thiên hà | Camera tối còn ~20%, phủ dải Ngân Hà và sao lên (người dùng chọn B). |
| **Icon trên mặt** | Builder tự chọn (người dùng giao). |
| **Ảnh bề mặt** | Người dùng gửi bộ bản đồ 2:1 (Solar System Scope, CC BY 4.0) → `public/textures/`. Ghi nguồn trong README. |

## 3. Hệ Mặt Trời

**Cảnh**: 3D phối cảnh (PerspectiveCamera), mặt phẳng quỹ đạo nghiêng ~65° như video mẫu, tâm ở giữa màn
hình hơi thấp, vừa khít bề ngang màn hình dọc. Khoảng cách và kích thước **không theo tỉ lệ thật** (nén
để nhìn đủ 8 hành tinh), nhưng thứ tự, màu, độ nghiêng trục và vận tốc quỹ đạo tương đối giữ đúng tinh thần.

- **Mặt Trời**: quả cầu bản đồ `sun.webp` cuộn chậm, quầng corona động (shader nhiễu), lớp phát sáng mềm
  nhiều tầng; là nguồn sáng cho các hành tinh.
- **Hành tinh**: cầu có bản đồ bề mặt, chiếu sáng từ Mặt Trời (mặt tối thật sự tối, có viền khí quyển cho
  Trái Đất, Sao Kim, Sao Hải Vương, Sao Thiên Vương). Trái Đất: đèn thành phố `earth_night` ở mặt tối.
  Sao Kim: lớp khí quyển `venus_atmosphere`. Sao Thổ: vành `saturn_ring.png` có trong suốt + bóng.
  Mỗi hành tinh tự quay theo trục nghiêng thật (θ).
- **Quỹ đạo**: elip mảnh, mờ.
- **Vành đai tiểu hành tinh**: vài trăm viên đá 3D (instanced) giữa Sao Hỏa và Sao Mộc, tự xoay.
- **Nền**: camera ×0.2 + `milky_way.webp` + `stars.webp` (hoà sáng), sao lấp lánh nhẹ.

**Tương tác**
- *Nhặt*: khoảng cách đầu ngón cái–trỏ < 0.25 cỡ bàn tay = đang chụm. Chụm khi điểm chụm nằm trong vùng
  hành tinh (bán kính trên màn hình + 40 px) → nhặt hành tinh gần nhất. Hành tinh to dần tới ~30% bề ngang
  màn hình trong 300 ms, bám theo điểm chụm (có độ trễ mềm), vẫn tự quay.
- *Thông số* (vẽ trong WebGL nên **có trong video**, giống video mẫu): ký hiệu + tên tiếng Việt, mũi tên
  trục quay và cung góc θ quanh hành tinh, vòng xích đạo, dòng chữ `θ = 23.4°  T = 23.93 h`, góc dưới
  `a = 1.00 AU · P = 365.26 d · ø = 12,742 km · g = 9.81 m/s² · ☾ × 1`. Chữ hiện dần từng dòng.
- *Thả*: tốc độ tay lúc thả > ngưỡng → **ném**: bay theo vận tốc tay, Mặt Trời kéo cong nhẹ đường bay, để
  lại vệt sáng. Thả chậm → bay về chỗ của nó trên quỹ đạo (~700 ms).
- *Va chạm*: hành tinh bay chạm hành tinh khác (khoảng cách tâm < tổng bán kính) → cả hai vỡ: chớp sáng,
  sóng xung kích hình vòng, mảnh vỡ mang màu bề mặt văng ra, bụi lửa. Bay vào Mặt Trời → bị nuốt, Mặt Trời
  loé lên. Bay ra ngoài màn hình → biến mất. Mọi hành tinh mất đi đều **mọc lại** sau 3 s ở quỹ đạo của nó.
- Hai tay đều nhặt được (mỗi tay một hành tinh).

## 4. Thiên hà (làm lại)

- Đĩa thiên hà 3D ~60k hạt: lõi vàng trắng rực, tay xoắn xanh lam, **dải bụi tối** chạy dọc tay xoắn,
  các đốm tinh vân hồng (vùng hình thành sao), quầng sáng mềm ở lõi, sao lẻ quanh đĩa.
- Nằm trên lòng bàn tay, nghiêng theo tay, quay chậm. Nền giống Hệ Mặt Trời.
- Nắm tay → co lại thành **hố đen**: đĩa bồi tụ 3D mỏng, phía quay về người xem sáng hơn, vòng photon,
  bẻ cong ánh sáng (giữ hiệu ứng v1). Bung tay → Big Bang → thiên hà mới hình thành.

## 5. Chuyển cảnh (làm lại, ~1 s, có trong video)

- Vào/ra Hệ Mặt Trời và Thiên hà: **lao qua không gian**: sao kéo thành vệt sáng hướng tâm, cảnh mới bay ra
  từ chiều sâu; nền camera tối dần / sáng dần.
- Hệ Mặt Trời → Thiên hà: hệ thu nhỏ thành một chấm sáng, chấm đó thành lõi thiên hà.
- Thiên hà → Hệ Mặt Trời: lao vào một ngôi sao, ngôi sao bung thành Mặt Trời.
- Về Màng: sao hội tụ về đầu ngón tay rồi màng mọc ra.
- Hình chòm sao của chế độ mới vẫn hiện (giữ v1).

## 6. Màng

- Bỏ rách do kéo dài/kéo nhanh. Màng hai tay chỉ khép lại khi các đầu ngón hai tay chạm nhau lần nữa:
  màng co về chỗ chạm, vỡ thành hạt lấp lánh.

## 7. Icon trên mặt (builder chọn)

MediaPipe FaceLandmarker, vẽ trong WebGL (có trong video), bám đầu và nghiêng theo đầu:
- **Màng**: kính visor dải ngang qua mắt, mặt kính ánh cầu vồng màng xà phòng.
- **Hệ Mặt Trời**: 3 hành tinh tí hon (Trái Đất, Sao Thổ, Sao Hỏa) quay quanh đầu như vương miện, có quỹ đạo
  mảnh; khi đi ra sau đầu thì mờ đi.
- **Thiên hà**: tàn nhang là các vì sao lấp lánh trên hai má, một chòm sao nhỏ trên trán, thỉnh thoảng một
  vệt sao băng ngang trán.
Nhận diện mặt chạy cách 1 lần nhận diện tay để giữ mượt.

## 8. Kỹ thuật (builder)

- Cảnh 3D dùng PerspectiveCamera riêng, vẽ sau nền camera, trước bàn tay chòm sao.
- Bản đồ tải lười khi vào chế độ lần đầu (không làm chậm lúc mở web).
- Logic thuần có test: nhận chụm/nhặt/thả/ném, quỹ đạo, va chạm, mọc lại, dữ liệu thông số, màng khép.
- Ảnh chụp e2e cho Hệ Mặt Trời (tổng quan, đang cầm Trái Đất, đang nổ), Thiên hà, icon mặt (mặt giả).
- 60 fps trên iPhone 14 vẫn là mục tiêu; thang giảm chất lượng thêm: số đá vành đai, số hạt thiên hà.

## 9. Camera góc rộng (người dùng chọn A)

iPhone 14 camera trước không có ống 0.5×. Lấy **toàn bộ cảm biến 4:3** (yêu cầu tỉ lệ 4:3, độ phân giải
cao nhất ~1440×1920 dọc / 1920×1440) để có góc nhìn rộng nhất, giống nút "mở rộng" khi selfie, và cắt
ít nhất có thể khi lấp màn hình dọc. Không có camera sau, không có công tắc.

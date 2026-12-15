# Chòm Sao

Web hiệu ứng tay cho iPhone: tay thành chòm sao, ba chế độ **Màng · Hệ Mặt Trời · Thỏ**, icon trên mặt, quay video ngay trong web.

## Dùng

1. Dựng điện thoại, camera trước (góc rộng nhất), đứng cách 40–80 cm, để cả hai tay trong khung.
2. Mở link (phải là `https://`), bấm **Bắt đầu**, cho phép Camera.

| Ký hiệu tay | Làm gì |
|---|---|
| ☝️ giữ 0.7 giây | Chế độ **Màng** |
| ✌️ giữ 0.7 giây | Chế độ **Hệ Mặt Trời** |
| 🤟 giữ 0.7 giây | Chế độ **Thỏ** |
| 👎 giữ 1 giây | Bắt đầu quay (3 sao trên ngón cái đếm ngược) / dừng quay |
| Chạm 2 lần vào màn hình | Tắt / bật âm thanh hiệu ứng |

**Màng**: xoè một tay có màng nhỏ giữa các đầu ngón; chụm đầu ngón hai tay rồi kéo ra được màng lớn — kéo xa bao nhiêu cũng không rách. Chạm đầu ngón hai tay vào nhau lần nữa thì màng khép lại. Chạm ngón cái vào ngón giữa để đổi hiệu ứng (holo, đen trắng, ảnh nhiệt, X-quang, Matrix, 8-bit, glitch, truyện tranh, nhìn đêm, kính vạn hoa).

**Hệ Mặt Trời**: chụm ngón cái + trỏ vào một hành tinh để nhặt lên — hành tinh to ra, bám tay, hiện thông số. Vung tay rồi thả để ném: đập vào hành tinh khác thì nổ tung, lao vào Mặt Trời thì bị nuốt; 3 giây sau hành tinh mọc lại. Thả nhẹ thì nó bay về quỹ đạo.

**Thỏ**: ô vuông in chấm (kiểu bìa album) nổi trên tay, nhún nhảy theo nhịp, có dòng chữ và confetti. Mỗi cử chỉ một màu: 🖐 xanh lá · 👍 trắng · 🤟 hồng · 👌 xanh dương · 🤙 vàng. Di tay nhanh thì ô vỡ thành hạt bay theo đầu ngón; đứng yên nửa giây thì ghép lại. ✊ thu hạt thành quả cầu. Dang hai tay xoè ra: 5 ô 5 màu xếp hàng.

Ở màn hình bắt đầu: **Chọn thỏ** để lấy ảnh hoặc video thỏ của mày (kéo khung vuông ôm con thỏ, bấm Xong), và sửa dòng chữ. Ảnh/video chỉ lưu trong trình duyệt trên máy mày, web không gửi đi đâu và không chứa sẵn ảnh nào. Chọn video thì thỏ chuyển động đúng như clip.

**Icon trên mặt**: Màng — kính visor ánh cầu vồng; Hệ Mặt Trời — vương miện hành tinh tí hon; Thỏ — tàn nhang là các vì sao, sao băng ngang trán.

Font chữ Anton (SIL Open Font License).

Quay xong bấm **Lưu video**, chọn "Lưu video" để vào app Ảnh. Video không có tiếng.

## Nguồn ảnh

Bản đồ bề mặt Mặt Trời, các hành tinh, vành Sao Thổ và nền Ngân Hà: [Solar System Scope](https://www.solarsystemscope.com/textures/), giấy phép [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) (vành Sao Thổ và Sao Hỏa đã được chỉnh lại cho vừa web).

## Phát triển

```
npm install
npm run dev          # https trên mạng LAN (chứng chỉ tự ký)
npm test             # unit test
npm run e2e          # ảnh chụp + luồng chạy bằng tay giả (Chrome)
npm run build        # ra thư mục dist/ để đưa lên host https
```

Thêm vào link để thử không cần camera: `?fake=showcase` hoặc `?fake=demo` (tay giả), `&mode=solar`, `&mode=galaxy`, `&fx=thermal`, `&debug` (hiện fps).

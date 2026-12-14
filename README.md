# Chòm Sao

Web hiệu ứng tay cho iPhone: tay thành chòm sao, ba chế độ **Màng · Tan biến · Thiên hà**, quay video ngay trong web.

## Dùng

1. Dựng điện thoại, camera trước, đứng cách 40–80 cm, để cả hai tay trong khung.
2. Mở link (phải là `https://`), bấm **Bắt đầu**, cho phép Camera.

| Ký hiệu tay | Làm gì |
|---|---|
| ☝️ giữ 0.7 giây | Chế độ **Màng** |
| ✌️ giữ 0.7 giây | Chế độ **Tan biến** |
| 🤟 giữ 0.7 giây | Chế độ **Thiên hà** |
| 👎 giữ 1 giây | Bắt đầu quay (3 sao trên ngón cái đếm ngược) / dừng quay |
| Chạm 2 lần vào màn hình | Tắt / bật âm thanh hiệu ứng |

**Màng**: xoè một tay là có màng nhỏ giữa các đầu ngón. Chụm đầu ngón hai tay lại rồi kéo ra thì được màng lớn. Chạm ngón cái vào ngón giữa để đổi hiệu ứng (holo, đen trắng, ảnh nhiệt, X-quang, Matrix, 8-bit, glitch, truyện tranh, nhìn đêm, kính vạn hoa). Kéo quá xa thì màng rách.

**Tan biến**: vẫy tay qua đâu thì chỗ đó tan thành bụi. Nắm chặt rồi bung tay thì tan toàn thân. Vỗ tay, hoặc giữ ✊ 1 giây, để ghép lại.

**Thiên hà**: xoè tay có thiên hà xoay trên lòng bàn tay. Nắm lại thành hố đen. Bung tay ra thì nổ Big Bang.

Quay xong bấm **Lưu video**, chọn "Lưu video" để vào app Ảnh. Video không có tiếng.

## Phát triển

```
npm install
npm run dev          # https trên mạng LAN (chứng chỉ tự ký)
npm test             # unit test
npm run e2e          # ảnh chụp + luồng chạy bằng tay giả (Chrome)
npm run build        # ra thư mục dist/ để đưa lên host https
```

Thêm vào link để thử không cần camera: `?fake=demo` (tay giả), `&mode=galaxy`, `&fx=thermal`, `&debug` (hiện fps).

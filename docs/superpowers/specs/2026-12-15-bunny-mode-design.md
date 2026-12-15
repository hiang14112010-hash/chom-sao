# Chế độ Thỏ (thay Thiên hà) — thiết kế

## Vì sao
Người dùng muốn tưởng nhớ NewJeans: thỏ ô vuông in chấm như bìa album, chuyển động như bìa động Apple Music ("Attention"), 5 màu thành viên, hạt lấp lánh. Video quay để dùng cá nhân.

## Ràng buộc bản quyền (quyết định của Claude, người dùng đã biết)
- Web **không chứa** ảnh/video nhân vật của ADOR, không tự vẽ lại nhân vật.
- Người dùng tự chọn ảnh hoặc video thỏ trong máy (nút "Chọn thỏ"); file chỉ nằm trong trình duyệt của họ (IndexedDB), không gửi đi đâu.
- Chưa chọn gì: ô vuông chấm trừu tượng (gradient + đốm sáng) làm chỗ giữ chỗ, và nhắc chọn thỏ ở màn hình bắt đầu.

## Mục tiêu
1. 🤟 vào chế độ Thỏ. Xoá hẳn Thiên hà (code, test, chuyển cảnh, chỉ số chất lượng).
2. **Ô vuông halftone**: lưới chấm vuông (mặc định 96×96). Cỡ chấm theo độ sáng; màu = trộn màu đậm (vùng tối/nền) → màu nhạt gần trắng (vùng sáng/thỏ) của thành viên đang chọn. Giống lưới ảnh tô màu người dùng gửi.
3. **Chuyển động như bìa động**:
   - Nguồn là video: phát lặp, chấm lấy mẫu mỗi khung → chuyển động đúng clip.
   - Nguồn là ảnh: khung nhìn trượt ngang qua lại trong ảnh, nhún theo nhịp, nghiêng nhẹ, phóng to/thu nhỏ chậm (giống camera lia theo thỏ nhảy).
4. **Vị trí**: tay xoè → ô vuông nổi phía trên lòng bàn tay, cỡ ≈ 2.2× cỡ bàn tay. Không có tay → giữa màn hình, trôi nhẹ.
5. **Vỡ theo tay**: tay di chuyển nhanh (> 0.6 chiều cao màn hình/giây) → chấm bứt khỏi ô, bay thành dòng theo 5 đầu ngón tay (mỗi cột ô vuông đi về một ngón gần nhất), xoáy quanh đầu ngón, có vệt kéo; giữ màu của thỏ. Tay đứng yên ~0.5 s → chấm bay về ghép lại ô vuông.
6. **Mỗi cử chỉ = một thỏ một màu** (giữ ~0.3 s; ô vuông tan rồi ghép lại bằng màu mới, chấm đang bay đổi màu theo):
   - 🖐 xoè tay → xanh lá
   - 👍 ngón cái → trắng
   - 🤟 → hồng (cũng là ký hiệu vào chế độ, nên vào là thỏ hồng)
   - 👌 (chụm cái + trỏ, 3 ngón kia duỗi) → xanh dương — tự nhận từ khớp tay
   - 🤙 (cái + út duỗi) → vàng — tự nhận từ khớp tay
   - Không dùng ☝️ ✌️ (đổi chế độ) và 👎 (quay video).
7. **Nắm tay ✊**: chấm dồn thành quả cầu sáng trong nắm tay; ra cử chỉ màu → bung thành thỏ màu đó.
8. **Hai tay xoè dang rộng**: 5 ô vuông nhỏ 5 màu xếp hàng giữa hai tay, mỗi ô lệch nhịp.
9. **Lấp lánh**: sao 4 cánh nháy quanh ô và dọc dòng hạt; chấm trong ô nhấp nháy nhẹ. Icon mặt của chế độ này giữ tàn nhang sao + sao băng (đổi tên từ galaxy).
11. **Dòng chữ** (người dùng yêu cầu, ngoại lệ cho quy tắc "không chữ" của v1, chỉ trong chế độ Thỏ): mặc định "Celebrating 1 billion listeners", nằm dưới ô vuông và đi theo ô. Kiểu gần chữ trên bìa: font sans đậm bó hẹp (Anton, OFL, gói @fontsource/anton), viết hoa, chuyển sắc dọc từ màu đậm của thành viên lên trắng, phủ lưới chấm halftone. Không chép logo. Sửa được ở màn hình bắt đầu (ô nhập "Dòng chữ"), lưu lại. Khi ô vỡ thành hạt, chữ mờ đi; ghép lại thì hiện lại. Vẽ trong WebGL nên có trong video quay.
12. **Confetti rơi nhẹ**: ~70 mảnh giấy nhỏ (chữ nhật + tròn) 5 màu thành viên, rơi chậm, lắc lư và lật mặt (nhấp nháy sáng/tối khi lật), độ mờ thấp để không lấn ô thỏ. Chỉ ở chế độ Thỏ, hiện/mờ theo presence.
10. **Chọn thỏ**: nút ở màn hình bắt đầu → chọn ảnh/video → màn cắt: khung vuông kéo để di chuyển, chụm/giãn hai ngón (hoặc thanh trượt) để đổi cỡ → "Xong". Lưu file + khung cắt; lần sau hiện "Đã có thỏ ✓ · Đổi".

## Không làm
- Không vẽ lại thỏ NewJeans; không kèm ảnh nhóm trong repo.
- Không tách nền thỏ (người dùng chọn kiểu ô vuông).
- Không đổi Màng và Hệ Mặt Trời.

## Cách làm (đã chọn)
- Lưới chấm = `THREE.Points` với shader: lấy màu từ texture nguồn (ảnh hoặc `VideoTexture`) theo khung cắt ngay trong vertex shader → halftone chạy trên GPU, video không cần đọc pixel bằng CPU.
- Vật lý vỡ/ghép chạy CPU trên mảng Float32 (≤ 9216 chấm), lò xo + cản, đẩy vào attribute vị trí. Mức chất lượng thấp giảm lưới 96→72→56.
- Chuyển cảnh: dùng đường cong chung (warp) cho mọi cặp chế độ khác solar↔galaxy cũ.
- Khi chưa có nguồn, test/fake dùng texture gradient tự sinh.

## Để người làm tự quyết
Hằng số lò xo, số sao lấp lánh, nhịp nhún (≈ 105 BPM), giao diện màn cắt cụ thể.

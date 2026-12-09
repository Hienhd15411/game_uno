# NoU — game bài đổi màu chơi cùng bạn bè

Game bài "xả bài" nhiều người chơi (2–8), chạy hoàn toàn trên trình duyệt. Kết nối **P2P (WebRTC qua PeerJS)**, không cần server riêng. Deploy tĩnh trên GitHub Pages.

## Cách chơi nhanh
1. Một người bấm **Tạo phòng mới**, gửi mã 4 ký tự hoặc link mời cho bạn bè.
2. Bạn bè mở link (hoặc nhập mã), chọn tên và avatar rồi **Vào phòng**.
3. Chủ phòng chọn **sân đấu** và **luật**, thêm bot nếu thiếu người, rồi **Bắt đầu**.

Đánh lá cùng màu hoặc cùng số/biểu tượng với lá trên bàn. Hết bài trước thì thắng; điểm = tổng bài còn lại của người khác (số = mặt số, chức năng = 20, Đổi màu/+4 = 50).

## Tương tác giữa người chơi
| Tính năng | Mô tả |
|---|---|
| **NoU! phản đòn** | Bị +2/+4: đánh Đảo chiều *cùng màu* để dội lượt phạt về người tấn công |
| Cộng dồn | +2 chồng +2, +4 chồng tất cả |
| Chen ngang | Có lá giống hệt lá trên bàn thì đánh ngay, kể cả chưa tới lượt |
| Báo NoU / **BẮT!** | Còn 1 lá phải báo; ai bấm BẮT trước thì người quên báo rút 2 |
| Thách thức +4 | Đúng: người đánh rút 4 · Sai: người thách rút 6 |
| Luật 7–0 (tuỳ chọn) | 7: đổi bài với 1 người · 0: cả bàn chuyền bài |
| Ném emoji / Giục | Chạm avatar người khác: emoji bay vòng cung tới họ; giục làm máy họ rung |
| "Đang chọn…" | Khi bạn nhấc lá, người khác thấy lá úp của bạn nhô lên |
| Chat nhanh | Câu soạn sẵn hoặc tự gõ, hiện bong bóng trên avatar |

## Sân đấu linh thú
Rừng Ngọc (Bạch Hổ) · Núi Lửa (Hỏa Long) · Vực Thẳm (Thủy Quái) · Thiên Không (Kim Ưng). Linh thú phản ứng theo ván: gầm khi có +4 hoặc bị bắt, xoay khi đảo chiều, mắt đỏ khi có người còn 1 lá, nhảy mừng khi có người thắng.

## UX
- Lá đánh được sáng và nhô lên; chạm để nhấc, chạm lần nữa / vuốt lên / chạm vào bàn để đánh (có tuỳ chọn *chạm 1 lần*).
- Lá bay theo quỹ đạo cong, lật 3D khi rút / khi đối thủ đánh; tay bài xoè quạt.
- Vòng đồng hồ quanh avatar, hết giờ tự rút. Âm thanh tổng hợp + rung (bật/tắt được).
- Màu đi kèm hình (● ▲ ■ ◆) cho người khó phân biệt màu. Tôn trọng *giảm chuyển động*.
- Phím tắt: `D` rút · `N` NoU · `B` bắt · `P` bỏ lượt · `C` thách thức · `Esc` bỏ chọn.
- Rớt mạng: tự kết nối lại đúng ghế, bot đánh thay trong lúc chờ. Chủ phòng F5 vẫn giữ ván.

## Kiến trúc
```
index.html, styles.css   giao diện (token màu ở đầu styles.css)
src/engine.js            luật thuần — nguồn sự thật, có test
src/bot.js               bot (chỉ nhìn bài mình + số lá người khác)
src/room.js              HostRoom (giữ state, phát view riêng từng người) / ClientRoom
src/net.js               PeerJS (P2P) hoặc BroadcastChannel (?net=local, nhiều tab cùng máy)
src/app.js               UI, hiệu ứng, tương tác
src/sound.js             âm thanh WebAudio + rung
```
Chủ phòng là "máy chủ": mọi hành động gửi về chủ phòng kiểm tra luật; mỗi người chỉ nhận view của mình (không thấy bài người khác).

## Chạy local
```bash
npm test                      # test engine (node --test)
python3 -m http.server 8080   # mở http://localhost:8080
```
Thử nhiều người trên một máy: mở nhiều tab với `?net=local`. Test e2e 2 tab (cần Playwright): `node test/e2e/two-tabs.cjs` khi server chạy ở cổng 8765.

## Giới hạn đã biết
- P2P dùng máy chủ ghép phòng công khai của PeerJS và STUN của Google; một số mạng 4G/công ty chặn WebRTC thì không vào được phòng (cần TURN server).
- Chủ phòng đóng tab thì phòng dừng (người khác thấy thông báo); mở lại link chủ phòng trên cùng trình duyệt sẽ khôi phục ván.

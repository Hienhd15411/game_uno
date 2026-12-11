# NoU — game bài đổi màu chơi cùng bạn bè

Game bài "xả bài" nhiều người chơi (2–8), chạy hoàn toàn trên trình duyệt. Kết nối qua **Supabase Realtime** (chạy được trên mọi mạng: 4G, Wi-Fi công ty), dự phòng P2P (PeerJS) khi chưa cấu hình. Deploy tĩnh: **https://nou-game.netlify.app** và GitHub Pages.

## Cách chơi nhanh
1. Một người bấm **Tạo phòng mới**, gửi mã 4 ký tự hoặc link mời cho bạn bè.
2. Bạn bè mở link (hoặc nhập mã), chọn tên và màu của bạn rồi **Vào phòng**.
3. Chủ phòng chọn **sân đấu** và **luật**, thêm bot nếu thiếu người, rồi **Bắt đầu**.

Đánh lá cùng màu hoặc cùng số/biểu tượng với lá trên bàn. Hết bài trước thì thắng; điểm = tổng bài còn lại của người khác (số = mặt số, chức năng = 20, Đổi màu/+4/+10 = 50).

Bộ bài: 108 lá + 2 lá +10 mỗi bộ. Tự dùng 2 bộ khi có từ 5 người (chủ phòng chỉnh 1–3 bộ). Hết nọc thì xáo lại bài đã đánh.

## Tương tác giữa người chơi
| Tính năng | Mô tả |
|---|---|
| **NoU! phản đòn** | Bị +2/+4: đánh Đảo chiều *cùng màu* để dội lượt phạt về người tấn công |
| Cộng dồn | +2 chồng +2; +4 và **+10** chồng lên tất cả. Bị phạt thì hiện rõ chuỗi (vd. +2 +2 +4 = +8) |
| **Đánh nhiều lá giống hệt** | 2+ lá cùng màu cùng số/chức năng một lúc: 2 lá +2 = +4, 2 lá Cấm lượt = cấm 2 người. Nhiều lá +4/+10 thì chọn **1 màu** |
| **2 lá Đảo chiều cùng màu** | Được đánh tiếp ngay |
| **Lá 0 đổi bài** | Đánh lá 0: chọn 1 người để đổi cả tay bài |
| Chen ngang | Có lá giống hệt lá trên bàn thì đánh ngay, kể cả chưa tới lượt |
| Báo NoU / **BẮT!** | Còn 1 lá phải báo; ai bấm BẮT trước thì người quên báo rút 2 |
| Thách thức +4 | Đúng: người đánh rút 4 · Sai: người thách rút 6 |
| Ném emoji / Giục | Chạm ảnh đại diện của người khác: biểu cảm bay vòng cung tới họ; giục làm máy họ rung |
| "Đang chọn…" | Khi bạn nhấc lá, người khác thấy lá úp của bạn nhô lên |
| Chat nhanh | Câu soạn sẵn hoặc tự gõ, hiện bong bóng trên ảnh đại diện người gửi |

## Sân đấu linh thú
Rừng Ngọc (Bạch Hổ) · Núi Lửa (Hỏa Long) · Vực Thẳm (Thủy Quái) · Thiên Không (Kim Ưng) · **Đêm Giáng Sinh (Tuần Lộc)** — linh thú vẽ SVG riêng (`src/beasts.js`), có chuyển động: hổ thở, rồng phun lửa, xúc tu đung đưa, ưng vỗ cánh, chuông tuần lộc lắc. Sân Noel có tuyết rơi, mặt sau bài đỏ viền vàng, mũ Noel trên ảnh đại diện và nhạc thắng Jingle Bells (giai điệu dân gian, tự tổng hợp). Linh thú phản ứng theo ván: gầm khi có +4 hoặc bị bắt, xoay khi đảo chiều, mắt đỏ khi có người còn 1 lá, nhảy mừng khi có người thắng.

## Nhạc nền
- 5 bài trong `assets/music/1.mp3` … `5.mp3` (do chủ dự án cung cấp; đã cân âm lượng và làm mờ đầu/cuối).
- Mở trang: phát 1 bài ngẫu nhiên ngay sau lần chạm/bấm đầu tiên (trình duyệt chặn tự phát trước đó). Hết bài thì sang bài ngẫu nhiên khác.
- Mỗi ván mới: đổi sang bài ngẫu nhiên khác bài đang nghe; trong ván nhạc nhỏ hơn để nghe rõ hiệu ứng.
- Kết thúc ván: nhạc nền dừng nhường nhạc thắng/thua; ván mới thì phát lại.
- Nút nốt nhạc (màn chào, sảnh, thanh trên bàn chơi) để tắt/bật, game nhớ lựa chọn. Ẩn tab thì tự dừng.
- Thêm/bớt bài: sửa danh sách `TRACKS` trong `src/sound.js`.

## Nhạc khi kết thúc ván
Người thắng: còi hơi + nhạc chiến thắng bass nặng; người thua: kèn buồn. Nhạc tự soạn bằng WebAudio. Muốn dùng nhạc riêng (có quyền sử dụng): thả `assets/win.mp3` / `assets/lose.mp3` — game phát đoạn 0–15 giây (đổi ở `CLIP_START`/`CLIP_END` trong `src/sound.js`).

## UX
- Lá đánh được sáng và nhô lên; chạm để nhấc, chạm lần nữa / vuốt lên / chạm vào bàn để đánh (có tuỳ chọn *chạm 1 lần*).
- Lá bay theo quỹ đạo cong, lật 3D khi rút / khi đối thủ đánh; tay bài xoè quạt.
- Vòng đồng hồ quanh ảnh đại diện, hết giờ tự rút. Âm thanh tổng hợp + rung (bật/tắt được).
- Màu đi kèm hình (● ▲ ■ ◆) cho người khó phân biệt màu. Tôn trọng *giảm chuyển động*.
- Phím tắt: `D` rút · `N` NoU · `B` bắt · `P` bỏ lượt · `C` thách thức · `Esc` bỏ chọn.
- Rớt mạng: tự kết nối lại đúng ghế, bot đánh thay trong lúc chờ. Chủ phòng F5 vẫn giữ ván.

## Giao diện
- Phong cách “phòng bài”: bàn nỉ có vân, viền gỗ, ảnh đại diện hình đồng xu poker (màu + chữ cái đầu tên), lá bài giấy ngà.
- Icon: [Phosphor Icons](https://phosphoricons.com) bản bold v2.1.1 (MIT) — trích sẵn trong `src/icons.js`, giấy phép ở `src/ICONS_LICENSE.txt`.
- Font: Bricolage Grotesque (tiêu đề) + Be Vietnam Pro (chữ), Google Fonts.
- Mobile: bảng chọn và bảng kết quả dạng bottom sheet, hàng đối thủ cuộn ngang, chừa vùng tai thỏ/thanh home.
- Rút bài: lá lật từ nọc bay vào đúng khe trong tay (đúng góc xoè), các lá cũ trượt mượt nhường chỗ.

## Kiến trúc
```
index.html, styles.css   giao diện (token màu ở đầu styles.css)
src/engine.js            luật thuần — nguồn sự thật, có test
src/bot.js               bot (chỉ nhìn bài mình + số lá người khác)
src/room.js              HostRoom (giữ state, phát view riêng từng người) / ClientRoom
src/net.js               Supabase Realtime (mặc định), PeerJS (?net=peer) hoặc BroadcastChannel (?net=local, nhiều tab cùng máy)
src/config.js            URL + anon key Supabase (CI ghi khi deploy; để trống = P2P)
src/vendor/supabase.js   supabase-js 2.120.0 (MIT), tự host — không phụ thuộc CDN
scripts/netlify-deploy.sh  deploy Netlify qua API (CI chạy khi có secret NETLIFY_AUTH_TOKEN)
src/app.js               UI, hiệu ứng, tương tác
src/sound.js             âm thanh WebAudio + rung
```
Chủ phòng là "máy chủ": mọi hành động gửi về chủ phòng kiểm tra luật; mỗi người chỉ nhận view của mình (không thấy bài người khác).

## Kiểm thử
CI chạy theo thứ tự **test luật → test trình duyệt → deploy**; test nào trượt thì không deploy.
```bash
npm test            # luật + fuzz 1500 ván ngẫu nhiên (bất biến: không mất/trùng lá, rút thường +1, phạt = tổng chuỗi, không kẹt, không lộ bài)
npm run test:e2e    # 17 kịch bản trình duyệt thật (Playwright): rút bài, bị phạt, combo, đảo chiều đôi, +10, lá 0, bắt NoU, đồng bộ luật, thắng ván, chơi trọn ván
npm run test:cloud  # chơi qua Supabase Realtime: SUPA_URL=… SUPA_KEY=<anon key> (vd. `npx supabase start` cục bộ)
npm run test:p2p    # kết nối P2P thật (WebRTC + máy chủ ghép phòng cục bộ): vào bằng link/mã, chờ chủ phòng quay lại, mã sai, mạng chặn P2P
python3 -m http.server 8080   # chơi thử tại http://localhost:8080 — nhiều tab cùng máy: thêm ?net=local
```

## QC tự động
- `npm run test:qc`: bot QC chơi trọn ván trên iPhone, Android nhỏ, iPad, laptop và soi lỗi ở mọi khung hình (nhãn bị cắt, lá tràn màn hình, lá không chạm được, lá kẹt ẩn, lá lật lộ mặt, nút quá nhỏ, lỗi JS…). Báo cáo + ảnh ở `test/qc/out/`; trên CI tải ở mục Artifacts `qc-report`. Có lỗi thì không deploy.
- Agent `game-qc` (`.claude/agents/game-qc.md`): Claude chạy cả 3 bộ test, mở từng ảnh soi bằng mắt và trả về bảng lỗi kèm bằng chứng.

## Giới hạn đã biết
- Supabase Realtime: mỗi phòng 1 kênh sảnh `nou-CODE` + mỗi khách 1 kênh riêng (khách không nhận view của người khác). Dùng chung project Supabase với VNQ; gói Free có hạn mức tin nhắn/tháng và project tự tạm dừng khi lâu không dùng.
- Chế độ P2P (?net=peer) dùng máy chủ ghép phòng công khai của PeerJS; một số mạng 4G/công ty chặn WebRTC thì không vào được phòng.
- Chủ phòng đóng tab thì phòng dừng (người khác thấy thông báo); mở lại link chủ phòng trên cùng trình duyệt sẽ khôi phục ván.

# Nhạc khi kết thúc ván

Thả file nhạc vào đây (chỉ dùng file bạn có quyền sử dụng):

- `win.mp3`: phát cho người thắng, đoạn **0–15 giây** lặp lại
- `lose.mp3`: phát cho người thua, đoạn 0–15 giây (không lặp)

Đổi đoạn cắt ở `CLIP_START` / `CLIP_END` trong `src/sound.js`. Không có file thì game dùng nhạc meme tự soạn bằng WebAudio.

# Nhạc nền

`music/1.mp3` … `music/5.mp3`: phát ngẫu nhiên khi mở trang và mỗi ván mới (xem `TRACKS` trong `src/sound.js`).

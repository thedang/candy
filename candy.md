# Kế Hoạch Triển Khai Game: Candy Run 2P (Lâu Đài Kẹo)

Tài liệu này mô tả chi tiết thiết kế, kiến trúc mã nguồn và lộ trình triển khai tựa game chạy vượt chướng ngại vật 3D dành cho 2 người chơi trên trình duyệt web, hỗ trợ điều khiển bằng bàn phím (Phase 1) và nhận diện chuyển động cơ thể qua webcam (Phase 2).

---

## 1. Thiết Kế Game & Luật Chơi (Game Design)

* **Tên & Chủ đề:** **Candy Run 2P (Lâu Đài Kẹo)**
* **Phong cách đồ họa:** Khối 3D low-poly màu sắc tươi sáng (pastel, kẹo ngọt, cầu vồng), nhẹ nhàng, thân thiện với trẻ nhỏ và chạy mượt 60fps trên mọi trình duyệt.
* **Bố cục màn hình:** Hai đường đua 3 làn chạy song song (bên trái cho **Bé 1**, bên phải cho **Bé 2**), góc nhìn camera thứ ba từ phía sau chếch lên cao bao quát cả hai đường đua.
* **Cách chơi & Luật lệ:**
  * Nhân vật tự động chạy về phía trước với tốc độ vừa phải (tăng nhẹ theo thời gian). Mỗi bé bắt đầu ở làn giữa (làn 2/3) với **3 trái tim (mạng)**.
  * **4 thao tác điều khiển cơ bản:**
    1. **Chuyển làn Trái / Phải:** Né sang làn bên cạnh.
    2. **Nhảy lên (Jump):** Vượt qua chướng ngại vật thấp (thanh kẹo chắn ngang sát mặt đường).
    3. **Cúi / Trượt (Duck):** Chui qua cổng kẹo treo lơ lửng trên cao.
  * **Tương tác trên đường đua:**
    * **Ăn vật phẩm:** Kẹo mút, bánh donut, sao vàng (`+100 điểm/món`).
    * **Va chạm vật cản:** Đụng phải thanh chắn hoặc khối kẹo lớn sẽ bị **trừ 1 tim**, kèm hiệu ứng nhấp nháy bất tử trong `1.5 giây` (giúp bé kịp định hình lại, tránh bị trừ dồn 3 tim cùng lúc).
  * **Điều kiện thắng / thua:**
    * Chạy hết thanh tiến độ ở giữa trên cùng màn hình để qua màn (ví dụ: *Màn 1 - Lâu Đài Kẹo*).
    * Nếu một bé hết 3 tim trước, nhân vật của bé đó tạm dừng trong khi bé còn lại tiếp tục chạy về đích; cả hai hết tim hoặc về đích sẽ hiện bảng tổng kết điểm và nút **Chơi lại**.

---

## 2. Kiến Trúc Code (Tách Biệt Input Để Dễ Nâng Cấp)

Công nghệ đề xuất: **Vite + Vanilla TypeScript + Three.js**. 

Điểm mấu chốt là thiết kế một lớp trung gian `InputManager` bắn ra 4 sự kiện chuẩn (`MOVE_LEFT`, `MOVE_RIGHT`, `JUMP`, `DUCK`) kèm `playerId` (`1` hoặc `2`). Nhờ đó, phần logic game hoàn toàn độc lập với thiết bị đầu vào.

```text
candy-run-2p/
├── index.html              # Khung canvas 3D + lớp phủ UI (HUD)
├── package.json            # Dependencies: three, @types/three, vite, typescript
└── src/
    ├── main.ts             # Entry point, khởi tạo Game & Loop
    ├── core/
    │   ├── GameEngine.ts   # Vòng lặp chính (60fps), quản lý state (MENU, PLAYING, GAMEOVER)
    │   ├── Track.ts        # Dựng 2 đường đua 3 làn, hiệu ứng cuộn nền & cây cối 2 bên
    │   └── Spawner.ts      # Sinh vật cản & kẹo theo quy luật (luôn chừa đường sống)
    ├── entities/
    │   ├── Player.ts       # Nhân vật 3D, animation chạy/nhảy/cúi, chuyển làn mượt (lerp)
    │   └── Obstacle.ts     # Các loại vật cản (thấp, cao, khối chặn) & vật phẩm ăn điểm
    ├── input/
    │   ├── InputManager.ts # Bộ điều phối sự kiện điều khiển cho P1 & P2
    │   ├── KeyboardInput.ts# [Phase 1] Bắt phím A/D/W/S và 4 phím mũi tên
    │   └── PoseInput.ts    # [Phase 2] Bắt khung xương webcam qua MediaPipe
    └── ui/
        └── HudManager.ts   # Cập nhật tim, điểm số 2 góc trên & thanh tiến độ màn chơi
```

---

## 3. Lộ Trình Implement Theo Từng Phase

### Phase 1: Dựng trọn vẹn Game & Điều khiển bằng bàn phím (Không camera)
Mục tiêu của phase này là chơi được mượt mà trên trình duyệt bằng bàn phím để test cảm giác nhảy, tốc độ chạy và độ khó.

1. **Dựng Scene & 2 Đường đua:** Tạo 2 dải đường 3 làn song song có khoảng cách ở giữa, nền trời xanh pastel, mây và cây kẹo 2 bên lề trôi ngược về sau tạo cảm giác tốc độ.
2. **Tạo Nhân vật & Chuyển động:** Dùng các khối hình học cơ bản (đầu, thân, tay chân đung đưa khi chạy) với 2 màu áo khác nhau cho Bé 1 và Bé 2. Xử lý chuyển làn mượt bằng nội suy tuyến tính (`lerp`), nhảy theo trọng lực, và cúi người (thu nhỏ chiều cao hitbox trong `~0.6 giây`).
3. **Hệ thống Spawner thông minh:** Sinh vật cản theo từng cụm (wave). Ràng buộc logic để mỗi hàng vật cản trên 3 làn **luôn có ít nhất 1 làn có thể vượt qua** (tránh trường hợp sinh 3 bức tường chặn kín hết đường).
4. **Va chạm (AABB) & HUD:** Tính toán va chạm bằng `Box3` của Three.js. Gắn giao diện HTML/CSS đè lên trên: góc trái hiển thị `BÉ 1` + 3 trái tim + điểm; góc phải hiển thị `BÉ 2` + 3 trái tim + điểm; chính giữa trên cùng là tên màn và thanh tiến độ.
5. **Map bàn phím test:**
   * **Bé 1:** `A` (Trái), `D` (Phải), `W` (Nhảy), `S` (Cúi).
   * **Bé 2:** `ArrowLeft` (Trái), `ArrowRight` (Phải), `ArrowUp` (Nhảy), `ArrowDown` (Cúi).

### Phase 2: Gắn Nhận diện chuyển động Webcam (MediaPipe Pose)
Khi Phase 1 đã chạy ổn định mới bắt đầu triển khai file `PoseInput.ts`:

1. Tích hợp thư viện `@mediapipe/tasks-vision` (dùng model `pose_landmarker_lite` để đạt tốc độ phản hồi cao nhất trên trình duyệt).
2. Hiển thị khung hình webcam nhỏ ở góc dưới bên phải màn hình, chia đôi khung hình bằng một vạch mờ ở giữa (nửa trái nhận diện Bé 1, nửa phải nhận diện Bé 2) và vẽ khung xương đơn giản để hai bé dễ căn vị trí đứng.
3. **Bước Calibration (3 giây đếm ngược trước khi chạy):** Lấy tọa độ trung bình của vai và hông lúc hai bé đứng thẳng làm điểm gốc `(centerX, baseShoulderY)`.
4. **Quy đổi động tác sang sự kiện `InputManager`:**
   * Vai lệch trái/phải vượt ngưỡng `15%` chiều rộng nửa khung hình $\rightarrow$ bắn sự kiện `MOVE_LEFT` / `MOVE_RIGHT`.
   * Vai bật cao vượt ngưỡng `baseShoulderY` $\rightarrow$ bắn `JUMP` (kèm `cooldown` 400ms để không kích hoạt nhảy đúp).
   * Vai hạ thấp xuống dưới ngưỡng `baseShoulderY` $\rightarrow$ bắn `DUCK` (kèm `cooldown` 400ms).

### Phase 3: Polish & Tinh chỉnh thực tế ngoài phòng khách
1. Thêm bộ chọn **Độ khó / Tốc độ** ngoài màn hình chính (Chậm - Vừa - Nhanh) để tùy chỉnh theo độ tuổi của hai bé.
2. Thêm hiệu ứng âm thanh vui nhộn bằng Web Audio API hoặc file âm thanh ngắn (tiếng ăn kẹo *ting*, tiếng nhảy *boing*, tiếng đụng vật cản, nhạc nền).
3. Tinh chỉnh lại độ nhạy (threshold) của camera dựa trên khoảng cách đứng thực tế từ TV tới vị trí hai bé đứng.

---

## 4. Prompt Mẫu Để Bắt Đầu Ngay Phase 1

Copy toàn bộ đoạn prompt dưới đây đưa vào Claude, Cursor hoặc VS Code để AI dựng toàn bộ khung sườn Phase 1:

```text
Hãy tạo cho tôi một web game 3D endless runner 2 người chơi mang chủ đề "Lâu Đài Kẹo" (Candy Run) bằng Vite + TypeScript + Three.js.

YÊU CẦU PHASE 1 (Chỉ điều khiển bằng bàn phím, CHƯA làm webcam/AI):
1. Kiến trúc code sạch, tách biệt rõ:
   - `InputManager` nhận event chuẩn (`MOVE_LEFT`, `MOVE_RIGHT`, `JUMP`, `DUCK`) cho `playerId: 1 | 2`.
   - `KeyboardInput` map phím cho P1 (A/D/W/S) và P2 (ArrowLeft/ArrowRight/ArrowUp/ArrowDown) vào `InputManager`.
2. Bố cục 3D:
   - 2 đường đua 3 làn chạy song song (trái cho Bé 1, phải cho Bé 2), màu sắc pastel tươi sáng, có cây kẹo low-poly trang trí 2 bên.
   - Camera góc nhìn thứ 3 từ phía sau chếch lên cao bao quát cả 2 đường đua.
   - 2 nhân vật low-poly dễ thương khác màu nhau, chuyển làn mượt (lerp), nhảy có trọng lực, cúi người (thu nhỏ chiều cao hitbox trong 0.6s).
3. Gameplay & Vật cản:
   - Tự động chạy về phía trước. Sinh ngẫu nhiên kẹo (+100 điểm) và 3 loại vật cản: vật cản thấp (phải nhảy), cổng treo cao (phải cúi), khối kẹo lớn (phải né làn). Đảm bảo mỗi wave luôn có ít nhất 1 làn sống.
   - Mỗi người chơi có 3 trái tim. Va chạm vật cản trừ 1 tim và bất tử tạm thời 1.5s (nhấp nháy).
4. Giao diện HUD (HTML/CSS overlay):
   - Góc trên trái: "BÉ 1", 3 icon trái tim, điểm số.
   - Góc trên phải: "BÉ 2", 3 icon trái tim, điểm số.
   - Giữa trên cùng: Tiêu đề "MÀN 1 - LÂU ĐÀI KẸO" và thanh tiến độ về đích.
   - Có màn hình Bắt đầu (nút Chơi) và màn hình Kết thúc (hiện điểm 2 bé + nút Chơi lại).

Hãy xuất đầy đủ cấu trúc file và code chạy được ngay.
```
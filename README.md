# 🏋️ Hệ thống website thương mại điện tử bán đồ và phụ kiện Gym

Đề tài Đồ án Tốt nghiệp: Xây dựng hệ thống website thương mại điện tử chuyên cung cấp trang thiết bị, trang phục và phụ kiện tập Gym/Fitness.

---

## 📌 Giới Thiệu

Hệ thống hỗ trợ toàn bộ quy trình mua sắm trực tuyến đồ tập Gym cho người dùng, đồng thời cung cấp công cụ quản lý toàn diện cho quản trị viên.

### Chức năng chính:

* **Trang Người dùng (User Client):**
  * Xem, tìm kiếm và lọc sản phẩm theo danh mục/size/giá.
  * Giỏ hàng, đặt hàng và theo dõi trạng thái đơn hàng.
  * Thanh toán trực tuyến tích hợp (VNPay/Momo).
  * Đánh giá sản phẩm và quản lý thông tin cá nhân.
* **Trang Quản trị (Admin Dashboard):**
  * Quản lý sản phẩm, danh mục và kho hàng.
  * Quản lý đơn hàng và trạng thái giao hàng.
  * Quản lý người dùng và phân quyền.
  * Báo cáo thống kê doanh thu và tồn kho.

---

## 🛠️ Công Nghệ Sử Dụng (Tech Stack)

* **Template Engine:** Pug (Jade)
* **CSS Framework:** TailwindCSS
* **Backend Framework:** Node.js, Express.js
* **Database:** MongoDB (Mongoose)
* **Khác:** Express-Session/JWT, Payment Gateways (VNPay)

---

## 🚀 Hướng Dẫn Cài Đặt & Chạy Local

### Yêu cầu

* Node.js (v18+)
* MongoDB

### Cài đặt

1. **Clone repository:**
   ```bash
   git clone <link-repo-cua-ban>
   cd <ten-thu-muc-du-an>
   ```

### Reset server:

taskkill /IM node.exe /F

### BANK NCB

Ngân hàng	NCB
Số thẻ	9704198526191432198
Tên chủ thẻ	NGUYEN VAN A
Ngày phát hành	07/15
Mật khẩu OTP	123456
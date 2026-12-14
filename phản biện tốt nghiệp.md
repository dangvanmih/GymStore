# Tài liệu ôn phản biện tốt nghiệp GymStore

Tài liệu này giúp trình bày và bảo vệ đồ án qua hai vòng: phản biện với giảng viên và phản biện trước hội đồng. Trọng tâm là **luồng nghiệp vụ**: ai gửi yêu cầu, server xử lý ở đâu, dữ liệu được lưu ở đâu, kết quả trả về thế nào. Các đường dẫn file bên dưới tính từ thư mục gốc dự án.

## Cách trả lời khi bị hỏi

Khi gặp câu hỏi về một tính năng, có thể trả lời theo thứ tự: **người dùng làm gì → route nhận request → middleware kiểm tra/chuẩn bị gì → controller xử lý nghiệp vụ → model/MongoDB đọc ghi gì → response/cookie/giao diện thay đổi ra sao → trường hợp lỗi được xử lý thế nào**. Nêu file và hàm liên quan để hội đồng thấy câu trả lời dựa trên code.

---

## A. Tổng quan kiến trúc và luồng ứng dụng

### 1. Đồ án giải quyết bài toán gì?

**Trả lời:** GymStore là website thương mại điện tử bán đồ và phụ kiện tập gym. Người mua có thể duyệt/tìm sản phẩm, thêm vào giỏ, đặt hàng COD hoặc thanh toán VNPay, tra cứu đơn. Quản trị viên quản lý sản phẩm, danh mục, nhà cung cấp, tồn kho, đơn hàng, tài khoản và phân quyền.

**Luồng tổng quát:** Trình duyệt gửi HTTP request → Express router chọn endpoint → middleware chuẩn bị user/cart/dữ liệu chung → controller xử lý nghiệp vụ → Mongoose truy vấn MongoDB → server render Pug hoặc trả redirect/JSON → trình duyệt hiển thị kết quả.

**Vị trí:** `index.js`, `routers/client/`, `routers/admin/`, `controllers/client/`, `controllers/admin/`, `models/`, `views/`.

### 2. MVC là gì và dự án áp dụng thế nào?

**Trả lời:** MVC là cách chia ứng dụng thành Model, View, Controller. Model định nghĩa cấu trúc và thao tác dữ liệu; View dựng giao diện; Controller nhận yêu cầu và điều phối nghiệp vụ. Trong dự án, Mongoose model ở `models/`, giao diện Pug ở `views/`, xử lý ở `controllers/`. Router và middleware là các thành phần bổ trợ để định tuyến và xử lý trước controller.

**Ví dụ:** `routers/client/cart.router.js` khai báo endpoint giỏ hàng; `controllers/client/cart.controller.js` xử lý thêm/cập nhật/xóa; `models/cart.model.js` định nghĩa document cart; `views/client/pages/cart/index.pug` hiển thị giỏ.

### 3. Route, middleware, controller khác nhau thế nào?

**Trả lời:** Route ánh xạ URL và HTTP method đến hàm xử lý. Middleware chạy giữa lúc nhận request và controller, có thể xác thực, gắn dữ liệu vào `req` hoặc chuyển lỗi. Controller thực hiện nghiệp vụ và quyết định response.

**Ví dụ cụ thể:** `routers/client/index.router.js` đăng ký `currentUser`, `cartId`, `favoriteIds` cho luồng client. `currentUser` nhận diện user trước; `cartId` tìm/tạo cart sau khi biết user; controller cart xử lý thao tác cụ thể.

### 4. Dự án dùng những công nghệ nào?

**Trả lời:** Backend dùng Node.js và Express; MongoDB được truy cập bằng Mongoose; Pug dựng HTML; cookie-parser đọc cookie; express-session hỗ trợ session/flash message; bcrypt hash và so sánh mật khẩu. Thanh toán trực tuyến đang có luồng VNPay. Cấu hình kết nối nằm ở `configs/database.js`; điểm khởi động là `index.js`.

**Lưu ý khi bảo vệ:** README có nhắc Momo và đánh giá sản phẩm, nhưng trong router/controller hiện tại chưa thấy luồng thanh toán Momo hoặc module review được triển khai. Nên mô tả đúng phần đang chạy trong mã nguồn.

---

## B. Tài khoản, đăng ký và đăng nhập

### 5. Luồng đăng ký tài khoản diễn ra thế nào?

**Trả lời:** Người dùng gửi thông tin đăng ký đến `POST /user/register`. Server chuẩn hóa email, kiểm tra email đã tồn tại chưa, hash mật khẩu bằng bcrypt, tạo tài khoản ở trạng thái chưa kích hoạt, sinh OTP và gửi email. Người dùng nhập OTP; server kiểm tra mã và thời hạn rồi kích hoạt tài khoản. Các xử lý nằm trong `controllers/client/user.controller.js`, route trong `routers/client/user.router.js`, cấu trúc user trong `models/user.model.js`.

**Vì sao cần OTP?** OTP chứng minh người đăng ký có quyền truy cập email đó. Trạng thái chưa kích hoạt ngăn tài khoản dùng bình thường trước khi xác minh.

**Nếu gửi lại OTP?** Server áp dụng thời gian chờ giữa các lần gửi để hạn chế gửi dồn; mã OTP có thời hạn nên mã cũ hết hạn sẽ không còn được chấp nhận.

### 6. Tính năng đăng nhập được xử lý thế nào?

**Trả lời mẫu:** “Khi khách gửi email và mật khẩu, server chuẩn hóa email rồi tìm user chưa bị xóa. Server dùng `bcrypt.compare` để so sánh mật khẩu nhập với hash trong database, đồng thời kiểm tra tài khoản đã active chưa. Nếu sai thì trả thông báo lỗi và không tạo đăng nhập. Nếu đúng, server liên kết các đơn guest phù hợp email vào tài khoản, hợp nhất cart và favorites, sau đó đặt cookie `tokenUser`. Ở request tiếp theo, middleware `currentUser` tra token đó trong collection users và gắn user vào `req.user`.”

**Vị trí:** `loginPost`, `establishCustomerSession`, `linkOrdersToAccount` trong `controllers/client/user.controller.js`; `middlewares/client/user.middleware.js`.

**Tại sao không lưu mật khẩu dạng rõ?** Nếu database bị lộ, mật khẩu dạng rõ sẽ bị đọc trực tiếp. Bcrypt lưu hash một chiều và có cơ chế làm chậm thử đoán mật khẩu; khi đăng nhập chỉ so sánh bằng `bcrypt.compare`.

### 7. Cookie `tokenUser` có tác dụng gì?

**Trả lời:** Cookie chứa token nhận diện phiên đăng nhập. Mỗi request, middleware lấy token từ cookie và tìm user có `tokenUser` tương ứng, còn active và chưa bị xóa. Cookie có `httpOnly`, nên JavaScript phía trình duyệt không đọc trực tiếp được; `sameSite: "lax"` giảm một số request cross-site. Cookie này không chứa mật khẩu hay hồ sơ đầy đủ.

**Vị trí:** `middlewares/client/user.middleware.js`, `controllers/client/user.controller.js`.

### 8. Đăng xuất có xóa tài khoản hay dữ liệu giỏ hàng không?

**Trả lời:** Không. Đăng xuất xóa cookie `tokenUser`, `cartId` và cookie favorites ở trình duyệt. Controller không xóa document cart gắn `user_id` trong MongoDB. Khi đăng nhập lại, middleware có thể tìm cart đó theo user và đặt lại cookie `cartId`.

**Vị trí:** hàm `logout` trong `controllers/client/user.controller.js`; `middlewares/client/cart.middleware.js`.

### 9. Quên mật khẩu và đặt lại mật khẩu ra sao?

**Trả lời:** Người dùng gửi email yêu cầu; server tạo OTP, lưu hash OTP và thời hạn vào user rồi gửi mã qua email. Khi OTP hợp lệ, server tạo reset session ngẫu nhiên; database lưu hash session, trình duyệt giữ token trong cookie có thời hạn. Khi đặt mật khẩu mới, server xác thực session, kiểm tra mật khẩu và xác nhận, hash mật khẩu mới bằng bcrypt, vô hiệu hóa token đăng nhập cũ và xóa cookie reset.

**Lý do lưu hash OTP/session:** Nếu database bị đọc, kẻ khác không lấy được ngay mã/session nguyên bản để hoàn tất đặt lại mật khẩu.

**Vị trí:** các hàm `forgotPasswordPost`, `verifyPasswordOtpPost`, `resetPasswordPost` trong `controllers/client/user.controller.js`.

### 10. Đổi mật khẩu khác đặt lại mật khẩu thế nào?

**Trả lời:** Đổi mật khẩu là thao tác của user đã đăng nhập, yêu cầu mật khẩu hiện tại đúng rồi mới lưu mật khẩu mới. Đặt lại mật khẩu dùng luồng OTP khi người dùng không thể đăng nhập. Cả hai trường hợp đều lưu hash, không lưu mật khẩu gốc.

### 11. Hệ thống phân biệt guest với khách đăng nhập ra sao?

**Trả lời:** Middleware `currentUser` xác định user từ cookie `tokenUser`. Nếu tìm thấy tài khoản hợp lệ thì request có `req.user`; nếu không thì coi là guest. Guest được nhận diện theo các cookie riêng như `cartId` và `guestId`, không phải tài khoản user.

---

## C. Giỏ hàng và cookie

### 12. Guest thêm sản phẩm vào giỏ thì dữ liệu lưu ở đâu?

**Trả lời mẫu:** “Cookie `cartId` chỉ lưu ID của document cart, không chứa danh sách sản phẩm. Cart và các dòng sản phẩm được lưu trong MongoDB collection `carts`. Middleware tạo cart nếu chưa có, gia hạn `expiresAt` cho guest và đặt cookie `cartId`. Khi thêm sản phẩm, controller tìm cart bằng ID đó, kiểm tra sản phẩm/biến thể/tồn kho rồi cập nhật dòng hàng trong database.”

**Vị trí:** `middlewares/client/cart.middleware.js`, `controllers/client/cart.controller.js`, `models/cart.model.js`.

### 13. Cookie `cartId` có chức năng gì?

**Trả lời:** Giữ mã để server nhận ra cart đang dùng giữa các request. Với guest, middleware dùng ID này để truy vấn cart. Với người đã đăng nhập, cart tìm theo `user_id` mới là dữ liệu chuẩn; middleware đồng bộ `cartId` về ID cart của user. Cookie được đặt `httpOnly`, `sameSite: "lax"`; guest có thời hạn 24 giờ. Dữ liệu giỏ không được lưu nguyên trong cookie.

**Tại sao không lưu cả giỏ trong cookie?** Giỏ có thể nhiều dòng và cần cập nhật an toàn. Lưu ở MongoDB giúp server kiểm soát dữ liệu, kiểm tra lại giá/tồn kho và duy trì giỏ giữa nhiều lần truy cập. Cookie chỉ làm khóa tham chiếu gọn.

### 14. `guestId` dùng để làm gì? Có phải `cartId` không?

**Trả lời:** `guestId` là mã định danh guest, được checkout dùng để gắn địa chỉ/đơn với khách chưa đăng nhập. `cartId` là ID của cart cụ thể. Hai cookie có mục đích khác nhau. `guestId` được tạo ở luồng checkout nếu chưa có; `cartId` được middleware cart sử dụng.

### 15. Khi đăng nhập, cart guest và cart tài khoản được hợp nhất thế nào?

**Trả lời:** Server đọc cart guest từ cookie `cartId`, đồng thời tìm cart tài khoản theo `user_id`.

1. Nếu tài khoản chưa có cart nhưng guest có cart: gắn `user_id` vào cart guest, bỏ `expiresAt` để cart không bị TTL xóa.
2. Nếu cả hai có cart: so khớp từng dòng theo `product_id + size + color`. Dòng trùng thì cộng `quantity`; dòng khác thì thêm vào cart tài khoản. Lưu cart tài khoản rồi xóa cart guest.
3. Nếu tài khoản có cart nhưng guest không có: dùng cart tài khoản.
4. Sau đó đặt cookie `cartId` trỏ tới cart tài khoản.

**Vị trí:** `establishCustomerSession` trong `controllers/client/user.controller.js`.

**Điểm cần trình bày chính xác:** Nếu cả tài khoản và guest chưa có cart ở thời điểm đăng nhập, hàm đăng nhập không tạo cart ngay. Middleware `cartId` ở request tiếp theo tạo cart gắn `user_id`.

### 16. Vì sao cart guest có hạn còn cart user thì không?

**Trả lời:** Guest chưa có tài khoản làm khóa lâu dài, nên cart được gắn `expiresAt` và MongoDB TTL tự dọn sau thời gian hết hạn (middleware gia hạn thêm 24 giờ theo lần truy cập). Cart user được gắn `user_id`; khi đăng nhập, `expiresAt` bị bỏ để giữ lại cho lần sau. Đây là lựa chọn nghiệp vụ nhằm giảm dữ liệu guest cũ và bảo toàn giỏ của khách hàng.

### 17. Khi thêm sản phẩm, server kiểm tra những gì?

**Trả lời:** Controller xác minh sản phẩm tồn tại, chưa bị xóa và đang hoạt động; kiểm tra biến thể size/màu hợp lệ; kiểm tra tồn kho và số lượng. Nếu dòng cùng sản phẩm, size và màu đã có thì tăng quantity; nếu chưa có thì thêm dòng mới. Số lượng không được vượt tồn kho. Việc kiểm tra ở server cần thiết vì dữ liệu gửi từ trình duyệt có thể bị sửa.

### 18. “Mua ngay” khác “Thêm vào giỏ” thế nào?

**Trả lời:** Thêm vào giỏ cập nhật cart mua sắm hiện tại. Mua ngay tạo cart tạm chỉ chứa mặt hàng được chọn, giữ ID bằng cookie `buyNowCartId` trong thời gian ngắn và checkout ưu tiên cart tạm đó. Vì vậy mua ngay không ghi đè giỏ hàng thường. Khi đặt hàng thành công, cart mua ngay bị xóa và cookie bị xóa.

**Vị trí:** `controllers/client/cart.controller.js`, `controllers/client/checkout.controller.js`.

### 19. Favorites guest và user được lưu thế nào?

**Trả lời:** Guest giữ danh sách ID sản phẩm trong cookie `favoriteIds`; user lưu danh sách chuẩn trong `users.favoriteIds`. Khi đăng nhập, danh sách guest được hợp nhất với danh sách user và loại ID trùng. Middleware đưa danh sách hợp lệ vào `res.locals` để giao diện hiển thị số lượng/yêu thích.

**Vị trí:** `middlewares/client/favorite.middleware.js`, `controllers/client/favorites.controller.js`, `establishCustomerSession`.

---

## D. Sản phẩm, tìm kiếm và giá

### 20. Trang sản phẩm và trang chi tiết lấy dữ liệu ra sao?

**Trả lời:** Controller truy vấn sản phẩm phù hợp điều kiện hoạt động/chưa xóa, có thể lấy danh mục, biến thể và sản phẩm liên quan rồi truyền dữ liệu cho Pug render. Router sản phẩm định nghĩa URL; nghiệp vụ nằm trong `controllers/client/products.controller.js`.

### 21. Tìm kiếm và lọc hoạt động thế nào?

**Trả lời:** Request gửi từ khóa hoặc điều kiện lọc qua query string. Controller xây dựng điều kiện MongoDB, truy vấn sản phẩm và trả trang kết quả. Live search gọi endpoint API để lấy gợi ý; tải thêm dùng phân trang/offset. Cần giải thích rõ dữ liệu lọc được kiểm tra và xây dựng ở server, không chỉ lọc giao diện.

### 22. Giá bán được tính ở đâu? Có tin giá từ trình duyệt không?

**Trả lời:** Server tính giá từ dữ liệu sản phẩm, biến thể và phần trăm giảm giá bằng helper giá. Khi xem giỏ/checkout, server đọc lại dữ liệu MongoDB và tính lại tổng; lúc tạo order lưu snapshot giá tại thời điểm đặt. Không nên dùng giá do trình duyệt gửi lên làm nguồn chuẩn vì người dùng có thể sửa request.

**Vị trí:** `helpers/productPrice.js`, `controllers/client/cart.controller.js`, `controllers/client/checkout.controller.js`.

**Luồng hiển thị giá và tính tiền:**

1. Ở danh sách/chi tiết sản phẩm, `helpers/productPrice.js` chuẩn hóa giá gốc và giá sau giảm. Nếu giảm theo phần trăm, giá mới được làm tròn đến bội số 10.000 đồng gần nhất. Với sản phẩm có biến thể, trang sản phẩm có thể hiển thị mức giá thấp nhất trong các biến thể.
2. Trong giỏ hàng và checkout, server lấy lại sản phẩm/biến thể từ MongoDB để xác định đơn giá hiện tại; thành tiền từng dòng được tính bằng `đơn giá × số lượng`.
3. Khi checkout, `subtotal` là tổng giá gốc (`originalPrice × quantity`); `discountTotal` là tổng phần chênh lệch giữa giá gốc và giá bán; phí vận chuyển hiện là 0. Số tiền phải trả được tính bằng `subtotal - discountTotal + shippingFee`.
4. Khi tạo đơn, các giá và thành tiền được lưu thành snapshot trong `order.products`, cùng `subtotal`, `discountTotal`, `shippingFee` và `total`. Trang hoàn tất đơn và trang quản trị đọc các giá trị snapshot này để hiển thị, nên giá lịch sử không đổi khi giá sản phẩm được cập nhật sau đó.

**Lưu ý khi đối chiếu giao diện:** `views/client/pages/checkout/index.pug` hiện đang dùng `subtotal` cho dòng “Tổng cộng”. Nếu đơn có giảm giá, số cần hiển thị ở dòng này phải là `subtotal - discountTotal + shippingFee`; giá trị `total` lưu trong order đã được tính theo công thức đó ở `placeOrder`.

**Ví dụ:** Sản phẩm có giá gốc 200.000₫, giá bán sau giảm 180.000₫, số lượng 2 và miễn phí vận chuyển: `subtotal = 400.000₫`, `discountTotal = 40.000₫`, `total = 360.000₫`. Mỗi dòng sản phẩm hiển thị thành tiền 360.000₫.

---

## E. Địa chỉ, checkout, đơn hàng và thanh toán

### 23. Checkout phân biệt địa chỉ guest và user thế nào?

**Trả lời:** User đăng nhập được nhận diện bằng `req.user._id`; guest được nhận diện bằng cookie `guestId`. Địa chỉ lưu trong MongoDB với `owner_id` gắn chủ sở hữu. Khi tải hoặc xóa địa chỉ, server phải giới hạn theo đúng owner hiện tại để guest/user không thao tác địa chỉ của người khác.

**Vị trí:** `models/address.model.js`, `controllers/client/checkout.controller.js`, `controllers/client/user.controller.js`.

**Luồng địa chỉ mặc định:** Mỗi địa chỉ lưu trường `isDefault`; địa chỉ còn được gắn với chủ sở hữu qua `owner_id` (và có thể có `customer_id` để tương thích dữ liệu cũ). Khi khách thêm địa chỉ trong checkout, địa chỉ đầu tiên tự thành mặc định; nếu khách đánh dấu **Đặt làm địa chỉ mặc định**, server bỏ cờ mặc định ở các địa chỉ khác cùng chủ sở hữu rồi lưu địa chỉ mới là mặc định. Khách đăng nhập cũng có thể vào sổ địa chỉ, chọn **Đặt làm mặc định** hoặc đánh dấu khi thêm/sửa địa chỉ. Route đặt mặc định chỉ tìm địa chỉ thuộc tài khoản hiện tại, bỏ `isDefault` ở các địa chỉ cùng tài khoản, rồi bật cờ cho địa chỉ được chọn.

Khi mở checkout, server truy vấn địa chỉ theo owner và sắp xếp địa chỉ mặc định lên trước. Giao diện chọn sẵn địa chỉ có `isDefault`; nếu chưa có địa chỉ nào được đánh dấu thì chọn địa chỉ đầu tiên trong danh sách. Khách vẫn có thể chọn địa chỉ khác cho đơn hiện tại; việc chọn radio ở checkout không tự đổi địa chỉ mặc định đã lưu. Nếu xóa địa chỉ mặc định, hệ thống chọn một địa chỉ còn lại làm mặc định.

**Vị trí:** `isDefault` trong `models/address.model.js`; thêm/xóa địa chỉ trong `controllers/client/checkout.controller.js`; sổ địa chỉ và cập nhật mặc định trong `controllers/client/user.controller.js`; giao diện `views/client/pages/user/addresses.pug` và `views/client/pages/checkout/index.pug`; các route trong `routers/client/user.router.js` và `routers/client/checkout.router.js`.

### 24. Khi khách bấm đặt hàng, server làm những bước nào?

**Trả lời:** Server chọn cart thường hoặc cart mua ngay; đọc lại sản phẩm và biến thể từ MongoDB; kiểm tra sản phẩm còn hoạt động, địa chỉ hợp lệ, phương thức thanh toán, giá và tồn kho; tính lại subtotal/discount/total ở server; tạo snapshot mặt hàng, giá và thông tin nhận hàng vào order. Với user, order gắn `customer_id`; guest gắn `guest_id`. Sau đó xử lý kho và thanh toán theo phương thức được chọn.

**Tại sao lưu snapshot trong order?** Thông tin catalog có thể thay đổi sau này. Snapshot giữ lại tên, giá, biến thể, số lượng và tổng tiền như lúc khách đặt, phục vụ tra cứu và đối soát.

### 25. Đặt COD xử lý thế nào?

**Trả lời:** Server trừ kho có điều kiện để chỉ thành công nếu số lượng tồn đủ, sau đó tạo order trạng thái `placed`, thanh toán `unpaid`, phương thức `cod`. Nếu tạo order thất bại sau khi trừ kho, server hoàn lại số lượng đã trừ. Khi hoàn tất, cart thường được làm trống; cart mua ngay được xóa. Các bước chính trong `placeOrder` của `controllers/client/checkout.controller.js`.

### 26. VNPay xử lý thế nào?

**Trả lời:** Server tạo dữ liệu thanh toán từ order và cấu hình, tạo chữ ký HMAC-SHA512 rồi chuyển trình duyệt đến VNPay. Khi trình duyệt quay về Return URL, server xác minh chữ ký và đối chiếu thông tin giao dịch với order trước khi cập nhật trạng thái thanh toán. Không được chỉ dựa vào tham số do trình duyệt gửi nếu chữ ký không hợp lệ.

**Giải thích HMAC:** HMAC tạo mã kiểm tra toàn vẹn từ dữ liệu và secret dùng chung. Nếu dữ liệu bị sửa hoặc chữ ký không khớp thì response không được tin cậy.

**Vị trí:** `helpers/vnpay.js`, `controllers/client/checkout.controller.js`, `docs/vnpay-sandbox.md`.

### 27. Trạng thái đơn và trạng thái thanh toán có giống nhau không?

**Trả lời:** Không. `status` mô tả tiến trình xử lý/giao hàng, ví dụ `placed`, `preparing`, `shipping`, `delivered`, `cancelled`; `paymentStatus` mô tả tiền, ví dụ `unpaid`, `pending`, `paid`, `failed`. Tách hai trường giúp một đơn đang giao vẫn có thể biểu diễn rõ trạng thái thanh toán.

### 28. Khách guest tra cứu đơn như thế nào?

**Trả lời:** Khách nhập thông tin tra cứu, server tìm đơn và cấp cookie `orderAccess` đã ký để cấp quyền truy cập đơn đó. Cookie có thời hạn, `httpOnly`, `sameSite: "lax"`. Khách đăng nhập xem đơn theo tài khoản; đăng nhập còn có bước liên kết đơn guest theo email trong code hiện tại.

Có thể giải thích ngắn khi bảo vệ: “Sau khi mã đơn và số điện thoại nhận hàng khớp, hệ thống cấp cookie orderAccess đã ký, có hạn 30 ngày. Cookie giúp khách guest tiếp tục truy cập đúng đơn đó mà không phải tra cứu lại ở mỗi lần xem.”

**Luồng mua lại:** Tại danh sách đơn hàng, khách bấm **Mua lại**; trình duyệt gửi `POST /orders/:orderId/reorder`. Hàm `reorder` trong `controllers/client/orders.controller.js` kiểm tra mã đơn rồi xác minh quyền truy cập bằng một trong ba cách: đơn gắn với tài khoản đang đăng nhập, đơn gắn với `guestId` hiện tại, hoặc đơn đã được tra cứu và xác nhận bằng cookie ký `orderAccess`. Nếu không có quyền, server báo lỗi và quay về danh sách.

Sau khi xác minh, server lấy **sản phẩm đầu tiên** trong đơn và kiểm tra sản phẩm chưa bị xóa (`deleted: false`) và vẫn đang mở bán (`status: "active"`). Nếu sản phẩm không còn bán, khách nhận thông báo lỗi tại trang chi tiết đơn. Nếu còn bán, server chuyển hướng sang trang chi tiết sản phẩm, kèm màu sắc và kích cỡ của dòng hàng đầu tiên nếu có. Khách kiểm tra lựa chọn rồi tự thêm sản phẩm vào giỏ. Luồng này không tự đưa toàn bộ đơn cũ vào giỏ và không tạo đơn mới ngay; giá và tồn kho được kiểm tra lại trong luồng thêm giỏ/checkout.

**Vị trí:** nút mua lại ở `views/client/pages/orders/index.pug`; route `POST /:orderId/reorder` ở `routers/client/orders.router.js`; xác minh quyền và chuyển hướng trong hàm `reorder` ở `controllers/client/orders.controller.js`.

### 29. Hủy đơn có hoàn kho không?

**Trả lời:** Khi đơn được hủy hợp lệ, hệ thống cập nhật trạng thái bằng điều kiện để tránh hủy sai trạng thái và khôi phục tồn kho từ các dòng trong order. Helper `helpers/cancel-order.js` gom logic khôi phục kho; controller phía client/admin gọi theo quyền và điều kiện tương ứng.

### 30. Vì sao cần cập nhật kho có điều kiện?

**Trả lời:** Nếu chỉ đọc tồn kho rồi trừ riêng, hai request đồng thời có thể cùng thấy hàng còn đủ và cùng bán vượt kho. Cập nhật có điều kiện (chỉ trừ khi tồn kho vẫn lớn hơn hoặc bằng lượng cần) giúp giảm nguy cơ oversell. Nếu cập nhật không thành công thì không được xem đơn là đặt thành công.

---

## F. Quản trị

### 31. Khu vực admin được bảo vệ ra sao?

**Trả lời:** Middleware admin kiểm tra cookie token và tài khoản hợp lệ. Middleware phân quyền đọc quyền của role để quyết định có cho phép thao tác hay không. Router admin gắn middleware bảo vệ trước khi vào controller. Việc đăng nhập chỉ xác định danh tính; phân quyền mới xác định tài khoản được làm hành động nào.

**Vị trí:** `middlewares/admin/auth.middleware.js`, `middlewares/admin/permission.middleware.js`, `configs/permissions.js`, `routers/admin/`.

### 32. Admin quản lý sản phẩm/danh mục/nhà cung cấp thế nào?

**Trả lời:** Các controller admin thực hiện CRUD và các thao tác trạng thái. Thay vì xóa cứng trong một số trường hợp, sản phẩm có thể được đánh dấu `deleted` để ẩn khỏi giao diện nhưng vẫn giữ quan hệ và dữ liệu lịch sử. Danh mục có kiểm tra sản phẩm đang dùng trước khi xóa. File tương ứng trong `controllers/admin/` và model trong `models/`.

### 33. Quản lý đơn hàng và dashboard lấy số liệu từ đâu?

**Trả lời:** Admin xem danh sách/chi tiết order từ collection `orders`, chuyển trạng thái theo luồng cho phép. Dashboard và analytics tổng hợp dữ liệu đơn hàng bằng truy vấn/aggregation MongoDB. Doanh thu cần lọc theo trạng thái được xem là hoàn tất theo nghiệp vụ; không cộng đơn pending hoặc bị hủy như doanh thu thực nhận.

---

## G. Câu hỏi sửa code có thể gặp

### 34. Nếu muốn đổi hạn cart guest từ 24 giờ sang 48 giờ, sửa ở đâu?

**Trả lời:** Kiểm tra cả thời gian `expiresAt` được gán trong `middlewares/client/cart.middleware.js` và `maxAge` cookie `cartId`. Nếu chỉ đổi một chỗ, cookie có thể hết hạn khác thời gian MongoDB TTL. Cần giữ hai mốc nhất quán và kiểm tra phần cart được chuyển thành cart user thì bỏ `expiresAt`.

### 35. Nếu dòng cart trùng phải xét thêm chất liệu thì sửa gì?

**Trả lời:** Xác định chất liệu đã được lưu trong schema cart và được gửi/kiểm tra ở endpoint thêm hàng chưa. Nếu chưa thì cập nhật đồng bộ schema, validate request, logic tìm dòng trùng khi add, logic merge khi login, và phần hiển thị/checkout/order snapshot. Chỉ thêm điều kiện vào một hàm sẽ khiến các luồng tạo và gộp cart hiểu dòng hàng khác nhau.

### 36. Nếu không cho đặt khi tồn kho vừa hết thì kiểm tra ở đâu?

**Trả lời:** Cần kiểm tra lại ở server ngay khi place order, không chỉ lúc thêm vào cart. Sản phẩm có thể hết hàng giữa lúc thêm giỏ và checkout. Cập nhật kho nên có điều kiện atomic; nếu thất bại, trả thông báo và không tạo order thành công.

### 37. Nếu khách sửa giá hoặc quantity trong DevTools thì sao?

**Trả lời:** Không tin dữ liệu quan trọng từ client. Server lấy sản phẩm, giá và tồn kho từ database, validate quantity rồi tính lại tổng. Client chỉ gửi lựa chọn cần thiết như product ID, variant và số lượng; server quyết định giá cuối.

---

## H. JavaScript và khái niệm nền tảng

### 38. `const`, `let`, `var` khác nhau thế nào?

**Trả lời:** `const`, `let` và `var` là các từ khóa trong JavaScript dùng để **khai báo biến**. Biến là tên đại diện cho một giá trị mà chương trình sử dụng. Ba từ khóa khác nhau ở việc có được gán lại giá trị hay không và phạm vi biến có hiệu lực:

- `const`: phải khởi tạo khi khai báo và không thể gán lại biến. Với object/array, `const` chỉ cố định tham chiếu; thuộc tính hoặc phần tử bên trong vẫn có thể thay đổi.
- `let`: có thể gán lại và có phạm vi trong block `{}`. Dùng khi giá trị biến cần thay đổi trong quá trình xử lý.
- `var`: có phạm vi function (hoặc global nếu khai báo ngoài function), không có block scope; cho phép khai báo lại trong cùng phạm vi và có hành vi hoisting khiến việc dùng trước dòng khai báo dễ gây nhầm.

Trong code hiện đại nên ưu tiên `const` khi không cần gán lại, rồi dùng `let` khi cần thay đổi giá trị. Hạn chế `var` để phạm vi biến rõ ràng hơn.

**Ví dụ từ luồng cart:** `const guestCartId` không cần gán lại; `let accountCart` được gán lại sau khi nhận cart guest.

### 39. `if/else` dùng để làm gì?

**Trả lời:** Rẽ nhánh theo điều kiện. Ví dụ merge cart: nếu dòng trùng thì cộng số lượng, `else` thì thêm dòng mới. Cũng dùng để phân biệt user và guest, COD và VNPay, dữ liệu hợp lệ và lỗi.

### 40. Những vòng lặp nào xuất hiện trong dự án?

**Trả lời:**

- `for...of`: duyệt từng phần tử theo thứ tự; dễ dùng với `await` bên trong. Ví dụ duyệt từng item cart guest để merge.
- `forEach`: chạy callback cho mỗi phần tử; tiện thao tác đồng bộ nhưng không phù hợp nếu cần `await` tuần tự.
- `map`: biến mỗi phần tử thành giá trị mới và trả về mảng mới; không nên dùng chỉ để tạo side effect.
- `reduce`: gom mảng thành một giá trị, ví dụ cộng tổng quantity trong cart.
- `find`: tìm phần tử đầu tiên thỏa điều kiện, ví dụ tìm dòng cart cùng product/size/color.

### 41. Hàm bất đồng bộ `async/await` là gì?

**Trả lời:** Truy vấn database và gửi email là công việc bất đồng bộ. Hàm `async` luôn trả Promise; `await` chờ Promise hoàn tất bên trong hàm async để code dễ đọc như xử lý tuần tự. Dùng `try/catch` để bắt lỗi, tránh request lỗi không được xử lý.

### 42. Promise là gì?

**Trả lời:** Promise đại diện cho kết quả sẽ có trong tương lai của một thao tác bất đồng bộ. Nó có thể pending, fulfilled hoặc rejected. `await` là cú pháp thuận tiện để chờ Promise; lỗi rejected có thể bắt bằng `try/catch`.

### 43. `==` và `===` khác nhau thế nào?

**Trả lời:** `==` có thể ép kiểu trước khi so sánh; `===` so sánh cả giá trị và kiểu. Nên ưu tiên `===` để tránh kết quả bất ngờ. ID Mongoose đôi khi cần chuyển về `String(...)` trước khi so sánh.

### 44. `null` và `undefined` khác nhau ra sao?

**Trả lời:** `undefined` thường là chưa có giá trị/thuộc tính chưa được gán. `null` thể hiện chủ động không có đối tượng/giá trị. Trong code, `cart = null` biểu thị chưa tìm thấy cart; `expiresAt = undefined` bỏ thời hạn khỏi cart user.

### 45. Middleware `next()` và `next(error)` làm gì?

**Trả lời:** `next()` chuyển request sang middleware/controller tiếp theo. `next(error)` chuyển lỗi sang error-handling middleware của Express. Nếu middleware không gọi `next()` và cũng không gửi response, request sẽ bị treo.

### 46. HTTP GET và POST khác gì?

**Trả lời:** GET thường dùng đọc dữ liệu và tham số thường nằm trong URL; POST gửi dữ liệu để tạo/thay đổi nghiệp vụ. Thao tác thay đổi dữ liệu nên dùng method phù hợp và cần bảo vệ chống gửi sai/giả mạo. Một số route hiện tại vẫn dùng GET cho thao tác xóa giỏ; nếu được hỏi có thể nêu đây là điểm có thể cải tiến sang POST/DELETE để đúng ngữ nghĩa HTTP hơn.

### 47. CRUD là gì?

**Trả lời:** Create, Read, Update, Delete: tạo, đọc, cập nhật, xóa. Ví dụ admin tạo sản phẩm, xem danh sách, sửa thông tin và xóa/ẩn sản phẩm. Một số nghiệp vụ dùng soft delete để giữ lịch sử thay vì xóa vật lý.

### 48. Schema và Model trong Mongoose là gì?

**Trả lời:** Schema mô tả trường dữ liệu, kiểu, mặc định, ràng buộc và index. Model được tạo từ schema để truy vấn/tạo/cập nhật document trong collection MongoDB. Ví dụ `cart.model.js` định nghĩa `user_id`, `expiresAt`, `products` và TTL index.

### 49. Index và TTL index là gì?

**Trả lời:** Index giúp database tìm dữ liệu nhanh hơn, đổi lại tốn bộ nhớ/dung lượng và làm ghi dữ liệu có thêm chi phí cập nhật index. TTL index tự xóa document sau thời điểm quy định; dự án dùng index trên `expiresAt` để dọn cart guest hết hạn. TTL cleanup không nhất thiết xảy ra chính xác đúng giây hết hạn.

### 50. `lean()` trong Mongoose có tác dụng gì?

**Trả lời:** `lean()` trả về object JavaScript thuần thay vì Mongoose document đầy đủ chức năng. Thường nhẹ và nhanh hơn khi chỉ đọc dữ liệu để render/đối chiếu, nhưng object không có các method như `.save()`.

### 51. Soft delete khác hard delete thế nào?

**Trả lời:** Soft delete đánh dấu bản ghi đã xóa (ví dụ `deleted: true`) nhưng vẫn giữ document; hard delete xóa document khỏi database. Soft delete hữu ích khi cần giữ lịch sử hoặc tránh làm hỏng quan hệ. Truy vấn hiển thị phải lọc bản ghi đã xóa.

### 52. Validate ở frontend có đủ không?

**Trả lời:** Không. Frontend giúp người dùng nhập đúng và có phản hồi nhanh; request vẫn có thể bị sửa hoặc gọi trực tiếp. Server phải validate lại dữ liệu, quyền sở hữu, trạng thái sản phẩm, giá và tồn kho trước khi ghi database.

### 53. Authentication và authorization khác nhau thế nào?

**Trả lời:** Authentication xác minh “bạn là ai” (ví dụ token user/admin). Authorization xác định “bạn được phép làm gì” (ví dụ role có quyền quản lý sản phẩm). Đăng nhập thành công không đồng nghĩa được quyền làm mọi thao tác admin.

### 54. HTTP-only cookie có ý nghĩa gì?

**Trả lời:** Trình duyệt không cho JavaScript đọc cookie đó trực tiếp, giúp giảm nguy cơ lấy token qua một số lỗ hổng XSS. Cookie vẫn được trình duyệt tự gửi theo request phù hợp; vì vậy cần cấu hình `sameSite`, HTTPS/`secure` trong môi trường production và cân nhắc bảo vệ CSRF cho thao tác thay đổi dữ liệu.

---

## I. Câu kết luận có thể dùng khi bảo vệ

### 55. Điểm cần nhấn mạnh về nghiệp vụ của dự án là gì?

**Trả lời mẫu:** “Em thiết kế luồng mua hàng để dữ liệu quan trọng được kiểm tra ở server. Guest vẫn mua được nhờ cart MongoDB được nhận diện bằng cookie; khi đăng nhập, cart guest được gắn hoặc gộp vào cart tài khoản. Khi checkout, server đọc lại giá, biến thể và tồn kho, tạo snapshot đơn hàng, rồi xử lý COD hoặc VNPay. Tài khoản, cart, địa chỉ và đơn hàng có quan hệ riêng để khách có thể quay lại tra cứu và tiếp tục mua sắm.”

### 56. Nếu chưa nhớ chính xác một chi tiết code thì trả lời thế nào?

**Trả lời:** Không đoán như thể chắc chắn. Nêu phần mình nắm được của luồng, chỉ ra controller/middleware/model cần mở để xác minh, rồi giải thích cách kiểm tra. Khi bảo vệ, câu trả lời đúng và có căn cứ tốt hơn khẳng định sai tên trường hoặc hành vi không có trong code.

---

## Danh sách file nên mở nhanh trước buổi phản biện

- Khởi động và đăng ký router: `index.js`, `routers/client/index.router.js`, `routers/admin/index.router.js`.
- Đăng nhập, đăng ký, OTP, cart merge, logout: `controllers/client/user.controller.js`.
- Nhận diện user/cart/favorites: `middlewares/client/user.middleware.js`, `middlewares/client/cart.middleware.js`, `middlewares/client/favorite.middleware.js`.
- Schema dữ liệu: `models/user.model.js`, `models/cart.model.js`, `models/order.model.js`, `models/address.model.js`, `models/product.model.js`.
- Cart và checkout: `controllers/client/cart.controller.js`, `controllers/client/checkout.controller.js`.
- VNPay: `helpers/vnpay.js`, `docs/vnpay-sandbox.md`.
- Đơn hàng: `controllers/client/orders.controller.js`, `controllers/admin/order.controller.js`, `helpers/cancel-order.js`.
- Quyền admin: `middlewares/admin/auth.middleware.js`, `middlewares/admin/permission.middleware.js`, `configs/permissions.js`.
- Sản phẩm và giá: `controllers/client/products.controller.js`, `helpers/productPrice.js`.

## J. Dashboard và báo cáo trong trang quản trị

### 57. Dashboard lấy và hiển thị dữ liệu như thế nào?

**Trả lời mẫu:** “Quản trị viên đăng nhập và mở `/admin/dashboard`. Router admin gắn middleware `requireAuth`, sau đó `dashboard.controller.js` lấy khoảng mặc định là 7 ngày gần nhất theo múi giờ Việt Nam, truy vấn collection `orders` bằng aggregation trên `createdAt` và render trang Pug. Trang tổng quan hiển thị doanh thu, tổng số đơn, số đơn đã giao và số đơn đã hủy. Doanh thu chỉ cộng `total` của đơn có trạng thái `delivered`; tổng số đơn vẫn đếm mọi trạng thái trong khoảng ngày.”

Biểu đồ được tải riêng sau khi trang mở. `public/admin/js/dashboard.js` gửi khoảng ngày đã chọn tới `GET /admin/dashboard/chart-data`. Controller kiểm tra định dạng ngày và ngày bắt đầu không sau ngày kết thúc, truy vấn dữ liệu, rồi trả JSON gồm nhãn thời gian, số đơn, doanh thu và các chỉ số tổng hợp. Khoảng dưới 31 ngày được gom theo ngày; khoảng dài hơn được gom theo tháng. JavaScript cập nhật biểu đồ và các thẻ chỉ số mà không tải lại toàn trang. Nếu đầu vào sai hoặc truy vấn lỗi, giao diện hiển thị thông báo.

**Vị trí:** `routers/admin/index.router.js`, `routers/admin/dashboard.router.js`, `controllers/admin/dashboard.controller.js`, `views/admin/pages/dashboard/index.pug`, `public/admin/js/dashboard.js`, `models/order.model.js`.

### 58. Báo cáo doanh thu khác dashboard như thế nào và số liệu được tính ra sao?

**Trả lời mẫu:** “Màn hình `/admin/analytics` phục vụ xem báo cáo chi tiết theo khoảng ngày. Request phải qua `requireAuth` và `requirePermission("orders_view")`. Khi mở trang, controller lấy mặc định 7 ngày gần nhất và tính số liệu ban đầu để render Pug. Phần trình duyệt gọi `GET /admin/analytics/data` với ngày bắt đầu và kết thúc; server xác thực khoảng ngày rồi tổng hợp các đơn `delivered` trong khoảng đó.”

Báo cáo có ba chỉ số: **doanh thu** là tổng `total` của đơn đã giao; **giá vốn** là tổng `costPrice × quantity` trên các sản phẩm trong đơn; **lợi nhuận gộp** là doanh thu trừ giá vốn. Giá vốn được tính từ `costPrice` đã lưu trong từng dòng sản phẩm của đơn hàng. Biểu đồ trình bày ba chuỗi này theo ngày nếu khoảng dưới 31 ngày, nếu dài hơn thì theo tháng. Các mốc không có đơn vẫn xuất hiện với giá trị 0. Khi người dùng đổi khoảng ngày, JavaScript tải JSON mới và cập nhật biểu đồ cùng các thẻ số liệu.

Nút **Xuất Excel** gọi `GET /admin/analytics/export` với cùng khoảng ngày. Server kiểm tra ngày, dùng lại phép tổng hợp báo cáo và tạo file `.xlsx` có trang tổng hợp cùng trang chi tiết theo ngày hoặc theo tháng, rồi trả file để trình duyệt tải xuống. Nếu khoảng ngày không hợp lệ hoặc tạo file thất bại, giao diện nhận thông báo lỗi.

**Vị trí:** `routers/admin/index.router.js`, `routers/admin/analytics.router.js`, `controllers/admin/analytics.controller.js`, `views/admin/pages/analytics/index.pug`, `public/admin/js/analytics.js`, `models/order.model.js`.

### 59. Những điểm cần trình bày chính xác về số liệu dashboard và báo cáo là gì?

- Khoảng thời gian mặc định của cả hai màn hình là 7 ngày gần nhất, tính theo ngày Việt Nam; ngày kết thúc được tính trọn ngày.
- Dashboard đếm tổng đơn ở mọi trạng thái, nhưng doanh thu chỉ ghi nhận đơn `delivered`. Số “hoàn thành” chính là số đơn đã giao.
- Báo cáo doanh thu chỉ lấy đơn `delivered`; lợi nhuận đang là **lợi nhuận gộp** (doanh thu trừ giá vốn sản phẩm), không phải lợi nhuận ròng vì phép tính hiện tại không trừ các chi phí khác.
- Dashboard được bảo vệ bằng đăng nhập admin. Router analytics còn yêu cầu quyền `orders_view`; cần có quyền này để xem báo cáo, tải dữ liệu và xuất Excel.
- Biểu đồ được tải qua endpoint JSON sau khi trang đã render; các thẻ ban đầu được render từ server, rồi JavaScript đồng bộ lại theo khoảng ngày đang chọn.

**Câu trả lời ngắn khi bảo vệ:** “Dashboard giúp theo dõi quy mô đơn và doanh thu đơn đã giao; báo cáo phân tích sâu doanh thu, giá vốn và lợi nhuận gộp của đơn đã giao. Cả hai đọc dữ liệu đơn hàng theo khoảng ngày, hỗ trợ xem theo ngày hoặc tháng; báo cáo còn cho phép xuất Excel và được giới hạn bởi quyền xem đơn hàng.”

Luồng thanh toán VNPay
1. Khách chọn VNPay ở checkout
Checkout chỉ bật lựa chọn VNPay khi server có đủ cấu hình VNPAY_TMN_CODE, VNPAY_HASH_SECRET và VNPAY_RETURN_URL. Khi gửi yêu cầu đặt hàng, server kiểm tra lại phương thức và cấu hình; thông tin từ giao diện không được xem là nguồn đáng tin duy nhất.
2. Server tạo đơn và link thanh toán
Trong placeOrder, server xác thực địa chỉ, đọc giỏ hàng từ MongoDB, lấy lại thông tin sản phẩm và tính giá. Sau đó tạo order với:
- paymentMethod: "vnpay"
- paymentStatus: "pending"
- status: "payment_pending"
- paymentTxnRef làm mã đối chiếu giao dịch
Server tạo URL VNPay gồm số tiền, mã đơn, thời gian hết hạn sau 15 phút, địa chỉ IP và các tham số giao dịch. Số tiền được gửi theo đơn vị VNPay yêu cầu là VND nhân 100. Các tham số được sắp xếp và ký bằng HMAC-SHA512 với VNPAY_HASH_SECRET; order được lưu trước khi trình duyệt chuyển tới trang VNPay.
3. VNPay trả kết quả về cửa hàng
Sau khi khách thanh toán hoặc hủy, trình duyệt quay lại route /checkout/vnpay-return. Server:
1. Xác minh chữ ký phản hồi bằng secret; chữ ký sai thì không xử lý kết quả.
2. Tìm order theo paymentTxnRef.
3. Kiểm tra giao dịch thuộc order của khách hiện tại.
4. Đối chiếu mã merchant và số tiền với dữ liệu trong order.
5. Chỉ xem là thành công khi các thông tin hợp lệ và mã kết quả giao dịch/thanh toán đều là "00".
4. Nếu thanh toán thành công
Server chuyển order qua payment_confirming, đánh dấu paymentStatus: "paid" và lưu mã phản hồi, mã giao dịch, thời điểm thanh toán. Sau đó hệ thống trừ tồn kho và chuyển order sang placed. Cuối cùng cart thường được làm trống; cart “Mua ngay” được xóa cùng cookie buyNowCartId.
Nếu lúc VNPay trả về, tồn kho không còn đủ, code vẫn giữ đơn ở trạng thái placed và paid, đồng thời ghi lịch sử yêu cầu kiểm tra tồn kho. Đây là trường hợp cần nhân viên xử lý.
5. Nếu thanh toán thất bại và thử lại
Order vẫn ở payment_pending, nhưng paymentStatus chuyển thành failed. Trang kết quả hiện nút Thử thanh toán VNPay lại. Khi khách thử lại, server kiểm tra quyền sở hữu và trạng thái đơn, tạo paymentTxnRef mới, đặt trạng thái thanh toán về pending, rồi tạo URL VNPay mới. Giỏ chỉ được dọn sau khi thanh toán thành công.
Điểm cần nhớ khi trình bày: theo code hiện tại, kho được trừ khi xử lý kết quả VNPay thành công, không phải lúc vừa tạo đơn. Kết quả thanh toán được cập nhật qua Return URL của trình duyệt; dự án chưa cấu hình IPN



Khách chưa đăng nhập và khách đã đăng nhập đi qua cùng luồng đặt hàng. Khác biệt chính là server xác định chủ đơn và xác thực địa chỉ bằng mã nào.
1. Khi mở checkout
- Server lấy hoặc tạo guestId cho trình duyệt.
- Nếu đã đăng nhập, req.user có thông tin tài khoản; nếu chưa, req.user là null.
- Địa chỉ được tải theo chủ sở hữu:
  - Guest: địa chỉ có owner_id là guestId.
  - Khách đăng nhập: địa chỉ có owner_id là ID tài khoản.
- Checkout chọn cart mua ngay nếu có buyNowCartId; nếu không thì dùng cart thường cartId.
2. Khi bấm đặt hàng
Trong placeOrder, server thực hiện lần lượt:
1. Kiểm tra phương thức thanh toán là COD hoặc VNPay. Nếu chọn VNPay nhưng cửa hàng chưa cấu hình, yêu cầu quay lại checkout.
2. Xác thực địa chỉ được chọn thuộc đúng chủ hiện tại. Địa chỉ chỉ được tìm theo ID và owner_id/customer_id tương ứng, nên không thể chỉ gửi ID địa chỉ của người khác để dùng.
3. Đọc cart từ MongoDB, kiểm tra sản phẩm còn hoạt động, lấy lại giá và tính tổng ở server.
4. Tạo order chứa thông tin người nhận, địa chỉ giao hàng, ghi chú, các dòng sản phẩm và giá tại thời điểm đặt.
3. Khác nhau giữa guest và khách đăng nhập
	Khách chưa đăng nhập	Khách đã đăng nhập
Nhận diện	Cookie guestId	req.user._id từ phiên đăng nhập
Chủ địa chỉ được kiểm tra	owner_id = guestId	owner_id = ID tài khoản
Liên kết đơn hàng	guest_id = guestId; customer_id để trống	customer_id = ID tài khoản; đồng thời vẫn ghi guest_id của trình duyệt
Tra cứu đơn	Có thể dùng guestId; cũng có thể tra bằng mã đơn và số điện thoại để được cấp cookie orderAccess	Xem đơn theo customer_id của tài khoản


Nếu guest đăng nhập về sau, hệ thống có bước liên kết một số đơn guest với tài khoản dựa trên email đơn hàng trùng email tài khoản và đơn chưa có customer_id.
4. COD và VNPay xử lý khác nhau ra sao?
- COD: server kiểm tra và trừ tồn kho trước khi lưu order. Nếu tạo order lỗi, server hoàn lại phần tồn kho đã trừ. Khi lưu thành công, cart thường được làm trống; cart mua ngay bị xóa và cookie buyNowCartId bị xóa.
- VNPay: order được lưu với trạng thái payment_pending, thanh toán pending, rồi trình duyệt được chuyển sang VNPay. Khi VNPay trả kết quả, server xác minh phản hồi; nếu thành công thì cập nhật đơn, xử lý tồn kho và dọn cart. Nếu thanh toán thất bại, order vẫn được lưu ở trạng thái chờ thanh toán/thất bại để khách có thể thử thanh toán lại.
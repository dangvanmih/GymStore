# Luồng nghiệp vụ hệ thống GymStore

Tài liệu này mô tả các chức năng theo từng phân hệ và luồng xử lý đang có trong mã nguồn. Mỗi tính năng được chia thành các bước dạng bullet để dễ theo dõi. Dữ liệu được đối chiếu từ router, controller, middleware và model.

## Phân hệ khách hàng (Client)

### 1. Duyệt trang chủ và nội dung

- Người dùng truy cập `/` để xem trang chủ và các nội dung/sản phẩm được cấu hình.
- Người dùng truy cập `/introduction` để xem trang giới thiệu.
- Với mỗi request client, hệ thống nạp danh mục, nhận diện user từ cookie đăng nhập, nạp hoặc tạo giỏ hàng, tính tổng số lượng giỏ và nạp danh sách yêu thích cho giao diện.

### 2. Duyệt, lọc và tìm kiếm sản phẩm

- Người dùng truy cập `/products` để xem sản phẩm đang hoạt động và chưa bị xóa.
- Người dùng mở `/products/:slug` để xem sản phẩm trong danh mục; danh mục con cũng được đưa vào kết quả.
- Có thể lọc danh mục theo khoảng giá, màu sắc và kích thước. Khi lọc bằng AJAX, server trả về HTML danh sách sản phẩm để cập nhật trang.
- `/products/featured` hiển thị tối đa bốn sản phẩm được đánh dấu nổi bật.
- `/products/detail/:slug` hiển thị thông tin sản phẩm, lựa chọn size/màu và sản phẩm liên quan.
- Tìm kiếm đầy đủ dùng `/products/search?q=...`; trang tải trước tối đa tám kết quả và có thể tải thêm.
- Live search dùng `/products/api/search?keyword=...`, trả tối đa năm gợi ý cùng tổng số kết quả; `/products/search/more` tải thêm từng đợt tám sản phẩm.
- Giá được tính ở server từ giá gốc, giá biến thể và phần trăm giảm giá. Giá giảm được làm tròn đến 10.000 đồng theo helper hiện hành.

### 3. Đăng ký tài khoản khách hàng

- Khách nhập thông tin, email, mật khẩu và xác nhận mật khẩu.
- Server kiểm tra hai mật khẩu khớp và email chưa được sử dụng.
- Server hash mật khẩu bằng bcrypt, tạo user ở trạng thái `inactive`, sinh OTP sáu chữ số có hiệu lực ba phút và gửi OTP qua email.
- Email đang xác thực được đặt trong cookie `emailRegister` để trang nhập OTP biết tài khoản nào cần xác minh.
- Khách nhập OTP; server đối chiếu OTP và hạn sử dụng trong MongoDB.
- OTP đúng thì user được chuyển sang `active`, cookie email xác thực được xóa và khách có thể đăng nhập.
- Có thể gửi lại OTP sau thời gian chờ 60 giây; OTP mới có hiệu lực ba phút.
- OTP đăng ký hiện được lưu trực tiếp trong document user; mật khẩu được lưu dưới dạng bcrypt hash.

### 4. Đăng nhập khách hàng

- Khách nhập email và mật khẩu.
- Server tìm user chưa xóa, kiểm tra trạng thái active và so sánh mật khẩu bằng bcrypt.
- Nếu xác thực không thành công hoặc tài khoản chưa kích hoạt, hệ thống báo lỗi và không cấp phiên đăng nhập.
- Nếu thành công, server hợp nhất dữ liệu guest vào tài khoản (chi tiết ở mục giỏ hàng và yêu thích), sau đó đặt cookie `tokenUser`.
- Cookie `tokenUser` chứa token nhận diện, được đặt `httpOnly`, `sameSite=lax`, không khai báo thời hạn nên là cookie phiên trình duyệt.
- Trong các request tiếp theo, middleware tìm token trong collection `users`, kiểm tra trạng thái/tài khoản chưa xóa, rồi gắn thông tin user vào request.

### 5. Quên mật khẩu và đặt lại mật khẩu

- Khách nhập email tại `/user/forgot-password`; email được lưu vào cookie `passwordResetEmail` tối đa 10 phút.
- Nếu tài khoản tồn tại và đang hoạt động, server sinh OTP, lưu SHA-256 của OTP cùng hạn 10 phút trong MongoDB và gửi OTP qua email.
- Hệ thống trả thông báo chung để không tiết lộ email có tồn tại hay không; gửi lại OTP bị giới hạn mỗi 60 giây.
- Khách nhập OTP; nếu hợp lệ, server xóa OTP, tạo reset session ngẫu nhiên, lưu hash session trong user và đặt cookie `passwordResetSession` tối đa 10 phút.
- Khách nhập mật khẩu mới tối thiểu tám ký tự và xác nhận lại.
- Server hash mật khẩu mới bằng bcrypt, thay token đăng nhập để vô hiệu phiên client cũ, xóa reset session và cookie liên quan.
- Sau khi đặt lại mật khẩu thành công, khách đăng nhập lại bằng mật khẩu mới.

### 6. Hồ sơ và đổi mật khẩu

- Chỉ khách đã đăng nhập mới mở được hồ sơ `/user/profile`.
- Khách cập nhật họ, tên và số điện thoại; dữ liệu được lưu trong `users`.
- Đổi mật khẩu yêu cầu mật khẩu hiện tại chính xác, mật khẩu mới tối thiểu tám ký tự và xác nhận trùng khớp.
- Server lưu bcrypt hash mới, tạo token user mới và cập nhật cookie đăng nhập.

### 7. Giỏ hàng

#### Đối với guest (chưa đăng nhập)

- Middleware đọc cookie `cartId`; nếu chưa có cart hợp lệ thì tạo document mới trong collection `carts`.
- Cookie `cartId` chỉ chứa Mongo ObjectId, được đặt `httpOnly`, `sameSite=lax`, thời hạn 24 giờ.
- Các dòng hàng, số lượng, size và màu được lưu trong MongoDB, không nằm trong cookie.
- Cart guest có `expiresAt` được gia hạn thêm 24 giờ kể từ lần truy cập gần nhất; MongoDB TTL dọn cart khi hết hạn.
- Thêm hàng sẽ kiểm tra sản phẩm đang bán, biến thể hợp lệ và tồn kho; số lượng cộng dồn không vượt quá kho.
- Cập nhật số lượng cũng bị giới hạn trong khoảng từ một đến số tồn kho hiện tại.
- Xóa hàng sẽ gỡ dòng tương ứng khỏi document cart.

#### Đối với customer (đã đăng nhập)

- Sau đăng nhập, middleware tìm cart theo `user_id` trong collection `carts`.
- Cart customer không có hạn `expiresAt` nên không bị TTL xóa như cart guest.
- Cookie `cartId` vẫn được dùng làm mã nhận diện cart hiện tại; nội dung cart chuẩn nằm trong MongoDB.
- Nếu tài khoản chưa có cart mà guest đã có cart, cart guest được gắn vào tài khoản và bỏ thời hạn.
- Nếu cả tài khoản và guest đều có cart, server gộp các dòng trùng sản phẩm + size + màu bằng cách cộng số lượng; các dòng khác được thêm vào cart tài khoản, sau đó xóa cart guest.
- Sau khi đăng nhập, cookie `cartId` được cập nhật sang cart customer.
- Khi đăng xuất, cookie cart bị xóa nhưng cart gắn user vẫn còn trong MongoDB, có thể được tìm lại sau lần đăng nhập sau.


#### Mua ngay

- Khi gửi yêu cầu mua ngay, server tạo cart tạm chỉ chứa sản phẩm/biến thể đang chọn.
- Cookie `buyNowCartId` giữ ID cart tạm trong 30 phút; cookie `httpOnly`, `sameSite=lax`.
- Checkout ưu tiên cart mua ngay, không ghi đè cart thường của guest/customer.
- Cart mua ngay được xóa sau khi đặt hàng thành công; MongoDB TTL dọn cart hết hạn.

### 8. Sản phẩm yêu thích

- Khách guest lưu danh sách ID sản phẩm trong cookie `favoriteIds` (ID phân tách bằng dấu phẩy), thời hạn 30 ngày.
- Cookie được đặt `httpOnly`, `sameSite=lax`; không có bản sao favorites guest trong MongoDB.
- Khi guest thêm/bỏ yêu thích, server kiểm tra sản phẩm còn hoạt động rồi cập nhật danh sách trong cookie.
- Với customer, dữ liệu chuẩn nằm trong `users.favoriteIds`; khi thao tác, server cập nhật DB và đồng bộ cookie phục vụ giao diện.
- Khi đăng nhập, danh sách favorites guest được gộp với danh sách tài khoản và loại bỏ ID trùng.
- Trang `/favorites` chỉ hiển thị các sản phẩm còn hoạt động.

### 9. Địa chỉ nhận hàng

- Guest được cấp cookie `guestId` dạng UUID, thời hạn một năm, `httpOnly`, `sameSite=lax`.
- Customer được nhận diện bằng ID user thay cho guest ID.
- Khi thêm địa chỉ, server gắn `owner_id` theo guest/customer và lưu người nhận, điện thoại, email, tỉnh/thành, quận/huyện, phường/xã, địa chỉ đường và nhãn vào collection `addresses`.
- Địa chỉ đầu tiên tự thành địa chỉ mặc định; có thể chọn một địa chỉ khác làm mặc định.
- Checkout cho phép thêm và xóa địa chỉ thuộc đúng chủ sở hữu hiện tại.
- Customer có sổ địa chỉ để xem, sửa, đặt mặc định tại `/user/addresses`.
- Dữ liệu địa chỉ không lưu trong cookie. Guest mất cookie nhận diện sẽ không tự tìm lại được danh sách địa chỉ cũ.

### 10. Checkout và đặt hàng

- Khách mở `/checkout`; server chọn cart mua ngay nếu có, nếu không thì cart thường.
- Server đọc sản phẩm và biến thể từ MongoDB, kiểm tra trạng thái bán, tính lại giá, giảm giá, subtotal và tổng tiền; sản phẩm không còn hợp lệ khiến khách được yêu cầu kiểm tra lại giỏ.
- Khách chọn địa chỉ thuộc đúng guest/customer hiện tại, chọn COD hoặc VNPay, có thể nhập ghi chú.
- Phí vận chuyển hiện được lưu bằng 0.
- Khi gửi đặt hàng, server xác minh lại cart, địa chỉ, phương thức, biến thể, giá và tồn kho; thông tin giá/tên/ảnh/giá vốn được chụp vào order ở phía server.
- Mã đơn dạng `GS...` được sinh ở server. Order lưu `guest_id` hoặc `customer_id`, `cart_id`, thông tin khách, địa chỉ, sản phẩm, tổng tiền, trạng thái thanh toán và lịch sử trạng thái.

#### Đặt COD

- Server trừ tồn kho bằng thao tác có điều kiện để không trừ nếu kho không đủ.
- Tạo đơn với trạng thái đơn `placed`, trạng thái thanh toán `unpaid`, phương thức `cod`.
- Nếu có lỗi khi tạo đơn, phần tồn kho đã trừ được hoàn lại.
- Sau thành công, cart thường được làm trống; cart mua ngay được xóa và cookie `buyNowCartId` bị xóa.
- Khách được chuyển đến trang hoàn tất.

#### Thanh toán VNPay

- Server tạo order trước với trạng thái `payment_pending`, payment status `pending`, và mã tham chiếu giao dịch.
- Server ký dữ liệu bằng HMAC-SHA512 và chuyển khách sang VNPay; số tiền lấy từ order phía server, đổi sang đơn vị VNPay bằng cách nhân 100.
- Khi trình duyệt quay về `/checkout/vnpay-return`, server xác minh chữ ký, mã merchant, mã tham chiếu và số tiền.
- Giao dịch thành công chuyển payment thành `paid`, ghi mã giao dịch/thời điểm thanh toán, trừ kho và đưa order sang `placed`; cart được làm trống.
- Giao dịch thất bại chuyển payment status thành `failed`; khách có thể thử thanh toán lại nếu đơn còn đủ điều kiện.
- Trạng thái thanh toán tách biệt trạng thái giao hàng. Admin chỉ xử lý đơn VNPay sau khi hệ thống ghi nhận đã thanh toán.
- Luồng hiện dùng Return URL qua trình duyệt, chưa có IPN. Nếu trình duyệt không quay về ứng dụng, hệ thống có thể chưa nhận được kết quả để cập nhật order.

### 11. Tra cứu và theo dõi đơn hàng

- Customer đăng nhập xem các đơn gắn `customer_id`; guest xem đơn gắn `guest_id` trong trình duyệt hiện tại.
- `/orders` hỗ trợ lọc trạng thái và tìm theo mã đơn/tên sản phẩm; các đơn đang chờ xác nhận VNPay chưa hiển thị trong danh sách.
- Guest mất cookie có thể nhập mã đơn và số điện thoại người nhận tại chức năng tra cứu.
- Nếu mã đơn và số điện thoại khớp, server đặt cookie `orderAccess` đã ký, `httpOnly`, `sameSite=lax`, tối đa 30 ngày để truy cập đúng đơn đó.
- Chủ đơn được xem chi tiết, mua lại (chuyển đến trang sản phẩm đầu tiên với size/màu cũ), hoặc hủy nếu đơn còn `placed`.
- Hủy đơn yêu cầu lý do; server chuyển trạng thái sang `cancelled`, ghi lịch sử và hoàn kho.
- Khi đơn ở `shipping`, khách có thể xác nhận đã nhận; trạng thái chuyển thành `delivered`.
- Xác nhận đã nhận đồng thời đánh dấu COD là `paid`; đơn VNPay phải được thanh toán trước.
- Có thể yêu cầu thanh toán VNPay lại nếu đơn thỏa điều kiện của controller và VNPay đã được cấu hình.

### 12. Đăng xuất khách hàng

- Khách truy cập `/user/logout`.
- Server xóa cookie `tokenUser`, `cartId` và `favoriteIds`, sau đó chuyển về trang chủ.
- Dữ liệu user/cart/favorites lưu trong MongoDB không bị xóa.
- Cookie `guestId` và `orderAccess` không bị xóa bởi luồng đăng xuất hiện tại.

## Phân hệ quản trị (Admin)

### 1. Đăng nhập và xác thực quản trị

- Admin truy cập `/admin/auth/login`, nhập email và mật khẩu.
- Server tìm account chưa xóa, so sánh mật khẩu bcrypt, từ chối account `inactive`.
- Đăng nhập thành công đặt cookie `token` và chuyển đến `/admin/dashboard`.
- Cookie `token` là khóa tra cứu account trong MongoDB; middleware nạp account và role cho từng request quản trị.
- Cookie admin hiện không đặt `httpOnly`, `secure`, `sameSite` tường minh và không khai báo thời hạn.
- Thiếu token/account hợp lệ thì chuyển về trang đăng nhập; thiếu role hợp lệ thì trả lỗi 403.
- Đăng xuất xóa cookie `token`.

### 2. Phân quyền

- Mỗi role lưu tên, mô tả và danh sách permission trong collection `roles`.
- Admin quản lý nhóm quyền và cập nhật danh sách permission tại `/admin/roles` và `/admin/roles/permissions`.
- Role có tên Admin/Administrator/Quản trị viên được bổ sung quyền `roles_permission` trong lúc middleware xác thực.
- Các route Đơn hàng kiểm tra `orders_view` khi xem và `orders_update` khi cập nhật/hủy.
- Các route Tồn kho kiểm tra `inventory_view`; Analytics dùng `orders_view`; Cài đặt kiểm tra `settings_view`.
- Các router sản phẩm, danh mục, nhà cung cấp, tài khoản và vai trò hiện chủ yếu kiểm tra đăng nhập; chưa áp middleware quyền riêng cho từng thao tác trong router.

### 3. Dashboard và thống kê tổng quan

- `/admin/dashboard` hiển thị số liệu trong bảy ngày gần nhất theo giờ Việt Nam.
- Số liệu gồm tổng đơn, đơn đã giao, đơn đã hủy và doanh thu; doanh thu chỉ cộng đơn `delivered`.
- `/admin/dashboard/chart-data?from=...&to=...` trả dữ liệu theo ngày với khoảng dưới 31 ngày, hoặc theo tháng với khoảng dài hơn.
- Server kiểm tra định dạng ngày và đảm bảo ngày bắt đầu không sau ngày kết thúc.

### 4. Báo cáo doanh thu và xuất Excel

- `/admin/analytics` hiển thị báo cáo trong khoảng mặc định bảy ngày gần nhất.
- Có thể yêu cầu dữ liệu theo khoảng ngày qua `/admin/analytics/data`.
- Báo cáo chỉ tính đơn `delivered`, gồm doanh thu, giá vốn, lợi nhuận gộp; gom theo ngày hoặc tháng tùy độ dài khoảng.
- `/admin/analytics/export` xuất file Excel với trang tổng hợp và bảng theo ngày/tháng.
- Phân hệ Analytics hiện được bảo vệ bởi quyền `orders_view`.

### 5. Quản lý sản phẩm

- `/admin/products` liệt kê sản phẩm, tìm theo tên, lọc trạng thái, sắp xếp và phân trang.
- Admin tạo/sửa sản phẩm gồm tên, mô tả, ảnh, danh mục, nhà cung cấp, giá bán, giá vốn, giảm giá, trạng thái, nổi bật, vị trí và tồn kho.
- Sản phẩm có thể dùng biến thể size/màu; mỗi biến thể có giá, giá vốn và tồn kho riêng.
- Server kiểm tra dữ liệu và nhà cung cấp trước khi lưu; ảnh được xử lý qua upload middleware Cloudinary.
- Admin xem chi tiết sản phẩm và thông tin người tạo/cập nhật.
- Có thể đổi trạng thái, cập nhật nhiều sản phẩm, thay đổi vị trí hoặc xóa mềm.
- Sản phẩm inactive hoặc đã xóa không được hiển thị/mua ở client.

### 6. Quản lý danh mục

- `/admin/categories` hiển thị danh mục theo cấu trúc cây, hỗ trợ tìm kiếm và sắp xếp.
- Admin tạo/sửa tên, mô tả, ảnh, danh mục cha, trạng thái và vị trí; slug được sinh từ tên.
- Có thể xem chi tiết và số lượng sản phẩm được gắn danh mục.
- Có thể đổi trạng thái, cập nhật vị trí, thao tác hàng loạt hoặc xóa mềm.
- Controller kiểm tra sản phẩm đang gắn danh mục trước khi xóa.

### 7. Quản lý nhà cung cấp

- `/admin/suppliers` liệt kê các nhà cung cấp chưa xóa.
- Admin tạo/sửa tên, người liên hệ, số điện thoại, email, địa chỉ, mô tả và trạng thái.
- Tên nhà cung cấp phải duy nhất, không phân biệt hoa thường.
- Xóa là xóa mềm; không cho xóa nhà cung cấp còn gắn với sản phẩm chưa xóa.

### 8. Quản lý tồn kho

- `/admin/inventory` hiển thị tồn kho, số lượng đã bán ước tính từ đơn, hỗ trợ tìm/lọc và lọc sản phẩm hết hàng.
- Admin mở chi tiết chỉnh sửa để cập nhật tồn tổng hoặc tồn của từng biến thể.
- Số tồn phải là số nguyên không âm; server lưu người cập nhật vào lịch sử sản phẩm.
- Checkout trừ kho khi đặt đơn; hủy đơn hợp lệ sẽ hoàn lại kho.

### 9. Quản lý đơn hàng

- `/admin/orders` cho phép lọc trạng thái, tìm mã đơn hoặc số điện thoại.
- Đơn `payment_pending` và `payment_confirming` không xuất hiện trong danh sách xử lý thường.
- Admin xem chi tiết gồm thông tin khách, địa chỉ, mặt hàng, tổng tiền, phương thức/trạng thái thanh toán và lịch sử.
- Admin xác nhận đơn `placed` để chuyển sang `preparing`.
- Admin chuyển đơn `preparing` sang `shipping`.
- Chỉ cho phép chuyển đúng trạng thái tiếp theo; mỗi thay đổi được ghi vào `statusHistory` cùng account thực hiện.
- Đơn VNPay chỉ được cập nhật giao hàng khi payment status là `paid`.
- Admin chỉ được hủy đơn còn `placed`; hệ thống ghi lịch sử `cancelled` và hoàn kho.
- Khách xác nhận nhận hàng để chuyển `shipping` sang `delivered`.

### 10. Quản lý tài khoản nội bộ

- `/admin/accounts` liệt kê tài khoản chưa xóa; admin có thể xem chi tiết.
- Tạo tài khoản yêu cầu thông tin, email chưa tồn tại, mật khẩu được hash bcrypt và role được gán.
- Sửa tài khoản cho phép cập nhật thông tin, trạng thái, role và avatar; mật khẩu chỉ thay nếu nhập mật khẩu mới.
- Account inactive hoặc đã xóa không thể đăng nhập vào khu vực quản trị.

### 11. Quản lý vai trò

- `/admin/roles` liệt kê role chưa xóa, xem chi tiết, tạo mới và chỉnh sửa.
- Tên role không được trùng (không phân biệt hoa thường).
- Admin có thể cập nhật permission của các role tại trang phân quyền.
- Xóa role là xóa mềm; không cho xóa role có tên Admin/Quản trị viên.

### 12. Hồ sơ admin

- Admin mở `/admin/profile` để xem thông tin của account hiện tại.
- Có thể cập nhật họ tên, email, số điện thoại và avatar.
- Có thể đổi mật khẩu nếu nhập mật khẩu hiện tại chính xác, mật khẩu mới và xác nhận khớp.
- Mật khẩu mới được lưu dưới dạng bcrypt hash.

### 13. Cài đặt website

- Người có quyền `settings_view` mở `/admin/settings`.
- Trang đọc cấu hình chung với key `general` trong collection `settings`.
- Admin cập nhật logo client và dòng copyright; logo được upload qua Cloudinary (giới hạn file 5 MB).
- Cấu hình được lưu để middleware/trang client sử dụng.

## Cookie, session và nơi lưu dữ liệu

### Cookie chính

| Cookie | Nội dung | Thời hạn / thuộc tính | Dữ liệu nghiệp vụ tương ứng |
|---|---|---|---|
| `tokenUser` | Token nhận diện customer | Cookie phiên, `httpOnly`, `sameSite=lax` | User và trạng thái trong `users` |
| `token` | Token nhận diện admin | Cookie phiên; hiện không đặt `httpOnly`/`secure`/`sameSite` tường minh | Account trong `accounts`, role trong `roles` |
| `cartId` | ObjectId của cart | Guest 24 giờ, customer cookie 24 giờ; `httpOnly`, `sameSite=lax` | Sản phẩm/size/màu/số lượng trong `carts` |
| `buyNowCartId` | ObjectId cart tạm mua ngay | 30 phút; `httpOnly`, `sameSite=lax` | Dòng hàng tạm trong `carts` |
| `guestId` | UUID guest | Một năm; `httpOnly`, `sameSite=lax` | Liên kết địa chỉ/đơn trong `addresses` và `orders` |
| `customerId` | Guest ID tương thích cũ | Chỉ đọc dự phòng, không tạo mới trong luồng hiện tại | Dữ liệu guest legacy |
| `favoriteIds` | Danh sách ID sản phẩm yêu thích | 30 ngày; `httpOnly`, `sameSite=lax` khi server đặt | Guest: chỉ cookie; customer: `users.favoriteIds` là nguồn chuẩn |
| `emailRegister` | Email đang xác thực đăng ký | Hiện không đặt thời hạn/thuộc tính bảo vệ tường minh | User/OTP đăng ký trong `users` |
| `passwordResetEmail` | Email yêu cầu reset | 10 phút; `httpOnly`, `sameSite=lax`, `secure` theo HTTPS | OTP hash và hạn trong `users` |
| `passwordResetSession` | Token reset mật khẩu | 10 phút; `httpOnly`, `sameSite=lax`, `secure` theo HTTPS | Chỉ hash token và hạn trong `users` |
| `orderAccess` | ObjectId một đơn, cookie được ký | 30 ngày; signed, `httpOnly`, `sameSite=lax` | Đơn hàng trong `orders` |

- Cookie thường chỉ mang token hoặc ID để nhận diện/liên kết dữ liệu; giỏ, địa chỉ, hồ sơ và đơn hàng được lưu trong MongoDB.
- Mật khẩu không lưu trong cookie; mật khẩu trong DB được hash bằng bcrypt.
- OTP đặt lại mật khẩu được hash trước khi lưu; reset session được lưu dạng hash trong DB.
- `express-session` dùng cho flash message sau redirect, tuổi thọ cookie session cấu hình 60 giây; không dùng làm nơi lưu giỏ hàng.
- Cookie parser dùng secret tĩnh trong mã hiện tại để ký cookie `orderAccess`.

## Trạng thái đơn và thanh toán

- Trạng thái đơn: `payment_pending`, `payment_confirming`, `placed`, `preparing`, `shipping`, `delivered`, `cancelled`.
- Luồng giao hàng chính: `placed` → `preparing` → `shipping` → `delivered`.
- Đơn có thể chuyển `placed` → `cancelled` khi khách/admin hủy đúng điều kiện.
- Trạng thái thanh toán độc lập: `unpaid`, `pending`, `paid`, `failed`.
- COD tạo đơn `unpaid`; khi khách xác nhận đã nhận hàng, đơn chuyển `paid`.
- VNPay bắt đầu `pending`; Return thành công chuyển `paid`, Return thất bại chuyển `failed`.
- Doanh thu dashboard/analytics chỉ tính đơn `delivered`.

## Ghi chú phạm vi triển khai hiện tại

- Mã nguồn có luồng COD và VNPay; README có nhắc MoMo nhưng hiện không thấy route/controller thanh toán MoMo.
- README có nhắc đánh giá sản phẩm nhưng route/model hiện tại không có module review.
- VNPay hiện cập nhật kết quả qua Return URL trình duyệt, chưa cấu hình IPN.
- Một số router admin chỉ kiểm tra đăng nhập, chưa áp permission riêng cho tất cả thao tác sản phẩm, danh mục, nhà cung cấp, tài khoản và vai trò.
- Session hiện dùng cấu hình mặc định ngoài `maxAge`; không khai báo session store bên ngoài.

## Chức năng của từng cookie trong luồng nghiệp vụ

Các cookie dưới đây chủ yếu giữ token, mã định danh hoặc thông tin tạm để server biết cần đọc dữ liệu nào và gắn thao tác với người dùng nào. Nội dung nghiệp vụ chính như giỏ hàng, địa chỉ và đơn hàng được lưu trong MongoDB, trừ danh sách yêu thích của khách chưa đăng nhập có thể được giữ trực tiếp trong cookie.

### Đăng nhập và nhận diện

- **`tokenUser`**: giữ token đăng nhập của khách hàng. Middleware đọc token này để xác thực và gắn thông tin customer vào request; khi đăng xuất, cookie bị xóa.
- **`token`**: giữ token đăng nhập khu vực admin. Middleware admin dùng token để xác thực account và quyền truy cập; đăng xuất sẽ xóa cookie này.
- **`guestId`**: UUID nhận diện khách chưa đăng nhập. Checkout dùng mã này để tìm/lưu địa chỉ nhận hàng và liên kết đơn hàng với đúng guest, nhờ đó guest có thể xem các đơn của mình.
- **`customerId`**: tên cookie cũ tương thích dữ liệu guest trước đây. Một số luồng đọc dự phòng giá trị này nếu chưa có `guestId`; hệ thống hiện tạo và duy trì `guestId` mới.

### Giỏ hàng và mua hàng

- **`cartId`**: trỏ tới giỏ hàng thông thường trong collection `carts`. Middleware khởi tạo hoặc tìm cart, còn trang giỏ hàng và checkout dùng ID này để đọc/cập nhật các dòng hàng. Khi khách đăng nhập, cart guest có thể được hợp nhất vào cart của tài khoản.
- **`buyNowCartId`**: trỏ tới cart tạm được tạo riêng khi khách bấm **Mua ngay**. Cart này chỉ có sản phẩm, phân loại và số lượng vừa chọn; checkout ưu tiên nó hơn `cartId`, nên không thay thế giỏ hàng thường. Cart tạm có hạn 30 phút; khi đặt COD thành công hoặc VNPay xác nhận thanh toán thành công, hệ thống xóa cart tạm và cookie.
- **`favoriteIds`**: với guest, giữ danh sách ID sản phẩm yêu thích dưới dạng chuỗi phân tách bằng dấu phẩy. Với customer đã đăng nhập, `users.favoriteIds` là nguồn dữ liệu chuẩn; cookie có thể được dùng để chuyển danh sách guest sang tài khoản khi đăng nhập.

### Đăng ký và khôi phục mật khẩu

- **`emailRegister`**: giữ email đang thực hiện đăng ký để các bước nhập/xác nhận OTP biết cần tiếp tục cho tài khoản nào. Cookie được xóa sau khi xác minh hoàn tất.
- **`passwordResetEmail`**: giữ email của yêu cầu đặt lại mật khẩu trong thời gian ngắn, để các bước xác minh OTP biết cần kiểm tra tài khoản nào.
- **`passwordResetSession`**: giữ token phiên đặt lại mật khẩu sau khi OTP hợp lệ. Server đối chiếu token này với hash lưu trong `users`; khi hoàn tất hoặc phiên hết hiệu lực, cookie được xóa.

### Truy cập đơn hàng

- **`orderAccess`**: cookie được ký để ghi nhớ ID đơn hàng mà guest vừa tạo hoặc được cấp quyền xem. Nó cho phép truy cập đơn tương ứng mà không cần tài khoản; cookie chỉ trỏ tới đơn trong `orders`, không chứa chi tiết mặt hàng hay thông tin giao hàng.

### Session giao diện

- **Cookie session của `express-session`**: mang session ID để server truy xuất session, hiện chủ yếu phục vụ flash message sau redirect. Nó không lưu cart hoặc dữ liệu đơn hàng.

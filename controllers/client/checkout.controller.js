const crypto = require("crypto");
const Address = require("../../models/address.model");
const Cart = require("../../models/cart.model");
const Order = require("../../models/order.model");
const Product = require("../../models/product.model");
const vnpay = require("../../helpers/vnpay");

// cấp cho khách chưa đăng nhập một mã định dnh duy nhất UUID
const getGuestId = (req, res) => {
  let guestId = req.cookies.guestId || req.cookies.customerId;
  if (!/^[a-f\d-]{36}$/i.test(guestId || "")) {
    guestId = crypto.randomUUID();
  }
  if (req.cookies.guestId !== guestId) {
    res.cookie("guestId", guestId, {
      maxAge: 1000 * 60 * 60 * 24 * 365,
      httpOnly: true,
      sameSite: "lax",
    });
  }
  return guestId;
};

//Tính đơn giá bán thực tế
const getUnitPrice = (product, variant) => {
  // giá bán thực tế
  const basePrice = Number(variant ? variant.price : product.price) || 0; //giá gốc
  const savedPrice = Number(variant ? variant.priceNew : 0) || 0; // giá đã giảm
  if (savedPrice > 0) return savedPrice;
  const discount = Number(product.discountPercentage) || 0;
  return discount > 0
    ? Math.round((basePrice * (100 - discount)) / 100 / 10000) * 10000
    : basePrice;
};

// Giảm tồn kho cho các sản phẩm trong đơn, nếu có lỗi thì hoàn tác lại.
const decrementOrderStock = async (items) => {
  const changed = [];
  try {
    for (const item of items) {
      const isVariant = Boolean(item.size || item.color);
      const filter = isVariant
        ? {
            _id: item.product_id,
            variants: {
              $elemMatch: {
                size: item.size || "",
                color: item.color || "",
                stock: { $gte: item.quantity },
              },
            },
          }
        : { _id: item.product_id, stock: { $gte: item.quantity } };
      const update = isVariant
        ? { $inc: { "variants.$.stock": -item.quantity } }
        : { $inc: { stock: -item.quantity } };
      const updated = await Product.findOneAndUpdate(filter, update, {
        new: true,
      }).select("_id");
      if (!updated)
        throw new Error(
          `Sản phẩm ${item.title} vừa hết hàng hoặc không đủ tồn kho.`,
        );
      changed.push(item);
    }
  } catch (error) {
    for (const item of changed.reverse()) {
      const isVariant = Boolean(item.size || item.color);
      await Product.updateOne(
        isVariant
          ? {
              _id: item.product_id,
              variants: {
                $elemMatch: { size: item.size || "", color: item.color || "" },
              },
            }
          : { _id: item.product_id },
        isVariant
          ? { $inc: { "variants.$.stock": item.quantity } }
          : { $inc: { stock: item.quantity } },
      ).catch(() => {});
    }
    throw error;
  }
};

// Trả tồn kho cho các sản phẩm trong đơn, dùng khi rollback khi có lỗi.
const incrementOrderStock = async (items) => {
  for (const item of items) {
    const isVariant = Boolean(item.size || item.color);
    await Product.updateOne(
      isVariant
        ? {
            _id: item.product_id,
            variants: {
              $elemMatch: { size: item.size || "", color: item.color || "" },
            },
          }
        : { _id: item.product_id },
      isVariant
        ? { $inc: { "variants.$.stock": item.quantity } }
        : { $inc: { stock: item.quantity } },
    );
  }
};
// Lấy thông tin giỏ hàng từ database, tính lại giá và kiểm tra tồn kho.
const getCartLines = async (cartId) => {
  if (!/^[a-f\d]{24}$/i.test(cartId || ""))
    return { cart: null, lines: [], subtotal: 0 };
  const cart = await Cart.findById(cartId).lean();
  if (!cart || !cart.products.length)
    return { cart, lines: [], subtotal: 0, invalidCount: 0 };

  const lines = [];
  let invalidCount = 0;
  for (const cartItem of cart.products) {
    const product = await Product.findOne({
      _id: cartItem.product_id,
      status: "active",
      deleted: false,
    }).lean();
    if (!product) {
      invalidCount++;
      continue;
    }

    const variant = product.hasVariants
      ? (product.variants || []).find(
          (item) =>
            (item.size || "") === (cartItem.size || "") &&
            (item.color || "") === (cartItem.color || ""),
        )
      : null;
    if (product.hasVariants && !variant) {
      invalidCount++;
      continue;
    }

    const price = getUnitPrice(product, variant);
    const quantity = Number(cartItem.quantity) || 1;
    lines.push({
      product_id: String(product._id),
      title: product.title,
      thumbnail: product.thumbnail,
      size: cartItem.size || "",
      color: cartItem.color || "",
      quantity,
      originalPrice: Number(variant ? variant.price : product.price) || 0,
      price,
      costPrice:
        Number(variant && variant.costPrice) || Number(product.costPrice) || 0,
      discountPercentage: Number(product.discountPercentage) || 0,
      total: price * quantity,
      stock: Number(variant ? variant.stock : product.stock) || 0,
      hasVariant: Boolean(product.hasVariants),
      variant: variant ? { size: variant.size, color: variant.color } : null,
    });
  }

  const subtotal = lines.reduce(
    (sum, line) => sum + line.originalPrice * line.quantity,
    0,
  );
  const discountTotal = lines.reduce(
    (sum, line) =>
      sum + Math.max(0, line.originalPrice - line.price) * line.quantity,
    0,
  );
  const total = subtotal - discountTotal;
  return { cart, lines, subtotal, discountTotal, total, invalidCount };
};

// GET /checkout: tải giỏ hàng, tính lại giá từ database và hiển thị các địa chỉ đã lưu.
module.exports.index = async (req, res) => {
  try {
    const guestId = getGuestId(req, res);
    const checkoutCartId = req.cookies.buyNowCartId || req.cookies.cartId;
    const { lines, subtotal, discountTotal, total, invalidCount } =
      await getCartLines(checkoutCartId);
    if (!lines.length || invalidCount) {
      req.flash(
        "error",
        invalidCount
          ? "Có sản phẩm trong giỏ không còn khả dụng. Vui lòng kiểm tra lại giỏ hàng."
          : "Giỏ hàng đang trống.",
      );
      return res.redirect("/cart");
    }
    const ownerId = req.user ? String(req.user._id) : guestId;
    const addresses = await Address.find({
      $or: [{ owner_id: ownerId }, { customer_id: ownerId }],
    })
      .sort({ isDefault: -1, createdAt: -1 })
      .lean();
    res.render("client/pages/checkout/index", {
      pageTitle: "Thanh toán",
      lines,
      subtotal,
      discountTotal,
      total,
      addresses,
      vnpayEnabled: vnpay.isConfigured(),
      defaultAddressId: String(
        (addresses.find((address) => address.isDefault) || addresses[0] || {})
          ._id || "",
      ),
    });
  } catch (error) {
    console.log("Lỗi trang thanh toán:", error);
    req.flash("error", "Không thể tải trang thanh toán.");
    res.redirect("/cart");
  }
};

// POST /checkout/addresses: kiểm tra và lưu một địa chỉ nhận hàng mới cho khách hiện tại.
module.exports.addAddress = async (req, res) => {
  try {
    const guestId = getGuestId(req, res);
    const fields = [
      "recipientName",
      "phone",
      "province",
      "district",
      "ward",
      "streetAddress",
    ];
    const values = Object.fromEntries(
      fields.map((field) => [field, String(req.body[field] || "").trim()]),
    );
    if (fields.some((field) => !values[field])) {
      req.flash("error", "Vui lòng điền đầy đủ thông tin địa chỉ.");
      return res.redirect(req.get("Referer"));
    }

    const shouldBeDefault = req.body.isDefault === "on";
    const addressData = {
      ...values,
      email: String(req.body.email || "").trim(),
      label: String(req.body.label || "Nhà riêng").trim(),
    };

    const ownerId = req.user ? String(req.user._id) : guestId;
    const ownerFilter = {
      $or: [{ owner_id: ownerId }, { customer_id: ownerId }],
    };
    const existingCount = await Address.countDocuments(ownerFilter);
    const address = new Address({
      ...addressData,
      owner_id: ownerId,
      ...(req.user ? { customer_id: ownerId } : {}),
      isDefault: existingCount === 0 || shouldBeDefault,
    });
    if (address.isDefault)
      await Address.updateMany(ownerFilter, { $set: { isDefault: false } });
    await address.save();
    req.flash("success", "Đã lưu địa chỉ nhận hàng.");
    res.redirect(req.get("Referer"));
  } catch (error) {
    console.log("Lỗi lưu địa chỉ nhận hàng:", error);
    req.flash("error", "Không thể lưu địa chỉ. Vui lòng thử lại.");
    res.redirect(req.get("Referer"));
  }
};

// POST /checkout/addresses/:addressId/delete: xóa địa chỉ thuộc khách hiện tại;
// nếu xóa địa chỉ mặc định thì chọn một địa chỉ còn lại làm mặc định.
module.exports.deleteAddress = async (req, res) => {
  try {
    const guestId = getGuestId(req, res);
    const ownerId = req.user ? String(req.user._id) : guestId;
    const ownerFilter = {
      $or: [{ owner_id: ownerId }, { customer_id: ownerId }],
    };
    const address = await Address.findOneAndDelete({
      _id: req.params.addressId,
      ...ownerFilter,
    });
    if (address?.isDefault) {
      const nextAddress = await Address.findOne(ownerFilter).sort({
        createdAt: 1,
      });
      if (nextAddress) {
        nextAddress.isDefault = true;
        await nextAddress.save();
      }
    }
    req.flash("success", "Đã xóa địa chỉ.");
  } catch (error) {
    req.flash("error", "Không thể xóa địa chỉ.");
  }
  res.redirect(req.get("Referer"));
};

// POST /checkout/place-order: xác thực địa chỉ và giỏ, tính giá phía server,
// giữ tồn kho, tạo đơn COD chờ xác nhận rồi làm trống giỏ hàng.
module.exports.placeOrder = async (req, res) => {
  const guestId = getGuestId(req, res);
  let reserved = []; //(Danh sách các dòng hàng đã giữ/trừ tồn kho):
  let savedOrder = null; //(Biến lưu đơn hàng đã ghi vào MongoDB thành công):
  try {
    const paymentMethod = String(req.body.paymentMethod || "cod");
    if (!["cod", "vnpay"].includes(paymentMethod)) {
      req.flash("error", "Phương thức thanh toán không hợp lệ.");
      return res.redirect("/checkout");
    }
    if (paymentMethod === "vnpay" && !vnpay.isConfigured()) {
      req.flash(
        "error",
        "Cửa hàng chưa cấu hình VNPay. Vui lòng chọn COD hoặc thử lại sau.",
      );
      return res.redirect("/checkout");
    }

    const ownerId = req.user ? String(req.user._id) : guestId;
    const address = await Address.findOne({
      _id: req.body.addressId,
      $or: [{ owner_id: ownerId }, { customer_id: ownerId }],
    }).lean();
    if (!address) {
      req.flash("error", "Vui lòng chọn địa chỉ nhận hàng hợp lệ.");
      return res.redirect("/checkout");
    }

    const isBuyNow = Boolean(req.cookies.buyNowCartId);
    const checkoutCartId = req.cookies.buyNowCartId || req.cookies.cartId;
    const { cart, lines, subtotal, discountTotal, invalidCount } =
      await getCartLines(checkoutCartId);
    if (!cart || !lines.length || invalidCount) {
      req.flash(
        "error",
        "Giỏ hàng đang trống hoặc sản phẩm không còn khả dụng.",
      );
      return res.redirect("/cart");
    }

    if (paymentMethod === "cod")
      for (const line of lines) {
        if (line.stock < line.quantity)
          throw new Error(`Sản phẩm ${line.title} không đủ tồn kho.`);
        const filter = line.hasVariant
          ? {
              _id: line.product_id,
              variants: {
                $elemMatch: {
                  size: line.variant.size,
                  color: line.variant.color,
                  stock: { $gte: line.quantity },
                },
              },
            }
          : { _id: line.product_id, stock: { $gte: line.quantity } };
        const update = line.hasVariant
          ? { $inc: { "variants.$.stock": -line.quantity } }
          : { $inc: { stock: -line.quantity } };
        const updatedProduct = await Product.findOneAndUpdate(filter, update, {
          new: true,
        }).select("_id");
        if (!updatedProduct)
          throw new Error(
            `Sản phẩm ${line.title} vừa hết hàng hoặc không đủ tồn kho.`,
          );
        reserved.push(line);
      }

    const fullAddress = [
      address.streetAddress,
      address.ward,
      address.district,
      address.province,
    ].join(", ");
    // tạo mã đơn
    const orderNumber = `GS${Date.now()}${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
    const order = new Order({
      orderNumber,
      ...(paymentMethod === "vnpay" ? { paymentTxnRef: orderNumber } : {}),
      customer_id: req.user ? String(req.user._id) : "",
      guest_id: guestId,
      cart_id: String(cart._id),
      customer: {
        fullName: address.recipientName,
        phone: address.phone,
        email: address.email,
      },
      shippingAddress: {
        label: address.label,
        province: address.province,
        district: address.district,
        ward: address.ward,
        streetAddress: address.streetAddress,
        fullAddress,
      },
      note: String(req.body.note || "").trim(),
      products: lines.map(({ stock, hasVariant, variant, ...item }) => item),
      subtotal, // tổng tiền tạm tính
      discountTotal, // tổng tiền được giảm
      shippingFee: 0,
      total: subtotal - discountTotal,
      status: paymentMethod === "vnpay" ? "payment_pending" : "placed",
      paymentMethod,
      paymentStatus: paymentMethod === "vnpay" ? "pending" : "unpaid",
      statusHistory: [
        { status: "placed", note: "Khách hàng gửi yêu cầu đặt hàng." },
      ],
    });
    const paymentUrl =
      paymentMethod === "vnpay" ? vnpay.createPaymentUrl(order, req) : "";
    await order.save();
    savedOrder = order;
    // Xóa giỏ hàng hoặc làm trống giỏ hàng sau khi tạo đơn thành công.
    if (paymentMethod === "cod") {
      if (isBuyNow) {
        await Cart.deleteOne({ _id: cart._id });
        res.clearCookie("buyNowCartId");
      } else {
        await Cart.updateOne({ _id: cart._id }, { $set: { products: [] } });
      }
    }
    if (paymentUrl) return res.redirect(paymentUrl);
    return res.redirect(`/orders/${order._id}/complete`);
  } catch (error) {
    if (savedOrder) return res.redirect(`/orders/${savedOrder._id}/complete`);
    // cộng trả tồn kho đúng cho các sản phẩm đã trừ trước đó.
    for (const line of reserved.reverse()) {
      const filter = line.hasVariant
        ? {
            _id: line.product_id,
            variants: {
              $elemMatch: {
                size: line.variant.size,
                color: line.variant.color,
              },
            },
          }
        : { _id: line.product_id };
      const update = line.hasVariant
        ? { $inc: { "variants.$.stock": line.quantity } }
        : { $inc: { stock: line.quantity } };
      await Product.updateOne(filter, update).catch(() => {});
    }
    console.log("Lỗi tạo đơn hàng:", error);
    req.flash(
      "error",
      error.message || "Không thể tạo đơn hàng. Vui lòng thử lại.",
    );
    res.redirect(req.get("Referer"));
  }
};

// GET /checkout/vnpay-return: xác minh chữ ký và thông tin đơn từ VNPay,
// sau đó cập nhật kết quả thanh toán và hiển thị cho khách.
module.exports.vnpayReturn = async (req, res) => {
  try {
    if (!vnpay.verifyResponse(req.query)) {
      req.flash("error", "Không xác minh được kết quả trả về từ VNPay.");
      return res.redirect("/orders");
    }
    const order = await Order.findOne({
      paymentTxnRef: String(req.query.vnp_TxnRef || ""),
    });
    const guestId = req.cookies.guestId || req.cookies.customerId || "";
    const isAccountOwner =
      req.user && order?.customer_id === String(req.user._id);
    if (
      !order ||
      (!isAccountOwner &&
        order.guest_id !== guestId &&
        order.customer_id !== guestId)
    )
      return res.redirect("/orders");

    const correctMerchant =
      req.query.vnp_TmnCode === process.env.VNPAY_TMN_CODE;
    const correctAmount =
      Number(req.query.vnp_Amount) === Math.round(order.total * 100);
    const validPaymentResponse = correctMerchant && correctAmount;
    const callbackSuccess =
      validPaymentResponse &&
      req.query.vnp_ResponseCode === "00" &&
      req.query.vnp_TransactionStatus === "00";
    const paymentNotice = !validPaymentResponse
      ? {
          success: false,
          message:
            "Thông tin giao dịch không khớp với đơn hàng. Hãy liên hệ cửa hàng để được hỗ trợ.",
        }
      : callbackSuccess
        ? {
            success: true,
            message: "Thanh toán VNPay thành công. Đơn hàng đã được cập nhật.",
          }
        : {
            success: false,
            message: `Thanh toán chưa thành công (mã ${req.query.vnp_ResponseCode || "không rõ"}). Bạn có thể thử thanh toán lại từ trang chi tiết đơn hàng.`,
          };

    if (validPaymentResponse && order.paymentStatus === "pending") {
      if (!callbackSuccess) {
        order.paymentStatus = "failed";
        order.paymentResponseCode = String(req.query.vnp_ResponseCode || "");
        order.paymentTransactionNo = String(req.query.vnp_TransactionNo || "");
        await order.save();
      } else if (order.status === "payment_pending") {
        const claimed = await Order.findOneAndUpdate(
          {
            _id: order._id,
            status: "payment_pending",
            paymentStatus: "pending",
          },
          {
            $set: {
              status: "payment_confirming",
              paymentStatus: "paid",
              paymentResponseCode: "00",
              paymentTransactionNo: String(req.query.vnp_TransactionNo || ""),
              paidAt: new Date(),
            },
          },
          { new: true },
        );
        if (claimed) {
          let stockDecremented = false;
          try {
            await decrementOrderStock(claimed.products);
            stockDecremented = true;
            claimed.status = "placed";
            claimed.statusHistory.push({
              status: "placed",
              note: "Khách hàng thanh toán VNPay thành công và gửi yêu cầu đặt hàng.",
            });
            await claimed.save();
          } catch (error) {
            if (stockDecremented)
              await incrementOrderStock(claimed.products).catch(() => {});
            claimed.status = "placed";
            claimed.paymentStatus = "paid";
            claimed.statusHistory.push({
              status: "placed",
              note: "Thanh toán VNPay thành công; cần kiểm tra tồn kho trước khi xử lý.",
            });
            await claimed.save();
            console.log(
              "VNPay đã thanh toán nhưng cần kiểm tra tồn kho:",
              error,
            );
          }
          try {
            const cart = await Cart.findById(claimed.cart_id)
              .select("_id")
              .lean();
            if (cart && req.cookies.buyNowCartId === String(cart._id)) {
              await Cart.deleteOne({ _id: cart._id });
              res.clearCookie("buyNowCartId");
            } else if (cart) {
              await Cart.updateOne(
                { _id: cart._id },
                { $set: { products: [] } },
              );
            }
          } catch (error) {
            console.log("Lá»—i xÃ³a giá» sau thanh toÃ¡n VNPay:", error);
          }
        }
      }
    }

    return res.render("client/pages/checkout/complete", {
      pageTitle: "Kết quả thanh toán",
      order: await Order.findById(order._id).lean(),
      paymentNotice,
    });
  } catch (error) {
    console.log("Lỗi VNPay Return URL:", error);
    req.flash("error", "Không thể đọc kết quả thanh toán.");
    res.redirect("/orders");
  }
};

// POST /orders/:orderId/pay-vnpay-again: khởi tạo lại VNPay khi lần thanh toán trước thất bại.
module.exports.retryVnpay = async (req, res) => {
  try {
    if (!vnpay.isConfigured()) {
      req.flash("error", "Cửa hàng chưa cấu hình VNPay sandbox.");
      return res.redirect("/orders");
    }
    const guestId = req.cookies.guestId || req.cookies.customerId || "";
    const order = await Order.findOne({
      _id: req.params.orderId,
      $or: [
        { guest_id: guestId },
        { customer_id: guestId },
        ...(req.user ? [{ customer_id: String(req.user._id) }] : []),
      ],
    });
    if (
      !order ||
      order.status !== "payment_pending" ||
      order.paymentMethod !== "vnpay" ||
      order.paymentStatus !== "failed"
    ) {
      req.flash("error", "Đơn hàng này chưa thể thanh toán lại.");
      return res.redirect("/orders");
    }

    order.paymentTxnRef = `${order.orderNumber}-${Date.now()}`;
    order.paymentStatus = "pending";
    order.paymentResponseCode = "";
    order.paymentTransactionNo = "";
    order.paidAt = null;
    const paymentUrl = vnpay.createPaymentUrl(order, req);
    await order.save();
    return res.redirect(paymentUrl);
  } catch (error) {
    console.log("Lỗi tạo lại giao dịch VNPay:", error);
    req.flash("error", "Không thể khởi tạo lại thanh toán VNPay.");
    res.redirect("/orders");
  }
};

// GET /orders/:orderId/complete: chỉ khách sở hữu đơn mới xem được trang đặt hàng thành công.
module.exports.complete = async (req, res) => {
  try {
    const guestId = getGuestId(req, res);
    const order = await Order.findOne({
      _id: req.params.orderId,
      $or: [
        { guest_id: guestId },
        { customer_id: guestId },
        ...(req.user ? [{ customer_id: String(req.user._id) }] : []),
      ],
    }).lean();
    if (!order) return res.redirect("/");
    res.render("client/pages/checkout/complete", {
      pageTitle: "Đặt hàng thành công",
      order,
    });
  } catch (error) {
    res.redirect("/");
  }
};

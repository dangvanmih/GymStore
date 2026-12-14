const Order = require("../../models/order.model");
const Product = require("../../models/product.model");
const systemConfig = require("../../configs/system");
const mongoose = require("mongoose");
const { restoreOrderStock } = require("../../helpers/cancel-order");
const paginationHelper = require("../../helpers/pagination");

const statusLabels = {
  placed: "Đặt hàng",
  preparing: "Chuẩn bị",
  shipping: "Đang giao",
  delivered: "Đã nhận",
  cancelled: "Đã hủy"
};

module.exports.cancel = async (req, res) => {
  const redirectTo = `${systemConfig.prefixAdmin}/orders/${req.params.id}`;
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      req.flash("error", "Không tìm thấy đơn hàng.");
      return res.redirect(`${systemConfig.prefixAdmin}/orders`);
    }
    if (order.status !== "placed") {
      req.flash("error", "Chỉ có thể hủy đơn hàng chưa được xác nhận.");
      return res.redirect(redirectTo);
    }

    const cancelled = await Order.findOneAndUpdate(
      { _id: order._id, status: "placed" },
      { $set: { status: "cancelled" }, $push: { statusHistory: {
        status: "cancelled",
        changedBy: String(res.locals.user._id),
        note: "Quản trị viên hủy đơn hàng chưa xác nhận."
      } } },
      { new: true }
    );
    if (!cancelled) {
      req.flash("error", "Đơn hàng vừa được cập nhật, bạn không thể hủy đơn này.");
      return res.redirect(redirectTo);
    }
    await restoreOrderStock(order.products);
    req.flash("success", "Đã hủy đơn hàng và hoàn lại tồn kho.");
    return res.redirect(redirectTo);
  } catch (error) {
    console.log("Lỗi hủy đơn hàng:", error);
    req.flash("error", "Không thể hủy đơn hàng lúc này.");
    return res.redirect(redirectTo);
  }
};
// Admin xử lý đến bước đang giao; khách hàng xác nhận bước đã nhận.
const nextStatus = { placed: "preparing", preparing: "shipping" };
const nextAction = {
  placed: "Xác nhận đơn hàng",
  preparing: "Chuyển sang đang giao"
};

module.exports.index = async (req, res) => {
  const validStatuses = Object.keys(statusLabels);
  const status = validStatuses.includes(req.query.status) ? req.query.status : '';
  const keyword = String(req.query.keyword || '').trim();
  const query = { status: status || { $nin: ["payment_pending", "payment_confirming"] } };
  if (keyword) {
    const escapedKeyword = keyword.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const searchRegex = new RegExp(escapedKeyword, 'i');
    query.$or = [{ orderNumber: searchRegex }, { 'customer.phone': searchRegex }];
  }
  const totalOrders = await Order.countDocuments(query);
  const pagination = paginationHelper(
    { currentPage: 1, limitItems: 10 },
    totalOrders,
    req,
  );
  const orders = await Order.find(query)
    .sort({ createdAt: -1 })
    .skip(pagination.skipItems)
    .limit(pagination.limitItems)
    .lean();
  res.render("admin/pages/order/index", {
    pageTitle: "Quản lý đơn hàng",
    orders,
    statusLabels,
    selectedStatus: status,
    keyword,
    pagination,
  });
};

module.exports.detail = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id) || !/^[a-f\d]{24}$/i.test(req.params.id)) {
    return res.status(404).send("KhÃ´ng tÃ¬m tháº¥y Ä‘Æ¡n hÃ ng.");
  }

  const order = await Order.findById(req.params.id).lean();
  if (!order || ["payment_pending", "payment_confirming"].includes(order.status)) {
    req.flash("error", "Không tìm thấy đơn hàng.");
    return res.redirect(`${systemConfig.prefixAdmin}/orders`);
  }

  // Đơn cũ có thể chưa lưu giá gốc/% giảm; dùng thông tin catalog làm phương án dự phòng.
  const productIds = [...new Set((order.products || [])
    .map(item => String(item.product_id || ""))
    .filter(id => /^[a-f\d]{24}$/i.test(id)))];
  const catalogProducts = productIds.length
    ? await Product.find({ _id: { $in: productIds } }).select("price priceNew discountPercentage variants").lean()
    : [];
  const catalogById = new Map(catalogProducts.map(product => [String(product._id), product]));
  order.products = (order.products || []).map(item => {
    const catalogProduct = catalogById.get(String(item.product_id));
    const variant = catalogProduct?.variants?.find(candidate =>
      (candidate.size || "") === (item.size || "") && (candidate.color || "") === (item.color || ""));
    const catalogOriginalPrice = Number(variant?.price || catalogProduct?.price) || 0;
    const hasPriceSnapshot = Number(item.originalPrice) > 0;
    const originalPrice = hasPriceSnapshot
      ? Number(item.originalPrice)
      : catalogOriginalPrice || Number(item.price) || 0;
    const catalogSalePrice = Number(variant?.priceNew || catalogProduct?.priceNew) || 0;
    const catalogDiscount = Number(catalogProduct?.discountPercentage) || 0;
    const displayPrice = hasPriceSnapshot
      ? Number(item.price)
      : (catalogSalePrice || (catalogDiscount > 0
        ? Math.round((originalPrice * (100 - catalogDiscount) / 100) / 10000) * 10000
        : Number(item.price)));
    const discountPercentage = Number(item.discountPercentage) || (originalPrice > displayPrice
      ? Math.round((1 - displayPrice / originalPrice) * 100)
      : catalogDiscount);
    return { ...item, originalPrice, displayPrice, discountPercentage };
  });

  res.render("admin/pages/order/detail", {
    cache: false,
    pageTitle: `Đơn hàng ${order.orderNumber}`,
    order,
    statusLabels,
    nextStatus: nextStatus[order.status],
    nextAction: nextAction[order.status]
  });
};

module.exports.advanceStatus = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) {
      req.flash("error", "Không tìm thấy đơn hàng.");
      return res.redirect(`${systemConfig.prefixAdmin}/orders`);
    }

    const targetStatus = nextStatus[order.status];
    if (order.paymentMethod === "vnpay" && order.paymentStatus !== "paid") {
      req.flash("error", "Chỉ xử lý đơn VNPay sau khi hệ thống ghi nhận thanh toán thành công.");
      return res.redirect(`${systemConfig.prefixAdmin}/orders/${order._id}`);
    }
    if (!targetStatus || targetStatus !== req.body.status) {
      req.flash("error", "Trạng thái đơn hàng không hợp lệ.");
      return res.redirect(`${systemConfig.prefixAdmin}/orders/${order._id}`);
    }

    const updatedOrder = await Order.findOneAndUpdate(
      { _id: order._id, status: order.status },
      { $set: { status: targetStatus }, $push: { statusHistory: {
        status: targetStatus,
        changedBy: String(res.locals.user._id),
        note: `Admin cập nhật trạng thái: ${statusLabels[targetStatus]}.`
      } } },
      { new: true }
    );
    if (!updatedOrder) {
      req.flash("error", "Đơn hàng vừa được cập nhật. Vui lòng tải lại trang.");
      return res.redirect(`${systemConfig.prefixAdmin}/orders/${order._id}`);
    }
    req.flash("success", `Đã chuyển đơn hàng sang trạng thái “${statusLabels[targetStatus]}”.`);
    res.redirect(`${systemConfig.prefixAdmin}/orders/${order._id}`);
  } catch (error) {
    console.log("Lỗi cập nhật trạng thái đơn hàng:", error);
    req.flash("error", "Không thể cập nhật trạng thái đơn hàng.");
    res.redirect(`${systemConfig.prefixAdmin}/orders`);
  }
};

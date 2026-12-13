module.exports.registerPost = (req, res, next) => {
  const phone = String(req.body.phone || "").trim();
  const password = String(req.body.password || "");

  if (phone && !/^\d{1,10}$/.test(phone)) {
    req.flash("error", "Số điện thoại chỉ được chứa tối đa 10 chữ số.");
    return res.redirect("/user/register");
  }

  if (password.length < 6) {
    req.flash("error", "Mật khẩu phải có ít nhất 6 ký tự.");
    return res.redirect("/user/register");
  }

  next();
};

module.exports.loginPost = (req, res, next) => {
  const password = String(req.body.password || "");

  if (password.length < 6) {
    req.flash("error", "Mật khẩu phải có ít nhất 6 ký tự.");
    return res.redirect("/user/login");
  }

  next();
};

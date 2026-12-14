const mongoose = require("mongoose");

module.exports.connect = async () => {
  const maxAttempts = 5;
  let lastError;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await mongoose.connect(process.env.MONGODB_URL, {
        serverSelectionTimeoutMS: 10000,
      });
      lastError = null;
      break;
    } catch (error) {
      lastError = error;
      console.error(`MongoDB connection attempt ${attempt}/${maxAttempts} failed:`, error.message);
      if (attempt < maxAttempts) {
        await new Promise((resolve) => setTimeout(resolve, Math.min(attempt * 2000, 10000)));
      }
    }
  }

  if (lastError) throw lastError;

  try {
    // Gỡ TTL cũ đã xóa cả giỏ hàng của tài khoản sau 24 giờ.
    try {
      await mongoose.connection.collection("carts").dropIndex("createdAt_1");
    } catch (error) {
      if (![26, 27].includes(error.code) && !["NamespaceNotFound", "IndexNotFound"].includes(error.codeName)) throw error;
    }

    await mongoose.connection.collection("carts").createIndex(
      { expiresAt: 1 },
      {
        expireAfterSeconds: 0,
      }
    );

    console.log("Connect Success!");
  } catch (error) {
    console.error("Connect Error:", error.message);
    throw error;
  }
};

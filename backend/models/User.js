const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
  socketId: String,
  x: Number,
  y: Number
}, { timestamps: true });

module.exports = mongoose.model("User", userSchema);





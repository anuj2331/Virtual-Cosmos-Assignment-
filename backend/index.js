const express = require("express");
const mongoose = require("mongoose");
const cors = require("cors");
const http = require("http"); // ✅ IMPORTANT
const { Server } = require("socket.io"); // ✅ IMPORTANT
require("dotenv").config();

const User = require("./models/User");
const Message = require("./models/Message");
const socketHandler = require("./sockets/socket"); // ✅ your socket file

const app = express();

// ✅ Middleware
app.use(express.json());
app.use(cors());

// ✅ MongoDB
mongoose.connect(process.env.MONGO_URI)
  .then(() => console.log("✅ MongoDB Connected"))
  .catch(err => {
    console.error("❌ DB Error:", err.message);
    process.exit(1);
  });

// ✅ Test Route
app.get("/", (req, res) => {
  res.send("API Working ✅");
});


// ================= USER APIs =================

app.post("/user", async (req, res) => {
  try {
    const { socketId, x, y } = req.body;

    const user = await User.create({ socketId, x, y });
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put("/user/:id", async (req, res) => {
  try {
    const user = await User.findOneAndUpdate(
      { socketId: req.params.id },
      req.body,
      { new: true }
    );
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


// ================= MESSAGE APIs =================

app.post("/message", async (req, res) => {
  try {
    const { from, to, message } = req.body;

    const msg = await Message.create({ from, to, message });
    res.json(msg);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/messages/:user1/:user2", async (req, res) => {
  try {
    const { user1, user2 } = req.params;

    const messages = await Message.find({
      $or: [
        { from: user1, to: user2 },
        { from: user2, to: user1 }
      ]
    });

    res.json(messages);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


// ================= SOCKET SERVER =================

// ✅ CREATE HTTP SERVER (IMPORTANT)
const server = http.createServer(app);

// ✅ ATTACH SOCKET.IO
const io = new Server(server, {
  cors: {
    origin: "*",
  },
});

// ✅ USE YOUR SOCKET LOGIC
socketHandler(io);


// ================= START SERVER =================

const PORT = process.env.PORT || 5000;

server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
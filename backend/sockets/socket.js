const getDistance = require("../utils/distance");
const User = require("../models/User");
const Message = require("../models/Message");

let users = {};
const RADIUS = 120;

module.exports = (io) => {
  io.on("connection", async (socket) => {
    console.log("User connected:", socket.id);

    // Default position
    users[socket.id] = { x: 100, y: 100 };

    // Save to DB
    await User.create({
      socketId: socket.id,
      x: 100,
      y: 100
    });

    socket.emit("current-users", users);

    socket.broadcast.emit("user-joined", {
      id: socket.id,
      ...users[socket.id]
    });

    // 🔄 Movement
    socket.on("move", async (pos) => {
      users[socket.id] = pos;

      await User.findOneAndUpdate(
        { socketId: socket.id },
        pos
      );

      io.emit("user-moved", {
        id: socket.id,
        ...pos
      });

      // 📏 Proximity Logic
      Object.keys(users).forEach((otherId) => {
        if (otherId === socket.id) return;

        const dist = getDistance(users[socket.id], users[otherId]);

        if (dist < RADIUS) {
          socket.emit("chat-connect", otherId);
        } else {
          socket.emit("chat-disconnect", otherId);
        }
      });
    });

    // 💬 Chat
    // socket.on("send-message", async ({ to, message }) => {
    //   await Message.create({
    //     from: socket.id,
    //     to,
    //     message
    //   });

    //   io.to(to).emit("receive-message", {
    //     from: socket.id,
    //     message
    //   });
    // });


    socket.on("send-message", async ({ to, message }) => {

  const data = {
    from: socket.id,
    message: message
  };

  // send to receiver
  io.to(to).emit("receive-message", data);

  // send to sender
  socket.emit("receive-message", data);
});

    // ❌ Disconnect
    socket.on("disconnect", async () => {
      delete users[socket.id];

      await User.deleteOne({ socketId: socket.id });

      io.emit("user-left", socket.id);
      console.log("User disconnected:", socket.id);
    });
  });
};



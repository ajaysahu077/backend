import jwt from "jsonwebtoken";
import { ChatMessage } from "./models/ChatMessage.js";
import { User } from "./models/User.js";

const onlineUsers = new Map();

function publicUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role
  };
}

function roomForUser(userId) {
  return `user:${userId}`;
}

export async function initializeSocket(server) {
  let Server;

  try {
    ({ Server } = await import("socket.io"));
  } catch {
    console.warn("Socket.IO is not installed. Run npm install in backend to enable real-time chat.");
    return null;
  }

  const io = new Server(server, {
    cors: {
      origin: process.env.CLIENT_URL || "http://localhost:5173",
      credentials: true
    }
  });

  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error("Authentication token required"));

      const decoded = jwt.verify(token, process.env.JWT_SECRET);
      const user = await User.findById(decoded.id).select("-password");
      if (!user || !user.isActive) return next(new Error("User is not authorized"));

      socket.user = user;
      next();
    } catch {
      next(new Error("Invalid or expired token"));
    }
  });

  io.on("connection", (socket) => {
    const user = socket.user;
    const userId = user._id.toString();
    const baseRoom = roomForUser(userId);

    onlineUsers.set(userId, publicUser(user));
    socket.join(baseRoom);
    if (["admin", "superadmin"].includes(user.role)) socket.join("admins");

    io.emit("presence:update", [...onlineUsers.values()]);

    socket.on("chat:join", ({ room } = {}) => {
      if (user.role === "user") return socket.join(baseRoom);
      if (room) socket.join(room);
    });

    socket.on("chat:typing", ({ room, isTyping }) => {
      const targetRoom = user.role === "user" ? baseRoom : room;
      if (!targetRoom) return;
      socket.to(targetRoom).emit("chat:typing", { room: targetRoom, user: publicUser(user), isTyping: Boolean(isTyping) });
    });

    socket.on("chat:message", async ({ receiverId, room, message } = {}) => {
      const text = String(message || "").trim();
      if (!text) return;

      const targetRoom = user.role === "user" ? baseRoom : room || (receiverId ? roomForUser(receiverId) : "admins");
      const saved = await ChatMessage.create({
        sender: user._id,
        receiver: receiverId,
        room: targetRoom,
        message: text
      });

      const populated = await saved.populate("sender", "name email role");
      io.to(targetRoom).emit("chat:message", populated);
      if (user.role === "user") io.to("admins").emit("chat:message", populated);
    });

    socket.on("disconnect", () => {
      onlineUsers.delete(userId);
      io.emit("presence:update", [...onlineUsers.values()]);
    });
  });

  return io;
}

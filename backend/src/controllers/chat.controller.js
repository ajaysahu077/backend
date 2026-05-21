import { ChatMessage } from "../models/ChatMessage.js";

export async function listChatMessages(req, res, next) {
  try {
    const room = req.query.room || `user:${req.user._id}`;
    const filter = { room };

    if (req.user.role === "user") filter.room = `user:${req.user._id}`;

    const messages = await ChatMessage.find(filter)
      .populate("sender", "name email role")
      .populate("receiver", "name email role")
      .sort({ createdAt: 1 })
      .limit(100);

    res.json({ success: true, messages });
  } catch (error) {
    next(error);
  }
}

import { ApiError } from "../utils/apiError.js";
import { Booking } from "../models/Booking.js";
import { Property } from "../models/Property.js";

export async function createBooking(req, res, next) {
  try {
    const { property: propertyId, room, moveInDate, months, occupants, notes } = req.body;
    const property = await Property.findById(propertyId);
    if (!property || !property.isPublished) throw new ApiError(404, "Property is not available");

    const selectedRoom = property.rooms.id(room) || property.rooms[0];
    if (!selectedRoom) throw new ApiError(400, "Selected room is not available");
    if (selectedRoom.availableBeds <= 0) throw new ApiError(400, "Room is already booked");

    const totalAmount = selectedRoom.monthlyRent * Number(months);
    const booking = await Booking.create({
      user: req.user._id,
      property: property._id,
      room: selectedRoom._id,
      moveInDate,
      months,
      occupants,
      totalAmount,
      notes
    });

    res.status(201).json({ success: true, booking });
  } catch (error) {
    next(error);
  }
}

export async function listBookings(req, res, next) {
  try {
    const filter = {};
    if (req.user.role === "user") filter.user = req.user._id;

    if (req.user.role === "admin") {
      const owned = await Property.find({ owner: req.user._id }).select("_id");
      filter.property = { $in: owned.map((item) => item._id) };
    }

    const bookings = await Booking.find(filter)
      .populate("user", "name email phone")
      .populate("property", "title city locality type owner")
      .sort({ createdAt: -1 });

    res.json({ success: true, bookings });
  } catch (error) {
    next(error);
  }
}

export async function updateBookingStatus(req, res, next) {
  try {
    const booking = await Booking.findById(req.params.id);
    if (!booking) throw new ApiError(404, "Booking not found");

    const property = await Property.findById(booking.property);
    if (!property) throw new ApiError(404, "Property not found");

    const ownsProperty = property.owner.toString() === req.user._id.toString();
    if (req.user.role === "admin" && !ownsProperty) {
      throw new ApiError(403, "Admins can only update bookings for their own properties");
    }

    const previousStatus = booking.status;
    const nextStatus = req.body.status;
    const selectedRoom = property.rooms.id(booking.room);

    if (selectedRoom && nextStatus === "approved" && previousStatus !== "approved") {
      if (selectedRoom.availableBeds <= 0) throw new ApiError(400, "Room is already booked");
      selectedRoom.availableBeds -= 1;
    }

    if (selectedRoom && previousStatus === "approved" && ["rejected", "cancelled"].includes(nextStatus)) {
      selectedRoom.availableBeds = Math.min(selectedRoom.totalBeds, selectedRoom.availableBeds + 1);
    }

    if (selectedRoom) {
      property.availableRooms = property.rooms.reduce((total, room) => total + Number(room.availableBeds || 0), 0);
      await property.save();
    }

    booking.status = nextStatus;
    await booking.save();
    res.json({ success: true, booking });
  } catch (error) {
    next(error);
  }
}

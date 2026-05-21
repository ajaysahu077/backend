import { ApiError } from "../utils/apiError.js";
import { Property } from "../models/Property.js";

function buildPropertyFilter(query) {
  const filter = {};

  if (query.city) filter.city = new RegExp(query.city, "i");
  if (query.locality) filter.locality = new RegExp(query.locality, "i");
  if (query.areaZone) filter.areaZone = query.areaZone;
  if (query.nearbyCollege) filter.nearbyColleges = new RegExp(query.nearbyCollege, "i");
  if (query.propertyType || query.type) {
    filter.propertyType = String(query.propertyType || query.type).toLowerCase();
  }
  if (query.genderType || query.genderPreference) {
    const gender = String(query.genderType || query.genderPreference).toLowerCase();
    filter.genderType = gender === "boys" ? "male" : gender === "girls" ? "female" : gender;
  }
  if (query.q || query.search) filter.$text = { $search: query.q || query.search };
  if (query.amenities) {
    const amenities = String(query.amenities)
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);

    if (amenities.length) {
      filter.amenities = { $all: amenities.map((amenity) => new RegExp(`^${amenity}$`, "i")) };
    }
  }

  const minPrice = query.minPrice ?? query.priceMin ?? query.minRent;
  const maxPrice = query.maxPrice ?? query.priceMax ?? query.maxRent;
  if (minPrice || maxPrice) {
    const priceFilter = {};
    if (minPrice) priceFilter.$gte = Number(minPrice);
    if (maxPrice) priceFilter.$lte = Number(maxPrice);

    filter.$or = [{ price: priceFilter }, { "rooms.monthlyRent": priceFilter }];
  }

  return filter;
}

function preparePropertyPayload(payload) {
  const property = { ...payload };

  if (property.rooms?.length) {
    if (property.price === undefined) {
      property.price = Math.min(...property.rooms.map((room) => room.monthlyRent));
    }

    if (property.availableRooms === undefined) {
      property.availableRooms = property.rooms.reduce((total, room) => total + Number(room.availableBeds || 0), 0);
    }
  }

  if (!property.state) property.state = "Madhya Pradesh";
  if (!property.city) property.city = "Bhopal";

  return property;
}

export async function listProperties(req, res, next) {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Number(req.query.limit) || 12, 50);
    const filter = buildPropertyFilter(req.query);

    if (process.env.NODE_ENV !== "production") {
      console.log("GET /api/properties", { query: req.query, filter });
    }

    const [properties, total] = await Promise.all([
      Property.find(filter)
        .populate("owner", "name phone email")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      Property.countDocuments(filter)
    ]);

    res.json({ success: true, properties, page, pages: Math.ceil(total / limit), total });
  } catch (error) {
    next(error);
  }
}

export async function searchProperties(req, res, next) {
  return listProperties(req, res, next);
}

export async function listManagedProperties(req, res, next) {
  try {
    const filter = req.user.role === "admin" ? { owner: req.user._id } : {};
    const properties = await Property.find(filter).populate("owner", "name email").sort({ createdAt: -1 });
    res.json({ success: true, properties });
  } catch (error) {
    next(error);
  }
}

export async function getProperty(req, res, next) {
  try {
    const property = await Property.findById(req.params.id).populate("owner", "name phone email");
    if (!property) throw new ApiError(404, "Property not found");
    res.json({ success: true, property });
  } catch (error) {
    next(error);
  }
}

export async function createProperty(req, res, next) {
  try {
    const owner = req.user._id;
    const payload = {
      ...preparePropertyPayload(req.validatedProperty),
      owner,
      isPublished: true,
      isVerified: true,
      ownerVerification: {
        ...(req.validatedProperty.ownerVerification || {}),
        status: "verified",
        verifiedAt: new Date()
      }
    };

    const property = await Property.create(payload);
    await property.populate("owner", "name phone email");

    if (process.env.NODE_ENV !== "production") {
      console.log("POST /api/properties saved", {
        id: property._id,
        title: property.title,
        isPublished: property.isPublished,
        ownerVerification: property.ownerVerification?.status
      });
    }

    res.status(201).json({ success: true, property });
  } catch (error) {
    next(error);
  }
}

export async function updateProperty(req, res, next) {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) throw new ApiError(404, "Property not found");

    const isOwner = property.owner.toString() === req.user._id.toString();
    if (req.user.role === "admin" && !isOwner) {
      throw new ApiError(403, "Admins can only update their own properties");
    }

    Object.assign(property, preparePropertyPayload(req.validatedProperty));
    await property.save();
    res.json({ success: true, property });
  } catch (error) {
    next(error);
  }
}

export async function deleteProperty(req, res, next) {
  try {
    const property = await Property.findById(req.params.id);
    if (!property) throw new ApiError(404, "Property not found");

    const isOwner = property.owner.toString() === req.user._id.toString();
    if (req.user.role === "admin" && !isOwner) {
      throw new ApiError(403, "Admins can only delete their own properties");
    }

    await property.deleteOne();
    res.json({ success: true, message: "Property deleted" });
  } catch (error) {
    next(error);
  }
}

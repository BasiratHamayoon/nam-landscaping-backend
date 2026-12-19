import mongoose from 'mongoose';
import {
  ServicePillar,
  SubService,
  DEFAULT_PILLAR_IMAGE,
  DEFAULT_SERVICE_IMAGE,
} from '../models/Service.model.js';
import ApiError from '../utils/ApiError.js';
import ApiResponse from '../utils/ApiResponse.js';
import asyncHandler from '../utils/asyncHandler.js';
import { uploadToCloudinary, deleteFromCloudinary } from '../utils/cloudinary.js';

// Helper: Ensure slug uniqueness
const generateUniqueSlug = async (Model, title, excludeId = null) => {
  const baseSlug = String(title)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');

  let slug = baseSlug;
  let counter = 1;

  while (true) {
    const query = { slug };
    if (excludeId) query._id = { $ne: excludeId };
    const existing = await Model.findOne(query).lean();
    if (!existing) break;
    slug = `${baseSlug}-${counter++}`;
  }

  return slug;
};

// Helper: Resolve parent pillar by ObjectId, slug, or title
const resolveParentPillar = async (pillarIdentifier) => {
  if (!pillarIdentifier) return null;

  let pillar = null;
  if (mongoose.Types.ObjectId.isValid(pillarIdentifier)) {
    pillar = await ServicePillar.findById(pillarIdentifier);
  }
  if (!pillar) {
    pillar = await ServicePillar.findOne({
      $or: [
        { slug: String(pillarIdentifier).toLowerCase().trim() },
        { title: new RegExp(`^${String(pillarIdentifier).trim()}$`, 'i') },
      ],
    });
  }
  return pillar;
};

// Helper: Process buffer, base64 data URI, or URL image
const processUploadedImage = async (file, rawImageInput, folder = 'maple-landscaping/services', fallback = DEFAULT_SERVICE_IMAGE) => {
  if (file && file.buffer) {
    try {
      const uploadResult = await uploadToCloudinary(file.buffer, folder);
      return {
        url: uploadResult.secure_url,
        publicId: uploadResult.public_id,
      };
    } catch (err) {
      console.warn('Cloudinary buffer upload warning:', err.message);
    }
  }

  const candidate = typeof rawImageInput === 'string' ? rawImageInput.trim() : '';

  if (candidate.startsWith('data:image')) {
    try {
      const uploadResult = await uploadToCloudinary(candidate, folder);
      if (uploadResult?.secure_url) {
        return {
          url: uploadResult.secure_url,
          publicId: uploadResult.public_id,
        };
      }
    } catch (err) {
      console.warn('Base64 direct upload warning:', err.message);
      return { url: candidate, publicId: null };
    }
  }

  if (candidate.length > 0) {
    return { url: candidate, publicId: null };
  }

  return { url: fallback, publicId: null };
};

const buildDetailDescriptionObject = (entity, parentPillar = null) => {
  const fallbackImg = parentPillar?.image || DEFAULT_SERVICE_IMAGE;
  const safeImg = entity.image && entity.image.trim() !== '' ? entity.image : fallbackImg;

  return {
    title: entity.title,
    name: entity.title,
    slug: entity.slug,
    overview: entity.description || entity.shortDescription || '',
    description: entity.description || entity.shortDescription || '',
    shortDescription: entity.shortDescription || entity.description || '',
    features: entity.features || [],
    inclusions: entity.features || [],
    benefits: entity.benefits || [],
    process: entity.process || [],
    startingPrice: entity.startingPrice || entity.price || 0,
    price: entity.startingPrice || entity.price || 0,
    duration: entity.duration || 'N/A',
    warranty: entity.warranty || 'Included',
    image: safeImg,
    coverImage: safeImg,
    parentCategory: parentPillar
      ? {
          id: String(parentPillar._id),
          name: parentPillar.title,
          title: parentPillar.title,
          slug: parentPillar.slug,
        }
      : null,
  };
};

// ============================================================================
// PUBLIC / USER STOREFRONT & NAVBAR CONTROLLERS
// ============================================================================

export const getPublicServices = asyncHandler(async (_req, res) => {
  const [pillars, subServices] = await Promise.all([
    ServicePillar.find({ status: 'Active' }).sort({ order: 1, createdAt: 1 }),
    SubService.find({ status: 'Active' }).sort({ order: 1, createdAt: 1 }),
  ]);

  const serviceCategories = pillars.map((pillar) => {
    const pillarJson = pillar.toJSON();
    if (!pillarJson.image || pillarJson.image.trim() === '') {
      pillarJson.image = DEFAULT_PILLAR_IMAGE;
      pillarJson.coverImage = DEFAULT_PILLAR_IMAGE;
    }

    const childSubItems = subServices
      .filter(
        (sub) =>
          String(sub.pillar) === String(pillar._id) ||
          sub.pillarId === String(pillar._id) ||
          sub.pillarSlug === pillar.slug
      )
      .map((sub) => {
        const subJson = sub.toJSON();
        const safeSubImage =
          subJson.image && subJson.image.trim() !== ''
            ? subJson.image
            : pillarJson.image || DEFAULT_SERVICE_IMAGE;

        return {
          ...subJson,
          image: safeSubImage,
          coverImage: safeSubImage,
          href: `/services/${pillar.slug}/${sub.slug}`,
          parentSlug: pillar.slug,
          parentName: pillar.title,
        };
      });

    return {
      ...pillarJson,
      href: `/services/${pillar.slug}`,
      subItems: childSubItems,
      packageCount: childSubItems.length,
    };
  });

  const normalizedSubServices = subServices.map((sub) => {
    const json = sub.toJSON();
    if (!json.image || json.image.trim() === '') {
      json.image = DEFAULT_SERVICE_IMAGE;
      json.coverImage = DEFAULT_SERVICE_IMAGE;
    }
    return json;
  });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        serviceCategories,
        pillars: serviceCategories,
        subServices: normalizedSubServices,
      },
      'Services retrieved successfully'
    )
  );
});

export const getPublicServiceBySlug = asyncHandler(async (req, res) => {
  const { serviceSlug } = req.params;

  const pillar = await ServicePillar.findOne({
    slug: serviceSlug.toLowerCase(),
    status: { $ne: 'Draft' },
  });

  if (!pillar) {
    const directSub = await SubService.findOne({
      slug: serviceSlug.toLowerCase(),
      status: { $ne: 'Draft' },
    });

    if (directSub) {
      const parentPillar = await ServicePillar.findById(directSub.pillar);
      const description = buildDetailDescriptionObject(directSub, parentPillar);
      const subJson = directSub.toJSON();

      return res.status(200).json(
        new ApiResponse(
          200,
          {
            service: {
              ...subJson,
              image: subJson.image || DEFAULT_SERVICE_IMAGE,
              coverImage: subJson.image || DEFAULT_SERVICE_IMAGE,
              parentSlug: parentPillar?.slug || directSub.pillarSlug,
              subItems: [],
            },
            description,
            isSubService: true,
          },
          'Service details retrieved successfully'
        )
      );
    }

    throw new ApiError(404, 'Service not found');
  }

  const subServices = await SubService.find({
    $or: [{ pillar: pillar._id }, { pillarId: String(pillar._id) }, { pillarSlug: pillar.slug }],
    status: 'Active',
  }).sort({ order: 1, createdAt: 1 });

  const subItems = subServices.map((sub) => {
    const sJson = sub.toJSON();
    return {
      ...sJson,
      image: sJson.image || DEFAULT_SERVICE_IMAGE,
      coverImage: sJson.image || DEFAULT_SERVICE_IMAGE,
      href: `/services/${pillar.slug}/${sub.slug}`,
      parentSlug: pillar.slug,
    };
  });

  const pillarJson = pillar.toJSON();
  const serviceData = {
    ...pillarJson,
    image: pillarJson.image || DEFAULT_PILLAR_IMAGE,
    coverImage: pillarJson.image || DEFAULT_PILLAR_IMAGE,
    href: `/services/${pillar.slug}`,
    subItems,
  };

  const description = buildDetailDescriptionObject(pillar);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        service: serviceData,
        description,
        isSubService: false,
      },
      'Service category details retrieved successfully'
    )
  );
});

export const getPublicSubServiceBySlug = asyncHandler(async (req, res) => {
  const { serviceSlug, subServiceSlug } = req.params;

  const parentPillar = await ServicePillar.findOne({
    slug: serviceSlug.toLowerCase(),
  });

  if (!parentPillar) {
    throw new ApiError(404, 'Parent service category not found');
  }

  const subService = await SubService.findOne({
    slug: subServiceSlug.toLowerCase(),
    $or: [
      { pillar: parentPillar._id },
      { pillarId: String(parentPillar._id) },
      { pillarSlug: parentPillar.slug },
    ],
    status: { $ne: 'Draft' },
  });

  if (!subService) {
    throw new ApiError(404, 'Sub-service package not found');
  }

  const siblingSubServices = await SubService.find({
    pillar: parentPillar._id,
    _id: { $ne: subService._id },
    status: 'Active',
  }).sort({ order: 1 });

  const subJson = subService.toJSON();
  const safeImg = subJson.image || DEFAULT_SERVICE_IMAGE;

  const subData = {
    ...subJson,
    image: safeImg,
    coverImage: safeImg,
    href: `/services/${parentPillar.slug}/${subService.slug}`,
    parentSlug: parentPillar.slug,
    parentName: parentPillar.title,
    relatedSubServices: siblingSubServices,
  };

  const description = buildDetailDescriptionObject(subService, parentPillar);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        parent: parentPillar.toJSON(),
        service: subData,
        sub: subData,
        description,
        isSubService: true,
      },
      'Sub-service details retrieved successfully'
    )
  );
});

// ============================================================================
// ADMIN DASHBOARD CONTROLLERS
// ============================================================================

export const getAdminServices = asyncHandler(async (req, res) => {
  const { search = '', division = 'All', status = 'All' } = req.query;

  const pillars = await ServicePillar.find().sort({ order: 1, createdAt: 1 });

  const pillarMap = new Map();
  pillars.forEach((p) => {
    pillarMap.set(String(p._id), p.title);
    pillarMap.set(p.slug, p.title);
  });

  const subQuery = {};
  if (status && status !== 'All') {
    subQuery.status = status;
  }

  if (division && division !== 'All') {
    const matchedPillar = pillars.find(
      (p) =>
        p.title.toLowerCase() === String(division).toLowerCase() ||
        String(p._id) === String(division) ||
        p.slug === String(division).toLowerCase()
    );
    if (matchedPillar) {
      subQuery.$or = [
        { pillar: matchedPillar._id },
        { pillarId: String(matchedPillar._id) },
        { pillarSlug: matchedPillar.slug },
      ];
    }
  }

  if (search && String(search).trim()) {
    const regex = new RegExp(String(search).trim(), 'i');
    subQuery.$and = [
      ...(subQuery.$and || []),
      {
        $or: [
          { title: regex },
          { description: regex },
          { warranty: regex },
          { duration: regex },
          { features: regex },
        ],
      },
    ];
  }

  const subServicesDocs = await SubService.find(subQuery).sort({ order: 1, createdAt: -1 });

  const subServices = subServicesDocs.map((sub) => {
    const obj = sub.toJSON();
    const canonicalPillarId = String(sub.pillar || sub.pillarId);
    const safeImage = obj.image && obj.image.trim() !== '' ? obj.image : DEFAULT_SERVICE_IMAGE;

    return {
      ...obj,
      image: safeImage,
      coverImage: safeImage,
      price: obj.price || obj.startingPrice || 0,
      startingPrice: obj.startingPrice || obj.price || 0,
      pillarId: canonicalPillarId,
      pillarTitle: pillarMap.get(canonicalPillarId) || 'General Landscaping',
    };
  });

  const formattedPillars = pillars.map((pillar) => {
    const pObj = pillar.toJSON();
    const packageCount = subServices.filter((s) => s.pillarId === pObj.id).length;
    const safeImage = pObj.image && pObj.image.trim() !== '' ? pObj.image : DEFAULT_PILLAR_IMAGE;

    return {
      ...pObj,
      image: safeImage,
      coverImage: safeImage,
      packageCount,
    };
  });

  const stats = {
    totalPillars: formattedPillars.length,
    totalPackages: subServices.length,
    activePackages: subServices.filter((s) => s.status === 'Active').length,
    pausedPackages: subServices.filter((s) => s.status === 'Paused').length,
    draftPackages: subServices.filter((s) => s.status === 'Draft').length,
  };

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        pillars: formattedPillars,
        subServices,
        stats,
      },
      'Admin services data retrieved successfully'
    )
  );
});

export const getAdminSubServiceById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  let subService = null;

  if (mongoose.Types.ObjectId.isValid(id)) {
    subService = await SubService.findById(id);
  }
  if (!subService) {
    subService = await SubService.findOne({ slug: id.toLowerCase() });
  }

  if (!subService) {
    throw new ApiError(404, 'Service offering not found');
  }

  const pillars = await ServicePillar.find().sort({ order: 1, createdAt: 1 });
  const subJson = subService.toJSON();
  const safeImg = subJson.image || DEFAULT_SERVICE_IMAGE;

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        service: {
          ...subJson,
          image: safeImg,
          coverImage: safeImg,
          pillarId: String(subService.pillar || subService.pillarId),
        },
        pillars,
      },
      'Service package retrieved successfully'
    )
  );
});

export const createSubService = asyncHandler(async (req, res) => {
  const {
    title,
    pillarId,
    startingPrice,
    price,
    duration,
    warranty,
    description,
    shortDescription,
    features,
    benefits,
    image,
    coverImage,
    status,
    order,
  } = req.body;

  const parentPillar = await resolveParentPillar(pillarId);
  if (!parentPillar) {
    throw new ApiError(400, 'Parent Service Pillar not found. Please create a Service Pillar first.');
  }

  const slug = await generateUniqueSlug(SubService, title);
  const rawImage = (image || coverImage || '').trim();

  const { url: imageUrl, publicId: imagePublicId } = await processUploadedImage(
    req.file,
    rawImage,
    'maple-landscaping/services',
    DEFAULT_SERVICE_IMAGE
  );

  const resolvedPrice = Number(startingPrice !== undefined ? startingPrice : price || 0);

  const newSubService = await SubService.create({
    title: String(title).trim(),
    slug,
    pillar: parentPillar._id,
    pillarId: String(parentPillar._id),
    pillarSlug: parentPillar.slug,
    startingPrice: resolvedPrice,
    price: resolvedPrice,
    duration: duration ? String(duration).trim() : 'N/A',
    warranty: warranty ? String(warranty).trim() : 'Included',
    description: description ? String(description).trim() : '',
    shortDescription: shortDescription ? String(shortDescription).trim() : '',
    features: Array.isArray(features) ? features.filter((f) => f && f.trim() !== '') : [],
    benefits: Array.isArray(benefits) ? benefits.filter((b) => b && b.trim() !== '') : [],
    image: imageUrl,
    coverImage: imageUrl,
    imagePublicId,
    order: order !== undefined ? Number(order) : 0,
    status: status || 'Active',
  });

  return res.status(201).json(
    new ApiResponse(
      201,
      {
        ...newSubService.toJSON(),
        pillarId: String(parentPillar._id),
        pillarTitle: parentPillar.title,
      },
      'Service package created successfully'
    )
  );
});

export const updateSubService = asyncHandler(async (req, res) => {
  const { id } = req.params;

  let subService = null;
  if (mongoose.Types.ObjectId.isValid(id)) {
    subService = await SubService.findById(id);
  }
  if (!subService) {
    subService = await SubService.findOne({ slug: id.toLowerCase() });
  }

  if (!subService) {
    throw new ApiError(404, 'Service offering not found');
  }

  const {
    title,
    pillarId,
    startingPrice,
    price,
    duration,
    warranty,
    description,
    shortDescription,
    features,
    benefits,
    image,
    coverImage,
    status,
    order,
  } = req.body;

  if (title !== undefined && String(title).trim() !== subService.title) {
    subService.title = String(title).trim();
    subService.slug = await generateUniqueSlug(SubService, title, subService._id);
  }

  if (pillarId !== undefined) {
    const parentPillar = await resolveParentPillar(pillarId);
    if (!parentPillar) {
      throw new ApiError(400, 'Parent Service Pillar not found');
    }
    subService.pillar = parentPillar._id;
    subService.pillarId = String(parentPillar._id);
    subService.pillarSlug = parentPillar.slug;
  }

  const incomingPrice = startingPrice !== undefined ? startingPrice : price;
  if (incomingPrice !== undefined) {
    subService.startingPrice = Number(incomingPrice) || 0;
    subService.price = Number(incomingPrice) || 0;
  }

  if (duration !== undefined) subService.duration = String(duration).trim() || 'N/A';
  if (warranty !== undefined) subService.warranty = String(warranty).trim() || 'Included';
  if (description !== undefined) {
    subService.description = String(description).trim();
    if (shortDescription === undefined) {
      subService.shortDescription =
        subService.description.length > 160
          ? `${subService.description.slice(0, 157)}...`
          : subService.description;
    }
  }
  if (shortDescription !== undefined) subService.shortDescription = String(shortDescription).trim();
  if (features !== undefined) {
    subService.features = Array.isArray(features)
      ? features.filter((f) => f && f.trim() !== '')
      : [];
  }
  if (benefits !== undefined) {
    subService.benefits = Array.isArray(benefits)
      ? benefits.filter((b) => b && b.trim() !== '')
      : [];
  }
  if (status !== undefined) subService.status = status;
  if (order !== undefined) subService.order = Number(order);

  // Handle image update
  const rawImage = (image !== undefined ? image : coverImage);
  if (req.file || (rawImage !== undefined && rawImage !== subService.image)) {
    const { url: imageUrl, publicId: imagePublicId } = await processUploadedImage(
      req.file,
      rawImage,
      'maple-landscaping/services',
      subService.image || DEFAULT_SERVICE_IMAGE
    );

    if (imagePublicId && subService.imagePublicId && subService.imagePublicId !== imagePublicId) {
      await deleteFromCloudinary(subService.imagePublicId).catch(() => {});
    }

    subService.image = imageUrl;
    subService.coverImage = imageUrl;
    if (imagePublicId) subService.imagePublicId = imagePublicId;
  }

  await subService.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        ...subService.toJSON(),
        pillarId: String(subService.pillar),
      },
      'Service offering updated successfully'
    )
  );
});

export const toggleSubServiceStatus = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  let subService = null;
  if (mongoose.Types.ObjectId.isValid(id)) {
    subService = await SubService.findById(id);
  }
  if (!subService) {
    subService = await SubService.findOne({ slug: id.toLowerCase() });
  }

  if (!subService) {
    throw new ApiError(404, 'Service offering not found');
  }

  if (status && ['Active', 'Paused', 'Draft'].includes(status)) {
    subService.status = status;
  } else {
    subService.status = subService.status === 'Active' ? 'Paused' : 'Active';
  }

  await subService.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        ...subService.toJSON(),
        pillarId: String(subService.pillar),
      },
      `Service status changed to ${subService.status}`
    )
  );
});

export const deleteSubService = asyncHandler(async (req, res) => {
  const { id } = req.params;

  let subService = null;
  if (mongoose.Types.ObjectId.isValid(id)) {
    subService = await SubService.findById(id);
  }
  if (!subService) {
    subService = await SubService.findOne({ slug: id.toLowerCase() });
  }

  if (!subService) {
    throw new ApiError(404, 'Service offering not found');
  }

  if (subService.imagePublicId) {
    await deleteFromCloudinary(subService.imagePublicId).catch(() => {});
  }

  const deletedId = String(subService._id);
  await subService.deleteOne();

  return res.status(200).json(
    new ApiResponse(200, { id: deletedId }, 'Service package deleted successfully')
  );
});

// ============================================================================
// ADMIN PRIMARY SERVICE PILLARS CONTROLLERS
// ============================================================================

export const getAdminPillars = asyncHandler(async (_req, res) => {
  const pillars = await ServicePillar.find().sort({ order: 1, createdAt: 1 });
  const normalizedPillars = pillars.map((p) => {
    const json = p.toJSON();
    if (!json.image || json.image.trim() === '') {
      json.image = DEFAULT_PILLAR_IMAGE;
      json.coverImage = DEFAULT_PILLAR_IMAGE;
    }
    return json;
  });

  return res.status(200).json(
    new ApiResponse(200, normalizedPillars, 'Service pillars retrieved successfully')
  );
});

export const createServicePillar = asyncHandler(async (req, res) => {
  const {
    title,
    tagline,
    shortDescription,
    description,
    image,
    coverImage,
    startingPrice,
    duration,
    warranty,
    features,
    benefits,
    order,
    status,
  } = req.body;

  const slug = await generateUniqueSlug(ServicePillar, title);
  const rawImage = (image || coverImage || '').trim();

  const { url: imageUrl, publicId: imagePublicId } = await processUploadedImage(
    req.file,
    rawImage,
    'maple-landscaping/pillars',
    DEFAULT_PILLAR_IMAGE
  );

  const pillar = await ServicePillar.create({
    title: String(title).trim(),
    slug,
    tagline: tagline ? String(tagline).trim() : '',
    shortDescription: shortDescription ? String(shortDescription).trim() : '',
    description: description ? String(description).trim() : '',
    image: imageUrl,
    coverImage: imageUrl,
    imagePublicId,
    startingPrice: Number(startingPrice) || 0,
    duration: duration || 'N/A',
    warranty: warranty || 'Included',
    features: Array.isArray(features) ? features : [],
    benefits: Array.isArray(benefits) ? benefits : [],
    order: order !== undefined ? Number(order) : 0,
    status: status || 'Active',
  });

  return res.status(201).json(
    new ApiResponse(201, pillar.toJSON(), 'Primary service pillar created successfully')
  );
});

export const updateServicePillar = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const pillar = await resolveParentPillar(id);

  if (!pillar) {
    throw new ApiError(404, 'Service pillar not found');
  }

  const {
    title,
    tagline,
    shortDescription,
    description,
    image,
    coverImage,
    startingPrice,
    duration,
    warranty,
    features,
    benefits,
    order,
    status,
  } = req.body;

  if (title !== undefined && String(title).trim() !== pillar.title) {
    pillar.title = String(title).trim();
    pillar.slug = await generateUniqueSlug(ServicePillar, title, pillar._id);
    await SubService.updateMany(
      { pillar: pillar._id },
      { $set: { pillarSlug: pillar.slug } }
    );
  }

  if (tagline !== undefined) pillar.tagline = String(tagline).trim();
  if (shortDescription !== undefined) pillar.shortDescription = String(shortDescription).trim();
  if (description !== undefined) pillar.description = String(description).trim();
  if (startingPrice !== undefined) pillar.startingPrice = Number(startingPrice) || 0;
  if (duration !== undefined) pillar.duration = String(duration).trim();
  if (warranty !== undefined) pillar.warranty = String(warranty).trim();
  if (features !== undefined) pillar.features = Array.isArray(features) ? features : [];
  if (benefits !== undefined) pillar.benefits = Array.isArray(benefits) ? benefits : [];
  if (order !== undefined) pillar.order = Number(order);
  if (status !== undefined) pillar.status = status;

  const rawImage = image !== undefined ? image : coverImage;
  if (req.file || (rawImage !== undefined && rawImage !== pillar.image)) {
    const { url: imageUrl, publicId: imagePublicId } = await processUploadedImage(
      req.file,
      rawImage,
      'maple-landscaping/pillars',
      pillar.image || DEFAULT_PILLAR_IMAGE
    );

    if (imagePublicId && pillar.imagePublicId && pillar.imagePublicId !== imagePublicId) {
      await deleteFromCloudinary(pillar.imagePublicId).catch(() => {});
    }

    pillar.image = imageUrl;
    pillar.coverImage = imageUrl;
    if (imagePublicId) pillar.imagePublicId = imagePublicId;
  }

  await pillar.save();

  return res.status(200).json(
    new ApiResponse(200, pillar.toJSON(), 'Primary service pillar updated successfully')
  );
});

export const deleteServicePillar = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const pillar = await resolveParentPillar(id);

  if (!pillar) {
    throw new ApiError(404, 'Service pillar not found');
  }

  const attachedPackagesCount = await SubService.countDocuments({ pillar: pillar._id });
  if (attachedPackagesCount > 0) {
    throw new ApiError(
      400,
      `Cannot delete pillar "${pillar.title}" while it still has ${attachedPackagesCount} attached service packages. Please reassign or delete them first.`
    );
  }

  if (pillar.imagePublicId) {
    await deleteFromCloudinary(pillar.imagePublicId).catch(() => {});
  }

  const deletedId = String(pillar._id);
  await pillar.deleteOne();

  return res.status(200).json(
    new ApiResponse(200, { id: deletedId }, 'Primary service pillar deleted successfully')
  );
});
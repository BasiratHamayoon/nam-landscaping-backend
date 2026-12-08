import mongoose from 'mongoose';
import { ServicePillar, SubService } from '../models/Service.model.js';
import ApiError from '../utils/ApiError.js';
import ApiResponse from '../utils/ApiResponse.js';
import asyncHandler from '../utils/asyncHandler.js';
import { uploadToCloudinary, deleteFromCloudinary } from '../utils/cloudinary.js';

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

const buildDetailDescriptionObject = (entity, parentPillar = null) => {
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
    startingPrice: entity.startingPrice || 0,
    duration: entity.duration || 'N/A',
    warranty: entity.warranty || 'Included',
    image: entity.image || (parentPillar ? parentPillar.image : ''),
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
    const childSubItems = subServices
      .filter(
        (sub) =>
          String(sub.pillar) === String(pillar._id) ||
          sub.pillarId === String(pillar._id) ||
          sub.pillarSlug === pillar.slug
      )
      .map((sub) => {
        const subJson = sub.toJSON();
        return {
          ...subJson,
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

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        serviceCategories,
        pillars: serviceCategories,
        subServices,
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
      return res.status(200).json(
        new ApiResponse(
          200,
          {
            service: {
              ...directSub.toJSON(),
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

  const subItems = subServices.map((sub) => ({
    ...sub.toJSON(),
    href: `/services/${pillar.slug}/${sub.slug}`,
    parentSlug: pillar.slug,
  }));

  const serviceData = {
    ...pillar.toJSON(),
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

  const subData = {
    ...subService.toJSON(),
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
    return {
      ...obj,
      pillarId: canonicalPillarId,
      pillarTitle: pillarMap.get(canonicalPillarId) || 'General Landscaping',
    };
  });

  const formattedPillars = pillars.map((pillar) => {
    const pObj = pillar.toJSON();
    const packageCount = subServices.filter((s) => s.pillarId === pObj.id).length;
    return {
      ...pObj,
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

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        service: {
          ...subService.toJSON(),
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
    duration,
    warranty,
    description,
    shortDescription,
    features,
    benefits,
    image,
    status,
    order,
  } = req.body;

  const parentPillar = await resolveParentPillar(pillarId);
  if (!parentPillar) {
    throw new ApiError(400, 'Parent Service Pillar not found. Please create a Service Pillar first.');
  }

  const slug = await generateUniqueSlug(SubService, title);

  let imageUrl = image || '';
  let imagePublicId = null;

  if (req.file && req.file.buffer) {
    const uploadResult = await uploadToCloudinary(req.file.buffer, 'maple-landscaping/services');
    imageUrl = uploadResult.secure_url;
    imagePublicId = uploadResult.public_id;
  }

  const newSubService = await SubService.create({
    title: String(title).trim(),
    slug,
    pillar: parentPillar._id,
    pillarId: String(parentPillar._id),
    pillarSlug: parentPillar.slug,
    startingPrice: Number(startingPrice) || 0,
    duration: duration ? String(duration).trim() : 'N/A',
    warranty: warranty ? String(warranty).trim() : 'Included',
    description: description ? String(description).trim() : '',
    shortDescription: shortDescription ? String(shortDescription).trim() : '',
    features: Array.isArray(features) ? features.filter((f) => f && f.trim() !== '') : [],
    benefits: Array.isArray(benefits) ? benefits.filter((b) => b && b.trim() !== '') : [],
    image: imageUrl,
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
    duration,
    warranty,
    description,
    shortDescription,
    features,
    benefits,
    image,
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

  if (startingPrice !== undefined) {
    subService.startingPrice = Number(startingPrice) || 0;
  }
  if (duration !== undefined) {
    subService.duration = String(duration).trim() || 'N/A';
  }
  if (warranty !== undefined) {
    subService.warranty = String(warranty).trim() || 'Included';
  }
  if (description !== undefined) {
    subService.description = String(description).trim();
    if (shortDescription === undefined) {
      subService.shortDescription =
        subService.description.length > 160
          ? `${subService.description.slice(0, 157)}...`
          : subService.description;
    }
  }
  if (shortDescription !== undefined) {
    subService.shortDescription = String(shortDescription).trim();
  }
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
  if (status !== undefined) {
    subService.status = status;
  }
  if (order !== undefined) {
    subService.order = Number(order);
  }

  if (req.file && req.file.buffer) {
    if (subService.imagePublicId) {
      await deleteFromCloudinary(subService.imagePublicId);
    }
    const uploadResult = await uploadToCloudinary(req.file.buffer, 'maple-landscaping/services');
    subService.image = uploadResult.secure_url;
    subService.imagePublicId = uploadResult.public_id;
  } else if (image !== undefined && image !== subService.image) {
    if (subService.imagePublicId) {
      await deleteFromCloudinary(subService.imagePublicId);
      subService.imagePublicId = null;
    }
    subService.image = String(image).trim();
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
    await deleteFromCloudinary(subService.imagePublicId);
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
  return res.status(200).json(
    new ApiResponse(200, pillars, 'Service pillars retrieved successfully')
  );
});

export const createServicePillar = asyncHandler(async (req, res) => {
  const {
    title,
    tagline,
    shortDescription,
    description,
    image,
    startingPrice,
    duration,
    warranty,
    features,
    benefits,
    order,
    status,
  } = req.body;

  const slug = await generateUniqueSlug(ServicePillar, title);

  let imageUrl = image || '';
  let imagePublicId = null;

  if (req.file && req.file.buffer) {
    const uploadResult = await uploadToCloudinary(req.file.buffer, 'maple-landscaping/pillars');
    imageUrl = uploadResult.secure_url;
    imagePublicId = uploadResult.public_id;
  }

  const pillar = await ServicePillar.create({
    title: String(title).trim(),
    slug,
    tagline: tagline ? String(tagline).trim() : '',
    shortDescription: shortDescription ? String(shortDescription).trim() : '',
    description: description ? String(description).trim() : '',
    image: imageUrl,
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
    new ApiResponse(201, pillar, 'Primary service pillar created successfully')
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

  if (req.file && req.file.buffer) {
    if (pillar.imagePublicId) {
      await deleteFromCloudinary(pillar.imagePublicId);
    }
    const uploadResult = await uploadToCloudinary(req.file.buffer, 'maple-landscaping/pillars');
    pillar.image = uploadResult.secure_url;
    pillar.imagePublicId = uploadResult.public_id;
  } else if (image !== undefined && image !== pillar.image) {
    if (pillar.imagePublicId) {
      await deleteFromCloudinary(pillar.imagePublicId);
      pillar.imagePublicId = null;
    }
    pillar.image = String(image).trim();
  }

  await pillar.save();

  return res.status(200).json(
    new ApiResponse(200, pillar, 'Primary service pillar updated successfully')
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
    await deleteFromCloudinary(pillar.imagePublicId);
  }

  const deletedId = String(pillar._id);
  await pillar.deleteOne();

  return res.status(200).json(
    new ApiResponse(200, { id: deletedId }, 'Primary service pillar deleted successfully')
  );
});
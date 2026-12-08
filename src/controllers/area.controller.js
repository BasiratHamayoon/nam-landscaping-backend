import mongoose from 'mongoose';
import { Area } from '../models/Area.model.js';
import ApiError from '../utils/ApiError.js';
import ApiResponse from '../utils/ApiResponse.js';
import asyncHandler from '../utils/asyncHandler.js';
import { uploadToCloudinary, deleteFromCloudinary } from '../utils/cloudinary.js';

const generateUniqueSlug = async (Model, name, excludeId = null) => {
  const baseSlug = String(name)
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

const resolveAreaByIdentifier = async (identifier) => {
  if (!identifier) return null;

  let area = null;
  if (mongoose.Types.ObjectId.isValid(identifier)) {
    area = await Area.findById(identifier);
  }
  if (!area) {
    area = await Area.findOne({
      $or: [
        { customId: identifier },
        { slug: String(identifier).toLowerCase().trim() },
        { sectorCode: identifier },
      ],
    });
  }
  return area;
};

// ============================================================================
// PUBLIC STOREFRONT CONTROLLERS (`/area-we-serve`, `/area-we-serve/[area]`)
// ============================================================================

export const getPublicAreas = asyncHandler(async (_req, res) => {
  const areas = await Area.find({
    status: { $in: ['Active Operations', 'Limited Coverage'] },
  }).sort({ createdAt: -1 });

  const areaList = areas.map((area) => area.toJSON());

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        areaList,
        areas: areaList,
      },
      'Service areas retrieved successfully'
    )
  );
});

export const getPublicAreaBySlug = asyncHandler(async (req, res) => {
  const { slug } = req.params;

  const area = await Area.findOne({
    slug: slug.toLowerCase(),
    status: { $ne: 'Draft' },
  });

  if (!area) {
    throw new ApiError(404, 'Service area not found');
  }

  const otherAreasDocs = await Area.find({
    _id: { $ne: area._id },
    status: { $in: ['Active Operations', 'Limited Coverage'] },
  }).sort({ createdAt: -1 });

  const areaData = area.toJSON();
  const otherAreas = otherAreasDocs.map((a) => a.toJSON());

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        area: areaData,
        areaData,
        otherAreas,
        areaList: otherAreas,
      },
      'Service area details retrieved successfully'
    )
  );
});

// ============================================================================
// ADMIN DASHBOARD CONTROLLERS (`/dashboard/areas`, `/new`, `/[id]`)
// ============================================================================

export const getAdminAreas = asyncHandler(async (req, res) => {
  const { search = '', status = 'all' } = req.query;

  const query = {};

  if (status && status.toLowerCase() !== 'all') {
    query.status = new RegExp(`^${status.trim()}$`, 'i');
  }

  if (search && String(search).trim()) {
    const regex = new RegExp(String(search).trim(), 'i');
    query.$or = [
      { name: regex },
      { customId: regex },
      { sectorCode: regex },
      { description: regex },
      { emirate: regex },
      { leadEngineers: regex },
    ];
  }

  const areasDocs = await Area.find(query).sort({ createdAt: -1 });
  const areas = areasDocs.map((area) => area.toJSON());

  const allAreas = await Area.find().lean();
  const totalZones = allAreas.length;
  const activeZones = allAreas.filter((a) => a.status === 'Active Operations').length;
  const totalContracts = allAreas.reduce((sum, a) => sum + (Number(a.activeContractsCount) || 0), 0);

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        areas,
        kpis: {
          totalZones,
          activeZones,
          totalContracts,
        },
      },
      'Admin service zones retrieved successfully'
    )
  );
});

export const getAdminAreaById = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const area = await resolveAreaByIdentifier(id);

  if (!area) {
    throw new ApiError(404, 'Service zone not found');
  }

  return res.status(200).json(
    new ApiResponse(200, area.toJSON(), 'Service zone details retrieved successfully')
  );
});

export const createArea = asyncHandler(async (req, res) => {
  const {
    id: customIdInput,
    name,
    emirate,
    sectorCode,
    status,
    activeContractsCount,
    waterPermitStatus,
    avgProjectBudget,
    leadEngineers,
    propertyTypes,
    description,
    coverImage,
  } = req.body;

  const slug = await generateUniqueSlug(Area, name);

  let imageUrl = coverImage || '';
  let imagePublicId = null;

  if (req.file && req.file.buffer) {
    const uploadResult = await uploadToCloudinary(req.file.buffer, 'maple-landscaping/areas');
    imageUrl = uploadResult.secure_url;
    imagePublicId = uploadResult.public_id;
  }

  const newArea = await Area.create({
    customId: customIdInput || `ZONE-DXB-${Math.floor(10 + Math.random() * 90)}`,
    name: String(name).trim(),
    slug,
    emirate: emirate || 'Dubai',
    sectorCode: sectorCode ? String(sectorCode).trim() : 'DXB-SEC-01',
    status: status || 'Active Operations',
    activeContractsCount: activeContractsCount !== undefined ? Number(activeContractsCount) : 1,
    waterPermitStatus: waterPermitStatus ? String(waterPermitStatus).trim() : 'DEWA Approved',
    avgProjectBudget: avgProjectBudget ? String(avgProjectBudget).trim() : 'AED 150,000',
    leadEngineers: Array.isArray(leadEngineers) ? leadEngineers : [],
    propertyTypes: Array.isArray(propertyTypes) && propertyTypes.length > 0 ? propertyTypes : ['Luxury Estates', 'Private Villas'],
    description: description ? String(description).trim() : '',
    coverImage: imageUrl,
    coverImagePublicId: imagePublicId,
  });

  return res.status(201).json(
    new ApiResponse(201, newArea.toJSON(), 'Service zone created successfully')
  );
});

export const updateArea = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const area = await resolveAreaByIdentifier(id);

  if (!area) {
    throw new ApiError(404, 'Service zone not found');
  }

  const {
    name,
    emirate,
    sectorCode,
    status,
    activeContractsCount,
    waterPermitStatus,
    avgProjectBudget,
    leadEngineers,
    propertyTypes,
    description,
    coverImage,
  } = req.body;

  if (name !== undefined && String(name).trim() !== area.name) {
    area.name = String(name).trim();
    area.slug = await generateUniqueSlug(Area, name, area._id);
  }

  if (emirate !== undefined) area.emirate = emirate;
  if (sectorCode !== undefined) area.sectorCode = String(sectorCode).trim();
  if (status !== undefined) area.status = status;
  if (activeContractsCount !== undefined) area.activeContractsCount = Number(activeContractsCount) || 0;
  if (waterPermitStatus !== undefined) area.waterPermitStatus = String(waterPermitStatus).trim();
  if (avgProjectBudget !== undefined) area.avgProjectBudget = String(avgProjectBudget).trim();
  if (leadEngineers !== undefined) area.leadEngineers = Array.isArray(leadEngineers) ? leadEngineers : [];
  if (propertyTypes !== undefined) area.propertyTypes = Array.isArray(propertyTypes) ? propertyTypes : [];
  if (description !== undefined) area.description = String(description).trim();

  if (req.file && req.file.buffer) {
    if (area.coverImagePublicId) {
      await deleteFromCloudinary(area.coverImagePublicId);
    }
    const uploadResult = await uploadToCloudinary(req.file.buffer, 'maple-landscaping/areas');
    area.coverImage = uploadResult.secure_url;
    area.coverImagePublicId = uploadResult.public_id;
  } else if (coverImage !== undefined && coverImage !== area.coverImage) {
    if (area.coverImagePublicId) {
      await deleteFromCloudinary(area.coverImagePublicId);
      area.coverImagePublicId = null;
    }
    area.coverImage = String(coverImage).trim();
  }

  await area.save();

  return res.status(200).json(
    new ApiResponse(200, area.toJSON(), 'Service zone updated successfully')
  );
});

export const deleteArea = asyncHandler(async (req, res) => {
  const { id } = req.params;
  const area = await resolveAreaByIdentifier(id);

  if (!area) {
    throw new ApiError(404, 'Service zone not found');
  }

  if (area.coverImagePublicId) {
    await deleteFromCloudinary(area.coverImagePublicId);
  }

  const deletedId = area.customId || String(area._id);
  await area.deleteOne();

  return res.status(200).json(
    new ApiResponse(200, { id: deletedId }, 'Service zone deleted successfully')
  );
});
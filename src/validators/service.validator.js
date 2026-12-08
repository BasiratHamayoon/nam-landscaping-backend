import ApiError from '../utils/ApiError.js';

const VALID_STATUSES = ['Active', 'Paused', 'Draft'];

const parseStringArray = (field) => {
  if (!field) return [];
  if (Array.isArray(field)) {
    return field.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof field === 'string') {
    try {
      const parsed = JSON.parse(field);
      if (Array.isArray(parsed)) {
        return parsed.map((item) => String(item).trim()).filter(Boolean);
      }
    } catch {
      return field
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    }
  }
  return [];
};

export const validateCreateSubService = (req, _res, next) => {
  const { title, pillarId, startingPrice, status } = req.body;

  if (!title || !String(title).trim()) {
    throw new ApiError(400, 'Service title is required');
  }

  if (!pillarId || !String(pillarId).trim()) {
    throw new ApiError(400, 'Parent Service Pillar (pillarId) is required');
  }

  if (
    startingPrice === undefined ||
    startingPrice === '' ||
    isNaN(Number(startingPrice)) ||
    Number(startingPrice) < 0
  ) {
    throw new ApiError(400, 'Valid non-negative starting price (AED) is required');
  }

  if (status && !VALID_STATUSES.includes(status)) {
    throw new ApiError(400, `Invalid status. Allowed values: ${VALID_STATUSES.join(', ')}`);
  }

  if (req.body.features !== undefined) {
    req.body.features = parseStringArray(req.body.features);
  }

  if (req.body.benefits !== undefined) {
    req.body.benefits = parseStringArray(req.body.benefits);
  }

  next();
};

export const validateUpdateSubService = (req, _res, next) => {
  const { title, startingPrice, status } = req.body;

  if (title !== undefined && !String(title).trim()) {
    throw new ApiError(400, 'Service title cannot be empty');
  }

  if (
    startingPrice !== undefined &&
    (startingPrice === '' || isNaN(Number(startingPrice)) || Number(startingPrice) < 0)
  ) {
    throw new ApiError(400, 'Starting price must be a non-negative number');
  }

  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    throw new ApiError(400, `Invalid status. Allowed values: ${VALID_STATUSES.join(', ')}`);
  }

  if (req.body.features !== undefined) {
    req.body.features = parseStringArray(req.body.features);
  }

  if (req.body.benefits !== undefined) {
    req.body.benefits = parseStringArray(req.body.benefits);
  }

  next();
};

export const validateServicePillar = (req, _res, next) => {
  const { title, status } = req.body;

  if (!title || !String(title).trim()) {
    throw new ApiError(400, 'Service pillar title is required');
  }

  if (status && !VALID_STATUSES.includes(status)) {
    throw new ApiError(400, `Invalid status. Allowed values: ${VALID_STATUSES.join(', ')}`);
  }

  if (req.body.features !== undefined) {
    req.body.features = parseStringArray(req.body.features);
  }

  if (req.body.benefits !== undefined) {
    req.body.benefits = parseStringArray(req.body.benefits);
  }

  next();
};
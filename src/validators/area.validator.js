import ApiError from '../utils/ApiError.js';

const VALID_STATUSES = ['Active Operations', 'Limited Coverage', 'Inactive', 'Draft'];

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

export const validateCreateArea = (req, _res, next) => {
  const { name, status, activeContractsCount } = req.body;

  if (!name || !String(name).trim()) {
    throw new ApiError(400, 'Service zone name is required');
  }

  if (status && !VALID_STATUSES.includes(status)) {
    throw new ApiError(400, `Invalid operational status. Allowed values: ${VALID_STATUSES.join(', ')}`);
  }

  if (activeContractsCount !== undefined && (isNaN(Number(activeContractsCount)) || Number(activeContractsCount) < 0)) {
    throw new ApiError(400, 'Active contracts count must be a non-negative number');
  }

  if (req.body.leadEngineers !== undefined) {
    req.body.leadEngineers = parseStringArray(req.body.leadEngineers);
  }

  if (req.body.propertyTypes !== undefined) {
    req.body.propertyTypes = parseStringArray(req.body.propertyTypes);
  }

  next();
};

export const validateUpdateArea = (req, _res, next) => {
  const { name, status, activeContractsCount } = req.body;

  if (name !== undefined && !String(name).trim()) {
    throw new ApiError(400, 'Service zone name cannot be empty');
  }

  if (status !== undefined && !VALID_STATUSES.includes(status)) {
    throw new ApiError(400, `Invalid operational status. Allowed values: ${VALID_STATUSES.join(', ')}`);
  }

  if (activeContractsCount !== undefined && (isNaN(Number(activeContractsCount)) || Number(activeContractsCount) < 0)) {
    throw new ApiError(400, 'Active contracts count must be a non-negative number');
  }

  if (req.body.leadEngineers !== undefined) {
    req.body.leadEngineers = parseStringArray(req.body.leadEngineers);
  }

  if (req.body.propertyTypes !== undefined) {
    req.body.propertyTypes = parseStringArray(req.body.propertyTypes);
  }

  next();
};
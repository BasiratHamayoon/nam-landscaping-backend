import Settings from "../models/Settings.model.js";
import asyncHandler from "../utils/asyncHandler.js";
import ApiError from "../utils/ApiError.js";
import ApiResponse from "../utils/ApiResponse.js";
import {
  companyProfileValidation,
  notificationSettingsValidation,
  pricingRulesValidation,
  securitySettingsValidation,
} from "../validators/settings.validator.js";

const formatSettingsPayload = (settingsDoc) => ({
  companyProfile: settingsDoc.companyProfile,
  notifications: settingsDoc.notifications,
  pricingRules: settingsDoc.pricingRules,
  security: settingsDoc.security,
  updatedAt: settingsDoc.updatedAt,
});

// @desc    Get Public Company Profile & Pricing Rules (for Navbar, Cart VAT, Invoices)
// @route   GET /api/v1/settings/public
// @access  Public
export const getPublicSettings = asyncHandler(async (req, res) => {
  const settings = await Settings.getSingleton();

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        companyProfile: {
          companyName: settings.companyProfile.companyName,
          licenseNumber: settings.companyProfile.licenseNumber,
          trnNumber: settings.companyProfile.trnNumber,
          vatRate: settings.companyProfile.vatRate,
          email: settings.companyProfile.email,
          supportHotline: settings.companyProfile.supportHotline,
          headquarters: settings.companyProfile.headquarters,
          freeDeliveryThreshold: settings.companyProfile.freeDeliveryThreshold,
          topBannerText: settings.companyProfile.topBannerText,
        },
        pricingRules: settings.pricingRules,
      },
      "Public settings fetched successfully"
    )
  );
});

// @desc    Get All System Settings for Admin SettingsPage.jsx
// @route   GET /api/v1/settings
// @route   GET /api/v1/settings/admin
// @access  Private (Admin)
export const getAdminSettings = asyncHandler(async (req, res) => {
  const settings = await Settings.getSingleton();

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        formatSettingsPayload(settings),
        "System settings fetched successfully"
      )
    );
});

// @desc    Update Company Profile & VAT Registration
// @route   PUT /api/v1/settings/profile
// @route   PATCH /api/v1/settings/profile
// @access  Private (Admin)
export const updateCompanyProfile = asyncHandler(async (req, res) => {
  const payload = req.body.companyProfile || req.body;
  const { error, value } = companyProfileValidation.validate(payload);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const settings = await Settings.getSingleton();

  Object.assign(settings.companyProfile, value);
  settings.updatedBy = req.admin?._id || null;
  await settings.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        companyProfile: settings.companyProfile,
        settings: formatSettingsPayload(settings),
      },
      "Company profile & VAT settings updated successfully"
    )
  );
});

// @desc    Update Operational Notification Alert Triggers
// @route   PUT /api/v1/settings/notifications
// @route   PATCH /api/v1/settings/notifications
// @access  Private (Admin)
export const updateNotifications = asyncHandler(async (req, res) => {
  const payload = req.body.notifications || req.body;
  const { error, value } = notificationSettingsValidation.validate(payload);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const settings = await Settings.getSingleton();

  Object.assign(settings.notifications, value);
  settings.updatedBy = req.admin?._id || null;
  await settings.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        notifications: settings.notifications,
        settings: formatSettingsPayload(settings),
      },
      "Notification alert settings updated successfully"
    )
  );
});

// @desc    Update Pricing Rules & Payment Milestone Terms
// @route   PUT /api/v1/settings/pricing
// @route   PATCH /api/v1/settings/pricing
// @access  Private (Admin)
export const updatePricingRules = asyncHandler(async (req, res) => {
  const payload = req.body.pricingRules || req.body;
  const { error, value } = pricingRulesValidation.validate(payload);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const settings = await Settings.getSingleton();

  Object.assign(settings.pricingRules, value);
  settings.updatedBy = req.admin?._id || null;
  await settings.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        pricingRules: settings.pricingRules,
        settings: formatSettingsPayload(settings),
      },
      "Pricing rules & payment terms updated successfully"
    )
  );
});

// @desc    Update Portal Security & Authentication Rules
// @route   PUT /api/v1/settings/security
// @route   PATCH /api/v1/settings/security
// @access  Private (Admin)
export const updateSecurity = asyncHandler(async (req, res) => {
  const payload = req.body.security || req.body;
  const { error, value } = securitySettingsValidation.validate(payload);

  if (error) {
    throw new ApiError(400, error.details[0].message);
  }

  const settings = await Settings.getSingleton();

  Object.assign(settings.security, value);
  settings.updatedBy = req.admin?._id || null;
  await settings.save();

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        security: settings.security,
        settings: formatSettingsPayload(settings),
      },
      "Security policies updated successfully"
    )
  );
});

// @desc    Bulk Update Any/All Settings Sections
// @route   PUT /api/v1/settings
// @access  Private (Admin)
export const updateAllSettings = asyncHandler(async (req, res) => {
  const settings = await Settings.getSingleton();

  if (req.body.companyProfile) {
    const { error, value } = companyProfileValidation.validate(req.body.companyProfile);
    if (error) throw new ApiError(400, error.details[0].message);
    Object.assign(settings.companyProfile, value);
  }

  if (req.body.notifications) {
    const { error, value } = notificationSettingsValidation.validate(req.body.notifications);
    if (error) throw new ApiError(400, error.details[0].message);
    Object.assign(settings.notifications, value);
  }

  if (req.body.pricingRules) {
    const { error, value } = pricingRulesValidation.validate(req.body.pricingRules);
    if (error) throw new ApiError(400, error.details[0].message);
    Object.assign(settings.pricingRules, value);
  }

  if (req.body.security) {
    const { error, value } = securitySettingsValidation.validate(req.body.security);
    if (error) throw new ApiError(400, error.details[0].message);
    Object.assign(settings.security, value);
  }

  settings.updatedBy = req.admin?._id || null;
  await settings.save();

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        formatSettingsPayload(settings),
        "Settings updated successfully"
      )
    );
});
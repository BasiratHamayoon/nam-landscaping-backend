import mongoose from 'mongoose';

const areaSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Service zone name is required'],
      trim: true,
      maxlength: [150, 'Zone name cannot exceed 150 characters'],
      index: true,
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    customId: {
      type: String,
      trim: true,
      index: true,
    },
    sectorCode: {
      type: String,
      trim: true,
      default: 'DXB-SEC-01',
      index: true,
    },
    emirate: {
      type: String,
      trim: true,
      default: 'Dubai',
      enum: ['Dubai', 'Abu Dhabi', 'Sharjah', 'Ajman', 'Ras Al Khaimah', 'Fujairah', 'Umm Al Quwain'],
    },
    status: {
      type: String,
      trim: true,
      enum: ['Active Operations', 'Limited Coverage', 'Inactive', 'Draft'],
      default: 'Active Operations',
      index: true,
    },
    activeContractsCount: {
      type: Number,
      default: 1,
      min: [0, 'Active contracts cannot be negative'],
    },
    waterPermitStatus: {
      type: String,
      trim: true,
      default: 'DEWA Approved',
    },
    avgProjectBudget: {
      type: String,
      trim: true,
      default: 'AED 150,000',
    },
    leadEngineers: {
      type: [String],
      default: [],
    },
    propertyTypes: {
      type: [String],
      default: ['Luxury Estates', 'Private Villas'],
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    coverImage: {
      type: String,
      trim: true,
      default: '',
    },
    coverImagePublicId: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = ret.customId || String(ret._id);
        ret.image = ret.coverImage;
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

areaSchema.pre('validate', function (next) {
  if (this.name && !this.slug) {
    this.slug = this.name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }

  if (!this.customId) {
    this.customId = `ZONE-DXB-${Math.floor(100 + Math.random() * 900)}`;
  }

  next();
});

areaSchema.index({
  name: 'text',
  sectorCode: 'text',
  description: 'text',
  customId: 'text',
});

export const Area = mongoose.model('Area', areaSchema);
export default Area;
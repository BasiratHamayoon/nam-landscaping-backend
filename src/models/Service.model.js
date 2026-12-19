import mongoose from 'mongoose';

export const DEFAULT_PILLAR_IMAGE =
  'https://images.unsplash.com/photo-1584467735815-f778f274e296?auto=format&fit=crop&w=1200&q=80';
export const DEFAULT_SERVICE_IMAGE =
  'https://images.unsplash.com/photo-1576013551627-0cc20b96c2a7?auto=format&fit=crop&w=1200&q=80';

const processStepSchema = new mongoose.Schema(
  {
    step: { type: Number, required: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
  },
  { _id: false }
);

// ============================================================================
// SERVICE PILLAR SCHEMA (DIVISIONS)
// ============================================================================
const servicePillarSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Pillar title is required'],
      trim: true,
      maxlength: [120, 'Pillar title cannot exceed 120 characters'],
    },
    slug: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      index: true,
    },
    tagline: {
      type: String,
      trim: true,
      default: '',
    },
    shortDescription: {
      type: String,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    image: {
      type: String,
      trim: true,
      default: DEFAULT_PILLAR_IMAGE,
    },
    coverImage: {
      type: String,
      trim: true,
      default: DEFAULT_PILLAR_IMAGE,
    },
    imagePublicId: {
      type: String,
      default: null,
    },
    startingPrice: {
      type: Number,
      default: 0,
      min: [0, 'Starting price cannot be negative'],
    },
    duration: {
      type: String,
      trim: true,
      default: 'N/A',
    },
    warranty: {
      type: String,
      trim: true,
      default: 'Included',
    },
    features: {
      type: [String],
      default: [],
    },
    benefits: {
      type: [String],
      default: [],
    },
    process: {
      type: [processStepSchema],
      default: [],
    },
    order: {
      type: Number,
      default: 0,
      index: true,
    },
    status: {
      type: String,
      enum: ['Active', 'Paused', 'Draft'],
      default: 'Active',
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = String(ret._id);
        ret.name = ret.title;
        // Never return an empty image string
        if (!ret.image || String(ret.image).trim() === '') {
          ret.image = DEFAULT_PILLAR_IMAGE;
        }
        ret.coverImage = ret.image;
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

servicePillarSchema.pre('validate', function (next) {
  if (this.title && !this.slug) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }
  if (!this.shortDescription && (this.tagline || this.description)) {
    const source = this.tagline || this.description;
    this.shortDescription = source.length > 160 ? `${source.slice(0, 157)}...` : source;
  }
  if (!this.tagline && this.shortDescription) {
    this.tagline = this.shortDescription;
  }
  // Sync image aliases
  if (!this.image && this.coverImage) {
    this.image = this.coverImage;
  }
  if (!this.coverImage && this.image) {
    this.coverImage = this.image;
  }
  if (!this.image || this.image.trim() === '') {
    this.image = DEFAULT_PILLAR_IMAGE;
    this.coverImage = DEFAULT_PILLAR_IMAGE;
  }
  next();
});

// ============================================================================
// SUB-SERVICE SCHEMA (SERVICE PACKAGES)
// ============================================================================
const subServiceSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: [true, 'Service package title is required'],
      trim: true,
      maxlength: [160, 'Service title cannot exceed 160 characters'],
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
    pillar: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServicePillar',
      required: [true, 'Parent service pillar reference is required'],
      index: true,
    },
    pillarId: {
      type: String,
      required: [true, 'Parent pillarId is required'],
      index: true,
    },
    pillarSlug: {
      type: String,
      required: [true, 'Parent pillarSlug is required'],
      lowercase: true,
      trim: true,
      index: true,
    },
    startingPrice: {
      type: Number,
      required: [true, 'Starting price is required'],
      default: 0,
      min: [0, 'Starting price cannot be negative'],
    },
    price: {
      type: Number,
      default: 0,
      min: [0, 'Price cannot be negative'],
    },
    duration: {
      type: String,
      trim: true,
      default: 'N/A',
    },
    warranty: {
      type: String,
      trim: true,
      default: 'Included',
    },
    shortDescription: {
      type: String,
      trim: true,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      default: '',
    },
    features: {
      type: [String],
      default: [],
    },
    benefits: {
      type: [String],
      default: [],
    },
    process: {
      type: [processStepSchema],
      default: [],
    },
    image: {
      type: String,
      trim: true,
      default: DEFAULT_SERVICE_IMAGE,
    },
    coverImage: {
      type: String,
      trim: true,
      default: DEFAULT_SERVICE_IMAGE,
    },
    galleryImages: {
      type: [String],
      default: [],
    },
    imagePublicId: {
      type: String,
      default: null,
    },
    order: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ['Active', 'Paused', 'Draft'],
      default: 'Active',
      index: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      virtuals: true,
      transform: (_doc, ret) => {
        ret.id = String(ret._id);
        ret.name = ret.title;
        // Never return an empty image string
        if (!ret.image || String(ret.image).trim() === '') {
          ret.image = DEFAULT_SERVICE_IMAGE;
        }
        ret.coverImage = ret.image;
        ret.price = ret.price || ret.startingPrice || 0;
        ret.startingPrice = ret.startingPrice || ret.price || 0;
        delete ret.__v;
        return ret;
      },
    },
    toObject: { virtuals: true },
  }
);

subServiceSchema.pre('validate', function (next) {
  if (this.title && !this.slug) {
    this.slug = this.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
  }
  if (!this.shortDescription && this.description) {
    this.shortDescription =
      this.description.length > 160
        ? `${this.description.slice(0, 157)}...`
        : this.description;
  }
  // Sync price aliases
  if (!this.price && this.startingPrice) {
    this.price = this.startingPrice;
  }
  if (!this.startingPrice && this.price) {
    this.startingPrice = this.price;
  }
  // Sync image aliases
  if (!this.image && this.coverImage) {
    this.image = this.coverImage;
  }
  if (!this.coverImage && this.image) {
    this.coverImage = this.image;
  }
  if (!this.image || this.image.trim() === '') {
    this.image = DEFAULT_SERVICE_IMAGE;
    this.coverImage = DEFAULT_SERVICE_IMAGE;
  }
  next();
});

subServiceSchema.index({
  title: 'text',
  description: 'text',
  warranty: 'text',
  features: 'text',
});

export const ServicePillar =
  mongoose.models.ServicePillar || mongoose.model('ServicePillar', servicePillarSchema);
export const SubService =
  mongoose.models.SubService || mongoose.model('SubService', subServiceSchema);
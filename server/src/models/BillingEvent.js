import mongoose from 'mongoose';

const billingEventSchema = new mongoose.Schema({
  eventId: { type: String, required: true, unique: true },
  type: { type: String, default: '' },
}, { timestamps: true });

billingEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 });

export const BillingEvent = mongoose.model('BillingEvent', billingEventSchema);

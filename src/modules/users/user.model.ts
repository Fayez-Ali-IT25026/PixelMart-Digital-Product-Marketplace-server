import { Schema, model } from 'mongoose';

import { USER_ROLES, USER_STATUSES, type IUser } from './user.interface.js';

// Maps to the collection Better Auth already manages in the web app.
// Never create a second user collection.
const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    emailVerified: { type: Boolean, default: false },
    image: { type: String, default: null },
    // Profile fields editable through the allowlisted profile API only.
    phone: { type: String, trim: true },
    bio: { type: String, trim: true },
    contactInfo: { type: String, trim: true },
    location: { type: String, trim: true },
    gender: { type: String, trim: true },
    dateOfBirth: { type: Date },
    role: { type: String, enum: USER_ROLES, default: 'buyer' },
    status: { type: String, enum: USER_STATUSES, default: 'active' },
  },
  { collection: 'user', timestamps: true }
);

export const User = model<IUser>('User', userSchema);

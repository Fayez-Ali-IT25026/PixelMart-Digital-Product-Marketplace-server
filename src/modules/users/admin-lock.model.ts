import { Schema, model } from 'mongoose';

interface IAdminOperationLock {
  _id: string;
  version: number;
}

// Singleton document used to serialize admin mutations inside MongoDB
// transactions (see user.service.ts). It stores no user data.
const adminOperationLockSchema = new Schema<IAdminOperationLock>(
  {
    _id: { type: String, required: true },
    version: { type: Number, default: 0 },
  },
  { collection: 'admin_operation_lock', versionKey: false }
);

export const AdminOperationLock = model<IAdminOperationLock>(
  'AdminOperationLock',
  adminOperationLockSchema
);
